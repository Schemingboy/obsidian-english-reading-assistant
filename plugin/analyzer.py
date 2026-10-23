"""Local dependency parsing. JSON in/out; offsets use JavaScript UTF-16 units."""
import json
import sys
import unicodedata
from spacy.language import Language

VERSION = "spacy-en-sm-3.8.0-r5"
VERSIONS = {"en": VERSION, "es": "spacy-es-sm-3.8.0-r1"}
MODELS = {"en": "en_core_web_sm", "es": "es_core_news_sm"}
COMPACT_WORDS = 8
MIN_MODIFIER_WORDS = 3
ERA_ABBREVIATIONS = {"B.C.", "A.D.", "B.C.E.", "C.E."}


@Language.component("reading_era_sentences")
def reading_era_sentences(doc):
    """Repair the common year + era + capitalized-sentence pattern before parsing."""
    for previous, token in zip(doc, doc[1:]):
        if token.text.upper() in ERA_ABBREVIATIONS:
            token.is_sent_start = False
        if previous.text.upper() in ERA_ABBREVIATIONS and previous.i > 0 and doc[previous.i - 1].like_num and token.text[:1].isupper():
            token.is_sent_start = True
    return doc


def reading_cuts(doc, chains, language="en"):
    """Structural boundaries first; optional modifiers never create tiny pieces."""
    text = doc.text
    cuts = {0, len(text)}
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
                # Protect the short list itself, not every modifier and subsequent
                # semicolon-separated item swallowed by its dependency subtree.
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
                # UD attaches case markers to the noun rather than to the verb.
                cases = [c for c in token.children if c.dep_ == "case"]
                if cases and not any(c.lower_ in ("de", "por") for c in cases):
                    modifiers.add(a)
            if token.dep_ in ("prep", "agent"):
                # of/to/for + noun complements usually form a single concept.
                # Passive agents stay with the action ("ruled by ...").
                if token.lower_ == "of" or token.dep_ == "agent" or token.head.pos_ in ("ADJ", "ADV"):
                    continue
                if token.lower_ in ("to", "for") and token.head.pos_ in ("NOUN", "PROPN"):
                    continue
                if token.head.tag_ in ("VBG", "VBN") and token.head.i + 1 == token.i:
                    protected.append((token.head.idx, token.idx + len(token)))
                modifiers.add(a)

        # Short parentheses form one aside. Long ones may contain groups, but
        # neither opening nor closing delimiters become their own group.
        stack = []
        for token in sentence:
            if token.text in ("(", "["):
                stack.append(token.idx)
            elif token.text in (")", "]") and stack:
                a = stack.pop()
                b = token.idx + len(token)
                if size(a, b) <= COMPACT_WORDS:
                    protected.append((a, b))

        # Numeric ranges are one quantity, including an attached era suffix.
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
        # Keep leading conjunctions with their clause, not as an isolated sliver.
        prior = text[max(c for c in cuts if c < pos):pos].strip().strip("[]()").lower()
        if prior in (("y", "e", "o", "u", "pero", "sino") if language == "es" else ("and", "but", "or")):
            continue
        while pos < len(text) and (text[pos].isspace() or text[pos] in ",;:.!?—)]}’”"):
            pos += 1
        normalized.add(pos)
    boundaries = sorted(normalized)
    # Parser sentence starts may isolate an opening quote. Attach punctuation
    # by direction; do not use word-count merging across real clause boundaries.
    for a, b in zip(boundaries, boundaries[1:]):
        if size(a, b) == 0:
            if text[a:b].strip() in ('“', '"', "‘", "(", "[", "¿", "¡") and b < len(text):
                normalized.discard(b)
            elif a:
                normalized.discard(a)
    return sorted(normalized)


