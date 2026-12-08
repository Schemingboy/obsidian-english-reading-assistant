"""Independent Spanish reading contracts; no downloads or model installation.

Run with ../.runtime/Scripts/python.exe check-spanish.py --model MODEL_PATH.
Fixtures are original sentences annotated from grammar, not parser output.
The optional --output file contains every result and every failed assertion.
"""
import argparse
import json
import sys
from pathlib import Path

import spacy

from analyzer import analyze


VERSION = "spacy-es-sm-3.8.0-r3"
ROLES = {"main", "subordinate", "nonfinite"}
CORE_ROLES = {"subject", "predicate", "complement"}
SIGNAL_KINDS = {"contrast", "cause", "condition", "time", "relative", "addition"}
KNOWN_MODEL = {"lang": "es", "name": "core_news_sm", "version": "3.8.0"}
# These are explicit false negatives, not alternate grammatical annotations.
KNOWN_MODEL_ERRORS = {
    "inverted_exclamation": ("cantas", "main"),
    "adverbial_infinitive": ("llam\u00e9", "main"),
    "short_noun_list": ("Cultivan", "main"),
    "two_questions": ("Vienes", "main"),
}


def case(name, text, expected, phrases=(), sentences=1, boundary=None):
    return dict(name=name, text=text, expected=expected, phrases=phrases,
                sentences=sentences, boundary=boundary)


# Expectations identify the visible verb occurrence and its grammatical role.
# Exact occurrence spans also catch false positives and accented word fragments.
CASES = [
    case("indicative", "Luc\u00eda prepara la cena.",
         [("prepara", "main")]),
    case("complement_clause", "Sabemos que Marta trabaja aqu\u00ed.",
         [("Sabemos", "main"), ("trabaja", "subordinate")]),
    case("relative_clause", "El libro que Ana compr\u00f3 lleg\u00f3 ayer.",
         [("compr\u00f3", "subordinate"), ("lleg\u00f3", "main")],
         phrases=("El libro que Ana compr\u00f3",)),
    case("temporal_subjunctive", "Cuando termine la clase, saldremos.",
         [("termine", "subordinate"), ("saldremos", "main")],
         phrases=("Cuando termine la clase,",), boundary="saldremos"),
    case("ser_noun", "Julia es m\u00e9dica.", [("es", "main")]),
    case("ser_adjective", "El ejercicio es sencillo.", [("es", "main")]),
    case("estar_adjective", "La ventana est\u00e1 limpia.", [("est\u00e1", "main")]),
    case("embedded_copula", "Creo que Julia est\u00e1 tranquila.",
         [("Creo", "main"), ("est\u00e1", "subordinate")]),
    case("perfect", "He terminado el informe.",
         [("He", "main"), ("terminado", "main")], phrases=("He terminado",)),
    case("perfect_progressive", "Hab\u00edamos estado trabajando toda la ma\u00f1ana.",
         [("Hab\u00edamos", "main"), ("estado", "main"), ("trabajando", "main")],
         phrases=("Hab\u00edamos estado trabajando",)),
    case("passive", "La carta fue enviada por Luis.",
         [("fue", "main"), ("enviada", "main")], phrases=("fue enviada",)),
    case("shared_auxiliary", "Ana ha le\u00eddo y escrito mucho.",
         [("ha", "main"), ("le\u00eddo", "main"), ("escrito", "main")],
         phrases=("ha le\u00eddo y escrito",)),
    case("subjunctive_complement", "Espero que vengas ma\u00f1ana.",
         [("Espero", "main"), ("vengas", "subordinate")]),
    case("conditional_subjunctive", "Si tuviera tiempo, viajar\u00eda.",
         [("tuviera", "subordinate"), ("viajar\u00eda", "main")],
         phrases=("Si tuviera tiempo,",), boundary="viajar\u00eda"),
    case("inverted_question", "\u00bfD\u00f3nde vive tu hermana?", [("vive", "main")],
         phrases=("\u00bfD\u00f3nde",)),
    case("inverted_exclamation", "\u00a1Qu\u00e9 bien cantas!", [("cantas", "main")],
         phrases=("\u00a1Qu\u00e9",)),
    case("omitted_subject_coordination", "Comemos temprano y salimos juntos.",
         [("Comemos", "main"), ("salimos", "main")]),
    case("subject_infinitive", "Leer novelas mejora la memoria.",
         [("Leer", "nonfinite"), ("mejora", "main")]),
    case("adverbial_infinitive", "Al llegar, llam\u00e9 a casa.",
         [("llegar", "nonfinite"), ("llam\u00e9", "main")],
         phrases=("Al llegar,",), boundary="llam\u00e9"),
    case("participial_modifier", "El cuadro pintado por Elena gan\u00f3 un premio.",
         [("pintado", "nonfinite"), ("gan\u00f3", "main")]),
    case("detached_gerund", "Trabajando despacio, resolvi\u00f3 el problema.",
         [("Trabajando", "nonfinite"), ("resolvi\u00f3", "main")],
         phrases=("Trabajando despacio,",), boundary="resolvi\u00f3"),
    case("emoji_offsets", "\U0001f600 \u00c9l explic\u00f3 que Mar\u00eda volvi\u00f3 a casa.",
         [("explic\u00f3", "main"), ("volvi\u00f3", "subordinate")]),
    case("accented_sentences", "Mar\u00eda prepar\u00f3 caf\u00e9. Despu\u00e9s volvi\u00f3.",
         [("prepar\u00f3", "main"), ("volvi\u00f3", "main")], sentences=2),
    case("decomposed_accents", "\U0001f600 Mari\u0301a preparo\u0301 cafe\u0301. Despue\u0301s volvio\u0301.",
         [("preparo\u0301", "main"), ("volvio\u0301", "main")], sentences=2),
    case("typography_spaces", "Ana\u00a0ha le\u00eddo y\u202fescrito mucho.",
         [("ha", "main"), ("le\u00eddo", "main"), ("escrito", "main")],
         phrases=("ha le\u00eddo y\u202fescrito",)),
    case("short_noun_list", "Cultivan trigo, cebada y arroz.",
         [("Cultivan", "main")], phrases=("trigo, cebada y arroz",)),
    case("long_clause_groups", "Aunque los vecinos cultivaban verduras en el huerto del colegio, depend\u00edan del mercado durante los meses de invierno.",
         [("cultivaban", "subordinate"), ("depend\u00edan", "main")],
         boundary="depend\u00edan"),
    case("two_questions", "\u00bfVienes hoy? \u00bfTrabajas ma\u00f1ana?",
         [("Vienes", "main"), ("Trabajas", "main")], sentences=2),
]

