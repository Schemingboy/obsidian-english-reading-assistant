'use strict';

/**
 * Syncs plugin/spacy-lite.js into the delimited inline block inside plugin/main.js
 * so Obsidian Community Plugins / BRAT only need main.js + styles.css + manifest.json.
 * Usage:
 *   node scripts/bundle-spacy-lite.js          # update plugin/main.js
 *   node scripts/bundle-spacy-lite.js --check  # verify plugin/main.js matches plugin/spacy-lite.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'plugin', 'spacy-lite.js');
const MAIN = path.join(ROOT, 'plugin', 'main.js');

const BEGIN = '// === BEGIN SPACY-LITE (generated from plugin/spacy-lite.js) ===';
const END = '// === END SPACY-LITE ===';

function buildBlock(source) {
  const cleaned = source.replace(/^'use strict';\r?\n+/, '').trimEnd();
  return `${BEGIN}\nconst __spacyLiteFactory = function () {\n  const module = { exports: {} };\n${cleaned}\n  return module.exports;\n};\nconst spacyLite = __spacyLiteFactory();\n${END}`;
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const src = fs.readFileSync(SRC, 'utf8');
  const mainSrc = fs.readFileSync(MAIN, 'utf8');
  const start = mainSrc.indexOf(BEGIN);
  const end = mainSrc.indexOf(END);
  if (start < 0 || end < 0 || end < start) {
    throw new Error('Missing BEGIN/END SPACY-LITE markers in plugin/main.js');
  }
  const block = buildBlock(src);
  const next = mainSrc.slice(0, start) + block + mainSrc.slice(end + END.length);
  if (checkOnly) {
    if (next !== mainSrc) {
      console.error('FAIL: plugin/main.js embedded spacy-lite is out of sync with plugin/spacy-lite.js. Run: node scripts/bundle-spacy-lite.js');
      process.exit(1);
    }
    console.log('PASS: plugin/main.js embedded spacy-lite matches plugin/spacy-lite.js.');
    return;
  }
  fs.writeFileSync(MAIN, next, 'utf8');
  console.log(`Updated embedded spacy-lite in plugin/main.js (${(Buffer.byteLength(next, 'utf8') / 1024).toFixed(1)} KB total).`);
}

main();
