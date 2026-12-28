"""Run with ../.runtime/Scripts/python.exe check.py from this folder."""
import json
from pathlib import Path
import spacy
from analyzer import analyze

samples = [
    ('Moving south while braving high winds that reached 120 degrees, William Loftus led a small expedition.', {'Moving': 'nonfinite', 'braving': 'nonfinite', 'reached': 'subordinate', 'led': 'main'}),
    ('Loftus and his small group were soon overwhelmed by what they saw.', {'were': 'main', 'overwhelmed': 'main', 'saw': 'subordinate'}),
    ('She is reading.', {'is': 'main', 'reading': 'main'}),
    ('She wants to read.', {'wants': 'main', 'to': 'nonfinite', 'read': 'nonfinite'}),
    ('The book written by John was lost.', {'written': 'nonfinite', 'was': 'main', 'lost': 'main'}),
    ('She has been reading and writing all day.', {'has': 'main', 'been': 'main', 'reading': 'main', 'writing': 'main'}),
    ('Did he really leave?', {'Did': 'main', 'leave': 'main'}),
    ('They will not have finished when we arrive.', {'will': 'main', 'not': 'main', 'have': 'main', 'finished': 'main', 'arrive': 'subordinate'}),
    ('😀 She said that he was tired.', {'said': 'main', 'was': 'subordinate'}),
    ('Reading books helps us learn.', {'Reading': 'nonfinite', 'helps': 'main', 'learn': 'nonfinite'}),
    ('They found that mixing sand and water produced mud.', {'found': 'main', 'mixing': 'nonfinite', 'produced': 'subordinate'}),
    ('Mixing sand and water produced mud.', {'Mixing': 'nonfinite', 'produced': 'main'}),
    ('They\u00a0found that mixing sand\u202fand water produced mud.', {'found': 'main', 'mixing': 'nonfinite', 'produced': 'subordinate'}),
    ('Its use has led researchers to call the period a new age; thereafter, the tool was increasingly replaced by machines.', {'has': 'main', 'led': 'main', 'to': 'nonfinite', 'call': 'nonfinite', 'was': 'main', 'replaced': 'main'}),
    ('She said that he worked; later, he rested.', {'said': 'main', 'worked': 'subordinate', 'rested': 'main'}),
    ('They recommended mixing sand and heated water.', {'recommended': 'main', 'mixing': 'nonfinite'}),
    ('Mixing sand and heated water requires care.', {'Mixing': 'nonfinite', 'requires': 'main'}),
]
result = analyze(spacy.load('en_core_web_sm', disable=['ner']), [s[0] for s in samples])
for (text, expected), block in zip(samples, result['blocks']):
    actual = {p['text']: p['role'] for p in block['predicates']}
    for token, role in expected.items():
        assert actual.get(token) == role, (text, token, role, actual)
    if 'heated water' in text:
        assert actual.get('heated') not in ('main', 'subordinate'), actual
    utf16 = text.encode('utf-16-le')
    for kind in ['groups', 'predicates', 'core', 'signals']:
        previous = 0
        for span in block[kind]:
            assert span['start'] >= previous
            assert utf16[span['start'] * 2:span['end'] * 2].decode('utf-16-le') == span['text']
            previous = span['end']
    assert ''.join(g['text'] for g in block['groups']) == text
print(json.dumps({'grammar_samples': len(samples), 'offsets': 'UTF-16 checked including emoji', 'status': 'passed'}))