# Separate from the original 28-fixture comparison: lexical adjectives may
# carry VerbForm=Part without describing a verbal predicate in this sentence.
CONTRAST_CASES = [
    case("lexical_participle_adjective", "La leche condensada es dulce.", [("es", "main")]),
    case("state_adjective_part_tag", "La sopa salada est\u00e1 caliente.", [("est\u00e1", "main")]),
]


def utf16_length(text):
    return len(text.encode("utf-16-le")) // 2


def expected_predicates(sample):
    result = []
    for surface, role in sample["expected"]:
        start = sample["text"].find(surface)
        if start < 0 or sample["text"].find(surface, start + 1) >= 0:
            raise ValueError("Fixture must identify one unambiguous occurrence: " + surface)
        result.append((utf16_length(sample["text"][:start]),
                       utf16_length(sample["text"][:start + len(surface)]), surface, role))
    return sorted(result)


def check_block(sample, block):
    text = sample["text"]
    failures = []

    def require(condition, message):
        if not condition:
            failures.append(message)

    if not isinstance(block, dict):
        return ["Block must be an object"]
    encoded = text.encode("utf-16-le")
    for kind in ("groups", "predicates", "sentences", "core", "signals"):
        spans = block.get(kind)
        if not isinstance(spans, list):
            failures.append(kind + " must be a list")
            continue
        previous = 0
        for span in spans:
            if not isinstance(span, dict):
                failures.append(kind + " contains a non-object span")
                continue
            a, b = span.get("start"), span.get("end")
            if type(a) is not int or type(b) is not int or not 0 <= a < b <= len(encoded) // 2:
                failures.append(kind + " contains an invalid UTF-16 range: " + repr(span))
                continue
            require(a >= previous, kind + " spans overlap or are unsorted")
            try:
                sliced = encoded[a * 2:b * 2].decode("utf-16-le")
            except UnicodeDecodeError:
                sliced = None
            require(sliced == span.get("text"), kind + " span does not slice the original text")
            if kind == "predicates":
                require(span.get("role") in ROLES, "Unknown predicate role")
            elif kind == "core":
                require(span.get("role") in CORE_ROLES, "Unknown core role")
            elif kind == "signals":
                require(span.get("kind") in SIGNAL_KINDS, "Unknown signal kind")
            previous = b

    predicates = block.get("predicates", [])
    if isinstance(predicates, list) and all(isinstance(p, dict) for p in predicates):
        actual = [(p.get("start"), p.get("end"), p.get("text"), p.get("role")) for p in predicates]
        require(actual == expected_predicates(sample),
                "Grammar mismatch: expected " + repr(expected_predicates(sample)) + "; got " + repr(actual))

    groups = block.get("groups", [])
    if isinstance(groups, list) and all(isinstance(g, dict) for g in groups):
        require("".join(g.get("text", "") for g in groups) == text, "Groups must preserve all source text")
        cursor = 0
        for group in groups:
            require(group.get("start") == cursor, "Groups must cover UTF-16 positions without gaps")
            cursor = group.get("end")
            visible = group.get("text", "").strip()
            require(any(c.isalnum() for c in visible), "A reading group contains only punctuation/emoji")
            require(not visible.startswith((")", "]", "}", "?", "!", "\u00bb", "\u201d")),
                    "Closing punctuation must stay with the preceding words")
            require(visible not in ("y", "o", "pero", "que", "\u00bf", "\u00a1"),
                    "A connector/opening mark must not become its own reading group")
        require(cursor == utf16_length(text), "Groups must cover the final UTF-16 position")
        for phrase in sample["phrases"]:
            require(any(phrase in g.get("text", "") for g in groups),
                    "Short semantic unit was split: " + phrase)
        boundary = sample["boundary"]
        if boundary:
            require(any(g.get("text", "").lstrip().startswith(boundary) for g in groups),
                    "Expected a clause reading boundary before " + boundary)

    sentences = block.get("sentences", [])
    if isinstance(sentences, list):
        require(len(sentences) == sample["sentences"], "Incorrect sentence count")
    return failures