def recovered_finite_roles(doc):
    """Repair an orphan gerund subject whose past-tense verb was tagged VBN.

    The small model can attach the final coordinated noun as npadvmod of the
    following participle. Only recover a unique candidate in a clause with no
    finite verb; ordinary noun modifiers and auxiliary chains stay untouched.
    """
    recovered = {}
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
    return recovered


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

        verbs, chains = [], []
        for token in doc:
            # Recover a verbal participial modifier only with an explicit
            # por-agent. ADJ+Part alone also includes ordinary adjectives and
            # occasional noun mistags, so it is deliberately insufficient.
            participle = token.pos_ == "ADJ" and token.dep_ == "amod" and "Part" in token.morph.get("VerbForm") and any(
                child.pos_ in ("NOUN", "PROPN", "PRON") and child.dep_.split(":")[0] in ("obl", "nmod", "obj") and any(c.dep_ == "case" and c.lower_ == "por" for c in child.children)
                for child in token.children)
            if token.pos_ not in ("VERB", "AUX") and not participle:
                continue
            # In Spanish UD, copulas belong to an ADJ/NOUN predicate.
            # Auxiliaries of a VERB are emitted with that lexical verb once.
            if token.dep_.split(":")[0] in ("aux", "cop") and token.head.pos_ in ("VERB", "AUX"):
                continue
            chain = sorted([token] + [c for c in token.children if c.dep_.split(":")[0] == "aux" or c.dep_ == "cop" or "Neg" in c.morph.get("Polarity")], key=lambda t: t.i)
            finite = any("Fin" in t.morph.get("VerbForm") for t in chain)
            ancestor = token
            while not finite and ancestor.dep_ == "conj":
                ancestor = ancestor.head
                finite = any("Fin" in t.morph.get("VerbForm") for t in [ancestor, *ancestor.children] if t == ancestor or t.dep_.split(":")[0] in ("aux", "cop"))
            head = token.head if token.dep_.split(":")[0] in ("cop", "aux") else token
            while head.dep_ == "conj":
                head = head.head
            role = ("main" if head.dep_ == "ROOT" else "subordinate") if finite else "nonfinite"
            explanation = " ".join(t.text for t in chain)
            chains.append((chain[0].idx, chain[-1].idx + len(chain[-1])))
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
        results.append(dict(groups=groups, predicates=sorted(verbs, key=lambda p: p["start"]), sentences=[span(s.start_char, s.end_char) for s in doc.sents]))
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
    # Web typography spaces confuse the tagger. One-character replacements
    # preserve offsets; all returned spans still slice the original text.
    normalized = (t.replace("\u00a0", " ").replace("\u202f", " ") for t in texts)
    for text, doc in zip(texts, nlp.pipe(normalized, batch_size=16)):
        offsets = [0]
        for char in text:
            offsets.append(offsets[-1] + (2 if ord(char) > 0xFFFF else 1))

        def span(start, end, **extra):
            return dict(start=offsets[start], end=offsets[end], text=text[start:end], **extra)

        verbs = []
        chains = []
        recovered = recovered_finite_roles(doc)
        for token in doc:
            if token.pos_ not in ("VERB", "AUX") or token.dep_ in ("aux", "auxpass"):
                continue
            chain = sorted([token] + [c for c in token.children if c.dep_ in ("aux", "auxpass", "prt", "neg")], key=lambda t: t.i)
            finite = any("Fin" in t.morph.get("VerbForm") or t.tag_ == "MD" for t in chain)
            # Shared auxiliaries in coordinated verb phrases: has read and written.
            ancestor = token
            while not finite and ancestor.dep_ == "conj":
                ancestor = ancestor.head
                finite = any("Fin" in t.morph.get("VerbForm") or t.tag_ == "MD" for t in [ancestor, *ancestor.children] if t == ancestor or t.dep_ in ("aux", "auxpass"))
            infinitive = any(t.tag_ == "TO" for t in chain)
            if infinitive:
                finite = False
            if token.dep_ == "ROOT" and token.tag_ == "VB" and not infinitive:
                finite = True  # Imperative: Read the book.
            head = token
            while head.dep_ == "conj":
                head = head.head
            role = ("main" if head.dep_ == "ROOT" else "subordinate") if finite else "nonfinite"
            # A leading independent clause may be attached across a semicolon
            # as ccomp of the following clause. Require its own subject and no
            # subordinating marker, and do not promote embedded complements.
            if finite and head.dep_ == "ccomp" and head.left_edge.i == head.sent.start:
                children = list(head.children)
                if any(c.dep_ in ("nsubj", "nsubjpass", "csubj") for c in children) and not any(c.dep_ == "mark" for c in children):
                    if head.i < head.head.i and any(t.text == ";" for t in doc[head.i:head.head.i]):
                        role = "main"
            role = recovered.get(token.i, role)
            explanation = " ".join(t.text for t in chain)
            chains.append((chain[0].idx, chain[-1].idx + len(chain[-1])))
            for part in chain:
                verbs.append(span(part.idx, part.idx + len(part), role=role, chain=explanation))

        sentences = [span(s.start_char, s.end_char) for s in doc.sents]
        boundaries = reading_cuts(doc, chains)
        chunks = []
        start = 0
        for end in boundaries[1:]:
            if text[start:end].strip():
                chunks.append(span(start, end))
                start = end
        if chunks and start < len(text):
            chunks[-1] = span(next(i for i, v in enumerate(offsets) if v == chunks[-1]["start"]), len(text))
        results.append(dict(groups=chunks, predicates=sorted(verbs, key=lambda s: s["start"]), sentences=sentences))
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
            raise RuntimeError(f"缺少{'西语' if language == 'es' else '英语'}模型 {MODELS[language]}；请由维护者确认安装模型后重试。阅读与手札仍可使用。") from error
        print(json.dumps(analyze(nlp, texts, language), ensure_ascii=False))
    except Exception as error:
        print(type(error).__name__ + ": " + str(error), file=sys.stderr)
        sys.exit(1)
