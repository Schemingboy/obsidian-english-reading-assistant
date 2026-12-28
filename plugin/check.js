// Run: node check.js. Uses the actual plugin helpers with only Obsidian's host classes stubbed.
const fs = require('fs'), vm = require('vm'), assert = require('assert');
const sandbox = { module: { exports: {} }, process, Buffer, require: name => name === 'obsidian' ? { Plugin: class {
  registerView() {} addCommand() {} addRibbonIcon() {} registerEvent() {} addSettingTab() {}
  registerHoverLinkSource(id, options) { this.hoverSource = { id, options }; }
}, FileView: class {}, PluginSettingTab: class {} } : name === 'module' ? { createRequire: () => require } : require(name) };
vm.runInNewContext(fs.readFileSync(__dirname + '/main.js', 'utf8'), sandbox);
const { valid, validBlock, packBlockCompact, unpackBlockCompact, trimGroupSpan, decorate, SpacyWorkerPool, locate, hash, vocabTarget, linkCandidates, applyLinkPatch, detectLanguage, buildAiBundle, alignCloudBlock, PACKS, CLOUD_VERSIONS, analysisVersion, spacyLite } = sandbox.module.exports.checks;
const { noteEntries, updatedEntry, replaceEntry } = sandbox.module.exports.checks;
assert(spacyLite && typeof spacyLite.analyzeAsync === 'function', 'embedded spacyLite engine must be present');
assert.match(PACKS.en.sha256, /^[0-9a-f]{64}$/);
assert.match(PACKS.es.sha256, /^[0-9a-f]{64}$/);
assert.equal(analysisVersion('en', 'local'), 'spacy-en-sm-3.8.0-r14');
assert.equal(analysisVersion('es', 'cloud'), CLOUD_VERSIONS.es);
const cloudSrc = 'Although the rain delayed the train, she arrived on time.';
const cloudBlock = alignCloudBlock(cloudSrc, {
  groups: ['Although the rain delayed the train,', 'she arrived on time.'],
  predicates: [{ text: 'delayed', role: 'subordinate', chain: 'delayed' }, { text: 'arrived', role: 'main', chain: 'arrived' }],
  core: [{ text: 'she', role: 'subject' }, { text: 'arrived', role: 'predicate' }],
  signals: [{ text: 'Although', kind: 'contrast' }],
  sentences: [cloudSrc]
});
assert(valid({ version: CLOUD_VERSIONS.en, language: 'en', blocks: [cloudBlock] }, [cloudSrc], 'en', CLOUD_VERSIONS.en));
assert.equal(cloudBlock.groups.map(g => g.text).join(''), cloudSrc);
// Word boundary protection: "is" must not match inside "this".
const wbSrc = 'This list is clear.';
const wbBlock = alignCloudBlock(wbSrc, {
  groups: [wbSrc],
  predicates: [{ text: 'is', role: 'main', chain: 'is' }],
  core: [{ text: 'This list', role: 'subject' }, { text: 'is', role: 'predicate' }, { text: 'clear', role: 'complement' }],
  signals: []
});
assert.equal(wbBlock.predicates[0].start, wbSrc.indexOf(' is ') + 1);
assert(valid({ version: CLOUD_VERSIONS.en, language: 'en', blocks: [wbBlock] }, [wbSrc], 'en', CLOUD_VERSIONS.en));

// Phrasing color-block edge trimming: exclude leading/trailing whitespace & punctuation while preserving abbreviations, currency/percent, and matched inner delimiters.
const trimText = (text, start = 0) => {
  const t = trimGroupSpan({ start, end: start + text.length, text });
  return { text: text.slice(t.start - start, t.end - start), boundaryOffset: t.boundary >= 0 ? t.boundary - start : -1 };
};
assert.deepEqual(trimText('Although the rain delayed the train, '), { text: 'Although the rain delayed the train', boundaryOffset: 0 });
assert.deepEqual(trimText('she arrived on time.'), { text: 'she arrived on time', boundaryOffset: 0 });
assert.deepEqual(trimText('“From our childhood we have been led ', 12), { text: 'From our childhood we have been led', boundaryOffset: 0 });
assert.deepEqual(trimText('as the cradle of the human race.”'), { text: 'as the cradle of the human race', boundaryOffset: 0 });
assert.deepEqual(trimText('The empire expanded rapidly — '), { text: 'The empire expanded rapidly', boundaryOffset: 0 });
assert.deepEqual(trimText('" he wrote, '), { text: 'he wrote', boundaryOffset: 2 });
assert.deepEqual(trimText('By 100,000 B.C., '), { text: 'By 100,000 B.C.', boundaryOffset: 0 });
assert.deepEqual(trimText('(around 3000 B.C.), '), { text: 'around 3000 B.C.', boundaryOffset: 0 });
assert.deepEqual(trimText('(2) a distinct religious structure; '), { text: '(2) a distinct religious structure', boundaryOffset: 0 });
assert.deepEqual(trimText('Homo sapiens (“wise human being”). '), { text: 'Homo sapiens (“wise human being”)', boundaryOffset: 0 });
assert.deepEqual(trimText('$500 million, or 50%.'), { text: '$500 million, or 50%', boundaryOffset: 0 });
assert.deepEqual(trimText('¿Por qué llegó tarde?'), { text: 'Por qué llegó tarde', boundaryOffset: 0 });
assert.deepEqual(trimText(' — '), { text: '', boundaryOffset: -1 });

