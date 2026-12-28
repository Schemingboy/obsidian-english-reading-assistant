"""Local dependency parsing. JSON in/out; offsets use JavaScript UTF-16 units."""
import json
import re
import sys
import unicodedata
from spacy.language import Language

VERSION = "spacy-en-sm-3.8.0-r14"
VERSIONS = {"en": VERSION, "es": "spacy-es-sm-3.8.0-r3"}
MODELS = {"en": "en_core_web_sm", "es": "es_core_news_sm"}
COMPACT_WORDS = 8
MIN_MODIFIER_WORDS = 3
ERA_ABBREVIATIONS = {"B.C.", "A.D.", "B.C.E.", "C.E."}

EN_SIGNAL_PHRASES = (
    (("even", "though"), "contrast"),
    (("even", "if"), "condition"),
    (("in", "spite", "of"), "contrast"),
    (("so", "that"), "cause"),
    (("as", "soon", "as"), "time"),
    (("as", "long", "as"), "condition"),
)
ES_SIGNAL_PHRASES = (
    (("sin", "embargo"), "contrast"),
    (("no", "obstante"), "contrast"),
    (("a", "pesar", "de"), "contrast"),
    (("mientras", "que"), "contrast"),
    (("ya", "que"), "cause"),
    (("puesto", "que"), "cause"),
    (("por", "lo", "tanto"), "cause"),
    (("por", "eso"), "cause"),
    (("as\u00ed", "que"), "cause"),
    (("antes", "de", "que"), "time"),
    (("despu\u00e9s", "de", "que"), "time"),
    (("hasta", "que"), "time"),
    (("a", "menos", "que"), "condition"),
    (("siempre", "que"), "condition"),
)
EN_SIGNALS = {
    "contrast": {"although", "though", "whereas", "however", "nevertheless", "nonetheless", "yet", "but", "despite", "instead"},
    "cause": {"because", "since", "therefore", "thus", "hence", "consequently", "so"},
    "condition": {"if", "unless", "whether", "provided"},
    "time": {"when", "whenever", "while", "before", "after", "until", "till", "once"},
    "relative": {"that", "which", "who", "whom", "whose", "where", "what"},
}
ES_SIGNALS = {
    "contrast": {"aunque", "pero", "sino"},
    "cause": {"porque", "pues", "como"},
    "condition": {"si"},
    "time": {"cuando", "mientras", "apenas"},
    "relative": {"que", "quien", "quienes", "cual", "cuales", "cuyo", "cuya", "cuyos", "cuyas", "donde"},
}


@Language.component("reading_era_sentences")
def reading_era_sentences(doc):
    """Repair the common year + era + capitalized-sentence pattern before parsing."""
    for previous, token in zip(doc, doc[1:]):
        if token.text.upper() in ERA_ABBREVIATIONS:
            token.is_sent_start = False
        if previous.text.upper() in ERA_ABBREVIATIONS and previous.i > 0 and doc[previous.i - 1].like_num and token.text[:1].isupper():
            token.is_sent_start = True
    return doc


def reading_cuts(doc, chains, language="en", coordination=None):
    """Structural boundaries first; optional modifiers never create tiny pieces."""
    text = doc.text
    cuts = {0, len(text)}
    for _, _, subject in (coordination or {}).values():
        cuts.add(doc[subject.left_edge.i - 1].idx)
        predicate_start = subject.right_edge.i + 1
        if predicate_start - subject.left_edge.i >= MIN_MODIFIER_WORDS:
            cuts.add(doc[predicate_start].idx)
    words = [0] * (len(text) + 1)
    for token in doc:
        if not token.is_punct and not token.is_space:
            words[token.idx + len(token)] += 1
    for i in range(1, len(words)):
        words[i] += words[i - 1]

    def size(a, b):
        return words[b] - words[a]

    def bounds(token):
        return token.left_edge.idx, token.right_edge.idx + len(token.right_edge)

    for sentence in doc.sents:
        begin, end = sentence.start_char, sentence.end_char
        cuts.update((begin, end))
        protected = list(chains)
        structural = set()
        modifiers = set()
        for token in sentence:
            a, b = bounds(token)
            if token.dep_ in ("advcl", "ccomp", "relcl", "acl", "acl:relcl", "xcomp"):
                compact = size(a, b) <= COMPACT_WORDS
                if compact:
                    protected.append((a, b))
                # Short relatives stay with their noun; long ones may unfold.
                if token.dep_ in ("advcl", "ccomp") or not compact:
                    structural.update((a, b))
            if token.pos_ in ("NOUN", "PROPN", "PRON", "ADJ", "NUM") and any(c.dep_ == "conj" for c in token.children):
                core = []
                core_start = token.left_edge.i
                for part in doc[core_start:token.i]:
                    if part.text in (";", ":"):
                        core_start = part.i + 1
                for part in doc[core_start:token.right_edge.i + 1]:
                    if part.dep_ in ("prep", "agent", "relcl", "acl") or part.text in (";", ":"):
                        break
                    core.append(part)
                if core and size(core[0].idx, core[-1].idx + len(core[-1])) <= COMPACT_WORDS:
                    protected.append((core[0].idx, core[-1].idx + len(core[-1])))
            if token.dep_ in ("nsubj", "nsubjpass", "nsubj:pass") and b < token.head.idx and size(a, b) >= MIN_MODIFIER_WORDS:
                structural.add(b)
            if token.dep_ == "conj" and size(begin, end) > COMPACT_WORDS * 2:
                start = a
                if token.left_edge.i > sentence.start and doc[token.left_edge.i - 1].dep_ == "cc":
                    start = doc[token.left_edge.i - 1].idx
                    modifiers.add(start)
            if language == "es" and token.dep_.split(":")[0] == "obl":
                cases = [c for c in token.children if c.dep_ == "case"]
                if cases and not any(c.lower_ in ("de", "por") for c in cases):
                    modifiers.add(a)
            if token.dep_ in ("prep", "agent"):
                if token.lower_ == "of" or token.dep_ == "agent" or token.head.pos_ in ("ADJ", "ADV"):
                    continue
                if token.lower_ in ("to", "for") and token.head.pos_ in ("NOUN", "PROPN"):
                    continue
                if token.head.tag_ in ("VBG", "VBN") and token.head.i + 1 == token.i:
                    protected.append((token.head.idx, token.idx + len(token)))
                modifiers.add(a)

        stack = []
        for token in sentence:
            if token.text in ("(", "["):
                stack.append(token.idx)
            elif token.text in (")", "]") and stack:
                a = stack.pop()
                b = token.idx + len(token)
                if size(a, b) <= COMPACT_WORDS:
                    protected.append((a, b))

        for token in sentence:
            if not token.like_num:
                continue
            last = token
            for part in doc[token.i + 1:sentence.end]:
                if part.like_num or part.text in ("–", "-", "to", "and") or part.text.upper() in ERA_ABBREVIATIONS:
                    last = part
                    if part.text.upper() in ERA_ABBREVIATIONS:
                        break
                else:
                    break
            protected.append((token.idx, last.idx + len(last)))

        def inside(pos):
            return any(a < pos < b for a, b in protected)

        cuts.update(pos for pos in structural if not inside(pos))
        for token in sentence:
            pos = token.idx + len(token)
            if token.text in (";", ":") or token.text in (",", "—") and not inside(pos):
                cuts.add(pos)
        for pos in sorted(modifiers):
            if inside(pos) or not begin < pos < end:
                continue
            left = max(c for c in cuts if c < pos)
            right = min(c for c in cuts if c > pos)
            if size(left, pos) >= MIN_MODIFIER_WORDS and size(pos, right) >= MIN_MODIFIER_WORDS:
                cuts.add(pos)

    normalized = {0, len(text)}
    for pos in cuts:
        if not pos:
            continue
        prior = text[max(c for c in cuts if c < pos):pos].strip().strip("[]()").lower()
        if prior in (("y", "e", "o", "u", "pero", "sino") if language == "es" else ("and", "but", "or")):
            continue
        while pos < len(text) and (text[pos].isspace() or text[pos] in ",;:.!?—)]}’”"):
            pos += 1
        normalized.add(pos)
    boundaries = sorted(normalized)
    for a, b in zip(boundaries, boundaries[1:]):
        if size(a, b) == 0:
            if text[a:b].strip() in ('“', '"', "‘", "(", "[", "¿", "¡") and b < len(text):
                normalized.discard(b)
            elif a:
                normalized.discard(a)
    return sorted(normalized)