segmentation = [
    ('Farmers grew wheat, barley and peas.', ['Farmers grew wheat, barley and peas.']),
    ('The farmers, traders and rulers worked together.', ['The farmers, traders and rulers', 'worked together.']),
    ('People relied on farming, hunting and fishing.', ['People relied on farming, hunting and fishing.']),
    ('The village grew, and trade increased.', ['The village grew,', 'and trade increased.']),
    ('People built houses and stored grain.', ['People built houses and stored grain.']),
    ('A plan that looks simple may fail when the conditions change.', ['A plan that looks simple', 'may fail', 'when the conditions change.']),
    ('To understand how people learn, we need to consider what they already know.', ['To understand how people learn,', 'we need to consider what they already know.']),
    ('The key to understanding the argument is to identify what the author assumes.', ['The key to understanding the argument', 'is to identify what the author assumes.']),
    ('After reading the report, she decided to ask two questions.', ['After reading the report,', 'she decided to ask two questions.']),
    ('He has not been able to finish the work.', ['He has not been able to finish the work.']),
    ('She has read and written all day. He turned off the light.', ['She has read and written all day.', 'He turned off the light.']),
]
results = analyze(spacy.load('en_core_web_sm', disable=['ner']), [text for text, _ in segmentation])
for (text, expected), block in zip(segmentation, results['blocks']):
    assert [g['text'].strip() for g in block['groups']] == expected, (text, block['groups'])
    assert ''.join(g['text'] for g in block['groups']) == text
    for sentence in block['sentences']:
        assert text[sentence['start']:sentence['end']] == sentence['text']
print(json.dumps({'segmentation_regressions': len(segmentation), 'status': 'passed'}))

# Reader-level contracts, rather than freezing every optional cut position.
# All fixtures are invented; real reading samples stay in local validation data.
reading_samples = [
    ('The village expanded from 2500 to 1800 B.C. Farmers stored grain in stone houses.', ['2500 to 1800 B.C.'], 'Farmers'),
    ('The style of fifth-century B.C. Athens influenced later painters.', ['B.C. Athens'], None),
    ('Farmers grew wheat, barley, and peas in the valley; rice and beans in the hills; and corn near the coast.', ['wheat, barley, and peas', 'rice and beans'], ';'),
    ('Although the villagers cultivated several kinds of crops in the fertile valley, they depended on trade with distant towns during the winter.', ['Although the villagers'], 'in the fertile valley'),
    ('The growing of crops on a regular basis gave rise to permanent villages.', ['The growing of crops', 'on a regular basis', 'gave rise to'], 'on a regular basis'),
    ('A division of labor allowed people to use larger animals as beasts of burden.', ['division of labor', 'beasts of burden'], None),
    ('A settlement discovered beside the river (named after the explorer who found it) contained houses and workshops.', ['who found it)'], None),
    ('The guide said: “People worked together.” Then she closed the book.', ['“People'], None),
    ('The workers kept making tools [and] carrying supplies to the village.', ['[and] carrying'], None),
    ('The settlement existed as long as three to four million years ago.', ['as long as', 'three to four million'], None),
]
blocks = analyze(spacy.load('en_core_web_sm', disable=['ner']), [s[0] for s in reading_samples])['blocks']
for (text, phrases, boundary), block in zip(reading_samples, blocks):
    groups = block['groups']
    assert ''.join(g['text'] for g in groups) == text
    for phrase in phrases:
        assert any(phrase in g['text'] for g in groups), (phrase, groups)
    assert all(any(c.isalnum() for c in g['text']) for g in groups), groups
    assert not any(g['text'].lstrip().startswith((')', ']', '”', '’')) for g in groups), groups
    if boundary == ';':
        assert all(';' not in g['text'].rstrip().rstrip(';') for g in groups), groups
    elif boundary:
        assert any(g['text'].startswith(boundary) for g in groups), (boundary, groups)
    if 'B.C. Farmers' in text:
        assert len(block['sentences']) == 2, block['sentences']
        assert all(p['role'] == 'main' for p in block['predicates'] if p['text'] in ('expanded', 'stored'))
    if 'B.C. Athens' in text:
        assert len(block['sentences']) == 1, block['sentences']
print(json.dumps({'reading_contracts': len(reading_samples), 'status': 'passed'}))

