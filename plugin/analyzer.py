"""Local dependency parsing. JSON in/out; offsets use JavaScript UTF-16 units."""
import json
import sys
import unicodedata
from spacy.language import Language

VERSION = "spacy-en-sm-3.8.0-r6"
VERSIONS = {"en": VERSION, "es": "spacy-es-sm-3.8.0-r2"}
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


def _tight_phrase(head, language="en", allow_of=True, max_words=7, exclude_deps=()):
    """Collect the compact core of a noun/adjective phrase, excluding nested clauses and long modifiers."""
    collected = set()
    tight_deps = (
        {"det", "amod", "nummod", "flat", "fixed", "compound", "case", "neg"}
        if language == "es"
        else {"det", "poss", "compound", "amod", "nummod", "quantmod", "case", "neg", "predet", "flat", "fixed", "advmod"}
    )

    def walk(token, depth=0):
        if token.i in collected or len(collected) >= max_words:
            return
        if token.dep_ in exclude_deps or token.pos_ in ("SYM", "PUNCT", "SPACE"):
            return
        if any(ch.isalnum() for ch in token.text):
            collected.add(token.i)
        for child in token.children:
            dep = child.dep_.split(":")[0]
            if child.dep_ in exclude_deps or dep in ("relcl", "acl", "advcl", "ccomp", "appos", "parataxis", "punct"):
                continue
            if child.dep_ in tight_deps:
                if child.dep_ == "advmod" and child.lower_ in ("when", "where", "why", "how", "however", "therefore", "thus", "then", "still", "already", "often", "never", "always"):
                    continue
                if child.dep_ == "amod" and any(gc.dep_.split(":")[0] in ("obl", "prep", "advcl", "relcl", "acl") for gc in child.children):
                    continue
                walk(child, depth + 1)
            elif allow_of and depth == 0 and language == "en" and child.dep_ == "prep" and child.lower_ == "of":
                pobjs = [gc for gc in child.children if gc.dep_ == "pobj"]
                if len(pobjs) == 1:
                    sub = _tight_phrase(pobjs[0], language="en", allow_of=False, max_words=3)
                    if sub and len(collected) + len(sub) + 1 <= max_words:
                        collected.add(child.i)
                        collected.update(sub)
            elif allow_of and depth == 0 and language == "es" and dep == "nmod":
                cases = [gc for gc in child.children if gc.dep_ == "case"]
                if any(gc.lower_ in ("de", "del") for gc in cases):
                    sub = _tight_phrase(child, language="es", allow_of=False, max_words=4)
                    if sub and len(collected) + len(sub) <= max_words:
                        collected.update(sub)
            elif depth == 0 and child.dep_ == "conj" and child.pos_ in ("NOUN", "PROPN", "PRON", "ADJ"):
                if any(gc.text in (";", ":") or gc.dep_.split(":")[0] in ("relcl", "acl", "advcl") for gc in child.subtree):
                    continue
                sub = _tight_phrase(child, language=language, allow_of=False, max_words=3)
                ccs = [gc.i for gc in token.children if gc.dep_ == "cc" and token.i < gc.i < child.i] + [gc.i for gc in child.children if gc.dep_ == "cc" and token.i < gc.i < child.i]
                if sub and len(collected) + len(sub) + len(ccs) <= COMPACT_WORDS:
                    collected.update(ccs)
                    collected.update(sub)

    walk(head)
    return collected