def _merge_token_runs(doc, role_by_index, span_fn):
    """Merge contiguous tokens sharing a role without crossing gaps or excluded words."""
    spans = []
    indices = sorted(role_by_index)
    i = 0
    while i < len(indices):
        start_i = end_i = indices[i]
        role = role_by_index[start_i]
        while i + 1 < len(indices):
            nxt = indices[i + 1]
            if role_by_index[nxt] != role:
                break
            between = doc[end_i + 1:nxt]
            if all(t.is_space or (t.is_punct and t.text in (",", "-", "–", "'", "’")) for t in between):
                end_i = nxt
                i += 1
            else:
                break
        start_char = doc[start_i].idx
        end_char = doc[end_i].idx + len(doc[end_i])
        spans.append(span_fn(start_char, end_char, role=role))
        i += 1
    return spans


_BRIDGE_PUNCT = {"-", "\u2013", "'", "\u2019"}
_CORE_DEPS = {"compound", "flat", "fixed", "neg"}
_SKIP_ADVMOD = {"when", "where", "why", "how", "however", "therefore", "thus", "then", "still", "already", "often", "never", "always"}
_SKIP_CLAUSE_DEPS = {"relcl", "acl", "advcl", "ccomp", "appos", "parataxis", "punct"}
_AMOD_BLOCK_DEPS = {"obl", "prep", "advcl", "relcl", "acl", "obj", "dobj", "iobj"}
_OF_CLAUSE_DEPS = {"relcl", "acl", "advcl", "ccomp", "appos"}
_COORD_POS = {"NOUN", "PROPN", "PRON", "ADJ", "NUM"}
_MOD_COORD_POS = {"ADJ", "NOUN", "PROPN", "VERB", "NUM"}
_EN_MOD_DEPS = {"det", "predet", "poss", "amod", "nummod", "quantmod", "advmod"}
_ES_MOD_DEPS = {"det", "amod", "nummod", "advmod", "case"}
_SUBMOD_DEPS = {"compound", "flat", "fixed", "det", "poss", "amod", "nummod", "quantmod", "advmod", "neg", "case"}
_EN_COMP_PREPS = {"on", "upon", "to", "in", "into", "of", "for", "from", "with", "about", "at", "as"}
_ES_COPULAR_EXCLUDE = {"nsubj", "nsubj:pass", "csubj", "cop", "aux", "advcl", "obl", "cc", "conj", "punct"}


def _has_alnum(text):
    return any(ch.isalnum() for ch in text)


def _compute_paren_depth(doc):
    depth = [0] * len(doc)
    d = 0
    for i, tok in enumerate(doc):
        if tok.text in ("(", "["):
            d += 1
            depth[i] = d
        elif tok.text in (")", "]"):
            depth[i] = d
            d = max(0, d - 1)
        else:
            depth[i] = d
    return depth


def _is_bridge(doc, a, b):
    for k in range(a + 1, b):
        t = doc[k]
        if not (t.is_space or (t.is_punct and t.text in _BRIDGE_PUNCT)):
            return False
    return True


def _is_gap_pure_coord(doc, a, b, cc_set):
    for k in range(a + 1, b):
        t = doc[k]
        if t.is_space or t.text == "," or (t.is_punct and t.text in _BRIDGE_PUNCT) or (cc_set and k in cc_set):
            continue
        return False
    return True


def _ortho_words(doc, indices):
    count = 0
    prev = -1
    for idx in sorted(indices):
        tok = doc[idx]
        if not _has_alnum(tok.text):
            continue
        if tok.dep_ == "case" and tok.text in ("'s", "\u2019s", "'", "\u2019"):
            continue
        if prev >= 0 and idx == prev + 2 and doc[prev + 1].text in ("-", "\u2013"):
            prev = idx
            continue
        count += 1
        prev = idx
    return count


def _collect_atomic_core(doc, head, p_depth, exclude_deps):
    hd = p_depth[head.i]
    raw = set()
    visited = set()

    def walk(tok):
        if tok.i in visited:
            return
        visited.add(tok.i)
        if (exclude_deps and tok.dep_ in exclude_deps) or tok.pos_ in ("SYM", "PUNCT", "SPACE") or p_depth[tok.i] != hd:
            return
        if _has_alnum(tok.text):
            raw.add(tok.i)
        for ch in tok.children:
            if p_depth[ch.i] != hd or (exclude_deps and ch.dep_ in exclude_deps):
                continue
            if ch.dep_ in _CORE_DEPS:
                walk(ch)
            elif ch.dep_ == "case" and ch.text in ("'s", "\u2019s", "'", "\u2019"):
                if _has_alnum(ch.text):
                    raw.add(ch.i)

    walk(head)
    if not raw:
        return []
    ordered = sorted(raw)
    anchor_pos = ordered.index(head.i) if head.i in ordered else 0
    lo = hi = anchor_pos
    while lo > 0 and _is_bridge(doc, ordered[lo - 1], ordered[lo]):
        lo -= 1
    while hi + 1 < len(ordered) and _is_bridge(doc, ordered[hi], ordered[hi + 1]):
        hi += 1
    return ordered[lo:hi + 1]


def _collect_mod_group(doc, root, p_depth, exclude_deps):
    hd = p_depth[root.i]
    raw = set()
    cc_idx = set()
    visited = set()
    aborted = False

    def walk(tok):
        nonlocal aborted
        if aborted or tok.i in visited:
            return
        visited.add(tok.i)
        if (exclude_deps and tok.dep_ in exclude_deps) or p_depth[tok.i] != hd:
            aborted = True
            return
        if tok.pos_ in ("SYM", "PUNCT", "SPACE"):
            return
        if _has_alnum(tok.text):
            raw.add(tok.i)
        for ch in tok.children:
            base_dep = ch.dep_.split(":")[0]
            if p_depth[ch.i] != hd:
                continue
            if base_dep in _SKIP_CLAUSE_DEPS:
                if base_dep != "punct":
                    aborted = True
                    return
                continue
            if ch.dep_ == "advmod" and ch.lower_ in _SKIP_ADVMOD:
                aborted = True
                return
            if ch.dep_ == "amod" and any(gc.dep_.split(":")[0] in _AMOD_BLOCK_DEPS for gc in ch.children):
                aborted = True
                return
            if ch.dep_ in _SUBMOD_DEPS:
                walk(ch)
            elif ch.dep_ == "conj" and ch.pos_ in _MOD_COORD_POS:
                for gc in list(tok.children) + list(ch.children):
                    if gc.dep_ == "cc" and tok.i < gc.i < ch.i and p_depth[gc.i] == hd:
                        raw.add(gc.i)
                        cc_idx.add(gc.i)
                walk(ch)
            elif ch.dep_ in ("cc", "preconj"):
                continue
            else:
                aborted = True
                return

    walk(root)
    if aborted or not raw:
        return None
    ordered = sorted(raw)
    for i in range(1, len(ordered)):
        ok = _is_gap_pure_coord(doc, ordered[i - 1], ordered[i], cc_idx) if cc_idx else _is_bridge(doc, ordered[i - 1], ordered[i])
        if not ok:
            return None
    return {"dep": root.dep_, "indices": ordered, "start": ordered[0], "end": ordered[-1]}


