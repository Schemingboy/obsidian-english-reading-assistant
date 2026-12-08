"""Export spaCy small models (en_core_web_sm / es_core_news_sm) to compact FP16 .era.gz packs.

Produces zero-Python inference packs for plugin/spacy-lite.js by stripping unused
components (ner, lemmatizer, vocab bloat) and quantizing 2D+ weight tensors to IEEE-754 float16.
"""
import argparse
import functools
import gzip
import hashlib
import json
import re
import struct
import sys
from pathlib import Path

import numpy as np
import spacy
from spacy import attrs as spacy_attrs
from spacy.symbols import IDS as SPACY_SYMBOLS

MODELS = {
    "en": ("en_core_web_sm", "spacy-en-sm-3.8.0-r7"),
    "es": ("es_core_news_sm", "spacy-es-sm-3.8.0-r3"),
}


def py_regex_to_js(pat):
    """Convert Python re pattern used by spaCy tokenizer into a valid JS RegExp (/u)."""
    if not pat:
        return None
    flags = "u"
    p = pat
    if p.startswith("(?u)"):
        p = p[4:]
    if p.startswith("(?i)"):
        p = p[4:]
        flags += "i"
    p = re.sub(r"\\U([0-9a-fA-F]{8})", lambda m: "\\u{" + m.group(1).lstrip("0") + "}", p)
    out = []
    i = 0
    in_class = False
    while i < len(p):
        ch = p[i]
        if ch == "\\" and i + 1 < len(p):
            nxt = p[i + 1]
            allowed = set("^$\\[]-dDsSwWtnrfv0xupP") if in_class else set("^$\\.*+?()[]{}|/dDsSwWbBtnrfv0xupPk123456789")
            out.append(("\\" + nxt) if nxt in allowed else nxt)
            i += 2
            continue
        if ch == "[" and not in_class:
            in_class = True
        elif ch == "]" and in_class:
            in_class = False
        out.append(ch)
        i += 1
    return {"pattern": "".join(out), "flags": flags}


def unwind_norm_lookups(getter):
    """Extract ordered lookup dicts wrapped by spacy.util.add_lookups (highest priority first)."""
    tables = []
    cur = getter
    while isinstance(cur, functools.partial):
        if len(cur.args) >= 2 and isinstance(cur.args[1], tuple):
            for tbl in cur.args[1]:
                if hasattr(tbl, "items"):
                    tables.append(dict(tbl.items()))
            cur = cur.args[0]
        else:
            break
    # Merge into a single dict preserving priority (earlier tables override later ones).
    merged = {}
    for tbl in reversed(tables):
        for k, v in tbl.items():
            if isinstance(k, str) and isinstance(v, str):
                merged[k] = v
    return merged


class TensorPacker:
    def __init__(self):
        self.chunks = []
        self.offset = 0

    def add(self, arr, force_f32=False):
        a = np.ascontiguousarray(arr)
        use_f16 = (not force_f32) and a.size >= 512
        if use_f16:
            data = a.astype("<f2").tobytes()
            dtype = "f16"
        else:
            data = a.astype("<f4").tobytes()
            dtype = "f32"
        # Align each tensor start to 4 bytes
        pad = (-self.offset) % 4
        if pad:
            self.chunks.append(b"\x00" * pad)
            self.offset += pad
        ref = {
            "dtype": dtype,
            "offset": self.offset,
            "length": int(a.size),
            "shape": [int(x) for x in a.shape],
        }
        self.chunks.append(data)
        self.offset += len(data)
        return ref

    def to_bytes(self):
        return b"".join(self.chunks)


def export_tokenizer(nlp):
    tok = nlp.tokenizer
    rules = {}
    for chunk, specs in tok.rules.items():
        clean_specs = []
        for spec in specs:
            entry = {}
            for k, v in spec.items():
                key_name = nlp.vocab.strings[k] if isinstance(k, int) else str(k)
                if key_name == "ORTH":
                    entry["o"] = v
                elif key_name == "NORM":
                    entry["n"] = v
            clean_specs.append(entry)
        rules[chunk] = clean_specs

    norm_map = unwind_norm_lookups(nlp.vocab.lex_attr_getters[spacy_attrs.NORM])
    return {
        "prefix": py_regex_to_js(tok.prefix_search.__self__.pattern) if tok.prefix_search else None,
        "suffix": py_regex_to_js(tok.suffix_search.__self__.pattern) if tok.suffix_search else None,
        "infix": py_regex_to_js(tok.infix_finditer.__self__.pattern) if tok.infix_finditer else None,
        "url": py_regex_to_js(tok.url_match.__self__.pattern) if tok.url_match else None,
        "token": py_regex_to_js(tok.token_match.__self__.pattern) if tok.token_match else None,
        "rules": rules,
        "normMap": norm_map,
    }