def extract_core(doc, main_entries, span_fn, language="en"):
    """Extract main-clause Spine spans: subject, predicate, and core complement."""
    role_by_index = {}

    def assign(indices, role):
        for idx in indices:
            # Predicate takes priority over subject/complement; never overwrite predicate.
            if role == "predicate" or idx not in role_by_index:
                role_by_index[idx] = role

    for clause_head, verb_token, chain in main_entries:
        assign([t.i for t in chain], "predicate")
        if language == "es":
            is_copular = clause_head != verb_token
            subj_owner = clause_head
            for child in subj_owner.children:
                if child.dep_ in ("nsubj", "nsubj:pass", "csubj"):
                    assign(_tight_phrase(child, language="es"), "subject")
            if is_copular:
                comp = _tight_phrase(
                    clause_head,
                    language="es",
                    exclude_deps=("nsubj", "nsubj:pass", "csubj", "cop", "aux", "advcl", "obl", "cc", "conj", "punct"),
                )
                assign([idx for idx in comp if idx not in role_by_index], "complement")
            else:
                has_comp = False
                for child in verb_token.children:
                    if child.dep_ in ("obj", "iobj"):
                        assign(_tight_phrase(child, language="es"), "complement")
                        has_comp = True
                if not has_comp:
                    for child in verb_token.children:
                        if child.dep_ == "xcomp":
                            sub = {child.i}
                            for gc in child.children:
                                if gc.dep_ in ("mark", "case") and gc.i < child.i:
                                    sub.add(gc.i)
                                elif gc.dep_ in ("obj", "iobj"):
                                    sub.update(_tight_phrase(gc, language="es", max_words=4))
                            if len(sub) <= 5:
                                assign(sub, "complement")
                            break
        else:
            for child in verb_token.children:
                if child.dep_ in ("nsubj", "nsubjpass", "csubj", "expl"):
                    assign(_tight_phrase(child, language="en"), "subject")
            has_comp = False
            for child in verb_token.children:
                if child.dep_ in ("dobj", "attr", "acomp", "oprd"):
                    assign(_tight_phrase(child, language="en"), "complement")
                    has_comp = True
            for child in verb_token.children:
                if child.dep_ == "xcomp" and (not has_comp or child.i > verb_token.i):
                    sub = {child.i}
                    for gc in child.children:
                        if gc.dep_ in ("aux", "mark", "prt", "neg") and gc.i <= child.i + 1:
                            sub.add(gc.i)
                        elif gc.dep_ in ("dobj", "attr", "acomp"):
                            sub.update(_tight_phrase(gc, language="en", max_words=4))
                    if len(sub) <= 6:
                        assign(sub, "complement")
                        has_comp = True
                    break
            if not has_comp:
                for child in verb_token.children:
                    if child.dep_ == "prep" and child.i <= verb_token.i + 2 and child.lower_ in (
                        "on", "upon", "to", "in", "into", "of", "for", "from", "with", "about", "at",
                    ):
                        pobjs = [gc for gc in child.children if gc.dep_ == "pobj"]
                        if len(pobjs) == 1:
                            sub = {child.i} | _tight_phrase(pobjs[0], language="en", allow_of=False, max_words=4)
                            assign(sub, "complement")
                            break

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


def recovered_finite_roles(doc):
    """Repair an orphan gerund subject whose past-tense verb was tagged VBN."""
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
        recovered = recovered_finite_roles(doc)
        for token in doc:
            if token.pos_ not in ("VERB", "AUX") or token.dep_ in ("aux", "auxpass"):
                continue
            chain = sorted([token] + [c for c in token.children if c.dep_ in ("aux", "auxpass", "prt", "neg")], key=lambda t: t.i)
            finite = any("Fin" in t.morph.get("VerbForm") or t.tag_ == "MD" for t in chain)
            ancestor = token
            while not finite and ancestor.dep_ == "conj":
                ancestor = ancestor.head
                finite = any("Fin" in t.morph.get("VerbForm") or t.tag_ == "MD" for t in [ancestor, *ancestor.children] if t == ancestor or t.dep_ in ("aux", "auxpass"))
            infinitive = any(t.tag_ == "TO" for t in chain)
            if infinitive:
                finite = False
            if token.dep_ == "ROOT" and token.tag_ == "VB" and not infinitive:
                finite = True
            head = token
            while head.dep_ == "conj":
                head = head.head
            role = ("main" if head.dep_ == "ROOT" else "subordinate") if finite else "nonfinite"
            if finite and head.dep_ == "ccomp" and head.left_edge.i == head.sent.start:
                children = list(head.children)
                if any(c.dep_ in ("nsubj", "nsubjpass", "csubj") for c in children) and not any(c.dep_ == "mark" for c in children):
                    if head.i < head.head.i and any(t.text == ";" for t in doc[head.i:head.head.i]):
                        role = "main"
            role = recovered.get(token.i, role)
            explanation = " ".join(t.text for t in chain)
            chains.append((chain[0].idx, chain[-1].idx + len(chain[-1])))
            if role == "main":
                main_entries.append((token, token, chain))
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
        core = extract_core(doc, main_entries, span, "en")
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