def _extract_tight_np(doc, head, language, p_depth, max_words=4, exclude_deps=None):
    hd = p_depth[head.i]
    core = _collect_atomic_core(doc, head, p_depth, exclude_deps)
    if not core:
        return {"indices": [], "start": -1, "end": -1, "full_fit": False}
    core_set = set(core)
    left_i, right_i = core[0], core[-1]
    out = set(core)

    comma_blocked = set()
    side_amods = sorted(
        [c for c in head.children if c.dep_ == "amod" and p_depth[c.i] == hd and (c.i < left_i if language == "en" else c.i > right_i)],
        key=lambda t: t.i,
    )
    if len(side_amods) >= 2:
        has_comma = False
        for i in range(1, len(side_amods)):
            for k in range(side_amods[i - 1].right_edge.i + 1, side_amods[i].left_edge.i):
                if doc[k].text == ",":
                    has_comma = True
                    break
            if has_comma:
                break
        if has_comma:
            comma_blocked.update(a.i for a in side_amods)

    dropped_any = bool(comma_blocked)
    groups = []
    seen_roots = set()
    for ci in core:
        for ch in doc[ci].children:
            if ch.i in core_set or ch.i in seen_roots or p_depth[ch.i] != hd:
                continue
            if exclude_deps and ch.dep_ in exclude_deps:
                continue
            if ch.i in comma_blocked:
                continue
            is_en_pre_nmod = language == "en" and ch.dep_ == "nmod" and ch.i < left_i and not any(gc.dep_ == "prep" for gc in ch.children)
            is_es_pre_nmod = language == "es" and ch.dep_.split(":")[0] == "nmod" and ch.i < left_i and any(gc.dep_ == "case" and gc.lower_ in ("de", "del") for gc in ch.children)
            allowed = (ch.dep_ in (_EN_MOD_DEPS if language == "en" else _ES_MOD_DEPS)) or is_en_pre_nmod or is_es_pre_nmod
            if not allowed:
                continue
            seen_roots.add(ch.i)
            if ch.dep_ == "advmod" and ch.lower_ in _SKIP_ADVMOD:
                dropped_any = True
                continue
            if ch.dep_ == "amod" and any(gc.dep_.split(":")[0] in _AMOD_BLOCK_DEPS for gc in ch.children):
                dropped_any = True
                continue
            g = _collect_mod_group(doc, ch, p_depth, exclude_deps)
            if not g:
                dropped_any = True
                continue
            groups.append(g)

    left_groups = sorted([g for g in groups if g["end"] < left_i], key=lambda g: -g["end"])
    right_groups = sorted([g for g in groups if g["start"] > right_i], key=lambda g: g["start"])

    def expand_left(budget, allow_det_grace):
        nonlocal left_i, dropped_any
        progress = True
        used = set()
        while progress:
            progress = False
            for i, g in enumerate(left_groups):
                if i in used or not _is_bridge(doc, g["end"], left_i):
                    continue
                cand = out | set(g["indices"])
                w = _ortho_words(doc, cand)
                det_grace = allow_det_grace and (not dropped_any) and g["dep"] in ("det", "case") and len(g["indices"]) == 1 and w <= budget + 1
                if w <= budget or det_grace:
                    out.update(g["indices"])
                    left_i = g["start"]
                    used.add(i)
                    progress = True
                else:
                    dropped_any = True
        if len(used) < len(left_groups):
            dropped_any = True

    def expand_right(budget):
        nonlocal right_i, dropped_any
        progress = True
        used = set()
        while progress:
            progress = False
            for i, g in enumerate(right_groups):
                if i in used or not _is_bridge(doc, right_i, g["start"]):
                    continue
                cand = out | set(g["indices"])
                if _ortho_words(doc, cand) <= budget:
                    out.update(g["indices"])
                    right_i = g["end"]
                    used.add(i)
                    progress = True
                else:
                    dropped_any = True
        if len(used) < len(right_groups):
            dropped_any = True

    if language == "en":
        expand_left(max_words, True)
        expand_right(max_words)
    else:
        has_imm_det = any(g["dep"] in ("det", "case") and _is_bridge(doc, g["end"], left_i) for g in left_groups)
        right_budget = max(_ortho_words(doc, out), max_words - 1) if has_imm_det else max_words
        expand_right(right_budget)
        expand_left(max_words, True)

    return {"indices": sorted(out), "start": left_i, "end": right_i, "full_fit": not dropped_any}


def _collect_conj_chain(doc, head, p_depth, exclude_deps):
    hd = p_depth[head.i]
    chain = [head]
    visited = {head.i}
    queue = [head]
    while queue:
        cur = queue.pop(0)
        for ch in cur.children:
            if ch.dep_ != "conj" or ch.i in visited or p_depth[ch.i] != hd:
                continue
            if exclude_deps and ch.dep_ in exclude_deps:
                continue
            if ch.pos_ not in _COORD_POS:
                continue
            a, b = min(cur.i, ch.i), max(cur.i, ch.i)
            if any(doc[k].text in (";", ":") for k in range(a + 1, b)):
                continue
            visited.add(ch.i)
            chain.append(ch)
            queue.append(ch)
    return sorted(chain, key=lambda t: t.i)


def _extract_atomic_np(doc, head, language, p_depth, max_base=4, allow_of=True, max_of_pobj=3, max_total_of=7, exclude_deps=None):
    hd = p_depth[head.i]
    base = _extract_tight_np(doc, head, language, p_depth, max_base, exclude_deps)
    if not base["indices"] or not allow_of:
        return {**base, "absorbed_of": False, "base_only": base}

    prep_tok = pobj = None
    if language == "en":
        for c in head.children:
            if c.dep_ == "prep" and c.lower_ == "of" and p_depth[c.i] == hd and _is_bridge(doc, base["end"], c.i):
                pobjs = [gc for gc in c.children if gc.dep_ == "pobj" and p_depth[gc.i] == hd and not (exclude_deps and gc.dep_ in exclude_deps)]
                if len(pobjs) == 1:
                    prep_tok, pobj = c, pobjs[0]
                break
    else:
        for m in head.children:
            if m.dep_.split(":")[0] != "nmod" or m.i <= base["end"] or p_depth[m.i] != hd:
                continue
            if exclude_deps and m.dep_ in exclude_deps:
                continue
            for gc in m.children:
                if gc.dep_ == "case" and gc.lower_ in ("de", "del") and p_depth[gc.i] == hd and _is_bridge(doc, base["end"], gc.i):
                    prep_tok, pobj = gc, m
                    break
            if prep_tok is not None:
                break

    if prep_tok is not None and pobj is not None and (
            (language == "en" and _EN_UNIT.fullmatch(head.lower_)) or
            not any(gc.dep_.split(":")[0] in _OF_CLAUSE_DEPS for gc in pobj.children)):
        pobj_chain = _collect_conj_chain(doc, pobj, p_depth, exclude_deps)
        if len(pobj_chain) == 1:
            p_span = _extract_tight_np(doc, pobj, language, p_depth, max_of_pobj, exclude_deps)
            if p_span["indices"] and p_span["full_fit"] and _is_bridge(doc, prep_tok.i, p_span["start"]):
                merged = sorted(base["indices"] + [prep_tok.i] + p_span["indices"])
                if _ortho_words(doc, merged) <= max_total_of:
                    return {"indices": merged, "start": base["start"], "end": p_span["end"], "full_fit": base["full_fit"], "absorbed_of": True, "base_only": base}
        elif len(pobj_chain) == 2:
            has_trailing = any(
                any(gc.i > sib.i and (gc.dep_ == "prep" or gc.dep_.split(":")[0] == "nmod" or gc.dep_.split(":")[0] in _OF_CLAUSE_DEPS) for gc in sib.children)
                for sib in pobj_chain
            )
            if not has_trailing:
                cp = _extract_coordinated_np(doc, pobj, language, p_depth, max_base=2, allow_of=False, max_total=4, max_items=2, exclude_deps=exclude_deps)
                if cp["admitted_all"] and cp["indices"] and _is_bridge(doc, prep_tok.i, cp["start"]):
                    merged = sorted(base["indices"] + [prep_tok.i] + cp["indices"])
                    if _ortho_words(doc, merged) <= max_total_of + 1:
                        return {"indices": merged, "start": base["start"], "end": cp["end"], "full_fit": base["full_fit"], "absorbed_of": True, "base_only": base}

    return {**base, "absorbed_of": False, "base_only": base}


