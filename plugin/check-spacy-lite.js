'use strict';

/**
 * Zero-Python parity & regression suite for plugin/spacy-lite.js.
 * Mirrors every test in plugin/check.py (43 EN tests) and plugin/check-spanish.py (30 ES + 5 ES spine tests).
 * Run with: node plugin/check-spacy-lite.js [--models .local/models]
 */
const assert = require('assert');
const path = require('path');
const { performance } = require('perf_hooks');
const spacyLite = require('./spacy-lite.js');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const modelsDirIdx = args.indexOf('--models');
const MODELS_DIR = modelsDirIdx >= 0 ? path.resolve(args[modelsDirIdx + 1]) : path.join(ROOT, '.local', 'models');

function checkHashes() {
  const { hashString64, murmurHash3_x86_128_uint64 } = spacyLite._internals;
  const vectors = [
    ['the', 7425985699627899538n, [2332737498, 1315472909, 1351622599, 1973209364]],
    ['t', 15369245168918225700n, [3409553356, 1006387187, 2966846386, 3657064429]],
    ['The', 5059648917813135842n, [3028900118, 1232573799, 2395866529, 3996344347]],
    ['Xxx', 18200729499220207786n, [3227430452, 3386944999, 2693662030, 785450203]],
    ['Luc\u00eda', 7365491135695909179n, [2773179146, 2132854571, 2012285071, 3199281857]],
    ['\uD83D\uDE00', 13900606239988879105n, [1477472728, 3334288123, 68725444, 706464889]],
    ['', 0n, [0, 0, 0, 0]]
  ];
  const out = new Uint32Array(4);
  for (const [s, expH, expM3] of vectors) {
    const gotH = hashString64(s);
    assert.strictEqual(gotH, expH, `hashString64(${JSON.stringify(s)}): got ${gotH}, expected ${expH}`);
    murmurHash3_x86_128_uint64(gotH, 8, out, 0);
    assert.deepStrictEqual(Array.from(out), expM3, `murmurHash3(${JSON.stringify(s)})`);
  }
  console.log(JSON.stringify({ hash_vectors: vectors.length, status: 'passed' }));
}

