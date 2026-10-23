// Run: node plugin/check-language.js. No model, vault, or personal configuration is read.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const sandbox = { module: { exports: {} }, process, Buffer, setTimeout, clearTimeout, require: name => name === 'obsidian' ? {
  Plugin: class {}, FileView: class {}, PluginSettingTab: class {}
} : require(name) };
vm.runInNewContext(fs.readFileSync(__dirname + '/main.js', 'utf8'), sandbox);
const { Reader, analysisKey, wordPart, valid, hash, vocabTarget, linkCandidates, applyLinkPatch } = sandbox.module.exports.checks;
const versions = { en: 'spacy-en-sm-3.8.0-r5', es: 'spacy-es-sm-3.8.0-r1' };
const result = (text, language) => ({ language, version: versions[language], blocks: [{ groups: [{ start: 0, end: text.length, text }], sentences: [{ start: 0, end: text.length, text }], predicates: [] }] });
let passed = 0;
function check(name, action) { action(); passed++; console.log(`PASS: ${name}`); }
check('unknown languages are rejected before hashing or validating', () => {
  assert.throws(() => analysisKey(['Hola'], 'fr'));
  assert(!valid(result('Hola', 'es'), ['Hola'], 'fr'));
});
check('wrong language/version and changed source cannot reuse analysis', () => {
  const es = result('Hola', 'es');
  assert(!valid(es, ['Hola'], 'en'));
  assert(!valid({ ...es, version: versions.en }, ['Hola'], 'es'));
  assert(!valid({ ...es, language: 'en' }, ['Hola'], 'es'));
  assert(!valid(es, ['Holo'], 'es'));
  assert.notEqual(analysisKey(['Hola'], 'es'), analysisKey(['Hola'], 'en'));
  assert.notEqual(analysisKey(['Hola'], 'es'), analysisKey(['Holo'], 'es'));
  assert(valid(es, ['Hola'], 'es'));
});
check('legacy English analysis remains compatible', () => {
  const en = result('Hello', 'en'); delete en.language;
  assert(valid(en, ['Hello']));
  assert(!valid(en, ['Hello'], 'es'));
  assert.equal(analysisKey(['Hello']), analysisKey(['Hello'], 'en'));
});
check('Spanish NFC targets preserve original NFD display through marking and undo', () => {
  for (const display of ['Espa\u00f1ol', 'A\u0301RBOL', 'camio\u0301n', 'PING\u00dcINO']) {
    const raw = `Ayer ${display} hoy.`, start = raw.indexOf(display);
    const target = vocabTarget(display);
    assert.equal(target, display.normalize('NFC').toLowerCase());
    const inserted = `[[${target}|${display}]]`;
    assert.throws(() => applyLinkPatch(raw + ' edit', hash(raw), start, display, inserted));
    const marked = applyLinkPatch(raw, hash(raw), start, display, inserted);
    assert(marked.includes(`|${display}]]`));
    assert.equal(applyLinkPatch(marked, hash(marked), start, inserted, display), raw);
  }
});
check('Latin words, accents, apostrophes and bounded phrases work; unsafe inputs fail', () => {
  for (const word of ['Reading', 'well-being', "don't", 'l\u2019amour', 'por la tarde']) assert(vocabTarget(word));
  for (const word of ['\u0301', '\u0301a', 'a \u0301b', 'one two three four', 'bad]] [[link', '\u4e2d\u6587', '\u043f\u0440\u0438\u0432\u0435\u0442']) assert.throws(() => vocabTarget(word));
  assert(wordPart('\u0301'));
});
check('partial words including combining-mark tails are excluded before source writing', () => {
  assert.equal(linkCandidates('a\u0301rbol', 'a', {}).length, 0);
  assert.equal(linkCandidates('a\u0301rbol', 'rbol', {}).length, 0);
  assert.equal(linkCandidates('camino', 'cami', {}).length, 0);
  assert.equal(linkCandidates('a\u0301rbol', 'a\u0301rbol', {}).length, 1);
});
check('language switching refuses active analysis and marking without mutation', () => {
  for (const flag of ['analysisTask', 'linkWriting']) {
    const reader = Object.create(Reader.prototype); reader.language = 'en'; reader[flag] = true;
    assert.throws(() => reader.setLanguage('es'));
    assert.equal(reader.language, 'en');
  }
  const reader = Object.create(Reader.prototype); reader.language = 'en';
  assert.throws(() => reader.setLanguage('fr'));
});
check('language switch clears annotations and persists only the current article language', () => {
  let removed = false, normalized = false, flushed = 0, cleared = 0;
  const textNode = { textContent: 'texto' }, anchor = { tagName: 'A', textContent: 'linked' };
  const mark = { textContent: 'textolinked', childNodes: [textNode, anchor], replaceWith: (...nodes) => { assert.strictEqual(nodes[0], textNode); assert.strictEqual(nodes[1], anchor); removed = true; } };
  const data = { languages: { 'current.md': 'en', 'other.md': 'es' }, drafts: { 'current.md': { text: 'answer', excerpts: [{ quote: 'texto' }] } }, agentUndo: { 'current.md': { text: 'old' } } };
  const before = JSON.stringify(data.drafts), undo = JSON.stringify(data.agentUndo), history = [{ inserted: '[[texto]]' }];
  const reader = Object.assign(Object.create(Reader.prototype), { language: 'en', file: { path: 'current.md' }, analysisReady: true, linkHistory: history,
    article: { querySelectorAll: () => [mark], normalize: () => { normalized = true; }, classList: { remove: value => assert.equal(value, 'era-colors') } },
    plugin: { data, scheduleFlush: () => { flushed++; } }, clearSentence: () => { cleared++; }, clearSearchHighlight: () => { cleared++; }, syncLayers() {}, status() {} });
  reader.setLanguage('es');
  assert(removed && normalized); assert.equal(cleared, 2); assert.equal(flushed, 1);
  assert.equal(reader.language, 'es'); assert.equal(reader.analysisReady, false);
  assert.equal(data.languages['current.md'], 'es'); assert.equal(data.languages['other.md'], 'es');
  assert.equal(JSON.stringify(data.drafts), before); assert.equal(JSON.stringify(data.agentUndo), undo); assert.strictEqual(reader.linkHistory, history);
});
async function checkAsync(name, action) { await action(); passed++; console.log(`PASS: ${name}`); }
(async () => {
  const plugin = new sandbox.module.exports(), files = new Map(), contents = new Map(), directories = new Set();
  plugin.data = { notes: {}, languages: { 'spanish-fixture.md': 'es', 'other.md': 'en' } };
  plugin.manifest = { dir: 'memory-plugin' }; plugin.pending = Promise.resolve();
  plugin.readyFile = async () => {};
  plugin.app = { fileManager: { generateMarkdownLink: () => '[[spanish-fixture]]' }, vault: {
    getAbstractFileByPath: path => files.get(path),
    create: async (path, text) => { const file = { path }; files.set(path, file); contents.set(path, text); return file; },
    read: async file => contents.get(file.path),
    process: async (file, action) => { contents.set(file.path, action(contents.get(file.path))); },
    adapter: { exists: async path => directories.has(path) || contents.has(path), mkdir: async path => directories.add(path), write: async (path, text) => contents.set(path, text) }
  } };
  const source = { path: 'spanish-fixture.md', basename: 'Un viaje inesperado' };
  const draft = { text: 'Mi respuesta original: Luc\u00eda decidi\u00f3 esperar. \ud83d\ude82', question: '\u00bfPor qu\u00e9 esper\u00f3 Luc\u00eda?', excerpts: [
    { quote: 'Luc\u00eda mir\u00f3 el A\u0301RBOL. \ud83c\udf33', before: 'Primero: ', after: ' Despu\u00e9s.' },
    { quote: 'El tren hab\u00eda salido.\nElla esper\u00f3. \ud83d\ude82', before: 'Luego: ', after: ' Fin.' }
  ] };
  const snapshot = JSON.stringify(draft), sourceHash = hash('Fictional Spanish source');
  let file, first, second;
  const entries = () => sandbox.module.exports.checks.noteEntries(contents.get(file.path));
  await checkAsync('Spanish note creation round-trips two NFD/emoji excerpts and the base64 marker', async () => {
    file = await plugin.appendNote(source, draft, sourceHash);
    const stored = contents.get(file.path), marker = stored.match(/<!-- era:([A-Za-z0-9+/=]+) -->/);
    const decoded = JSON.parse(Buffer.from(marker[1], 'base64').toString('utf8'));
    assert.deepStrictEqual(decoded.excerpts, draft.excerpts);
    assert.equal(decoded.sourceHash, sourceHash); assert.equal(decoded.question, draft.question);
    first = entries()[0]; assert(first.editable); assert.equal(first.text, draft.text);
    assert.equal(JSON.stringify(first.excerpts), JSON.stringify(draft.excerpts));
    assert(stored.includes('> El tren hab\u00eda salido.\n> Ella esper\u00f3. \ud83d\ude82'));
    assert.equal(JSON.stringify(draft), snapshot);
  });
  await checkAsync('appending another Spanish note preserves the original answer verbatim', async () => {
    await plugin.appendNote(source, { text: 'Otra respuesta: el caf\u00e9 estaba abierto.', question: '', excerpts: [] }, sourceHash);
    const items = entries(); assert.equal(items.length, 2); second = items[1];
    assert.equal(items[0].original, first.original); assert.equal(items[0].text, draft.text);
    assert.equal(JSON.stringify(draft), snapshot);
  });
  const edit = { ...first, path: file.path }, changed = { ...draft, text: 'Respuesta revisada: Luc\u00eda aprovech\u00f3 la espera. \ud83d\udcdd', edit };
  await checkAsync('updating a concurrently edited Spanish entry fails without overwriting it', async () => {
    const clean = contents.get(file.path), external = clean.replace(draft.text, 'Cambio externo: conservar esta respuesta.');
    contents.set(file.path, external);
    await assert.rejects(() => plugin.updateNote(source, changed));
    assert.equal(contents.get(file.path), external); assert.equal(JSON.stringify(draft), snapshot);
    contents.set(file.path, clean);
  });
  await checkAsync('updating the same Spanish entry retains its identity, excerpts and other entries', async () => {
    const updated = await plugin.updateNote(source, changed), items = entries();
    assert.equal(items.length, 2); assert.equal(items[0].id, first.id); assert.equal(items[0].text, changed.text);
    assert.equal(JSON.stringify(items[0].excerpts), JSON.stringify(draft.excerpts));
    assert.equal(items[0].question, draft.question); assert.equal(items[1].original, second.original);
    assert.equal(updated.edit.meta.id, first.id); assert.equal(updated.edit.original, items[0].original);
    assert.equal(JSON.stringify(draft), snapshot);
  });
  await checkAsync('real data flush persists per-article language and saved-note mapping in memory', async () => {
    await plugin.flush(); const saved = JSON.parse(contents.get('memory-plugin/data.json'));
    assert.equal(saved.languages[source.path], 'es'); assert.equal(saved.languages['other.md'], 'en');
    assert.equal(saved.notes[source.path], file.path);
  });
  console.log(`Language regression checks passed: ${passed}`);
})().catch(error => { console.error(error); process.exitCode = 1; });