def _extract_coordinated_np(doc, head, language, p_depth, max_base=4, allow_of=True, max_of_pobj=3, max_total_of=7, max_total=9, max_items=3, exclude_deps=None, stop_before=None):
    hd = p_depth[head.i]
    s0 = _extract_atomic_np(doc, head, language, p_depth, max_base, allow_of, max_of_pobj, max_total_of, exclude_deps)
    if not s0["indices"]:
        return {"indices": [], "start": -1, "end": -1, "admitted_all": False}

    chain = _collect_conj_chain(doc, head, p_depth, exclude_deps)

    if stop_before is not None:
        chain = [t for t in chain if t.i < stop_before]

    # Invariant C2: skip comma-wrapped disjunctive gloss ", or X,"
    if len(chain) == 2:
        cc = next((t for t in doc[chain[0].i + 1:chain[1].i] if t.dep_ == "cc" and p_depth[t.i] == hd), None)
        if cc is not None and cc.lower_ in ("or", "o", "u") and cc.i > 0 and doc[cc.i - 1].text == ",":
            re_i = chain[1].right_edge.i
            if doc[re_i].text == "," or (re_i + 1 < len(doc) and doc[re_i + 1].text == ","):
                return {**s0, "admitted_all": True}

    if 2 <= len(chain) <= max_items and chain[0].i == head.i:
        spans = [s0]
        all_ok = True
        for sib in chain[1:]:
            sj = _extract_atomic_np(doc, sib, language, p_depth, max_base, allow_of, max_of_pobj, max_total_of, exclude_deps)
            if not sj["indices"]:
                all_ok = False
                break
            spans.append(sj)
        if all_ok:
            cc_set = set()
            gaps_ok = True
            for j in range(1, len(spans)):
                prev_end = spans[j - 1]["end"]
                cur_start = spans[j]["start"]
                if cur_start <= prev_end:
                    gaps_ok = False
                    break
                for k in range(prev_end + 1, cur_start):
                    if doc[k].dep_ == "cc" and p_depth[k] == hd:
                        cc_set.add(k)
                if not _is_gap_pure_coord(doc, prev_end, cur_start, cc_set):
                    gaps_ok = False
                    break
            if gaps_ok:
                merged = set(cc_set)
                for sp in spans:
                    merged.update(sp["indices"])
                start = spans[0]["start"]
                end = spans[-1]["end"]
                pre = next((
                    c for c in head.children
                    if p_depth[c.i] == hd and c.i < start and _is_bridge(doc, c.i, start)
                    and (c.dep_ == "preconj" if language == "en" else c.dep_ == "cc")
                ), None)
                if pre is not None:
                    merged.add(pre.i)
                    start = pre.i
                if _ortho_words(doc, merged) <= max_total:
                    return {"indices": sorted(merged), "start": start, "end": end, "admitted_all": True}

    if s0["absorbed_of"] and len(chain) > 1 and s0["end"] + 1 < len(doc):
        nxt = doc[s0["end"] + 1]
        if nxt.dep_ == "cc":
            return {**s0["base_only"], "admitted_all": False}
        if nxt.text == ",":
            c1 = _extract_tight_np(doc, chain[1], language, p_depth, max_base, exclude_deps)
            if c1["indices"] and c1["start"] == s0["end"] + 2:
                return {**s0["base_only"], "admitted_all": False}

    return {**s0, "admitted_all": len(chain) == 1}


# Match the lite engine's surface forms, including irregular past tenses.
_EN_FRAMES = {form: preps.split() for forms, preps in (
    ("consist consists consisted consisting", "of in"),
    ("depend depends depended depending rely relies relied relying insist insists insisted insisting count counts counted counting", "on upon"),
    ("agree agrees agreed agreeing", "on upon with to"),
    ("object objects objected objecting refer refers referred referring lead leads led leading belong belongs belonged belonging contribute contributes contributed contributing", "to"),
    ("suffer suffers suffered suffering prevent prevents prevented preventing derive derives derived deriving learn learns learned learnt learning protect protects protected protecting", "from"),
    ("accuse accuses accused accusing deprive deprives deprived depriving remind reminds reminded reminding convince convinces convinced convincing", "of"),
    ("place places placed placing put puts putting", "on in at into under"),
    ("turn turns turned turning transform transforms transformed transforming convert converts converted converting", "into"),
    ("look looks looked looking", "after for at"),
    ("base bases based basing focus focuses focused focusing concentrate concentrates concentrated concentrating", "on"),
    ("last lasts lasted lasting account accounts accounted accounting", "for"),
    ("deal deals dealt dealing cope copes coped coping", "with"),
) for form in forms.split()}
_EN_UNIT = re.compile(r"numbers?|amounts?|groups?|collections?|sets?|series|pairs?|pieces?|parts?|portions?|slices?|bowls?|cups?|glasses|glass|bottles?|boxes|box|kinds?|types?|sources?|variety|varieties|majority|minority|lots?|dozens?|hundreds?|thousands?|millions?|billions?|half|most|many|some|all|each|one|two|three|few|several|much|rest|plenty|range|percent")
_EN_TIME = re.compile(r"monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|noon|midnight|dawn|dusk|century|centuries|decades?|years?|months?|weeks?|days?|hours?|minutes?|seconds?|mornings?|evenings?|nights?")
_EN_BE = {"am", "is", "are", "was", "were", "be", "been", "being", "'s", "'re", "'m"}


def _select_prep(verb, has_object, depth):
    frame = _EN_FRAMES.get(verb.lower_, ())
    inverted = any(c.dep_ == "nsubj" and c.i > verb.i for c in verb.children)
    candidates = []
    for p in verb.children:
        if p.dep_ != "prep" and not (p.dep_ == "dative" and p.pos_ == "ADP"):
            continue
        if depth[p.i] != depth[verb.i] or (p.i < verb.i and not inverted):
            continue
        obj = next((t for t in p.children if t.dep_ in ("pobj", "pcomp")), None)
        if obj is None:
            continue
        temporal = p.lower_ in ("at", "in", "on", "for", "from", "after") and (
            _EN_TIME.fullmatch(obj.lower_) or (p.lower_ != "for" and re.fullmatch(r"[0-9]{3,4}", obj.text)))
        if p.lower_ == "as" and any(c.dep_ == "advcl" and c.i > obj.i and
                                   not any(t.dep_ == "mark" for t in c.children) for c in verb.children):
            continue
        governed = p.lower_ in frame or p.dep_ == "dative"
        # Only recover a displaced argument across a short intervening adjunct.
        if not governed and p.i > verb.i and (temporal or obj.dep_ == "pcomp"):
            nested = next((t for t in obj.children if t.dep_ == "prep" and t.lower_ in frame
                           and obj.i < t.i <= obj.i + 2 and depth[t.i] == depth[verb.i]
                           and any(c.dep_ in ("pobj", "pcomp") for c in t.children)), None)
            if nested is not None:
                candidates.append((2, nested))
        if (temporal and not (governed and any(t.dep_ == "det" for t in obj.children))
                and verb.lower_ not in _EN_BE and verb.lower_ not in ("last", "lasts", "lasted", "lasting")):
            continue
        if governed:
            candidates.append((3, p))
        elif not has_object and p.lower_ in _EN_COMP_PREPS and p.i <= verb.i + 2 and obj.dep_ == "pobj":
            candidates.append((0 if p.i < verb.i else 1, p))
    return max(candidates, key=lambda pair: pair[0], default=(0, None))[1]