async function checkEnglish() {
  const t0 = performance.now();
  const model = await spacyLite.loadModelFromFile(path.join(MODELS_DIR, 'en-spacy-sm-3.8.0.era.gz'));
  const loadMs = Math.round(performance.now() - t0);

  // 1. Grammar samples (17)
  const samples = [
    ['Moving south while braving high winds that reached 120 degrees, William Loftus led a small expedition.', { Moving: 'nonfinite', braving: 'nonfinite', reached: 'subordinate', led: 'main' }],
    ['Loftus and his small group were soon overwhelmed by what they saw.', { were: 'main', overwhelmed: 'main', saw: 'subordinate' }],
    ['She is reading.', { is: 'main', reading: 'main' }],
    ['She wants to read.', { wants: 'main', to: 'nonfinite', read: 'nonfinite' }],
    ['The book written by John was lost.', { written: 'nonfinite', was: 'main', lost: 'main' }],
    ['She has been reading and writing all day.', { has: 'main', been: 'main', reading: 'main', writing: 'main' }],
    ['Did he really leave?', { Did: 'main', leave: 'main' }],
    ['They will not have finished when we arrive.', { will: 'main', not: 'main', have: 'main', finished: 'main', arrive: 'subordinate' }],
    ['\uD83D\uDE00 She said that he was tired.', { said: 'main', was: 'subordinate' }],
    ['Reading books helps us learn.', { Reading: 'nonfinite', helps: 'main', learn: 'nonfinite' }],
    ['They found that mixing sand and water produced mud.', { found: 'main', mixing: 'nonfinite', produced: 'subordinate' }],
    ['Mixing sand and water produced mud.', { Mixing: 'nonfinite', produced: 'main' }],
    ['They\u00a0found that mixing sand\u202fand water produced mud.', { found: 'main', mixing: 'nonfinite', produced: 'subordinate' }],
    ['Its use has led researchers to call the period a new age; thereafter, the tool was increasingly replaced by machines.', { has: 'main', led: 'main', to: 'nonfinite', call: 'nonfinite', was: 'main', replaced: 'main' }],
    ['She said that he worked; later, he rested.', { said: 'main', worked: 'subordinate', rested: 'main' }],
    ['They recommended mixing sand and heated water.', { recommended: 'main', mixing: 'nonfinite' }],
    ['Mixing sand and heated water requires care.', { Mixing: 'nonfinite', requires: 'main' }]
  ];

  const t1 = performance.now();
  const res = spacyLite.analyze(model, samples.map(s => s[0]));
  assert.strictEqual(res.version, 'spacy-en-sm-3.8.0-r14');
  assert.strictEqual(res.language, 'en');
  for (let i = 0; i < samples.length; i++) {
    const [text, expected] = samples[i];
    const block = res.blocks[i];
    const actual = Object.fromEntries(block.predicates.map(p => [p.text, p.role]));
    for (const [tok, role] of Object.entries(expected)) {
      assert.strictEqual(actual[tok], role, `EN grammar [${i}] ${text} -> ${tok}: expected ${role}, got ${JSON.stringify(actual)}`);
    }
    if (text.includes('heated water')) {
      assert(!['main', 'subordinate'].includes(actual.heated), `heated shouldn't be finite: ${JSON.stringify(actual)}`);
    }
    for (const kind of ['groups', 'predicates', 'core', 'signals']) {
      let prev = 0;
      for (const s of block[kind]) {
        assert(s.start >= prev && s.end > s.start && s.end <= text.length, `Invalid span in ${kind}`);
        assert.strictEqual(text.slice(s.start, s.end), s.text, `Slice mismatch in ${kind}`);
        prev = s.end;
      }
    }
    assert.strictEqual(block.groups.map(g => g.text).join(''), text);
  }

  // 2. Segmentation regressions (11)
  const segmentation = [
    ['Farmers grew wheat, barley and peas.', ['Farmers grew wheat, barley and peas.']],
    ['The farmers, traders and rulers worked together.', ['The farmers, traders and rulers', 'worked together.']],
    ['People relied on farming, hunting and fishing.', ['People relied on farming, hunting and fishing.']],
    ['The village grew, and trade increased.', ['The village grew,', 'and trade increased.']],
    ['People built houses and stored grain.', ['People built houses and stored grain.']],
    ['A plan that looks simple may fail when the conditions change.', ['A plan that looks simple', 'may fail', 'when the conditions change.']],
    ['To understand how people learn, we need to consider what they already know.', ['To understand how people learn,', 'we need to consider what they already know.']],
    ['The key to understanding the argument is to identify what the author assumes.', ['The key to understanding the argument', 'is to identify what the author assumes.']],
    ['After reading the report, she decided to ask two questions.', ['After reading the report,', 'she decided to ask two questions.']],
    ['He has not been able to finish the work.', ['He has not been able to finish the work.']],
    ['She has read and written all day. He turned off the light.', ['She has read and written all day.', 'He turned off the light.']]
  ];
  const segRes = spacyLite.analyze(model, segmentation.map(s => s[0]));
  for (let i = 0; i < segmentation.length; i++) {
    const [text, expected] = segmentation[i];
    const block = segRes.blocks[i];
    assert.deepStrictEqual(block.groups.map(g => g.text.trim()), expected, `EN seg [${i}]: ${text}`);
    assert.strictEqual(block.groups.map(g => g.text).join(''), text);
    for (const s of block.sentences) assert.strictEqual(text.slice(s.start, s.end), s.text);
  }

  // 3. Reading contracts (10)
  const readingSamples = [
    ['The village expanded from 2500 to 1800 B.C. Farmers stored grain in stone houses.', ['2500 to 1800 B.C.'], 'Farmers'],
    ['The style of fifth-century B.C. Athens influenced later painters.', ['B.C. Athens'], null],
    ['Farmers grew wheat, barley, and peas in the valley; rice and beans in the hills; and corn near the coast.', ['wheat, barley, and peas', 'rice and beans'], ';'],
    ['Although the villagers cultivated several kinds of crops in the fertile valley, they depended on trade with distant towns during the winter.', ['Although the villagers'], 'in the fertile valley'],
    ['The growing of crops on a regular basis gave rise to permanent villages.', ['The growing of crops', 'on a regular basis', 'gave rise to'], 'on a regular basis'],
    ['A division of labor allowed people to use larger animals as beasts of burden.', ['division of labor', 'beasts of burden'], null],
    ['A settlement discovered beside the river (named after the explorer who found it) contained houses and workshops.', ['who found it)'], null],
    ['The guide said: \u201cPeople worked together.\u201d Then she closed the book.', ['\u201cPeople'], null],
    ['The workers kept making tools [and] carrying supplies to the village.', ['[and] carrying'], null],
    ['The settlement existed as long as three to four million years ago.', ['as long as', 'three to four million'], null]
  ];
  const readRes = spacyLite.analyze(model, readingSamples.map(s => s[0]));
  for (let i = 0; i < readingSamples.length; i++) {
    const [text, phrases, boundary] = readingSamples[i];
    const block = readRes.blocks[i];
    const groups = block.groups;
    assert.strictEqual(groups.map(g => g.text).join(''), text);
    for (const phrase of phrases) {
      assert(groups.some(g => g.text.includes(phrase)), `EN reading [${i}] missing phrase ${phrase}: ${JSON.stringify(groups)}`);
    }
    assert(groups.every(g => /[\p{L}\p{N}]/u.test(g.text)), `EN reading [${i}] punct-only group`);
    assert(!groups.some(g => /^[)\]\u201d\u2019]/.test(g.text.trimStart())), `EN reading [${i}] leading close punct`);
    if (boundary === ';') {
      assert(groups.every(g => !g.text.trimEnd().replace(/;+$/, '').includes(';')));
    } else if (boundary) {
      assert(groups.some(g => g.text.startsWith(boundary)), `EN reading [${i}] missing boundary ${boundary}: ${JSON.stringify(groups)}`);
    }
    if (text.includes('B.C. Farmers')) {
      assert.strictEqual(block.sentences.length, 2, `B.C. Farmers should split into 2 sents: ${JSON.stringify(block.sentences)}`);
      assert(block.predicates.filter(p => p.text === 'expanded' || p.text === 'stored').every(p => p.role === 'main'));
    }
    if (text.includes('B.C. Athens')) {
      assert.strictEqual(block.sentences.length, 1, `B.C. Athens should stay 1 sent`);
    }
  }

  // 4. Spine contracts, including parser-recovery regressions (14)
  const spineSamples = [
    ['Moving south while braving high winds that reached 120 degrees, William Loftus led a small expedition.', [['subject', 'William Loftus'], ['predicate', 'led'], ['complement', 'a small expedition']], [['time', 'while'], ['relative', 'that']]],
    ['A plan that looks simple may fail when the conditions change.', [['subject', 'A plan'], ['predicate', 'may fail']], [['relative', 'that'], ['time', 'when']]],
    ['Although the villagers cultivated several kinds of crops in the fertile valley, they depended on trade with distant towns during the winter.', [['subject', 'they'], ['predicate', 'depended'], ['complement', 'on trade']], [['contrast', 'Although']]],
    ['The bridge had been damaged by heavy rain, yet she decided to take the longer path.', [['subject', 'The bridge'], ['predicate', 'had been damaged'], ['subject', 'she'], ['predicate', 'decided'], ['complement', 'to take the longer path']], [['contrast', 'yet']]],
    ['Farmers grew wheat, barley and peas.', [['subject', 'Farmers'], ['predicate', 'grew'], ['complement', 'wheat, barley and peas']], []],
    ['The growth of a wealthy coastal merchant class and a large urban artisan class (or guild workers) quickly reshaped local trade networks.', [['subject', 'The growth'], ['predicate', 'reshaped'], ['complement', 'local trade networks']], []],
    ['The council, or assembly of elders, was a small body of about three hundred citizens who met each spring.', [['subject', 'The council'], ['predicate', 'was'], ['complement', 'a small body']], [['relative', 'who']]],
    ['The new governor was the calm, decisive, young Elena Navarro, who reformed the tax code.', [['subject', 'The new governor'], ['predicate', 'was'], ['complement', 'Elena Navarro']], [['relative', 'who']]],
    ['Although the captain stayed near the coast, he had neither the ships nor the supplies to cross the strait.', [['subject', 'he'], ['predicate', 'had'], ['complement', 'neither the ships nor the supplies']], [['contrast', 'Although']]],
    ['If the walls collapsed during the storm, they had to be rebuilt at the owner\u2019s expense.', [['subject', 'they'], ['predicate', 'had'], ['complement', 'to be rebuilt']], [['condition', 'If']]],
    ['Since his chief role was mediation, he was also viewed as the voice of the city.', [['subject', 'he'], ['predicate', 'was'], ['predicate', 'viewed'], ['complement', 'as the voice']], [['cause', 'Since']]],
    ['The term Mycenaean is derived from Mycenae, a remarkable fortified site first excavated by the amateur German archaeologist Heinrich Schliemann.', [['subject', 'The term Mycenaean'], ['predicate', 'is derived'], ['complement', 'from Mycenae']], []],
    ['The free citizenry included peasants, soldiers, and artisans, and the lowest rung of the social ladder consisted of serfs and slaves.', [['subject', 'The free citizenry'], ['predicate', 'included'], ['complement', 'peasants, soldiers, and artisans'], ['subject', 'the lowest rung of the social ladder'], ['predicate', 'consisted'], ['complement', 'of serfs and slaves']], []],
    ['Underlying them all is the clear message, as one commentator has observed, that “men will still come and go like the generations of leaves in the forest; that [man] will still be weak, and the gods strong and incalculable; that the quality of a man matters more than his achievement; that violence and recklessness will still lead to disaster, and that this will fall on the innocent as well as on the guilty.', [['complement', 'Underlying them all'], ['predicate', 'is'], ['subject', 'the clear message']], [['relative', 'that'], ['relative', 'that'], ['addition', 'and'], ['addition', 'and']]]
  ];
  const spineRes = spacyLite.analyze(model, spineSamples.map(s => s[0]));
  for (let i = 0; i < spineSamples.length; i++) {
    const [text, expCore, expSig] = spineSamples[i];
    const block = spineRes.blocks[i];
    assert.deepStrictEqual(block.core.map(c => [c.role, c.text]), expCore, `EN spine core [${i}]: ${text}`);
    assert.deepStrictEqual(block.signals.map(g => [g.kind, g.text]), expSig, `EN spine signals [${i}]: ${text}`);
  }

  const frames = require('./check-spine.json');
  const blocks = spacyLite.analyze(model, frames.map(([text]) => text)).blocks;
  frames.forEach(([text, ...expected], i) => {
    assert.deepStrictEqual(blocks[i].core.map(c => c.text), expected, text);
  });

  // Changing tense or moving a clause must preserve the same subject and complement.
  const noun = 'the lowest rung of the social ladder';
  const tail = 'of serfs and slaves';
  const list = 'The free citizenry included peasants, soldiers, and artisans, and ';
  const cases = [];
  for (const tense of ['consisted', 'consists', 'had consisted']) {
    for (const lead of ['', 'The city grew. ', list, 'The king ruled, and ']) {
      const subject = lead.endsWith('and ') ? noun : 'T' + noun.slice(1);
      const text = lead + subject + ' ' + tense + ' ' + tail + '.';
      cases.push({ text, lead, subject, tense });
    }
  }
  const contexts = spacyLite.analyze(model, cases.map(c => c.text)).blocks;
  cases.forEach(({ text, lead, subject, tense }, i) => {
    const block = contexts[i];
    assert.deepStrictEqual(block.core.filter(c => c.start >= lead.length).map(c => [c.role, c.text]),
      [['subject', subject], ['predicate', tense], ['complement', tail]], text);
    assert.deepStrictEqual(block.predicates.filter(c => c.start >= lead.length).map(c => [c.role, c.chain]),
      tense.split(' ').map(() => ['main', tense]), text);
    if (lead === list) {
      assert.strictEqual(block.core[2].text, 'peasants, soldiers, and artisans');
      assert.ok(block.groups.some(g => g.text.trim() === tense + ' ' + tail + '.'), text);
    }
  });
  const roles = [
    ['The lowest rung of the social ladder developed slowly.', 'developed', 'main'],
    ['Historians found that ' + noun + ' consisted ' + tail + '.', 'consisted', 'subordinate'],
    ['They left because ' + noun + ' consisted ' + tail + '.', 'consisted', 'subordinate'],
    ['This vase painting of the seventh century B.C. shows two groups of hoplite warriors engaged in battle.', 'engaged', 'nonfinite'],
    ['It was a time of brilliant achievement, much of it associated with the flowering of democracy in Athens.', 'associated', 'nonfinite'],
    ['The rivalry led to the bitter warfare that ultimately devastated Greek society.', 'devastated', 'subordinate'],
    ['Not all attended, however, and the number present at the meetings was limited.', 'attended', 'main'],
    ['The guards found men and women and children injured in the fire.', 'injured', 'nonfinite'],
    ['The free citizenry included peasants, soldiers and artisans and ' + noun + ' consisted ' + tail + '.', 'consisted', 'main'],
    ['The report published last year caused a debate.', 'published', 'nonfinite'],
    ['The committee elected by the workers.', 'elected', 'nonfinite'],
    ['The documents had been carefully examined.', 'examined', 'main'],
    ['The workers wanted to leave.', 'leave', 'nonfinite']
  ];
  for (const [text, word, role] of roles) {
    const [block] = spacyLite.analyze(model, [text]).blocks;
    const pred = block.predicates.find(c => c.text === word);
    assert.strictEqual(pred?.role, role, text);
    assert.strictEqual(block.core.some(c => c.role === 'predicate' && c.start <= pred.start && pred.end <= c.end), role === 'main', text);
  }
  console.log(JSON.stringify({ clauseContexts: cases.length, roleChecks: roles.length, status: 'passed' }));

  // Check the group boundaries as well as the words selected for the spine.
  assert.deepStrictEqual(spineRes.blocks.at(-2).groups.map(g => g.text.trim()), [
    'The free citizenry', 'included peasants, soldiers, and artisans,',
    'and the lowest rung of the social ladder', 'consisted of serfs and slaves.'
  ]);
  const [quote, outer] = spineSamples.at(-1);
  const prefix = 'The writer offers several lessons. Readers still study them. ';
  for (const end of ['', '”']) {
    const [block] = spacyLite.analyze(model, [prefix + quote + end]).blocks;
    assert.deepStrictEqual(block.core.filter(c => c.start >= prefix.length).map(c => [c.role, c.text]), outer);
  }
  const controls = [
    ['They bought tables and chairs made of wood.', ['They', 'bought', 'tables and chairs']],
    ['Teaching them is a pleasure.', ['Teaching them', 'is', 'a pleasure']],
    ['The cause of this destruction has been vigorously debated.', ['The cause of this destruction', 'has been', 'debated']],
    ['The team recruited teachers, writers, and artists, and the rest of the group consisted of students.',
      ['The team', 'recruited', 'teachers, writers, and artists', 'the rest of the group', 'consisted', 'of students']]
  ];
  for (const [text, core] of controls) {
    assert.deepStrictEqual(spacyLite.analyze(model, [text]).blocks[0].core.map(c => c.text), core, text);
  }

  const runMs = Math.round(performance.now() - t1);

  // Benchmark: ~5,000-char chapter (10 paragraphs)
  const para = 'Although the villagers cultivated several kinds of crops in the fertile valley, they depended on trade with distant towns during the winter. Moving south while braving high winds that reached 120 degrees, William Loftus led a small expedition. The bridge had been damaged by heavy rain, yet she decided to take the longer path. A plan that looks simple may fail when the conditions change.';
  const chapter = Array.from({ length: 13 }, () => para); // ~5,000 chars
  const tb = performance.now();
  spacyLite.analyze(model, chapter);
  const benchMs = Math.round(performance.now() - tb);

  console.log(JSON.stringify({
    suite: 'en-spacy-lite',
    grammar: samples.length,
    segmentation: segmentation.length,
    reading: readingSamples.length,
    spine: spineSamples.length,
    frameCases: frames.length,
    total_tests: samples.length + segmentation.length + readingSamples.length + spineSamples.length + frames.length,
    load_ms: loadMs,
    suite_ms: runMs,
    chapter_5k_ms: benchMs,
    status: 'passed'
  }));
}