// Verify decorate() keeps spaces as raw text, leaves edge punctuation uncolored (without data-group) while preserving .era-mark + data-sentence for Spine/Inspector.
(() => {
  const mkNode = (type, dataOrTag) => {
    const node = type === 3 ? { nodeType: 3, data: dataOrTag, length: dataOrTag.length, parentElement: null }
      : { nodeType: 1, tagName: dataOrTag.toUpperCase(), className: '', dataset: {}, childNodes: [], textContent: '', matches: () => false, closest: () => null,
          append(...items) { for (const it of items) { if (it.nodeType === 11) this.append(...it.childNodes); else { it.parentElement = this; this.childNodes.push(it); } } } };
    node.replaceWith = function (frag) {
      const idx = this.parentElement.childNodes.indexOf(this);
      const added = frag.nodeType === 11 ? frag.childNodes : [frag];
      for (const a of added) a.parentElement = this.parentElement;
      this.parentElement.childNodes.splice(idx, 1, ...added);
    };
    return node;
  };
  const ownerDocument = {
    createDocumentFragment: () => { const f = { nodeType: 11, childNodes: [], append(x) { this.childNodes.push(x); } }; return f; },
    createTextNode: s => mkNode(3, s),
    createElement: tag => mkNode(1, tag),
    createTreeWalker(root) {
      const flat = [];
      const walk = n => { for (const c of n.childNodes || []) { if (c.nodeType === 3) flat.push(c); else walk(c); } };
      walk(root);
      let i = 0;
      return { nextNode: () => (i < flat.length ? flat[i++] : null) };
    }
  };
  const sample = 'As he said, “From our childhood.”';
  const pEl = mkNode(1, 'p');
  pEl.ownerDocument = ownerDocument;
  pEl.append(ownerDocument.createTextNode(sample));
  const block = {
    groups: [
      { start: 0, end: 12, text: 'As he said, ' },
      { start: 12, end: sample.length, text: '“From our childhood.”' }
    ],
    predicates: [], core: [], signals: [],
    sentences: [{ start: 0, end: sample.length, text: sample }]
  };
  const ref = mkNode(1, 'a');
  ref.closest = selector => selector.includes('.footnote-link') ? ref : null;
  ref.append(ownerDocument.createTextNode('1'));
  pEl.childNodes.unshift(ref);
  ref.parentElement = pEl;
  block.core.push({ start: 0, end: sample.length, text: sample, role: 'subject' });
  decorate(pEl, block, 0);
  assert.equal(ref.childNodes[0].data, '1');
  assert(!pEl.childNodes.some(n => n.dataset?.core && /[\s,.“”]/u.test(n.textContent)));
  assert.equal(pEl.childNodes.filter(n => n.dataset?.groupStart).length, 1);
  const fullText = pEl.childNodes.filter(n => n !== ref).map(n => n.nodeType === 3 ? n.data : n.textContent).join('');
  assert.equal(fullText, sample);
  const g0 = pEl.childNodes.filter(n => n.nodeType === 1 && n.dataset.group === '0').map(n => n.textContent).join('');
  const g1 = pEl.childNodes.filter(n => n.nodeType === 1 && n.dataset.group === '1').map(n => n.textContent).join('');
  assert.equal(g0, 'Ashesaid');
  assert.equal(g1, 'Fromourchildhood');
  const commaNode = pEl.childNodes.find(n => n.nodeType === 3 && n.data === ',');
  assert(commaNode, 'trailing comma must stay an uncolored raw text node (zero extra spans)');
  assert(pEl.childNodes.some(n => n.nodeType === 3 && n.data === ' '), 'word spaces must stay uncolored raw text nodes');
  const openQuote = pEl.childNodes.find(n => n.nodeType === 1 && n.textContent === '“');
  assert(openQuote && openQuote.dataset.group === undefined && openQuote.dataset.groupStart === 'true', 'opening quote must stay uncolored and hold groupStart');
  const endPunct = pEl.childNodes.find(n => n.nodeType === 3 && n.data === '”');
  assert(endPunct, 'closing punctuation must stay an uncolored raw text node');
})();
assert.equal(locate('same same', 'same'), -1);
assert.equal(locate('one same two same end', 'same', 'two ', ' end'), 13);
assert.equal(locate('changed', 'old'), -1);
assert.equal(locate('a unique sentence', 'unique'), 2);
const good = { version: 'spacy-en-sm-3.8.0-r14', language: 'en', blocks: [{ groups: [{ start: 0, end: 5, text: 'hello' }], predicates: [], sentences: [{ start: 0, end: 5, text: 'hello' }], core: [{ start: 0, end: 5, text: 'hello', role: 'subject' }], signals: [] }] };
assert(!valid({ ...good, version: 'spacy-en-sm-3.8.0-r13' }, ['hello']));
assert(!valid({ ...good, version: 'spacy-en-sm-3.8.0-r12' }, ['hello']));
assert(!valid({ ...good, version: 'spacy-en-sm-3.8.0-r11' }, ['hello']));
assert(!valid({ ...good, version: 'spacy-en-sm-3.8.0-r10' }, ['hello']));
assert(!valid({ ...good, version: 'spacy-en-sm-3.8.0-r8' }, ['hello']));
assert(!valid({ ...good, version: 'spacy-en-sm-3.8.0-r6' }, ['hello']));
assert(!valid({ ...good, version: 'spacy-en-sm-3.8.0-r5' }, ['hello']));
assert(valid(good, ['hello']));
assert(!valid(good, ['world']));
assert(!valid({ ...good, blocks: [{ ...good.blocks[0], core: [{ start: 0, end: 5, text: 'hello', role: 'unknown' }] }] }, ['hello']));
assert(!valid({ ...good, blocks: [{ ...good.blocks[0], signals: [{ start: 0, end: 5, text: 'hello', kind: 'unknown' }] }] }, ['hello']));
good.blocks[0].groups[0].end = 50;
assert(!valid(good, ['hello']));
assert(!valid(null, []));
assert.equal(detectLanguage('Although the villagers cultivated crops, they depended on trade.'), 'en');
assert.equal(detectLanguage('Aunque los vecinos cultivaban verduras, dependían del mercado durante el invierno.'), 'es');
assert.equal(detectLanguage('¿Dónde vive tu hermana?'), 'es');
assert.equal(detectLanguage('Short note'), 'en');
const bundle = buildAiBundle({ title: 'Demo', language: 'es', goal: '¿Por qué esperó?', selection: 'Lucía esperó.', draftText: 'Mi nota', excerptsList: ['El tren salió.'], vocabulary: ['estación'], paragraphs: ['[P1] Lucía llegó.'] });
assert(bundle.includes('# Demo（西语）') && bundle.includes('¿Por qué esperó?') && bundle.includes('estación') && bundle.includes('[P1] Lucía llegó.'));
console.log('PASS: ambiguous/changed quotations rejected; contextual match; invalid and stale spans rejected; language detection and AI bundle verified.');
assert.throws(() => vocabTarget('word]] [[injection'));
assert.throws(() => vocabTarget('one two three four'));
assert.equal(vocabTarget('Reading'), 'reading');
assert.equal(vocabTarget('well-being'), 'well-being');
assert.equal(vocabTarget("don't"), "don't");
const raw = '---\ntitle: word\n---\n\nword and **word** and [[word]].';
const link = raw.indexOf('[[word]]');
const hits = linkCandidates(raw, 'word', { links: [{ position: { start: { offset: link }, end: { offset: link + 8 } } }] });
assert.deepEqual(JSON.parse(JSON.stringify(hits)), [{ start: 21, end: 25 }, { start: 32, end: 36 }]);
assert.throws(() => applyLinkPatch(raw + 'changed', hash(raw), 32, 'word', '[[word]]'));
assert.throws(() => applyLinkPatch(raw, hash(raw), 31, 'word', '[[word]]'));
const marked = applyLinkPatch(raw, hash(raw), 32, 'word', '[[word]]');
assert.equal(marked, '---\ntitle: word\n---\n\nword and **[[word]]** and [[word]].');
assert.equal(applyLinkPatch(marked, hash(marked), 32, '[[word]]', 'word'), raw);
console.log('PASS: safe vocabulary target, frontmatter/link exclusions, exact occurrence, concurrent edit rejection and reversible patch.');
(async () => {
  const plugin = new sandbox.module.exports();
  plugin.manifest = { dir: '.obsidian/plugins/english-reading-assistant' };
  const reads = [];
  plugin.app = { workspace: { on() {}, getLeavesOfType() { return []; } }, metadataCache: { on() {} }, vault: { on() {}, adapter: { exists: async () => false, read: async path => { reads.push(path); throw Error('Unexpected read'); }, getBasePath: () => '/test-vault' } } };
  await plugin.onload();
  assert.equal(plugin.hoverSource.id, 'english-reading-assistant');
  assert.equal(plugin.hoverSource.options.defaultMod, true);
  assert.equal(plugin.hoverSource.options.display, '精读');
  assert.equal(plugin.questions.length, 0);
  assert.equal(reads.length, 0);
  assert(plugin.pythonPath.includes('.runtime'));
  plugin.app.vault.adapter.exists = async path => path.endsWith('/runtime.json');
  plugin.app.vault.adapter.read = async () => JSON.stringify({ pythonPath: '/custom/python' });
  await plugin.onload();
  assert.equal(plugin.pythonPath, '/custom/python');
  console.log('PASS: clean install needs no personal question bank; explicit local Python configuration supported.');
  let saved = '';
  plugin.readyFile = async () => {};
  plugin.app.fileManager = { generateMarkdownLink: () => '[[article]]' };
  plugin.app.vault.adapter.exists = async () => true;
  plugin.app.vault.getAbstractFileByPath = () => null;
  plugin.app.vault.create = async (path, text) => { saved = text; return { path }; };
  const source = { path: 'article.md', basename: 'Article' };
  await plugin.appendNote(source, { text: '**Legacy answer**', quote: 'Old quote', before: 'a', after: 'b', question: '' }, 'source-hash');
  assert(saved.includes('> Old quote') && saved.includes('**Legacy answer**'));
  const decode = () => JSON.parse(Buffer.from(saved.match(/<!-- era:([A-Za-z0-9+/=]+) -->/)[1], 'base64').toString('utf8'));
  assert.equal(decode().excerpts[0].quote, 'Old quote');
  await plugin.appendNote(source, { text: '## Answer\n\n- Evidence', question: 'Why?', excerpts: [{ quote: 'First\nparagraph', before: '', after: '' }, { quote: 'Second passage', before: '', after: '' }] }, 'source-hash');
  assert(saved.includes('> First\n> paragraph\n\n> Second passage'));
  assert(saved.includes('## Answer\n\n- Evidence'));
  assert.equal(decode().excerpts.length, 2);
  assert.equal(decode().quote, 'First\nparagraph');
  console.log('PASS: legacy draft migration and multi-excerpt Markdown persist without losing formatting or source locators.');
  const original = noteEntries(saved)[0];
  assert(original.editable);
  assert.equal(original.text, '## Answer\n\n- Evidence');
  const updated = updatedEntry(original, { text: '**Revised**\n\n## Nested heading\n\nMore evidence.', question: 'Why?', excerpts: original.excerpts }, 'source-hash');
  assert.throws(() => replaceEntry(saved.replace('- Evidence', '- External edit'), original, updated));
  assert.throws(() => replaceEntry(original.original + original.original, original, updated));
  const other = '\n\n## An unrelated note\n\nKeep this verbatim.\n';
  const replaced = replaceEntry(saved + other, original, updated);
  assert(replaced.endsWith(other));
  assert.equal(noteEntries(replaced).length, 1);
  assert.equal(noteEntries(replaced)[0].text, '**Revised**\n\n## Nested heading\n\nMore evidence.');
  assert.equal(noteEntries(replaced)[0].id, original.id);
  assert.equal(noteEntries(saved.replace('问题：Why?', '问题：Changed externally'))[0].editable, false);
  const crlf = saved.replace(/\n/g, '\r\n');
  assert(noteEntries(crlf)[0].editable);
  assert.equal(noteEntries(crlf)[0].text, '## Answer\r\n\r\n- Evidence');
  const broken = saved.replace(/<!-- era:[A-Za-z0-9+/=]+ -->/, '<!-- era:invalid -->');
  assert.equal(noteEntries(broken).length, 0);
  console.log('PASS: saved-note updates reject conflicts/ambiguity, preserve other content, support Markdown headings and CRLF, and retain stable identity.');

  // End-to-end zero-Python engine routing & missing-pack / cloud-unconfigured errors
  const os = require('os'), pathMod = require('path');
  const tmpDir = fs.mkdtempSync(pathMod.join(os.tmpdir(), 'era-check-'));
  try {
    plugin.modelsDir = () => pathMod.join(tmpDir, 'models');
    plugin.secretsPath = () => pathMod.join(tmpDir, 'secrets.json');
    plugin.loadedModels = new Map();
    plugin.data.engineConfig = { engine: 'local' };
    let missingErr = null;
    try { await plugin.runAnalyzer(['She is reading.'], () => {}, 'en'); }
    catch (e) { missingErr = e; }
    assert.equal(missingErr?.code, 'PACK_MISSING');
    assert.equal(missingErr?.language, 'en');

    plugin.data.engineConfig = { engine: 'cloud', cloudBaseUrl: 'https://api.example.com/v1', cloudModel: 'demo' };
    let cloudErr = null;
    try { await plugin.runAnalyzer(['She is reading.'], () => {}, 'en'); }
    catch (e) { cloudErr = e; }
    assert.equal(cloudErr?.code, 'CLOUD_UNCONFIGURED');

    // Compact per-block cache serialization roundtrip & corruption guard
    const packedCloud = packBlockCompact(cloudBlock);
    const unpackedCloud = unpackBlockCompact(packedCloud, cloudSrc);
    assert(validBlock(unpackedCloud, cloudSrc));
    assert.deepEqual(unpackedCloud, cloudBlock);
    assert.equal(unpackBlockCompact(['bad'], cloudSrc), null);

    // If local exported packs exist in repo .local/models, test full import + zero-Python inference + .erac + multi-backend parity + worker pool!
    const enPack = pathMod.join(__dirname, '..', '.local', 'models', 'en-spacy-sm-3.8.0.era.gz');
    if (fs.existsSync(enPack)) {
      const enBytes = new Uint8Array(fs.readFileSync(enPack));
      await assert.rejects(() => plugin.importPackBuffer('es', enBytes), /英语分析包/);
      await plugin.importPackBuffer('en', enBytes);
      assert(plugin.packStatus('en').installed);
      plugin.data.engineConfig = { engine: 'local' };
      const sampleSent = 'A plan that looks simple may fail when the conditions change.';
      const out = await plugin.runAnalyzer([sampleSent], () => {}, 'en');
      assert(valid(out, [sampleSent], 'en'));
      assert.deepEqual(out.blocks[0].core.map(c => [c.role, c.text]), [['subject', 'A plan'], ['predicate', 'may fail']]);

      // Verify .erac cache auto-creation + corrupt .erac silent recovery
      const eracFile = plugin.eracPath('en');
      for (let i = 0; i < 40 && !fs.existsSync(eracFile); i++) await new Promise(r => setTimeout(r, 15));
      assert(fs.existsSync(eracFile), '.erac pre-packed cache should be written');
      plugin.loadedModels.clear();
      const fromErac = await plugin.getLoadedModel('en');
      assert.equal(JSON.stringify(spacyLite.analyze(fromErac, [sampleSent]).blocks), JSON.stringify(out.blocks));
      fs.writeFileSync(eracFile, Buffer.from('ERACcorrupt'));
      plugin.loadedModels.clear();
      const recovered = await plugin.getLoadedModel('en');
      assert.equal(JSON.stringify(spacyLite.analyze(recovered, [sampleSent]).blocks), JSON.stringify(out.blocks));

      // Verify Tier 3 pure-JS fallback == active WASM backend & worker pool teardown
      const jsModel = await spacyLite.loadModelFromGzipBytes(enBytes, { backend: 'js' });
      assert.equal(JSON.stringify(spacyLite.analyze(jsModel, [sampleSent]).blocks), JSON.stringify(out.blocks));
      const multiTexts = Array.from({ length: 6 }, () => sampleSent);
      const multiOut = await plugin.runAnalyzer(multiTexts, () => {}, 'en');
      assert.equal(multiOut.blocks.length, 6);
      assert.equal(JSON.stringify(multiOut.blocks[0]), JSON.stringify(out.blocks[0]));
      plugin.disposeAllWorkers();
      console.log('PASS: zero-Python WASM/JS engine, .erac cache recovery, worker pool, compact cache, pack validation, and guards verified.');
    } else {
      console.log('PASS: missing-pack, compact cache, and cloud-unconfigured guards verified (no .local/models packs in checkout).');
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