def _parallel_objects(doc, verb, head, depth):
    '''Require parallel modifiers and an overt coordinator before joining across parentheticals.'''
    chain = _collect_conj_chain(doc, head, depth, None)
    for c in verb.children:
        if c.dep_ == "conj" and c.i > head.i and depth[c.i] == depth[head.i] and c.pos_ in ("NOUN", "PROPN"):
            chain.extend(_collect_conj_chain(doc, c, depth, None))
    if not 2 <= len(chain) <= 4 or chain[0] != head:
        return []
    out, prev, linked, modifiers = [], None, False, 0
    for item in chain:
        base = _extract_tight_np(doc, item, "en", depth)
        if not base["indices"]:
            return []
        if prev is not None:
            gap = [t for t in doc[prev+1:base["start"]] if depth[t.i] == depth[head.i] and not t.is_space]
            if not gap or any(t.text != "," and t.dep_ != "cc" for t in gap):
                return []
            for t in gap:
                if t.dep_ == "cc":
                    out.append(t.i)
                    linked = True
        out.extend(base["indices"])
        prev = base["end"]
        p = next((c for c in item.children if c.dep_ == "prep" and c.lower_ in ("with", "without") and c.i == prev+1), None)
        obj = next((t for t in p.children if t.dep_ == "pobj"), None) if p is not None else None
        if obj is not None:
            np = _extract_tight_np(doc, obj, "en", depth)
            if np["start"] != p.i + 1:
                return []
            out.extend([p.i, *np["indices"]])
            prev = np["end"]
            modifiers += 1
    return out if linked and modifiers >= 2 and len(out) <= 18 else []


def _prep_object(doc, verb, p, depth, level):
    obj = next((t for t in p.children if t.dep_ in ("pobj", "pcomp")), None)
    if obj is None or depth[obj.i] != depth[p.i] or obj.i <= p.i:
        return []
    if obj.dep_ == "pcomp":
        out = _clause_object(doc, obj, depth, level + 1)
        if obj.tag_ == "VBG" and any(t.dep_ == "dobj" for t in obj.children) and out:
            last = max(out)
            following = next((t for t in verb.children if t.dep_ == "advcl" and t.tag_ == "VBG"
                              and t.i == last + 2 and doc[last + 1].text == ","
                              and any(c.dep_ == "dobj" for c in t.children) and any(c.dep_ == "cc" for c in t.children)
                              and any(c.dep_ == "conj" and c.tag_ == "VBG" and
                                      any(x.dep_ == "dobj" for x in c.children) for c in t.children)), None)
            if following is not None:
                out.extend(_clause_object(doc, following, depth, level + 1))
        return out
    parallel = _parallel_objects(doc, verb, obj, depth)
    if parallel:
        return parallel
    np = _extract_coordinated_np(
        doc, obj, "en", depth, max_base=7, max_total_of=10, max_total=12, max_items=4,
        allow_of=bool(_EN_UNIT.fullmatch(obj.lower_)))
    if np["indices"]:
        last = doc[np["end"]]
        if last.lower_.endswith("ing"):
            direct = next((t for t in last.children if t.dep_ == "dobj" and t.i > last.i), None)
            if direct is not None:
                np["indices"].extend(_extract_coordinated_np(doc, direct, "en", depth)["indices"])
    return np["indices"]


def _prep_complement(doc, verb, has_object, depth, level=0):
    p = _select_prep(verb, has_object, depth)
    if p is None:
        return []
    indices = _prep_object(doc, verb, p, depth, level)
    if not indices:
        return []
    out = [p.i, *indices]
    for c in p.children:
        if c.dep_ == "neg":
            out.append(c.i)
        if c.dep_ != "conj" or c.pos_ != "ADP" or depth[c.i] != depth[p.i]:
            continue
        cc = next((t for t in p.children if t.dep_ == "cc" and p.i < t.i < c.i), None)
        rest = _prep_object(doc, verb, c, depth, level)
        if cc is None or not rest:
            continue
        out.extend([cc.i, c.i, *rest])
        pre = next((t for t in p.children if t.dep_ == "preconj" or (t.dep_ == "advmod" and t.lower_ == "both")), None)
        if pre is not None:
            out.append(pre.i)
    return out


def _small_clause(c):
    return (c.dep_ == "ccomp" and (c.tag_ == "VB" or c.pos_ == "ADJ")
            and any(t.dep_ == "nsubj" and t.i < c.i for t in c.children)
            and not any(t.dep_ in ("mark", "aux", "auxpass", "cop") for t in c.children))


def _clause_object(doc, head, depth, level=0):
    '''Follow selected argument edges without promoting a subordinate predicate.'''
    if level > 5:
        return []
    out = [head.i]
    has_object = False
    for c in head.children:
        if depth[c.i] != depth[head.i]:
            continue
        if c.dep_ in ("aux", "auxpass", "mark", "prt", "neg") or (
                head.dep_ == "pcomp" and c.dep_ == "advmod" and c.i == head.i + 1):
            out.append(c.i)
        elif c.dep_ in ("dobj", "attr", "nsubj", "nsubjpass", "oprd") or (c.dep_ == "dative" and c.pos_ != "ADP"):
            out.extend(_extract_coordinated_np(doc, c, "en", depth)["indices"])
            if not c.dep_.startswith("nsubj"):
                has_object = True
        elif c.dep_ in ("acomp", "xcomp") or _small_clause(c):
            out.extend(_clause_object(doc, c, depth, level + 1))
            has_object = True
        elif (c.dep_ == "conj" and c.tag_ in ("VB", "VBG", "VBN", "JJ")
              and not any(t.dep_ in ("nsubj", "nsubjpass", "mark") for t in c.children) and not finite_head(c)):
            cc = next((t for t in head.children if t.dep_ == "cc" and head.i < t.i < c.i), None)
            rest = _clause_object(doc, c, depth, level + 1)
            if cc is not None and rest:
                out.extend([cc.i, *rest])
    if level < 5 and (head.dep_ == "pcomp" or head.lower_ in _EN_FRAMES or any(t.dep_ == "dative" for t in head.children)):
        out.extend(_prep_complement(doc, head, has_object, depth, level))
    return out