async function checkSpanish() {
  const t0 = performance.now();
  const model = await spacyLite.loadModelFromFile(path.join(MODELS_DIR, 'es-spacy-sm-3.8.0.era.gz'));
  const loadMs = Math.round(performance.now() - t0);

  const KNOWN_ERRORS = {
    inverted_exclamation: ['cantas', 'main'],
    adverbial_infinitive: ['llam\u00e9', 'main'],
    short_noun_list: ['Cultivan', 'main'],
    two_questions: ['Vienes', 'main']
  };

  const c = (name, text, expected, phrases = [], sentences = 1, boundary = null) => ({ name, text, expected, phrases, sentences, boundary });
  const CASES = [
    c('indicative', 'Luc\u00eda prepara la cena.', [['prepara', 'main']]),
    c('complement_clause', 'Sabemos que Marta trabaja aqu\u00ed.', [['Sabemos', 'main'], ['trabaja', 'subordinate']]),
    c('relative_clause', 'El libro que Ana compr\u00f3 lleg\u00f3 ayer.', [['compr\u00f3', 'subordinate'], ['lleg\u00f3', 'main']], ['El libro que Ana compr\u00f3']),
    c('temporal_subjunctive', 'Cuando termine la clase, saldremos.', [['termine', 'subordinate'], ['saldremos', 'main']], ['Cuando termine la clase,'], 1, 'saldremos'),
    c('ser_noun', 'Julia es m\u00e9dica.', [['es', 'main']]),
    c('ser_adjective', 'El ejercicio es sencillo.', [['es', 'main']]),
    c('estar_adjective', 'La ventana est\u00e1 limpia.', [['est\u00e1', 'main']]),
    c('embedded_copula', 'Creo que Julia est\u00e1 tranquila.', [['Creo', 'main'], ['est\u00e1', 'subordinate']]),
    c('perfect', 'He terminado el informe.', [['He', 'main'], ['terminado', 'main']], ['He terminado']),
    c('perfect_progressive', 'Hab\u00edamos estado trabajando toda la ma\u00f1ana.', [['Hab\u00edamos', 'main'], ['estado', 'main'], ['trabajando', 'main']], ['Hab\u00edamos estado trabajando']),
    c('passive', 'La carta fue enviada por Luis.', [['fue', 'main'], ['enviada', 'main']], ['fue enviada']),
    c('shared_auxiliary', 'Ana ha le\u00eddo y escrito mucho.', [['ha', 'main'], ['le\u00eddo', 'main'], ['escrito', 'main']], ['ha le\u00eddo y escrito']),
    c('subjunctive_complement', 'Espero que vengas ma\u00f1ana.', [['Espero', 'main'], ['vengas', 'subordinate']]),
    c('conditional_subjunctive', 'Si tuviera tiempo, viajar\u00eda.', [['tuviera', 'subordinate'], ['viajar\u00eda', 'main']], ['Si tuviera tiempo,'], 1, 'viajar\u00eda'),
    c('inverted_question', '\u00bfD\u00f3nde vive tu hermana?', [['vive', 'main']], ['\u00bfD\u00f3nde']),
    c('inverted_exclamation', '\u00a1Qu\u00e9 bien cantas!', [['cantas', 'main']], ['\u00a1Qu\u00e9']),
    c('omitted_subject_coordination', 'Comemos temprano y salimos juntos.', [['Comemos', 'main'], ['salimos', 'main']]),
    c('subject_infinitive', 'Leer novelas mejora la memoria.', [['Leer', 'nonfinite'], ['mejora', 'main']]),
    c('adverbial_infinitive', 'Al llegar, llam\u00e9 a casa.', [['llegar', 'nonfinite'], ['llam\u00e9', 'main']], ['Al llegar,'], 1, 'llam\u00e9'),
    c('participial_modifier', 'El cuadro pintado por Elena gan\u00f3 un premio.', [['pintado', 'nonfinite'], ['gan\u00f3', 'main']]),
    c('detached_gerund', 'Trabajando despacio, resolvi\u00f3 el problema.', [['Trabajando', 'nonfinite'], ['resolvi\u00f3', 'main']], ['Trabajando despacio,'], 1, 'resolvi\u00f3'),
    c('emoji_offsets', '\uD83D\uDE00 \u00c9l explic\u00f3 que Mar\u00eda volvi\u00f3 a casa.', [['explic\u00f3', 'main'], ['volvi\u00f3', 'subordinate']]),
    c('accented_sentences', 'Mar\u00eda prepar\u00f3 caf\u00e9. Despu\u00e9s volvi\u00f3.', [['prepar\u00f3', 'main'], ['volvi\u00f3', 'main']], [], 2),
    c('decomposed_accents', '\uD83D\uDE00 Mari\u0301a preparo\u0301 cafe\u0301. Despue\u0301s volvio\u0301.', [['preparo\u0301', 'main'], ['volvio\u0301', 'main']], [], 2),
    c('typography_spaces', 'Ana\u00a0ha le\u00eddo y\u202fescrito mucho.', [['ha', 'main'], ['le\u00eddo', 'main'], ['escrito', 'main']], ['ha le\u00eddo y\u202fescrito']),
    c('short_noun_list', 'Cultivan trigo, cebada y arroz.', [['Cultivan', 'main']], ['trigo, cebada y arroz']),
    c('long_clause_groups', 'Aunque los vecinos cultivaban verduras en el huerto del colegio, depend\u00edan del mercado durante los meses de invierno.', [['cultivaban', 'subordinate'], ['depend\u00edan', 'main']], [], 1, 'depend\u00edan'),
    c('two_questions', '\u00bfVienes hoy? \u00bfTrabajas ma\u00f1ana?', [['Vienes', 'main'], ['Trabajas', 'main']], [], 2),
    c('lexical_participle_adjective', 'La leche condensada es dulce.', [['es', 'main']]),
    c('state_adjective_part_tag', 'La sopa salada est\u00e1 caliente.', [['est\u00e1', 'main']])
  ];

  const t1 = performance.now();
  const res = spacyLite.analyze(model, CASES.map(x => x.text));
  const runMs = Math.round(performance.now() - t1);
  assert.strictEqual(res.version, 'spacy-es-sm-3.8.0-r3');
  assert.strictEqual(res.language, 'es');

  let passed = 0, knownMisses = 0;
  const unexpected = [];
  const byName = {};

  for (let i = 0; i < CASES.length; i++) {
    const sample = CASES[i];
    const block = res.blocks[i];
    byName[sample.name] = block;
    const text = sample.text;

    for (const kind of ['groups', 'predicates', 'sentences', 'core', 'signals']) {
      let prev = 0;
      for (const s of block[kind]) {
        assert(s.start >= prev && s.end > s.start && s.end <= text.length, `ES ${sample.name} invalid span`);
        assert.strictEqual(text.slice(s.start, s.end), s.text, `ES ${sample.name} slice mismatch in ${kind}`);
        prev = s.end;
      }
    }
    assert.strictEqual(block.groups.map(g => g.text).join(''), text, `ES ${sample.name} groups text`);
    assert.strictEqual(block.sentences.length, sample.sentences, `ES ${sample.name} sentence count`);
    for (const phrase of sample.phrases) {
      assert(block.groups.some(g => g.text.includes(phrase)), `ES ${sample.name} split phrase: ${phrase}`);
    }
    if (sample.boundary) {
      assert(block.groups.some(g => g.text.trimStart().startsWith(sample.boundary)), `ES ${sample.name} missing boundary: ${sample.boundary}`);
    }

    const expPreds = sample.expected.map(([surf, role]) => {
      const st = text.indexOf(surf);
      return [st, st + surf.length, surf, role];
    }).sort((a, b) => a[0] - b[0]);
    const actPreds = block.predicates.map(p => [p.start, p.end, p.text, p.role]);

    if (JSON.stringify(actPreds) === JSON.stringify(expPreds)) {
      passed++;
    } else if (KNOWN_ERRORS[sample.name]) {
      const [missSurf, missRole] = KNOWN_ERRORS[sample.name];
      const reduced = expPreds.filter(p => !(p[2] === missSurf && p[3] === missRole));
      if (JSON.stringify(actPreds) === JSON.stringify(reduced)) knownMisses++;
      else unexpected.push({ name: sample.name, exp: expPreds, got: actPreds });
    } else {
      unexpected.push({ name: sample.name, exp: expPreds, got: actPreds });
    }
  }

  assert.strictEqual(unexpected.length, 0, `Unexpected ES failures: ${JSON.stringify(unexpected, null, 2)}`);

  const spineExp = {
    relative_clause: [[['subject', 'El libro'], ['predicate', 'lleg\u00f3']], [['relative', 'que']]],
    ser_noun: [[['subject', 'Julia'], ['predicate', 'es'], ['complement', 'm\u00e9dica']], []],
    conditional_subjunctive: [[['predicate', 'viajar\u00eda']], [['condition', 'Si']]],
    long_clause_groups: [[['predicate', 'depend\u00edan'], ['complement', 'del mercado']], [['contrast', 'Aunque']]],
    decomposed_accents: [[['subject', 'Mari\u0301a'], ['predicate', 'preparo\u0301'], ['complement', 'cafe\u0301'], ['predicate', 'volvio\u0301']], []]
  };
  for (const [name, [expCore, expSig]] of Object.entries(spineExp)) {
    const blk = byName[name];
    assert.deepStrictEqual(blk.core.map(x => [x.role, x.text]), expCore, `ES spine core ${name}`);
    assert.deepStrictEqual(blk.signals.map(x => [x.kind, x.text]), expSig, `ES spine signals ${name}`);
  }
  const esS5 = spacyLite.analyze(model, [
    'El surgimiento de una pr\u00f3spera clase media urbana y una enorme clase obrera industrial (o proletariado) transform\u00f3 profundamente las relaciones sociales tradicionales.',
    'Ni los soldados ni los ciudadanos ten\u00edan los recursos necesarios para resistir el invierno.'
  ]).blocks;
  assert.deepStrictEqual(esS5[0].core.map(x => [x.role, x.text]), [
    ['subject', 'El surgimiento'],
    ['predicate', 'transform\u00f3'],
    ['complement', 'las relaciones sociales tradicionales']
  ]);
  assert.deepStrictEqual(esS5[1].core.map(x => [x.role, x.text]), [
    ['subject', 'Ni los soldados ni los ciudadanos'],
    ['predicate', 'ten\u00edan'],
    ['complement', 'los recursos necesarios']
  ]);

  console.log(JSON.stringify({
    suite: 'es-spacy-lite',
    samples: CASES.length,
    passed,
    known_model_errors: knownMisses,
    spine: Object.keys(spineExp).length,
    load_ms: loadMs,
    suite_ms: runMs,
    status: 'passed-with-known-model-errors'
  }));
}

(async () => {
  checkHashes();
  await checkEnglish();
  await checkSpanish();
})().catch(err => {
  console.error(err);
  process.exit(1);
});