def known_model_error(sample, block, failures, metadata):
    """Allow only one documented missing occurrence, with every other check passing."""
    if metadata != KNOWN_MODEL or sample["name"] not in KNOWN_MODEL_ERRORS:
        return False
    if len(failures) != 1 or not failures[0].startswith("Grammar mismatch:"):
        return False
    surface, role = KNOWN_MODEL_ERRORS[sample["name"]]
    expected = expected_predicates(sample)
    missing = [p for p in expected if p[2:] == (surface, role)]
    if len(missing) != 1 or not isinstance(block, dict):
        return False
    actual = [(p.get("start"), p.get("end"), p.get("text"), p.get("role"))
              for p in block.get("predicates", [])]
    return actual == [p for p in expected if p != missing[0]]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", default="es_core_news_sm", help="An already available model name or directory")
    parser.add_argument("--output", type=Path, help="Optional JSON evidence path")
    parser.add_argument("--allow-known-model-errors", action="store_true",
                        help="Accept only the four explicit false negatives of es_core_news_sm 3.8.0; preserve failures in JSON")
    args = parser.parse_args()
    samples = CASES + CONTRAST_CASES
    report = {"suite": "independent-spanish-contracts", "model": args.model,
              "expected_version": VERSION, "samples": len(samples),
              "original_comparison_samples": len(CASES), "additional_contrasts": len(CONTRAST_CASES),
              "allow_known_model_errors": args.allow_known_model_errors, "results": []}
    try:
        nlp = spacy.load(args.model, disable=["ner"])
        metadata = {k: nlp.meta.get(k) for k in KNOWN_MODEL}
        report["model_metadata"] = metadata
        result = analyze(nlp, [s["text"] for s in samples], language="es")
        contract_failures = []
        if result.get("version") != VERSION:
            contract_failures.append("Unexpected analyzer version: " + repr(result.get("version")))
        if result.get("language") != "es":
            contract_failures.append("Analyzer must report language='es'")
        blocks = result.get("blocks", [])
        if len(blocks) != len(samples):
            contract_failures.append("Analyzer changed the number of input blocks")
        report["contract_failures"] = contract_failures
        for i, sample in enumerate(samples):
            block = blocks[i] if i < len(blocks) else None
            failures = check_block(sample, block)
            report["results"].append({"name": sample["name"], "text": sample["text"],
                                      "expected": expected_predicates(sample),
                                      "block": block, "failures": failures,
                                      "known_model_error": known_model_error(sample, block, failures, metadata)})
        report["passed"] = sum(not r["failures"] for r in report["results"])
        report["failed"] = len(samples) - report["passed"]
        report["known_model_errors"] = sum(r["known_model_error"] for r in report["results"])
        report["unexpected_failures"] = report["failed"] - report["known_model_errors"]
        by_name = {r["name"]: r["block"] for r in report["results"] if isinstance(r["block"], dict)}
        spine_expectations = {
            "relative_clause": ([("subject", "El libro"), ("predicate", "lleg\u00f3")], [("relative", "que")]),
            "ser_noun": ([("subject", "Julia"), ("predicate", "es"), ("complement", "m\u00e9dica")], []),
            "conditional_subjunctive": ([("predicate", "viajar\u00eda")], [("condition", "Si")]),
            "long_clause_groups": ([("predicate", "depend\u00edan"), ("complement", "del mercado")], [("contrast", "Aunque")]),
            "decomposed_accents": (
                [("subject", "Mari\u0301a"), ("predicate", "preparo\u0301"), ("complement", "cafe\u0301"), ("predicate", "volvio\u0301")],
                [],
            ),
        }
        es_s5 = analyze(nlp, [
            "El surgimiento de una pr\u00f3spera clase media urbana y una enorme clase obrera industrial (o proletariado) transform\u00f3 profundamente las relaciones sociales tradicionales.",
            "Ni los soldados ni los ciudadanos ten\u00edan los recursos necesarios para resistir el invierno.",
        ], language="es")["blocks"]
        assert [(c["role"], c["text"]) for c in es_s5[0]["core"]] == [
            ("subject", "El surgimiento"),
            ("predicate", "transform\u00f3"),
            ("complement", "las relaciones sociales tradicionales"),
        ], es_s5[0]["core"]
        assert [(c["role"], c["text"]) for c in es_s5[1]["core"]] == [
            ("subject", "Ni los soldados ni los ciudadanos"),
            ("predicate", "ten\u00edan"),
            ("complement", "los recursos necesarios"),
        ], es_s5[1]["core"]
        for name, (exp_core, exp_signals) in spine_expectations.items():
            blk = by_name.get(name) or {}
            got_core = [(c["role"], c["text"]) for c in blk.get("core", [])]
            got_signals = [(g["kind"], g["text"]) for g in blk.get("signals", [])]
            if got_core != exp_core:
                contract_failures.append(f"Spanish spine mismatch on {name}: expected {exp_core}, got {got_core}")
            if got_signals != exp_signals:
                contract_failures.append(f"Spanish signal mismatch on {name}: expected {exp_signals}, got {got_signals}")
        report["status"] = "failed"
        if not contract_failures:
            if not report["failed"]:
                report["status"] = "passed"
            elif args.allow_known_model_errors and not report["unexpected_failures"]:
                report["status"] = "passed-with-known-model-errors"
    except Exception as error:
        report.update(status="error", error=type(error).__name__ + ": " + str(error))
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    summary = {k: v for k, v in report.items() if k != "results"}
    summary["failed_cases"] = [{"name": r["name"], "failures": r["failures"],
                                "known_model_error": r["known_model_error"]}
                               for r in report["results"] if r["failures"]]
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0 if report["status"] in ("passed", "passed-with-known-model-errors") else 1


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