def extract_core(doc, main_entries, span_fn, language="en", coordination=None):
    """Extract main-clause Spine spans: subject, predicate, and core complement."""
    coordination = coordination or {}
    p_depth = _compute_paren_depth(doc)
    role_by_index = {}

    def assign(indices, role):
        for idx in indices:
            if role == "predicate" or idx not in role_by_index:
                role_by_index[idx] = role

    for clause_head, verb_token, chain in main_entries:
        assign([t.i for t in chain], "predicate")
        if language == "es":
            is_copular = clause_head != verb_token
            for child in clause_head.children:
                if child.dep_ in ("nsubj", "nsubj:pass", "csubj"):
                    assign(_extract_coordinated_np(doc, child, "es", p_depth)["indices"], "subject")
            if is_copular:
                comp = _extract_coordinated_np(doc, clause_head, "es", p_depth, exclude_deps=_ES_COPULAR_EXCLUDE)["indices"]
                assign([idx for idx in comp if idx not in role_by_index], "complement")
            else:
                has_comp = False
                for child in verb_token.children:
                    if child.dep_ in ("obj", "iobj"):
                        assign(_extract_coordinated_np(doc, child, "es", p_depth)["indices"], "complement")
                        has_comp = True
                if not has_comp:
                    for child in verb_token.children:
                        if child.dep_ == "xcomp":
                            sub = {child.i}
                            for gc in child.children:
                                if gc.dep_ in ("mark", "case", "aux:pass", "cop") and gc.i < child.i:
                                    sub.add(gc.i)
                                elif gc.dep_ in ("obj", "iobj"):
                                    obj_span = _extract_coordinated_np(doc, gc, "es", p_depth, max_base=3, max_total=5)
                                    if obj_span["indices"] and _is_bridge(doc, child.i, obj_span["start"]):
                                        sub.update(obj_span["indices"])
                            if _ortho_words(doc, sub) <= 6:
                                assign(sub, "complement")
                            break
        else:
            split = coordination.get(verb_token.i)
            subjects = [split[2]] if split else [c for c in verb_token.children if c.dep_ in ("nsubj", "nsubjpass", "csubj", "expl")]
            if not subjects and verb_token.dep_ == "ROOT" and verb_token.tag_ == "VB":
                aux = next((c for c in verb_token.children if c.dep_ == "aux" and c.i < verb_token.i), None)
                gap = doc[aux.i + 1:verb_token.i] if aux is not None else []
                if (gap and gap[0].dep_ == "det" and gap[-1].dep_ == "compound" and gap[-1].pos_ == "NOUN"
                        and all(t.dep_ in ("det", "amod", "compound") for t in gap)):
                    assign([t.i for t in gap], "subject")
            attr = next((c for c in verb_token.children if c.dep_ == "attr" and c.i > verb_token.i), None)
            front = next((c for c in subjects if c.dep_ == "csubj" and c.tag_ == "VBG"
                          and c.left_edge.i == verb_token.sent.start and any(t.dep_ == "dobj" for t in c.children)), None)
            inverted = (front is not None and attr is not None and verb_token.lower_ in ("is", "are", "was", "were")
                        and any(t.dep_ == "det" and t.lower_ == "the" for t in attr.children)
                        and any(t.lower_ == "that" and t.dep_ == "mark" for t in doc[attr.i+1:verb_token.sent.end]))
            for child in subjects:
                indices = ([t.i for t in child.subtree if not t.is_punct and not t.is_space]
                           if child.dep_ == "csubj" else _extract_coordinated_np(doc, child, "en", p_depth)["indices"])
                assign(indices, "complement" if inverted and child == front else "subject")
            if clause_head != verb_token and clause_head.dep_ == "ROOT":
                assign(_extract_coordinated_np(doc, clause_head, "en", p_depth)["indices"], "subject")
            objects = {c: None for c in verb_token.children if c.dep_ in ("dobj", "attr", "acomp", "oprd")
                       or (c.dep_ == "dative" and c.pos_ != "ADP")}
            for child in verb_token.children:
                if child.dep_ == "advmod" and child.lower_ == "longer":
                    neg = next((t for t in child.children if t.dep_ == "neg" and t.lower_ == "no"), None)
                    if neg is not None:
                        assign([neg.i, child.i], "predicate")
            for first, obj, subject in coordination.values():
                if first == verb_token:
                    objects[obj] = subject.i
            has_comp = bool(objects)
            for child, stop in objects.items():
                indices = _extract_coordinated_np(doc, child, "en", p_depth, stop_before=stop)["indices"]
                assign(indices, "subject" if inverted and child == attr else "complement")
            for child in verb_token.children:
                if child.i > verb_token.i and (child.dep_ == "xcomp" or _small_clause(child)):
                    assign(_clause_object(doc, child, p_depth), "complement")
                    has_comp = True
            assign(_prep_complement(doc, verb_token, has_comp, p_depth), "complement")

    return _merge_token_runs(doc, role_by_index, span_fn)


def extract_signals(doc, span_fn, language="en"):
    """Extract structural clause & discourse signposts (路标) with high precision."""
    signals = []
    used = set()
    phrases = ES_SIGNAL_PHRASES if language == "es" else EN_SIGNAL_PHRASES
    single_map = ES_SIGNALS if language == "es" else EN_SIGNALS

    for sentence in doc.sents:
        tokens = list(sentence)
        i = 0
        while i < len(tokens):
            matched = False
            for words, kind in phrases:
                n = len(words)
                if i + n <= len(tokens) and tuple(t.lower_ for t in tokens[i:i + n]) == words:
                    if all(t.i not in used for t in tokens[i:i + n]):
                        for t in tokens[i:i + n]:
                            used.add(t.i)
                        signals.append(span_fn(tokens[i].idx, tokens[i + n - 1].idx + len(tokens[i + n - 1]), kind=kind))
                        i += n
                        matched = True
                        break
            if not matched:
                i += 1

        for token in tokens:
            if token.i in used:
                continue
            low = token.lower_
            dep = token.dep_.split(":")[0]
            kind = None

            if language == "en":
                if low in single_map["contrast"]:
                    if low in ("but", "yet"):
                        if dep == "cc" and token.head.pos_ in ("VERB", "AUX"):
                            kind = "contrast"
                        elif low == "yet" and dep == "advmod" and token.head.pos_ in ("VERB", "AUX"):
                            kind = "contrast"
                    elif low == "despite":
                        if dep == "prep" and token.head.pos_ in ("VERB", "AUX"):
                            kind = "contrast"
                    elif low == "instead":
                        if dep == "advmod" and token.head.pos_ in ("VERB", "AUX"):
                            kind = "contrast"
                    elif dep in ("mark", "advmod", "cc"):
                        kind = "contrast"
                elif low in single_map["cause"]:
                    if low == "so":
                        if dep in ("advmod", "cc", "mark") and token.head.pos_ in ("VERB", "AUX"):
                            kind = "cause"
                    elif low == "since":
                        if dep == "mark":
                            kind = "cause"
                    elif dep in ("mark", "advmod"):
                        kind = "cause"
                elif low in single_map["condition"]:
                    if dep == "mark":
                        kind = "condition"
                elif low in single_map["time"]:
                    if dep in ("mark", "advmod") and token.head.pos_ in ("VERB", "AUX"):
                        kind = "time"
                elif low in single_map["relative"]:
                    if dep == "mark" and token.head.dep_ in ("ccomp", "acl", "relcl", "advcl", "csubj"):
                        kind = "relative"
                    elif token.head.dep_ in ("relcl", "ccomp", "acl") and token.i <= token.head.left_edge.i + 1:
                        kind = "relative"
                elif low in ("and", "or", "nor") and dep == "cc" and token.head.pos_ in ("VERB", "AUX"):
                    conj_verbs = [c for c in token.head.children if c.dep_ == "conj" and c.i > token.i]
                    if any(any(gc.dep_ in ("nsubj", "nsubjpass", "csubj") for gc in cv.children) for cv in conj_verbs):
                        kind = "addition"
            else:
                if low in single_map["contrast"]:
                    if low == "aunque" and dep == "mark":
                        kind = "contrast"
                    elif low in ("pero", "sino") and dep == "cc":
                        kind = "contrast"
                elif low in single_map["cause"]:
                    if low == "porque" and dep == "mark":
                        kind = "cause"
                    elif low == "como" and dep == "mark" and token.i == sentence.start:
                        kind = "cause"
                    elif low == "pues" and dep == "mark":
                        kind = "cause"
                elif low in single_map["condition"]:
                    if low == "si" and token.text.lower() == "si" and dep == "mark":
                        kind = "condition"
                elif low in single_map["time"]:
                    if dep == "mark":
                        kind = "time"
                elif low in single_map["relative"]:
                    hdep = token.head.dep_.split(":")[0]
                    if dep == "mark" and hdep in ("acl", "ccomp", "advcl", "csubj"):
                        kind = "relative"
                    elif hdep in ("acl", "ccomp") and token.i <= token.head.left_edge.i + 1:
                        kind = "relative"
                elif low in ("y", "e", "o", "u") and dep == "cc":
                    if token.head.dep_ == "conj" and any(gc.dep_ in ("nsubj", "nsubj:pass", "csubj") for gc in token.head.children):
                        kind = "addition"

            if kind:
                used.add(token.i)
                signals.append(span_fn(token.idx, token.idx + len(token), kind=kind))

    return sorted(signals, key=lambda s: s["start"])


