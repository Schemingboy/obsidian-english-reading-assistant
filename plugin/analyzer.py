"""Local dependency parsing. JSON in/out; offsets use JavaScript UTF-16 units."""
import json
import sys
import unicodedata
from spacy.language import Language

VERSION = "spacy-en-sm-3.8.0-r7"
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

    if prep_tok is not None and pobj is not None and not any(gc.dep_.split(":")[0] in _OF_CLAUSE_DEPS for gc in pobj.children):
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


def _extract_coordinated_np(doc, head, language, p_depth, max_base=4, allow_of=True, max_of_pobj=3, max_total_of=7, max_total=9, max_items=3, exclude_deps=None):
    hd = p_depth[head.i]
    s0 = _extract_atomic_np(doc, head, language, p_depth, max_base, allow_of, max_of_pobj, max_total_of, exclude_deps)
    if not s0["indices"]:
        return {"indices": [], "start": -1, "end": -1, "admitted_all": False}

    chain = _collect_conj_chain(doc, head, p_depth, exclude_deps)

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


def extract_core(doc, main_entries, span_fn, language="en"):
    """Extract main-clause Spine spans: subject, predicate, and core complement."""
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
            for child in verb_token.children:
                if child.dep_ in ("nsubj", "nsubjpass", "csubj", "expl"):
                    assign(_extract_coordinated_np(doc, child, "en", p_depth)["indices"], "subject")
            has_comp = False
            for child in verb_token.children:
                if child.dep_ in ("dobj", "attr", "acomp", "oprd"):
                    assign(_extract_coordinated_np(doc, child, "en", p_depth)["indices"], "complement")
                    has_comp = True
            for child in verb_token.children:
                if child.dep_ == "xcomp" and (not has_comp or child.i > verb_token.i):
                    sub = {child.i}
                    for gc in child.children:
                        if gc.dep_ in ("aux", "auxpass", "mark", "prt", "neg") and gc.i <= child.i + 1:
                            sub.add(gc.i)
                        elif gc.dep_ in ("dobj", "attr", "acomp"):
                            obj_span = _extract_coordinated_np(doc, gc, "en", p_depth, max_base=4, max_total=5)
                            if obj_span["indices"] and _is_bridge(doc, child.i, obj_span["start"]):
                                sub.update(obj_span["indices"])
                    if _ortho_words(doc, sub) <= 6:
                        assign(sub, "complement")
                        has_comp = True
                    break
            if not has_comp:
                for child in verb_token.children:
                    if child.dep_ == "prep" and child.i <= verb_token.i + 2 and child.lower_ in _EN_COMP_PREPS:
                        pobjs = [gc for gc in child.children if gc.dep_ == "pobj"]
                        if len(pobjs) == 1:
                            psp = _extract_coordinated_np(doc, pobjs[0], "en", p_depth, max_base=3, allow_of=False, max_total=5, max_items=2)
                            if psp["indices"] and _is_bridge(doc, child.i, psp["start"]):
                                assign([child.i] + psp["indices"], "complement")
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
                    if head.i < head.head.i and any(t.text in (";", ":") for t in doc[head.i:head.head.i]):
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