spine_samples = [
    (
        'Moving south while braving high winds that reached 120 degrees, William Loftus led a small expedition.',
        [('subject', 'William Loftus'), ('predicate', 'led'), ('complement', 'a small expedition')],
        [('time', 'while'), ('relative', 'that')],
    ),
    (
        'A plan that looks simple may fail when the conditions change.',
        [('subject', 'A plan'), ('predicate', 'may fail')],
        [('relative', 'that'), ('time', 'when')],
    ),
    (
        'Although the villagers cultivated several kinds of crops in the fertile valley, they depended on trade with distant towns during the winter.',
        [('subject', 'they'), ('predicate', 'depended'), ('complement', 'on trade')],
        [('contrast', 'Although')],
    ),
    (
        'The bridge had been damaged by heavy rain, yet she decided to take the longer path.',
        [('subject', 'The bridge'), ('predicate', 'had been damaged'), ('subject', 'she'), ('predicate', 'decided'), ('complement', 'to take the longer path')],
        [('contrast', 'yet')],
    ),
    (
        'Farmers grew wheat, barley and peas.',
        [('subject', 'Farmers'), ('predicate', 'grew'), ('complement', 'wheat, barley and peas')],
        [],
    ),
    # Systemic S5 Spine contracts (zero mid-phrase holes, atomic of, polarity, gloss, passive xcomp/as)
    (
        'The growth of a wealthy coastal merchant class and a large urban artisan class (or guild workers) quickly reshaped local trade networks.',
        [('subject', 'The growth'), ('predicate', 'reshaped'), ('complement', 'local trade networks')],
        [],
    ),
    (
        'The council, or assembly of elders, was a small body of about three hundred citizens who met each spring.',
        [('subject', 'The council'), ('predicate', 'was'), ('complement', 'a small body')],
        [('relative', 'who')],
    ),
    (
        'The new governor was the calm, decisive, young Elena Navarro, who reformed the tax code.',
        [('subject', 'The new governor'), ('predicate', 'was'), ('complement', 'Elena Navarro')],
        [('relative', 'who')],
    ),
    (
        'Although the captain stayed near the coast, he had neither the ships nor the supplies to cross the strait.',
        [('subject', 'he'), ('predicate', 'had'), ('complement', 'neither the ships nor the supplies')],
        [('contrast', 'Although')],
    ),
    (
        'If the walls collapsed during the storm, they had to be rebuilt at the owner’s expense.',
        [('subject', 'they'), ('predicate', 'had'), ('complement', 'to be rebuilt')],
        [('condition', 'If')],
    ),
    (
        'Since his chief role was mediation, he was also viewed as the voice of the city.',
        [('subject', 'he'), ('predicate', 'was'), ('predicate', 'viewed'), ('complement', 'as the voice')],
        [('cause', 'Since')],
    ),
    (
        'The term Mycenaean is derived from Mycenae, a remarkable fortified site first excavated by the amateur German archaeologist Heinrich Schliemann.',
        [('subject', 'The term Mycenaean'), ('predicate', 'is derived'), ('complement', 'from Mycenae')],
        [],
    ),
    (
        'The free citizenry included peasants, soldiers, and artisans, and the lowest rung of the social ladder consisted of serfs and slaves.',
        [('subject', 'The free citizenry'), ('predicate', 'included'), ('complement', 'peasants, soldiers, and artisans'), ('subject', 'the lowest rung of the social ladder'), ('predicate', 'consisted'), ('complement', 'of serfs and slaves')],
        [],
    ),
    (
        'Underlying them all is the clear message, as one commentator has observed, that “men will still come and go like the generations of leaves in the forest; that [man] will still be weak, and the gods strong and incalculable; that the quality of a man matters more than his achievement; that violence and recklessness will still lead to disaster, and that this will fall on the innocent as well as on the guilty.',
        [('complement', 'Underlying them all'), ('predicate', 'is'), ('subject', 'the clear message')],
        [('relative', 'that'), ('relative', 'that'), ('addition', 'and'), ('addition', 'and')],
    ),
]
spine_nlp = spacy.load('en_core_web_sm', disable=['ner'])
noun = 'the lowest rung of the social ladder'
tail = 'of serfs and slaves'
list_lead = 'The free citizenry included peasants, soldiers, and artisans, and '
cases = []
for tense in ('consisted', 'consists', 'had consisted'):
    for lead in ('', 'The city grew. ', list_lead, 'The king ruled, and '):
        subject = noun if lead.endswith('and ') else noun.capitalize()
        cases.append((f'{lead}{subject} {tense} {tail}.', lead, subject, tense))