def finite_head(tok, restored_subject=None):
    """Resolve ambiguous regular past forms only in an active clause slot."""
    if tok.pos_ not in ("VERB", "AUX") or tok.dep_ in ("aux", "auxpass"):
        return False
    auxiliaries = [c for c in tok.children if c.dep_ in ("aux", "auxpass")]
    if any(t.tag_ == "TO" for t in auxiliaries):
        return False
    if any("Fin" in t.morph.get("VerbForm") or t.tag_ == "MD" for t in [tok, *auxiliaries]):
        return True
    if tok.dep_ == "ROOT" and tok.tag_ == "VB":
        return True
    if (tok.tag_ != "VBN" or not tok.lower_.endswith("ed") or auxiliaries
            or any(c.dep_ in ("agent", "nsubjpass") for c in tok.children)):
        return False
    if restored_subject is not None:
        return restored_subject.i < tok.i
    if tok.dep_ not in ("ROOT", "conj", "ccomp", "advcl", "relcl"):
        return False
    marked = any(c.dep_ == "mark" for c in tok.children)
    if tok.dep_ == "ROOT" and marked:
        return False
    if tok.dep_ in ("ccomp", "advcl") and not marked:
        return False
    if tok.dep_ == "relcl" and not any(c.tag_.startswith("W") for c in tok.children):
        return False
    return any(c.dep_ in ("nsubj", "csubj") and c.i < tok.i for c in tok.children)


def recovered_finite_roles(doc):
    """Recover clause roles when the parser attaches a clause to the wrong head."""
    recovered = {}

    def has_subject(tok):
        return any(c.dep_ in ("nsubj", "nsubjpass", "nsubj:pass", "csubj") for c in tok.children)

    coordination = {}
    closing = {"“": "”", "«": "»", "‘": "’", '"': '"'}
    for sent in doc.sents:
        # Require two matching finite verbs, a shared subject and an overt coordinator.
        for second in sent:
            if second.tag_ != "VBZ" or second.dep_ not in ("ROOT", "conj") or second.i < sent.start + 2:
                continue
            first = doc[second.i - 2]
            if doc[first.i + 1].text != "," or first.tag_ != "VBZ" or not has_subject(first) or has_subject(second):
                continue
            if not ((first.dep_ == "parataxis" and first.head == second and second.dep_ == "ROOT")
                    or (second.head == first and first.dep_ == "ROOT")):
                continue
            k = second.i + 1
            if k < sent.end and doc[k].text == ",":
                k += 1
            if k + 1 >= sent.end or doc[k].dep_ != "cc" or doc[k].head != second:
                continue
            final = doc[k + 1]
            if final.dep_ != "conj" or final.head != second or final.tag_ not in ("VBZ", "NNS"):
                continue
            if final.tag_ == "NNS" and any(not t.is_punct for t in final.children):
                continue
            recovered[first.i] = recovered[final.i] = "main"
        for opening in sent:
            close = closing.get(opening.text)
            if not close or opening.i == sent.start or doc[opening.i - 1].lower_ != "that":
                continue
            end = next((t.i for t in doc[opening.i + 1:sent.end] if t.text == close), sent.end)
            prior = doc[sent.start:opening.i]
            outer = next((t for t in prior if t.dep_ == "ccomp" and opening.i < t.head.i < end
                          and finite_head(t) and has_subject(t) and not any(c.dep_ == "mark" for c in t.children)), None)
            if outer is not None:
                recovered[outer.i] = "main"
            elif not any(t.dep_ == "ROOT" and finite_head(t) for t in prior):
                continue
            for inner in doc[opening.i + 1:end]:
                if finite_head(inner):
                    recovered[inner.i] = "subordinate"

        # Resolve the list/clause boundary once for both noun phrases.
        for verb in sent:
            if verb.i in recovered or any(c.dep_ in ("mark", "agent") for c in verb.children):
                continue
            reduced = verb.dep_ == "acl" and verb.tag_ == "VBN"
            if not reduced and verb.dep_ != "ccomp":
                continue
            first = verb.head.head if reduced else verb.head
            if first.dep_ != "ROOT" or not finite_head(first):
                continue
            first_object = next((c for c in first.children if c.dep_ == "dobj"), None)
            parsed_subject = next((c for c in verb.children if c.dep_ == "nsubj"), None)
            obj = first_object if first_object is not None else parsed_subject
            if obj is None or not first.i < obj.i < verb.i or (reduced and verb.head != obj):
                continue
            gap = doc[obj.i + 1:verb.i]
            cc = next((t for t in reversed(list(gap)) if t.dep_ == "cc"), None)
            if cc is None or not any(t.dep_ == "cc" and t.i < cc.i for t in gap):
                continue
            subject = parsed_subject if first_object is not None else None
            if subject is None:
                subject = next((t for t in gap if t.i > cc.i and t.dep_ == "conj" and t.pos_ in _COORD_POS), None)
            if subject is None or subject.left_edge.i != cc.i + 1 or subject.right_edge.i >= verb.i:
                continue
            # Repeated conjunctions alone do not establish a clause break.
            if (reduced and doc[cc.i - 1].text != ","
                    and not (any(t.i < cc.i and t.text == "," for t in gap) and doc[cc.i + 1].dep_ == "det")):
                continue
            if subject != parsed_subject:
                root = subject
                while root.dep_ == "conj":
                    root = root.head
                if root != obj:
                    continue
            if not finite_head(verb, subject):
                continue
            if any(t.head != verb or t.dep_ not in ("aux", "auxpass", "neg", "advmod")
                   for t in doc[subject.right_edge.i+1:verb.i]):
                continue
            coordination[verb.i] = (first, obj, subject)
            recovered[verb.i] = "main"

    for tok in doc:
        if tok.dep_ != "relcl" or not finite_head(tok) or tok.head.dep_ != "ROOT":
            continue
        if any(c.dep_ in ("nsubjpass", "nsubj:pass") for c in tok.children) and not any(c.dep_ == "mark" or c.tag_.startswith("W") for c in tok.children):
            recovered[tok.i] = "main"

    for head in doc:
        if head.tag_ != "VBG" or head.dep_ not in ("ROOT", "ccomp"):
            continue
        parts = list(head.subtree)
        if any("Fin" in t.morph.get("VerbForm") or t.tag_ == "MD" for t in parts):
            continue
        if any(c.dep_ in ("aux", "auxpass") for c in head.children):
            continue
        candidates = [t for t in parts if t.i > head.i and t.tag_ == "VBN"
                      and any(c.dep_ == "npadvmod" and head.i < c.i < t.i for c in t.children)
                      and not any(c.dep_ in ("aux", "auxpass") for c in t.children)]
        if len(candidates) == 1:
            recovered[candidates[0].i] = "main" if head.dep_ == "ROOT" else "subordinate"

    return recovered, coordination