def export_tok2vec(nlp, packer):
    t2v = nlp.get_pipe("tok2vec").model
    embed_node = t2v.layers[0]
    encode_wrap = t2v.layers[1]

    feat_exts = [n for n in embed_node.walk() if n.name == "extract_features"]
    assert len(feat_exts) == 1
    columns = [nlp.vocab.strings[c] if isinstance(c, int) else str(c) for c in feat_exts[0].attrs["columns"]]

    hashembeds = [n for n in embed_node.walk() if n.name == "hashembed"]
    hashembeds.sort(key=lambda n: int(n.attrs["column"]))
    assert len(hashembeds) == len(columns)
    embeds = [
        {
            "column": int(he.attrs["column"]),
            "nV": int(he.get_dim("nV")),
            "nO": int(he.get_dim("nO")),
            "seed": int(he.attrs["seed"]),
            "E": packer.add(he.get_param("E")),
        }
        for he in hashembeds
    ]

    init_maxouts = [n for n in embed_node.walk() if n.name == "maxout"]
    init_lns = [n for n in embed_node.walk() if n.name == "layernorm"]
    assert len(init_maxouts) == 1 and len(init_lns) == 1
    init_maxout, init_ln = init_maxouts[0], init_lns[0]
    init_block = {
        "maxout": {
            "nO": int(init_maxout.get_dim("nO")),
            "nP": int(init_maxout.get_dim("nP")),
            "nI": int(init_maxout.get_dim("nI")),
            "W": packer.add(init_maxout.get_param("W")),
            "b": packer.add(init_maxout.get_param("b"), force_f32=True),
        },
        "ln": {
            "G": packer.add(init_ln.get_param("G"), force_f32=True),
            "b": packer.add(init_ln.get_param("b"), force_f32=True),
        },
    }

    assert encode_wrap.name.startswith("with_array")
    pad = int(encode_wrap.attrs.get("pad", 0))
    residuals = list(encode_wrap.layers[0].layers)
    assert len(residuals) >= 1 and all(r.name.startswith("residual(") for r in residuals)
    layers = []
    for res in residuals:
        ew = [n for n in res.walk() if n.name == "expand_window"]
        mo = [n for n in res.walk() if n.name == "maxout"]
        ln = [n for n in res.walk() if n.name == "layernorm"]
        assert len(ew) == 1 and len(mo) == 1 and len(ln) == 1
        layers.append({
            "window": int(ew[0].attrs["window_size"]),
            "maxout": {
                "nO": int(mo[0].get_dim("nO")),
                "nP": int(mo[0].get_dim("nP")),
                "nI": int(mo[0].get_dim("nI")),
                "W": packer.add(mo[0].get_param("W")),
                "b": packer.add(mo[0].get_param("b"), force_f32=True),
            },
            "ln": {
                "G": packer.add(ln[0].get_param("G"), force_f32=True),
                "b": packer.add(ln[0].get_param("b"), force_f32=True),
            },
        })

    return {
        "columns": columns,
        "embeds": embeds,
        "init": init_block,
        "pad": pad,
        "layers": layers,
    }


def export_tagger_or_morph(nlp, packer):
    for kind in ("tagger", "morphologizer"):
        if kind in nlp.pipe_names:
            pipe = nlp.get_pipe(kind)
            sms = [n for n in pipe.model.walk() if n.name == "softmax"]
            assert len(sms) == 1
            sm = sms[0]
            return {
                "kind": kind,
                "labels": list(pipe.labels),
                "W": packer.add(sm.get_param("W")),
                "b": packer.add(sm.get_param("b"), force_f32=True),
            }
    raise ValueError("Model has neither tagger nor morphologizer")