contexts = analyze(spine_nlp, [case[0] for case in cases])['blocks']
for (text, lead, subject, tense), block in zip(cases, contexts, strict=True):
    assert [(c['role'], c['text']) for c in block['core'] if c['start'] >= len(lead)] == [
        ('subject', subject), ('predicate', tense), ('complement', tail)], (text, block['core'])
    assert [(c['role'], c['chain']) for c in block['predicates'] if c['start'] >= len(lead)] == [
        ('main', tense)] * len(tense.split()), text
    if lead == list_lead:
        assert block['core'][2]['text'] == 'peasants, soldiers, and artisans'
        assert any(g['text'].strip() == f'{tense} {tail}.' for g in block['groups']), text
roles = [
    ('The lowest rung of the social ladder developed slowly.', 'developed', 'main'),
    (f'Historians found that {noun} consisted {tail}.', 'consisted', 'subordinate'),
    (f'They left because {noun} consisted {tail}.', 'consisted', 'subordinate'),
    ('This vase painting of the seventh century B.C. shows two groups of hoplite warriors engaged in battle.', 'engaged', 'nonfinite'),
    ('It was a time of brilliant achievement, much of it associated with the flowering of democracy in Athens.', 'associated', 'nonfinite'),
    ('The rivalry led to the bitter warfare that ultimately devastated Greek society.', 'devastated', 'subordinate'),
    ('Not all attended, however, and the number present at the meetings was limited.', 'attended', 'main'),
    ('The guards found men and women and children injured in the fire.', 'injured', 'nonfinite'),
    (f'The free citizenry included peasants, soldiers and artisans and {noun} consisted {tail}.', 'consisted', 'main'),
    ('The report published last year caused a debate.', 'published', 'nonfinite'),
    ('The committee elected by the workers.', 'elected', 'nonfinite'),
    ('The documents had been carefully examined.', 'examined', 'main'),
    ('The workers wanted to leave.', 'leave', 'nonfinite'),
]
for (text, word, role), block in zip(roles, analyze(spine_nlp, [case[0] for case in roles])['blocks'], strict=True):
    pred = next(c for c in block['predicates'] if c['text'] == word)
    assert pred['role'] == role, text
    assert any(c['role'] == 'predicate' and c['start'] <= pred['start'] and pred['end'] <= c['end']
               for c in block['core']) == (role == 'main'), text
print(json.dumps({'clause_contexts': len(cases), 'role_checks': len(roles), 'status': 'passed'}))

quote, outer, _ = spine_samples[-1]
prefix = 'The writer offers several lessons. Readers still study them. '
for end in ('', '”'):
    block = analyze(spine_nlp, [prefix + quote + end])['blocks'][0]
    assert [(c['role'], c['text']) for c in block['core'] if c['start'] >= len(prefix)] == outer
spine_blocks = analyze(spine_nlp, [s[0] for s in spine_samples])['blocks']
assert [g['text'].strip() for g in spine_blocks[-2]['groups']] == [
    'The free citizenry', 'included peasants, soldiers, and artisans,',
    'and the lowest rung of the social ladder', 'consisted of serfs and slaves.'
]
for (text, exp_core, exp_signals), block in zip(spine_samples, spine_blocks):
    assert [(c['role'], c['text']) for c in block['core']] == exp_core, (text, block['core'])
    assert [(g['kind'], g['text']) for g in block['signals']] == exp_signals, (text, block['signals'])
print(json.dumps({'spine_contracts': len(spine_samples), 'status': 'passed'}))


frames = json.loads(Path(__file__).with_name("check-spine.json").read_text(encoding="utf-8"))
blocks = analyze(spine_nlp, [row[0] for row in frames])["blocks"]
for (text, *expected), block in zip(frames, blocks, strict=True):
    actual = [c["text"] for c in block["core"]]
    assert actual == expected, (text, expected, actual)
print(json.dumps({"frame_cases": len(frames), "status": "passed"}))