def spanish_input(text):
    """NFC for parsing, with an explicit map back to the untouched source."""
    normalized, boundaries = [], [0]
    i = 0
    while i < len(text):
        end = i + 1
        while end < len(text) and unicodedata.combining(text[end]):
            end += 1
        piece = unicodedata.normalize("NFC", text[i:end]).replace("\u00a0", " ").replace("\u202f", " ")
        normalized.append(piece)
        boundaries.extend([i] * (len(piece) - 1) + [end])
        i = end
    return "".join(normalized), boundaries


def analyze_spanish(nlp, texts):
    prepared = [spanish_input(text) for text in texts]
    results = []
    for text, (normalized, mapping), doc in zip(texts, prepared, nlp.pipe((p[0] for p in prepared), batch_size=16)):
        offsets = [0]
        for char in text:
            offsets.append(offsets[-1] + (2 if ord(char) > 0xFFFF else 1))

        def span(start, end, **extra):
            a, b = mapping[start], mapping[end]
            return dict(start=offsets[a], end=offsets[b], text=text[a:b], **extra)

        verbs, chains, main_entries = [], [], []
        for token in doc:
            participle = token.pos_ == "ADJ" and token.dep_ == "amod" and "Part" in token.morph.get("VerbForm") and any(
                child.pos_ in ("NOUN", "PROPN", "PRON") and child.dep_.split(":")[0] in ("obl", "nmod", "obj") and any(c.dep_ == "case" and c.lower_ == "por" for c in child.children)
                for child in token.children)
            if token.pos_ not in ("VERB", "AUX") and not participle:
                continue
            if token.dep_.split(":")[0] in ("aux", "cop") and token.head.pos_ in ("VERB", "AUX"):
                continue
            chain = sorted([token] + [c for c in token.children if c.dep_.split(":")[0] == "aux" or c.dep_ == "cop" or "Neg" in c.morph.get("Polarity")], key=lambda t: t.i)
            finite = any("Fin" in t.morph.get("VerbForm") for t in chain)
            ancestor = token
            while not finite and ancestor.dep_ == "conj":
                ancestor = ancestor.head
                finite = any("Fin" in t.morph.get("VerbForm") for t in [ancestor, *ancestor.children] if t == ancestor or t.dep_.split(":")[0] in ("aux", "cop"))
            clause_head = token.head if token.dep_.split(":")[0] in ("cop", "aux") else token
            head = clause_head
            while head.dep_ == "conj":
                head = head.head
            role = ("main" if head.dep_ == "ROOT" else "subordinate") if finite else "nonfinite"
            explanation = " ".join(t.text for t in chain)
            chains.append((chain[0].idx, chain[-1].idx + len(chain[-1])))
            if role == "main":
                main_entries.append((clause_head, token, chain))
            for part in chain:
                verbs.append(span(part.idx, part.idx + len(part), role=role, chain=explanation))
        cuts = reading_cuts(doc, chains, "es")
        groups, start = [], 0
        for end in cuts[1:]:
            if normalized[start:end].strip():
                groups.append(span(start, end))
                start = end
        if groups and start < len(normalized):
            groups[-1]["end"] = offsets[-1]
            groups[-1]["text"] += text[mapping[start]:]
        core = extract_core(doc, main_entries, span, "es")
        signals = extract_signals(doc, span, "es")
        results.append(dict(
            groups=groups,
            predicates=sorted(verbs, key=lambda p: p["start"]),
            sentences=[span(s.start_char, s.end_char) for s in doc.sents],
            core=core,
            signals=signals,
        ))
    return dict(version=VERSIONS["es"], language="es", blocks=results)


def analyze(nlp, texts, language="en"):
    if language not in MODELS:
        raise ValueError("Unsupported language; choose en or es")
    if nlp.lang != language:
        raise ValueError("Model language does not match requested language")
    if language == "es":
        return analyze_spanish(nlp, texts)
    if "reading_era_sentences" not in nlp.pipe_names:
        nlp.add_pipe("reading_era_sentences", before="parser")
    results = []
    normalized = (t.replace("\u00a0", " ").replace("\u202f", " ") for t in texts)
    for text, doc in zip(texts, nlp.pipe(normalized, batch_size=16)):
        offsets = [0]
        for char in text:
            offsets.append(offsets[-1] + (2 if ord(char) > 0xFFFF else 1))

        def span(start, end, **extra):
            return dict(start=offsets[start], end=offsets[end], text=text[start:end], **extra)

        verbs = []
        chains = []
        main_entries = []
        recovered, coordination = recovered_finite_roles(doc)
        for token in doc:
            if (token.i not in recovered and token.pos_ not in ("VERB", "AUX")) or token.dep_ in ("aux", "auxpass"):
                continue
            chain = sorted([token] + [c for c in token.children if c.dep_ in ("aux", "auxpass", "prt", "neg")], key=lambda t: t.i)
            head = token
            split = coordination.get(token.i)
            finite = finite_head(token, split[2] if split else None)
            while head.dep_ == "conj":
                head = head.head
                split = coordination.get(head.i)
                finite = finite or finite_head(head, split[2] if split else None)
            if any(t.tag_ == "TO" for t in chain):
                finite = False
            role = ("main" if head.dep_ == "ROOT" else "subordinate") if finite else "nonfinite"
            if finite and head.dep_ == "ccomp" and head.left_edge.i == head.sent.start:
                children = list(head.children)
                if any(c.dep_ in ("nsubj", "nsubjpass", "csubj") for c in children) and not any(c.dep_ == "mark" for c in children):
                    if head.i < head.head.i and any(t.text in (";", ":") for t in doc[head.i:head.head.i]):
                        role = "main"
            role = recovered.get(token.i, recovered.get(head.i, role) if finite else role)
            explanation = " ".join(t.text for t in chain)
            chains.append((chain[0].idx, chain[-1].idx + len(chain[-1])))
            if role == "main":
                clause_head = token.head if token.dep_ == "relcl" and token.head.i >= 0 and token.head.dep_ == "ROOT" else token
                main_entries.append((clause_head, token, chain))
            for part in chain:
                verbs.append(span(part.idx, part.idx + len(part), role=role, chain=explanation))

        sentences = [span(s.start_char, s.end_char) for s in doc.sents]
        boundaries = reading_cuts(doc, chains, coordination=coordination)
        chunks = []
        start = 0
        for end in boundaries[1:]:
            if text[start:end].strip():
                chunks.append(span(start, end))
                start = end
        if chunks and start < len(text):
            chunks[-1] = span(next(i for i, v in enumerate(offsets) if v == chunks[-1]["start"]), len(text))
        core = extract_core(doc, main_entries, span, "en", coordination)
        signals = extract_signals(doc, span, "en")
        results.append(dict(
            groups=chunks,
            predicates=sorted(verbs, key=lambda s: s["start"]),
            sentences=sentences,
            core=core,
            signals=signals,
        ))
    return dict(version=VERSION, language="en", blocks=results)


if __name__ == "__main__":
    try:
        import spacy
        sys.stdin.reconfigure(encoding="utf-8")
        sys.stdout.reconfigure(encoding="utf-8")
        request = json.load(sys.stdin)
        texts = request["texts"]
        if not isinstance(texts, list) or any(not isinstance(t, str) for t in texts) or sum(map(len, texts)) > 2_000_000:
            raise ValueError("Invalid or oversized text batch")
        language = request.get("language", "en")
        if not isinstance(language, str) or language not in MODELS:
            raise ValueError("Unsupported language; choose en or es")
        try:
            nlp = spacy.load(MODELS[language], disable=["ner"])
        except OSError as error:
            raise RuntimeError(f"缺少{'西语' if language == 'es' else '英语'}模型 {MODELS[language]}；请安装模型后重试，阅读与手札仍可使用。") from error
        print(json.dumps(analyze(nlp, texts, language), ensure_ascii=False))
    except Exception as error:
        print(type(error).__name__ + ": " + str(error), file=sys.stderr)
        sys.exit(1)