def export_parser(nlp, packer):
    pipe = nlp.get_pipe("parser")
    pm = pipe.model
    lowers = [n for n in pm.walk() if n.name == "precomputable_affine"]
    assert len(lowers) == 1
    lower = lowers[0]

    # pm.layers = [tok2vec_to_lower_chain, precomputable_affine, upper_linear]
    t2l_linears = [n for n in pm.layers[0].walk() if n.name == "linear"]
    assert len(t2l_linears) == 1
    t2l = t2l_linears[0]
    upper = pm.layers[2]
    assert upper.name == "linear"

    return {
        "moves": [pipe.moves.class_name(i) for i in range(pipe.moves.n_moves)],
        "unseenClasses": sorted(int(x) for x in pm.attrs.get("unseen_classes", set())),
        "nrFeature": int(lower.get_dim("nF")),
        "hiddenWidth": int(lower.get_dim("nO")),
        "maxoutPieces": int(lower.get_dim("nP")),
        "tok2vecToLower": {
            "W": packer.add(t2l.get_param("W")),
            "b": packer.add(t2l.get_param("b"), force_f32=True),
        },
        "precompAffine": {
            "W": packer.add(lower.get_param("W")),
            "b": packer.add(lower.get_param("b"), force_f32=True),
            "pad": packer.add(lower.get_param("pad"), force_f32=True),
        },
        "upper": {
            "W": packer.add(upper.get_param("W")),
            "b": packer.add(upper.get_param("b"), force_f32=True),
        },
    }


def export_attribute_ruler(nlp):
    if "attribute_ruler" not in nlp.pipe_names:
        return []
    ar = nlp.get_pipe("attribute_ruler")
    rules = []
    for entry in ar.patterns:
        attrs = {}
        for k, v in entry["attrs"].items():
            if k in ("POS", "TAG", "MORPH"):
                attrs[k] = v
        if not attrs:
            continue
        rules.append({
            "patterns": entry["patterns"],
            "attrs": attrs,
            "index": int(entry.get("index", 0)),
        })
    return rules


def export_symbols():
    return {
        k: int(v)
        for k, v in SPACY_SYMBOLS.items()
        if k and not k.startswith(("DEPRECATED", "FLAG"))
    }


def export_model(lang, out_dir):
    model_name, analysis_version = MODELS[lang]
    nlp = spacy.load(model_name, disable=["ner", "lemmatizer"])
    packer = TensorPacker()

    header = {
        "meta": {
            "format": "era-spacy-lite-v1",
            "language": lang,
            "modelName": model_name,
            "modelVersion": nlp.meta.get("version", "3.8.0"),
            "analysisVersion": analysis_version,
        },
        "symbols": export_symbols(),
        "tokenizer": export_tokenizer(nlp),
        "tok2vec": export_tok2vec(nlp, packer),
        "tagger": export_tagger_or_morph(nlp, packer),
        "parser": export_parser(nlp, packer),
        "attributeRuler": export_attribute_ruler(nlp),
    }

    header_bytes = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    pad_len = (-(8 + len(header_bytes))) % 4
    raw = b"ERAM" + struct.pack("<I", len(header_bytes)) + header_bytes + (b"\x00" * pad_len) + packer.to_bytes()
    gz = gzip.compress(raw, compresslevel=9, mtime=0)

    out_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{lang}-spacy-sm-{header['meta']['modelVersion']}.era.gz"
    out_path = out_dir / filename
    out_path.write_bytes(gz)
    sha256 = hashlib.sha256(gz).hexdigest()

    print(
        f"[{lang}] {filename}: raw={len(raw)/1024/1024:.2f} MB "
        f"(header={len(header_bytes)/1024:.1f} KB, weights={packer.offset/1024/1024:.2f} MB), "
        f"gzip={len(gz)/1024/1024:.2f} MB, sha256={sha256[:16]}..."
    )
    return {
        "language": lang,
        "file": filename,
        "modelName": model_name,
        "modelVersion": header["meta"]["modelVersion"],
        "analysisVersion": analysis_version,
        "rawBytes": len(raw),
        "gzipBytes": len(gz),
        "sha256": sha256,
    }


def main():
    ap = argparse.ArgumentParser(description="Export compact FP16 spaCy model packs for spacy-lite.js")
    ap.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / ".local" / "models"))
    ap.add_argument("--lang", choices=["en", "es", "all"], default="all")
    args = ap.parse_args()

    out_dir = Path(args.out)
    langs = ["en", "es"] if args.lang == "all" else [args.lang]
    manifest = {"format": "era-spacy-lite-v1", "packs": {}}
    for lang in langs:
        manifest["packs"][lang] = export_model(lang, out_dir)
    manifest_path = out_dir / "packs-manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Manifest written to {manifest_path}")


if __name__ == "__main__":
    main()
