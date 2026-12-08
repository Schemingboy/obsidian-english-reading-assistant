const { Plugin, FileView, PluginSettingTab, Setting, MarkdownRenderer, Component, Notice, TFile, Scope, Keymap, setIcon, requestUrl } = require('obsidian');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHash, randomUUID } = require('crypto');
const { setImmediate } = require('timers');

// === BEGIN SPACY-LITE (generated from plugin/spacy-lite.js) ===
const spacyLite = (function () {
  const module = { exports: {} };
/**
 * Pure-JS lightweight spaCy v3.8 inference engine & bilingual reading analyzer.
 * Zero external dependencies. Runs on Node.js, Electron (Obsidian Desktop), and WebView.
 */

const VERSIONS = { en: 'spacy-en-sm-3.8.0-r7', es: 'spacy-es-sm-3.8.0-r3' };
const COMPACT_WORDS = 8;
const MIN_MODIFIER_WORDS = 3;
const ERA_ABBREVIATIONS = new Set(['B.C.', 'A.D.', 'B.C.E.', 'C.E.']);

const EN_SIGNAL_PHRASES = [
  [['even', 'though'], 'contrast'],
  [['even', 'if'], 'condition'],
  [['in', 'spite', 'of'], 'contrast'],
  [['so', 'that'], 'cause'],
  [['as', 'soon', 'as'], 'time'],
  [['as', 'long', 'as'], 'condition']
];

const ES_SIGNAL_PHRASES = [
  [['sin', 'embargo'], 'contrast'],
  [['no', 'obstante'], 'contrast'],
  [['a', 'pesar', 'de'], 'contrast'],
  [['mientras', 'que'], 'contrast'],
  [['ya', 'que'], 'cause'],
  [['puesto', 'que'], 'cause'],
  [['por', 'lo', 'tanto'], 'cause'],
  [['por', 'eso'], 'cause'],
  [['as\u00ed', 'que'], 'cause'],
  [['antes', 'de', 'que'], 'time'],
  [['despu\u00e9s', 'de', 'que'], 'time'],
  [['hasta', 'que'], 'time'],
  [['a', 'menos', 'que'], 'condition'],
  [['siempre', 'que'], 'condition']
];

const EN_SIGNALS = {
  contrast: new Set(['although', 'though', 'whereas', 'however', 'nevertheless', 'nonetheless', 'yet', 'but', 'despite', 'instead']),
  cause: new Set(['because', 'since', 'therefore', 'thus', 'hence', 'consequently', 'so']),
  condition: new Set(['if', 'unless', 'whether', 'provided']),
  time: new Set(['when', 'whenever', 'while', 'before', 'after', 'until', 'till', 'once']),
  relative: new Set(['that', 'which', 'who', 'whom', 'whose', 'where', 'what'])
};

const ES_SIGNALS = {
  contrast: new Set(['aunque', 'pero', 'sino']),
  cause: new Set(['porque', 'pues', 'como']),
  condition: new Set(['si']),
  time: new Set(['cuando', 'mientras', 'apenas']),
  relative: new Set(['que', 'quien', 'quienes', 'cual', 'cuales', 'cuyo', 'cuya', 'cuyos', 'cuyas', 'donde'])
};

const EN_NUM_WORDS = new Set([
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight',
  'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen',
  'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'thirty', 'forty',
  'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundred', 'thousand',
  'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion',
  'septillion', 'octillion', 'nonillion', 'decillion', 'gajillion', 'bazillion',
  'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth',
  'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth',
  'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth',
  'twentieth', 'thirtieth', 'fortieth', 'fiftieth', 'sixtieth', 'seventieth',
  'eightieth', 'ninetieth', 'hundredth', 'thousandth', 'millionth', 'billionth',
  'trillionth', 'quadrillionth', 'quintillionth', 'sextillionth', 'septillionth',
  'octillionth', 'nonillionth', 'decillionth', 'gajillionth', 'bazillionth'
]);

const ES_NUM_WORDS = new Set([
  'cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho',
  'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'diecis\u00e9is',
  'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintid\u00f3s',
  'veintitr\u00e9s', 'veinticuatro', 'veinticinco', 'veintis\u00e9is', 'veintisiete',
  'veintiocho', 'veintinueve', 'treinta', 'cuarenta', 'cincuenta', 'sesenta',
  'setenta', 'ochenta', 'noventa', 'cien', 'mil', 'mill\u00f3n', 'bill\u00f3n', 'trill\u00f3n',
  'primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 's\u00e9ptimo',
  'octavo', 'noveno', 'd\u00e9cimo', 'und\u00e9cimo', 'duod\u00e9cimo', 'decimotercero',
  'decimocuarto', 'decimoquinto', 'decimosexto', 'decimos\u00e9ptimo', 'decimoctavo',
  'decimonoveno', 'vig\u00e9simo', 'trig\u00e9simo', 'cuadrag\u00e9simo', 'quincuag\u00e9simo',
  'sexag\u00e9simo', 'septuag\u00e9simo', 'octog\u00e9sima', 'nonag\u00e9sima', 'cent\u00e9sima',
  'mil\u00e9sima', 'millon\u00e9sima', 'billon\u00e9sima'
]);

const RE_ALPHA = /\p{L}/u;
const RE_UPPER = /\p{Lu}/u;
const RE_DIGIT = /^\p{Nd}+$/u;
const RE_CHAR_DIGIT = /\p{Nd}/u;
const RE_PUNCT = /^\p{P}+$/u;
const RE_SPACE = /^\s+$/u;
const RE_CHAR_SPACE = /\s/;
const RE_ALNUM = /[\p{L}\p{N}]/u;
const RE_COMBINING = /\p{M}/u;

let _utf8Enc = null;
let _utf8Dec = null;
function encodeUtf8(str) {
  if (typeof TextEncoder !== 'undefined') {
    if (!_utf8Enc) _utf8Enc = new TextEncoder();
    return _utf8Enc.encode(str);
  }
  return new Uint8Array(Buffer.from(str, 'utf8'));
}
function decodeUtf8(bytes) {
  if (typeof TextDecoder !== 'undefined') {
    if (!_utf8Dec) _utf8Dec = new TextDecoder('utf-8');
    return _utf8Dec.decode(bytes);
  }
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('utf8');
}

/* -------------------------------------------------------------------------- */
/* IEEE-754 Float16 LUT (65,536 entries -> fast, bit-exact fp16 -> float32)   */
/* -------------------------------------------------------------------------- */

const FP16_LUT = new Float32Array(65536);
(function buildFp16Lut() {
  const buf = new ArrayBuffer(4);
  const u32 = new Uint32Array(buf);
  const f32 = new Float32Array(buf);
  for (let h = 0; h < 65536; h++) {
    const sign = (h & 0x8000) << 16;
    const exp = (h >> 10) & 0x1f;
    const frac = h & 0x03ff;
    if (exp === 0) {
      if (frac === 0) {
        u32[0] = sign;
      } else {
        let e = -1;
        let m = frac;
        do { e++; m <<= 1; } while ((m & 0x0400) === 0);
        u32[0] = sign | ((127 - 15 - e) << 23) | ((m & 0x03ff) << 13);
      }
    } else if (exp === 31) {
      u32[0] = sign | 0x7f800000 | (frac << 13);
    } else {
      u32[0] = sign | ((exp + 112) << 23) | (frac << 13);
    }
    FP16_LUT[h] = f32[0];
  }
})();

/* -------------------------------------------------------------------------- */
/* Exact MurmurHash64A (spaCy StringStore) & MurmurHash3_x86_128_uint64 (Thinc) */
/* -------------------------------------------------------------------------- */

const MASK64 = 0xffffffffffffffffn;
const MASK32 = 0xffffffffn;
const M64A = 0xc6a4a7935bd1e995n;
const C1_M3 = 0x87c37b91114253d5n;
const C2_M3 = 0x4cf5ad432745937fn;
const F1_M3 = 0xff51afd7ed558ccdn;
const F2_M3 = 0xc4ceb9fe1a85ec53n;

function murmurHash64A(bytes, seed = 1n) {
  const len = bytes.length;
  let h = (BigInt(seed) ^ ((BigInt(len) * M64A) & MASK64)) & MASK64;
  const nblocks = len >> 3;
  for (let i = 0; i < nblocks; i++) {
    const o = i << 3;
    let k =
      BigInt(bytes[o]) |
      (BigInt(bytes[o + 1]) << 8n) |
      (BigInt(bytes[o + 2]) << 16n) |
      (BigInt(bytes[o + 3]) << 24n) |
      (BigInt(bytes[o + 4]) << 32n) |
      (BigInt(bytes[o + 5]) << 40n) |
      (BigInt(bytes[o + 6]) << 48n) |
      (BigInt(bytes[o + 7]) << 56n);
    k = (k * M64A) & MASK64;
    k ^= k >> 47n;
    k = (k * M64A) & MASK64;
    h ^= k;
    h = (h * M64A) & MASK64;
  }
  const tail = nblocks << 3;
  const rem = len & 7;
  if (rem > 0) {
    for (let j = rem - 1; j >= 0; j--) {
      h ^= BigInt(bytes[tail + j]) << BigInt(j * 8);
    }
    h = (h * M64A) & MASK64;
  }
  h ^= h >> 47n;
  h = (h * M64A) & MASK64;
  h ^= h >> 47n;
  return h;
}

function hashString64(str) {
  if (!str) return 0n;
  return murmurHash64A(encodeUtf8(str), 1n);
}

function getStringId(str, symbols, cache) {
  if (!str) return 0n;
  if (cache) {
    const hit = cache.get(str);
    if (hit !== undefined) return hit;
  }
  const sym = symbols[str];
  const id = sym !== undefined ? BigInt(sym) : hashString64(str);
  if (cache && cache.size < 65536) cache.set(str, id);
  return id;
}

function murmurHash3_x86_128_uint64(val, seed, out, offset) {
  const s = BigInt(seed >>> 0);
  let h1 = (val * C1_M3) & MASK64;
  h1 = ((h1 << 31n) | (h1 >> 33n)) & MASK64;
  h1 = (h1 * C2_M3) & MASK64;
  h1 ^= s;
  h1 ^= 8n;
  let h2 = s ^ 8n;
  h1 = (h1 + h2) & MASK64;
  h2 = (h2 + h1) & MASK64;

  h1 ^= h1 >> 33n;
  h1 = (h1 * F1_M3) & MASK64;
  h1 ^= h1 >> 33n;
  h1 = (h1 * F2_M3) & MASK64;
  h1 ^= h1 >> 33n;

  h2 ^= h2 >> 33n;
  h2 = (h2 * F1_M3) & MASK64;
  h2 ^= h2 >> 33n;
  h2 = (h2 * F2_M3) & MASK64;
  h2 ^= h2 >> 33n;

  h1 = (h1 + h2) & MASK64;
  h2 = (h2 + h1) & MASK64;

  out[offset] = Number(h1 & MASK32);
  out[offset + 1] = Number((h1 >> 32n) & MASK32);
  out[offset + 2] = Number(h2 & MASK32);
  out[offset + 3] = Number((h2 >> 32n) & MASK32);
}

/* -------------------------------------------------------------------------- */
/* Model Loading (.era.gz -> parsed in-memory model with Float32 tensors)     */
/* -------------------------------------------------------------------------- */

function decodeTensor(blobView, blobOffset, ref) {
  const byteStart = blobOffset + ref.offset;
  if (ref.dtype === 'f32') {
    return new Float32Array(
      blobView.buffer,
      blobView.byteOffset + byteStart,
      ref.length
    );
  }
  if (ref.dtype === 'f16') {
    const u16 = new Uint16Array(
      blobView.buffer,
      blobView.byteOffset + byteStart,
      ref.length
    );
    const out = new Float32Array(ref.length);
    for (let i = 0; i < ref.length; i++) out[i] = FP16_LUT[u16[i]];
    return out;
  }
  throw new Error(`Unsupported tensor dtype: ${ref.dtype}`);
}

function compileRegex(spec, extraFlags = '') {
  if (!spec || !spec.pattern) return null;
  const flags = [...new Set((spec.flags + extraFlags).split(''))].join('');
  return new RegExp(spec.pattern, flags);
}

function compileAttributeRuler(rules) {
  return (rules || []).map(rule => ({
    index: rule.index || 0,
    attrs: rule.attrs,
    patterns: rule.patterns.map(pat =>
      pat.map(tokSpec => {
        const checks = [];
        for (const [k, v] of Object.entries(tokSpec)) {
          if (typeof v === 'object' && v !== null) {
            if (v.IN) checks.push({ k, op: 'IN', val: new Set(v.IN) });
            if (v.NOT_IN) checks.push({ k, op: 'NOT_IN', val: new Set(v.NOT_IN) });
            if (v.REGEX) checks.push({ k, op: 'REGEX', val: new RegExp(v.REGEX, 'u') });
          } else {
            checks.push({ k, op: 'EQ', val: v });
          }
        }
        return checks;
      })
    )
  }));
}

function parseMove(name) {
  if (name === 'S') return { move: 0, label: '' };
  if (name === 'D') return { move: 1, label: '' };
  const dash = name.indexOf('-');
  const code = dash >= 0 ? name.slice(0, dash) : name;
  const label = dash >= 0 ? name.slice(dash + 1) : '';
  const move = code === 'S' ? 0 : code === 'D' ? 1 : code === 'L' ? 2 : code === 'R' ? 3 : 4;
  return { move, label };
}

function loadModelFromRawBytes(rawBytes) {
  const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
  if (bytes.length < 8 || bytes[0] !== 0x45 || bytes[1] !== 0x52 || bytes[2] !== 0x41 || bytes[3] !== 0x4d) {
    throw new Error('Invalid model pack magic (expected ERAM)');
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLen = dv.getUint32(4, true);
  const header = JSON.parse(decodeUtf8(bytes.subarray(8, 8 + headerLen)));
  if (header?.meta?.format !== 'era-spacy-lite-v1') {
    throw new Error(`Unsupported model pack format: ${header?.meta?.format}`);
  }
  const padLen = (-(8 + headerLen)) & 3;
  const blobOffset = 8 + headerLen + padLen;
  const decode = ref => decodeTensor(bytes, blobOffset, ref);

  // Tokenizer
  const tk = header.tokenizer;
  const rulesMap = new Map(Object.entries(tk.rules || {}));
  // Identify multi-token / space-containing special cases for post-pass (e.g., "EE. UU.")
  const multiSpecials = [];
  for (const [k, specs] of rulesMap) {
    if (/\s/.test(k) && !RE_SPACE.test(k)) {
      multiSpecials.push({ key: k, specs });
    }
  }
  multiSpecials.sort((a, b) => b.key.length - a.key.length);

  const tokenizer = {
    prefixRe: compileRegex(tk.prefix),
    suffixRe: compileRegex(tk.suffix),
    infixRe: compileRegex(tk.infix, 'g'),
    urlRe: compileRegex(tk.url),
    tokenRe: compileRegex(tk.token),
    rules: rulesMap,
    multiSpecials,
    normMap: tk.normMap || Object.create(null),
    cache: new Map()
  };

  // Tok2Vec
  const t2v = header.tok2vec;
  const tok2vec = {
    columns: t2v.columns,
    embeds: t2v.embeds.map(e => ({
      column: e.column,
      nV: e.nV,
      nO: e.nO,
      seed: e.seed >>> 0,
      E: decode(e.E)
    })),
    init: {
      maxout: {
        nO: t2v.init.maxout.nO,
        nP: t2v.init.maxout.nP,
        nI: t2v.init.maxout.nI,
        W: decode(t2v.init.maxout.W),
        b: decode(t2v.init.maxout.b)
      },
      ln: { G: decode(t2v.init.ln.G), b: decode(t2v.init.ln.b) }
    },
    pad: t2v.pad || 0,
    layers: t2v.layers.map(l => ({
      window: l.window,
      maxout: {
        nO: l.maxout.nO,
        nP: l.maxout.nP,
        nI: l.maxout.nI,
        W: decode(l.maxout.W),
        b: decode(l.maxout.b)
      },
      ln: { G: decode(l.ln.G), b: decode(l.ln.b) }
    }))
  };

  // Tagger or Morphologizer
  const tg = header.tagger;
  const tagger = {
    kind: tg.kind,
    labels: tg.labels,
    nO: tg.labels.length,
    nI: tg.W.shape[1],
    W: decode(tg.W),
    b: decode(tg.b)
  };

  // Parser
  const p = header.parser;
  const parser = {
    moves: p.moves.map(parseMove),
    unseenSet: new Set(p.unseenClasses || []),
    nF: p.nrFeature,
    nO: p.hiddenWidth,
    nP: p.maxoutPieces,
    t2l: {
      nO: p.tok2vecToLower.W.shape[0],
      nI: p.tok2vecToLower.W.shape[1],
      W: decode(p.tok2vecToLower.W),
      b: decode(p.tok2vecToLower.b)
    },
    lower: {
      W: decode(p.precompAffine.W),
      b: decode(p.precompAffine.b),
      pad: decode(p.precompAffine.pad)
    },
    upper: {
      nO: p.upper.W.shape[0],
      nI: p.upper.W.shape[1],
      W: decode(p.upper.W),
      b: decode(p.upper.b)
    }
  };

  return {
    meta: header.meta,
    language: header.meta.language,
    symbols: header.symbols || Object.create(null),
    stringIdCache: new Map(),
    tokenizer,
    tok2vec,
    tagger,
    parser,
    attributeRuler: compileAttributeRuler(header.attributeRuler)
  };
}

async function gunzipBytes(gzBytes) {
  const bytes = gzBytes instanceof Uint8Array ? gzBytes : new Uint8Array(gzBytes);
  if (typeof require === 'function') {
    try {
      const zlib = require('zlib');
      return new Uint8Array(zlib.gunzipSync(bytes));
    } catch { /* fall through to DecompressionStream */ }
  }
  if (typeof DecompressionStream === 'function') {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  throw new Error('No gzip decompression runtime available');
}

async function loadModelFromGzipBytes(gzBytes) {
  const raw = await gunzipBytes(gzBytes);
  return loadModelFromRawBytes(raw);
}

async function loadModelFromFile(filePath) {
  const fs = require('fs');
  const data = await fs.promises.readFile(filePath);
  if (data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b) {
    return loadModelFromGzipBytes(data);
  }
  return loadModelFromRawBytes(data);
}

/* -------------------------------------------------------------------------- */
/* Lexical Attributes & Exact spaCy Tokenizer                                 */
/* -------------------------------------------------------------------------- */

function wordShape(text) {
  const chars = Array.from(text);
  if (chars.length >= 100) return 'LONG';
  const shape = [];
  let last = '';
  let seq = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    let sc;
    if (RE_ALPHA.test(ch)) {
      sc = RE_UPPER.test(ch) ? 'X' : 'x';
    } else if (RE_CHAR_DIGIT.test(ch)) {
      sc = 'd';
    } else {
      sc = ch;
    }
    if (sc === last) {
      seq++;
    } else {
      seq = 0;
      last = sc;
    }
    if (seq < 4) shape.push(sc);
  }
  return shape.join('');
}

function isLikeNum(text, lang) {
  let s = text;
  if (s.startsWith('+') || s.startsWith('-') || s.startsWith('\u00b1') || s.startsWith('~')) {
    s = s.slice(1);
  }
  s = s.replace(/[,.]/g, '');
  if (s && RE_DIGIT.test(s)) return true;
  const slash = s.indexOf('/');
  if (slash > 0 && s.indexOf('/', slash + 1) === -1) {
    const a = s.slice(0, slash), b = s.slice(slash + 1);
    if (a && b && RE_DIGIT.test(a) && RE_DIGIT.test(b)) return true;
  }
  const low = s.toLowerCase();
  if (lang === 'en') {
    if (EN_NUM_WORDS.has(low)) return true;
    if (low.length > 2 && (low.endsWith('st') || low.endsWith('nd') || low.endsWith('rd') || low.endsWith('th'))) {
      if (RE_DIGIT.test(low.slice(0, -2))) return true;
    }
  } else if (lang === 'es') {
    if (ES_NUM_WORDS.has(low)) return true;
  }
  return false;
}

function findAffixLen(re, str) {
  if (!re) return 0;
  const m = re.exec(str);
  return m ? m[0].length : 0;
}

function tokenizeSpan(tk, span, out) {
  const direct = tk.rules.get(span);
  if (direct) {
    for (let i = 0; i < direct.length; i++) out.push(direct[i]);
    return;
  }
  const cached = tk.cache.get(span);
  if (cached) {
    for (let i = 0; i < cached.length; i++) out.push(cached[i]);
    return;
  }

  const startLen = out.length;
  const prefixes = [];
  const suffixes = [];
  let s = span;
  let lastSize = 0;
  let hasSpecial = false;

  while (s && s.length !== lastSize) {
    if (tk.tokenRe && tk.tokenRe.test(s)) break;
    if (tk.rules.has(s)) { hasSpecial = true; break; }
    lastSize = s.length;
    const preLen = findAffixLen(tk.prefixRe, s);
    let prefix = '', minusPre = s;
    if (preLen !== 0) {
      prefix = s.slice(0, preLen);
      minusPre = s.slice(preLen);
      if (minusPre && tk.rules.has(minusPre)) {
        s = minusPre;
        prefixes.push(prefix);
        hasSpecial = true;
        break;
      }
    }
    const sufLen = findAffixLen(tk.suffixRe, s.slice(preLen));
    let suffix = '', minusSuf = s;
    if (sufLen !== 0) {
      suffix = s.slice(s.length - sufLen);
      minusSuf = s.slice(0, s.length - sufLen);
      if (minusSuf && tk.rules.has(minusSuf)) {
        s = minusSuf;
        suffixes.push(suffix);
        hasSpecial = true;
        break;
      }
    }
    if (preLen && sufLen && preLen + sufLen <= s.length) {
      s = s.slice(preLen, s.length - sufLen);
      prefixes.push(prefix);
      suffixes.push(suffix);
    } else if (preLen) {
      s = minusPre;
      prefixes.push(prefix);
    } else if (sufLen) {
      s = minusSuf;
      suffixes.push(suffix);
    }
  }

  for (let i = 0; i < prefixes.length; i++) out.push({ o: prefixes[i] });
  if (s) {
    const spec = tk.rules.get(s);
    if (spec) {
      hasSpecial = true;
      for (let i = 0; i < spec.length; i++) out.push(spec[i]);
    } else if ((tk.tokenRe && tk.tokenRe.test(s)) || (tk.urlRe && tk.urlRe.test(s))) {
      out.push({ o: s });
    } else if (!tk.infixRe) {
      out.push({ o: s });
    } else {
      tk.infixRe.lastIndex = 0;
      const matches = [];
      let m;
      while ((m = tk.infixRe.exec(s)) !== null) {
        matches.push([m.index, m.index + m[0].length]);
        if (m[0].length === 0) tk.infixRe.lastIndex++;
      }
      if (!matches.length) {
        out.push({ o: s });
      } else {
        let pos = 0;
        for (let i = 0; i < matches.length; i++) {
          const [a, b] = matches[i];
          if (a === 0) continue;
          if (a !== pos) out.push({ o: s.slice(pos, a) });
          if (a !== b) out.push({ o: s.slice(a, b) });
          pos = b;
        }
        if (pos < s.length) out.push({ o: s.slice(pos) });
      }
    }
  }
  for (let i = suffixes.length - 1; i >= 0; i--) out.push({ o: suffixes[i] });

  if (!hasSpecial && tk.cache.size < 16384) {
    tk.cache.set(span, out.slice(startLen));
  }
}

function tokenize(model, text) {
  const tk = model.tokenizer;
  const lang = model.language;
  if (!text) return [];
  const rawTokens = [];
  let inWs = RE_CHAR_SPACE.test(text[0]);
  let start = 0;
  const len = text.length;

  for (let i = 0; i < len; i++) {
    const ch = text[i];
    const ws = RE_CHAR_SPACE.test(ch);
    if (ws !== inWs) {
      if (start < i) {
        const span = text.slice(start, i);
        const before = rawTokens.length;
        tokenizeSpan(tk, span, rawTokens);
        let curIdx = start;
        for (let k = before; k < rawTokens.length; k++) {
          rawTokens[k] = {
            text: rawTokens[k].o,
            normOverride: rawTokens[k].n,
            idx: curIdx,
            spacy: false
          };
          curIdx += rawTokens[k].text.length;
        }
      }
      if (ch === ' ') {
        if (rawTokens.length > 0) rawTokens[rawTokens.length - 1].spacy = true;
        start = i + 1;
      } else {
        start = i;
      }
      inWs = !inWs;
    }
  }
  if (start < len) {
    const span = text.slice(start);
    const before = rawTokens.length;
    tokenizeSpan(tk, span, rawTokens);
    let curIdx = start;
    for (let k = before; k < rawTokens.length; k++) {
      rawTokens[k] = {
        text: rawTokens[k].o,
        normOverride: rawTokens[k].n,
        idx: curIdx,
        spacy: false
      };
      curIdx += rawTokens[k].text.length;
    }
    if (rawTokens.length > 0) {
      rawTokens[rawTokens.length - 1].spacy = text[len - 1] === ' ' && !inWs;
    }
  }

  // Apply multi-token special cases containing spaces (e.g., ES "EE. UU.")
  if (tk.multiSpecials.length > 0 && rawTokens.length > 1) {
    for (const ms of tk.multiSpecials) {
      if (!text.includes(ms.key)) continue;
      let i = 0;
      while (i < rawTokens.length) {
        let joined = '';
        let j = i;
        while (j < rawTokens.length && joined.length < ms.key.length) {
          joined += rawTokens[j].text + (rawTokens[j].spacy ? ' ' : '');
          const trimmed = joined.endsWith(' ') && !ms.key.endsWith(' ') ? joined.slice(0, -1) : joined;
          if (trimmed === ms.key) {
            const origIdx = rawTokens[i].idx;
            const origSpacy = rawTokens[j].spacy;
            let cur = origIdx;
            const repl = ms.specs.map((sp, idx) => {
              const t = {
                text: sp.o,
                normOverride: sp.n,
                idx: cur,
                spacy: idx === ms.specs.length - 1 ? origSpacy : false
              };
              cur += sp.o.length;
              return t;
            });
            rawTokens.splice(i, j - i + 1, ...repl);
            i += repl.length - 1;
            break;
          }
          j++;
        }
        i++;
      }
    }
  }

  const normMap = tk.normMap;
  const tokens = new Array(rawTokens.length);
  for (let i = 0; i < rawTokens.length; i++) {
    const rt = rawTokens[i];
    const t = rt.text;
    const lower = t.toLowerCase();
    const norm = rt.normOverride !== undefined
      ? rt.normOverride
      : (Object.prototype.hasOwnProperty.call(normMap, t) ? normMap[t] : lower);
    const cps = Array.from(t);
    const prefix = cps[0] || '';
    const suffix = cps.length <= 3 ? t : cps.slice(-3).join('');
    const isSpace = RE_SPACE.test(t);
    const isPunct = !isSpace && RE_PUNCT.test(t);
    tokens[i] = {
      i,
      text: t,
      idx: rt.idx,
      endIdx: rt.idx + t.length,
      spacy: rt.spacy,
      lower,
      norm,
      prefix,
      suffix,
      shape: wordShape(t),
      isSpace,
      isPunct,
      likeNum: isLikeNum(t, lang),
      pos: '',
      tag: '',
      morph: Object.create(null),
      dep: '',
      head: i,
      leftEdge: i,
      rightEdge: i,
      sentStart: 0, // 0 unknown, 1 is_sent_start, -1 cannot_sent_start
      children: []
    };
  }
  return tokens;
}

/* -------------------------------------------------------------------------- */
/* Neural Primitives (HashEmbed, Maxout, LayerNorm, ExpandWindow, Linear)     */
/* -------------------------------------------------------------------------- */

function runMaxout(X, nRows, layer) {
  const { nO, nP, nI, W, b } = layer;
  const out = new Float32Array(nRows * nO);
  const strideO = nP * nI;
  const nI4 = nI & ~3;
  for (let r = 0; r < nRows; r++) {
    const xBase = r * nI;
    const oBase = r * nO;
    for (let o = 0; o < nO; o++) {
      let best = -Infinity;
      const wOBase = o * strideO;
      const bOBase = o * nP;
      for (let p = 0; p < nP; p++) {
        let s0 = b[bOBase + p], s1 = 0, s2 = 0, s3 = 0;
        const wBase = wOBase + p * nI;
        let k = 0;
        for (; k < nI4; k += 4) {
          s0 += X[xBase + k] * W[wBase + k];
          s1 += X[xBase + k + 1] * W[wBase + k + 1];
          s2 += X[xBase + k + 2] * W[wBase + k + 2];
          s3 += X[xBase + k + 3] * W[wBase + k + 3];
        }
        let sum = s0 + s1 + s2 + s3;
        for (; k < nI; k++) sum += X[xBase + k] * W[wBase + k];
        if (sum > best) best = sum;
      }
      out[oBase + o] = best;
    }
  }
  return out;
}

function runLayerNormInPlace(X, nRows, width, ln) {
  const { G, b } = ln;
  const invW = 1 / width;
  for (let r = 0; r < nRows; r++) {
    const base = r * width;
    let sum = 0;
    for (let j = 0; j < width; j++) sum += X[base + j];
    const mu = sum * invW;
    let sq = 0;
    for (let j = 0; j < width; j++) {
      const d = X[base + j] - mu;
      sq += d * d;
    }
    const invStd = 1 / Math.sqrt(sq * invW + 1e-8);
    for (let j = 0; j < width; j++) {
      X[base + j] = (X[base + j] - mu) * invStd * G[j] + b[j];
    }
  }
}

function expandWindow(X, nRows, width, windowSize) {
  const nCols = 2 * windowSize + 1;
  const outWidth = nCols * width;
  const out = new Float32Array(nRows * outWidth);
  for (let r = 0; r < nRows; r++) {
    const dstRow = r * outWidth;
    for (let w = -windowSize; w <= windowSize; w++) {
      const srcRow = r + w;
      if (srcRow >= 0 && srcRow < nRows) {
        const srcBase = srcRow * width;
        const dstBase = dstRow + (w + windowSize) * width;
        for (let j = 0; j < width; j++) out[dstBase + j] = X[srcBase + j];
      }
    }
  }
  return out;
}

function runTok2Vec(model, tokens) {
  const T = tokens.length;
  const t2v = model.tok2vec;
  const width = t2v.init.maxout.nO;
  if (T === 0) return new Float32Array(0);

  // 1. Extract 6 feature columns (uint64 BigInt) & HashEmbed -> concat (T, 576)
  const totalEmbedW = t2v.embeds.reduce((s, e) => s + e.nO, 0);
  const concat = new Float32Array(T * totalEmbedW);
  const hashes = new Uint32Array(4);
  let colOffset = 0;

  for (let c = 0; c < t2v.embeds.length; c++) {
    const emb = t2v.embeds[c];
    const colName = t2v.columns[emb.column];
    const { nV, nO, seed, E } = emb;
    for (let t = 0; t < T; t++) {
      const tok = tokens[t];
      let id;
      if (colName === 'NORM') id = getStringId(tok.norm, model.symbols, model.stringIdCache);
      else if (colName === 'PREFIX') id = getStringId(tok.prefix, model.symbols, model.stringIdCache);
      else if (colName === 'SUFFIX') id = getStringId(tok.suffix, model.symbols, model.stringIdCache);
      else if (colName === 'SHAPE') id = getStringId(tok.shape, model.symbols, model.stringIdCache);
      else if (colName === 'SPACY') id = tok.spacy ? 1n : 0n;
      else if (colName === 'IS_SPACE') id = tok.isSpace ? 1n : 0n;
      else id = 0n;

      murmurHash3_x86_128_uint64(id, seed, hashes, 0);
      const r0 = (hashes[0] % nV) * nO;
      const r1 = (hashes[1] % nV) * nO;
      const r2 = (hashes[2] % nV) * nO;
      const r3 = (hashes[3] % nV) * nO;
      const dst = t * totalEmbedW + colOffset;
      for (let j = 0; j < nO; j++) {
        concat[dst + j] = E[r0 + j] + E[r1 + j] + E[r2 + j] + E[r3 + j];
      }
    }
    colOffset += nO;
  }

  // 2. Init maxout + layernorm -> (T, 96)
  let h = runMaxout(concat, T, t2v.init.maxout);
  runLayerNormInPlace(h, T, width, t2v.init.ln);

  // 3. Pad = 4 rows of zeros before and after sequence (with_array(..., pad=4))
  const pad = t2v.pad;
  const paddedRows = T + 2 * pad;
  let seq = new Float32Array(paddedRows * width);
  seq.set(h, pad * width);

  // 4. Residual(expand_window >> maxout >> layernorm) x 4
  for (let l = 0; l < t2v.layers.length; l++) {
    const layer = t2v.layers[l];
    const win = expandWindow(seq, paddedRows, width, layer.window);
    const out = runMaxout(win, paddedRows, layer.maxout);
    runLayerNormInPlace(out, paddedRows, width, layer.ln);
    for (let i = 0; i < seq.length; i++) seq[i] += out[i];
  }

  // 5. Unpad -> (T, 96)
  return seq.subarray(pad * width, (pad + T) * width);
}

/* -------------------------------------------------------------------------- */
/* Tagger (EN) & Morphologizer (ES)                                           */
/* -------------------------------------------------------------------------- */

function parseMorphString(morphStr) {
  const out = Object.create(null);
  if (!morphStr || morphStr === '_') return out;
  const parts = morphStr.split('|');
  for (let i = 0; i < parts.length; i++) {
    const eq = parts[i].indexOf('=');
    if (eq > 0) {
      const k = parts[i].slice(0, eq);
      const v = parts[i].slice(eq + 1);
      out[k] = v.split(',');
    }
  }
  return out;
}

function runTaggerOrMorph(model, tokens, tokvecs) {
  const tg = model.tagger;
  const { nO, nI, W, b, labels, kind } = tg;
  const T = tokens.length;

  for (let t = 0; t < T; t++) {
    const xBase = t * nI;
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let o = 0; o < nO; o++) {
      let sum = b[o];
      const wBase = o * nI;
      for (let k = 0; k < nI; k++) sum += tokvecs[xBase + k] * W[wBase + k];
      if (sum > bestScore) {
        bestScore = sum;
        bestIdx = o;
      }
    }
    const label = labels[bestIdx];
    if (kind === 'tagger') {
      tokens[t].tag = label;
    } else {
      // Morphologizer label e.g. "POS=VERB|Mood=Ind|Number=Sing|Person=3|Tense=Pres|VerbForm=Fin"
      const m = parseMorphString(label);
      if (m.POS && m.POS[0]) {
        tokens[t].pos = m.POS[0];
        delete m.POS;
      }
      tokens[t].morph = m;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Reading Era Sentences (EN pre-parser sentence-start constraints)           */
/* -------------------------------------------------------------------------- */

function readingEraSentences(tokens) {
  for (let i = 1; i < tokens.length; i++) {
    const prev = tokens[i - 1];
    const tok = tokens[i];
    if (ERA_ABBREVIATIONS.has(tok.text.toUpperCase())) {
      tok.sentStart = -1;
    }
    if (
      ERA_ABBREVIATIONS.has(prev.text.toUpperCase()) &&
      i >= 2 &&
      tokens[i - 2].likeNum &&
      tok.text.length > 0 &&
      RE_UPPER.test(Array.from(tok.text)[0])
    ) {
      tok.sentStart = 1;
    }
  }
}

/* -------------------------------------------------------------------------- */
/* TransitionBasedParser (ArcEager + Deprojectivize + Sentence Boundaries)    */
/* -------------------------------------------------------------------------- */

function runParser(model, tokens, tokvecs) {
  const T = tokens.length;
  if (T === 0) return;
  const P = model.parser;
  const { nF, nO, nP, t2l, lower, upper, moves, unseenSet } = P;
  const nMoves = moves.length;

  // 1. tok2vec_to_lower: (T, 96) -> (T, 64)
  const X = new Float32Array(T * t2l.nO);
  for (let t = 0; t < T; t++) {
    const src = t * t2l.nI;
    const dst = t * t2l.nO;
    for (let o = 0; o < t2l.nO; o++) {
      let sum = t2l.b[o];
      const wBase = o * t2l.nI;
      for (let k = 0; k < t2l.nI; k++) sum += tokvecs[src + k] * t2l.W[wBase + k];
      X[dst + o] = sum;
    }
  }

  // 2. PrecomputableAffine: cached[t] = X[t] @ W_lower.T, shape (T, nF * nO * nP)
  const strideF = nO * nP; // 128
  const strideTok = nF * strideF; // 1024
  const nI = t2l.nO; // 64
  const nI4 = nI & ~3;
  const cached = new Float32Array(T * strideTok);
  const lW = lower.W;
  for (let t = 0; t < T; t++) {
    const xBase = t * nI;
    const cBase = t * strideTok;
    for (let j = 0; j < strideTok; j++) {
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      const wBase = j * nI;
      let k = 0;
      for (; k < nI4; k += 4) {
        s0 += X[xBase + k] * lW[wBase + k];
        s1 += X[xBase + k + 1] * lW[wBase + k + 1];
        s2 += X[xBase + k + 2] * lW[wBase + k + 2];
        s3 += X[xBase + k + 3] * lW[wBase + k + 3];
      }
      let sum = s0 + s1 + s2 + s3;
      for (; k < nI; k++) sum += X[xBase + k] * lW[wBase + k];
      cached[cBase + j] = sum;
    }
  }

  // 3. ArcEager StateC
  const heads = new Int32Array(T).fill(-1);
  const stack = [];
  const rebuffer = [];
  let bi = 0;
  const unshiftable = new Uint8Array(T);
  const sentStarts = new Uint8Array(T); // 1 = is_sent_start, 2 = cannot_sent_start
  for (let i = 0; i < T; i++) {
    if (tokens[i].sentStart === 1) sentStarts[i] = 1;
    else if (tokens[i].sentStart === -1) sentStarts[i] = 2;
  }
  // leftArcs[head] = [{head, child, label}, ...], rightArcs[head] = [...]
  const leftArcs = Array.from({ length: T }, () => []);
  const rightArcs = Array.from({ length: T }, () => []);

  const S = idx => (idx < 0 || idx >= stack.length ? -1 : stack[stack.length - 1 - idx]);
  const B = idx => {
    if (idx < 0) return -1;
    if (idx < rebuffer.length) return rebuffer[rebuffer.length - 1 - idx];
    const pos = bi + (idx - rebuffer.length);
    return pos >= T ? -1 : pos;
  };
  const bufLen = () => (T - bi) + rebuffer.length;
  const isSentStart = w => (w >= 0 && w < T ? sentStarts[w] === 1 : false);
  const cannotSentStart = w => (w >= 0 && w < T ? sentStarts[w] === 2 : false);
  const nthChild = (arrs, head, idx) => {
    if (head < 0 || head >= T || idx < 1) return -1;
    const list = arrs[head];
    let count = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].child !== -1) {
        count++;
        if (count === idx) return list[i].child;
      }
    }
    return -1;
  };
  const delArc = (h, c) => {
    const list = h > c ? leftArcs[h] : rightArcs[h];
    if (!list.length) return;
    const last = list[list.length - 1];
    if (last.head === h && last.child === c) {
      list.pop();
      return;
    }
    for (let i = 0; i < list.length - 1; i++) {
      if (list[i].head === h && list[i].child === c) {
        list[i].head = -1;
        list[i].child = -1;
        list[i].label = '';
        break;
      }
    }
  };
  const addArc = (h, c, label) => {
    if (heads[c] >= 0) delArc(heads[c], c);
    const arc = { head: h, child: c, label };
    if (h > c) leftArcs[h].push(arc);
    else rightArcs[h].push(arc);
    heads[c] = h;
  };
  const push = () => {
    let b0;
    if (rebuffer.length) b0 = rebuffer.pop();
    else { b0 = bi; bi++; }
    stack.push(b0);
  };
  const unshift = () => {
    const s0 = stack.pop();
    unshiftable[s0] = 1;
    rebuffer.push(s0);
  };

  const ctxIds = new Int32Array(nF);
  const stateVec = new Float32Array(strideF);
  const hidden = new Float32Array(nO);
  const scores = new Float32Array(nMoves);
  const validMoveType = new Uint8Array(5);
  const lB = lower.b;
  const lPad = lower.pad;
  const uW = upper.W;
  const uB = upper.b;

  let guard = 0;
  const maxSteps = T * 8 + 64;
  while ((stack.length > 0 || bufLen() > 0) && guard++ < maxSteps) {
    const b0 = B(0), b1 = B(1), s0 = S(0), s1 = S(1), s2 = S(2);
    ctxIds[0] = b0;
    ctxIds[1] = b1;
    ctxIds[2] = s0;
    ctxIds[3] = s1;
    ctxIds[4] = s2;
    ctxIds[5] = nthChild(leftArcs, b0, 1);
    ctxIds[6] = nthChild(leftArcs, s0, 1);
    ctxIds[7] = nthChild(rightArcs, s0, 1);

    stateVec.set(lB);
    for (let f = 0; f < nF; f++) {
      const id = ctxIds[f];
      const fOff = f * strideF;
      if (id < 0) {
        for (let j = 0; j < strideF; j++) stateVec[j] += lPad[fOff + j];
      } else {
        const base = id * strideTok + fOff;
        for (let j = 0; j < strideF; j++) stateVec[j] += cached[base + j];
      }
    }
    for (let o = 0; o < nO; o++) {
      const a = stateVec[o * 2], bVal = stateVec[o * 2 + 1];
      hidden[o] = a >= bVal ? a : bVal;
    }

    // Valid action types: 0=SHIFT, 1=REDUCE, 2=LEFT, 3=RIGHT, 4=BREAK
    const sDepth = stack.length;
    const bLen = bufLen();
    validMoveType[0] = (sDepth === 0) ? 1 : (bLen < 2 || isSentStart(b0) || unshiftable[b0]) ? 0 : 1;
    validMoveType[1] = (sDepth === 0) ? 0 : (bLen === 0) ? 1 : (sDepth === 1 && cannotSentStart(b0)) ? 0 : 1;
    validMoveType[2] = (sDepth === 0 || bLen === 0 || isSentStart(b0)) ? 0 : 1;
    validMoveType[3] = (sDepth === 0 || bLen === 0 || isSentStart(b0)) ? 0 : 1;
    validMoveType[4] = (bLen < 2 || b1 !== b0 + 1 || isSentStart(b1) || cannotSentStart(b1)) ? 0 : 1;

    // Score only valid moves (identical argmax, saves work)
    let bestClass = -1;
    let bestScore = -Infinity;
    for (let c = 0; c < nMoves; c++) {
      const mv = moves[c];
      if (!validMoveType[mv.move]) continue;
      if (mv.label === 'subtok' && (mv.move === 2 || mv.move === 3) && s0 !== b0 - 1) continue;
      if (unseenSet.size && unseenSet.has(c)) continue;
      let sum = uB[c];
      const wBase = c * nO;
      for (let k = 0; k < nO; k++) sum += uW[wBase + k] * hidden[k];
      scores[c] = sum;
      if (bestClass === -1 || sum > bestScore) {
        bestScore = sum;
        bestClass = c;
      }
    }
    if (bestClass === -1) break;

    const chosen = moves[bestClass];
    if (chosen.move === 0) {
      push();
    } else if (chosen.move === 1) {
      if (heads[s0] >= 0 || stack.length === 1) stack.pop();
      else unshift();
    } else if (chosen.move === 2) {
      addArc(b0, s0, chosen.label);
      if (b0 >= 0) unshiftable[b0] = 0;
      stack.pop();
    } else if (chosen.move === 3) {
      addArc(s0, b0, chosen.label);
      push();
    } else {
      sentStarts[b1] = 1;
    }
  }

  // 4. Write arcs to tokens (ArcEager.set_annotations)
  for (let i = 0; i < T; i++) {
    tokens[i].head = i;
    tokens[i].dep = 'ROOT';
  }
  for (let h = 0; h < T; h++) {
    for (const arc of leftArcs[h]) {
      if (arc.head !== -1 && arc.child !== -1) {
        tokens[arc.child].head = arc.head;
        tokens[arc.child].dep = arc.label;
      }
    }
    for (const arc of rightArcs[h]) {
      if (arc.head !== -1 && arc.child !== -1) {
        tokens[arc.child].head = arc.head;
        tokens[arc.child].dep = arc.label;
      }
    }
  }
  for (let i = 0; i < T; i++) {
    if (tokens[i].head === i) tokens[i].dep = 'ROOT';
  }

  setChildrenFromHeads(tokens);
  deprojectivize(tokens);
}

function setChildrenFromHeads(tokens) {
  const T = tokens.length;
  for (let i = 0; i < T; i++) {
    tokens[i].leftEdge = i;
    tokens[i].rightEdge = i;
    tokens[i].children = [];
  }
  for (let i = 0; i < T; i++) {
    if (tokens[i].head !== i) {
      tokens[tokens[i].head].children.push(tokens[i]);
    }
  }

  let loopCount = 0;
  let headsWithinSents = false;
  while (!headsWithinSents) {
    for (let i = 0; i < T; i++) {
      const child = tokens[i];
      const head = tokens[child.head];
      if (child.leftEdge < head.leftEdge) head.leftEdge = child.leftEdge;
      if (child.rightEdge > head.rightEdge) head.rightEdge = child.rightEdge;
    }
    for (let i = T - 1; i >= 0; i--) {
      const child = tokens[i];
      const head = tokens[child.head];
      if (child.rightEdge > head.rightEdge) head.rightEdge = child.rightEdge;
      if (child.leftEdge < head.leftEdge) head.leftEdge = child.leftEdge;
    }
    const starts = new Set();
    for (let i = 0; i < T; i++) {
      if (tokens[i].head === i) starts.add(tokens[i].leftEdge);
    }
    headsWithinSents = true;
    let currStart = 0;
    for (let i = 0; i < T; i++) {
      if ((i > 0 && starts.has(i)) || i === T - 1) {
        const currEnd = i;
        for (let j = currStart; j < currEnd; j++) {
          if (tokens[j].head < currStart || tokens[j].head >= currEnd + 1) {
            headsWithinSents = false;
            break;
          }
        }
        if (!headsWithinSents) break;
        currStart = i;
      }
    }
    if (loopCount > 10) break;
    loopCount++;
  }

  for (let i = 0; i < T; i++) tokens[i].sentStart = -1;
  for (let i = 0; i < T; i++) {
    if (tokens[i].head === i) tokens[tokens[i].leftEdge].sentStart = 1;
  }
  if (T > 0) tokens[0].sentStart = 1;
}

function deprojectivize(tokens) {
  let changed = false;
  for (let i = 0; i < tokens.length; i++) {
    const dep = tokens[i].dep;
    const sep = dep.indexOf('||');
    if (sep >= 0) {
      const newLabel = dep.slice(0, sep);
      const headLabel = dep.slice(sep + 2);
      const tok = tokens[i];
      let newHead = tokens[tok.head];
      let queue = [newHead];
      let found = false;
      while (queue.length && !found) {
        const nextQueue = [];
        for (let q = 0; q < queue.length && !found; q++) {
          const children = queue[q].children;
          for (let c = 0; c < children.length; c++) {
            const ch = children[c];
            if (ch.isSpace || ch === tok) continue;
            if (ch.dep === headLabel) {
              newHead = ch;
              found = true;
              break;
            }
            nextQueue.push(ch);
          }
        }
        queue = nextQueue;
      }
      tok.head = newHead.i;
      tok.dep = newLabel;
      changed = true;
    }
  }
  if (changed) setChildrenFromHeads(tokens);
}

/* -------------------------------------------------------------------------- */
/* AttributeRuler (PTB Tag -> UPOS & Morph for EN; UPOS -> Tag for ES)        */
/* -------------------------------------------------------------------------- */

function tokenMatchesSpec(tok, checks) {
  for (let i = 0; i < checks.length; i++) {
    const { k, op, val } = checks[i];
    let actual;
    if (k === 'TAG') actual = tok.tag;
    else if (k === 'POS') actual = tok.pos;
    else if (k === 'LOWER') actual = tok.lower;
    else if (k === 'DEP') actual = tok.dep;
    else if (k === 'IS_SPACE') actual = tok.isSpace;
    else if (k === 'TEXT' || k === 'ORTH') actual = tok.text;
    else return false;

    if (op === 'EQ') { if (actual !== val) return false; }
    else if (op === 'IN') { if (!val.has(actual)) return false; }
    else if (op === 'NOT_IN') { if (val.has(actual)) return false; }
    else if (op === 'REGEX') { if (!val.test(String(actual))) return false; }
  }
  return true;
}

function runAttributeRuler(model, tokens) {
  const rules = model.attributeRuler;
  if (!rules || !rules.length) return;
  const T = tokens.length;
  for (let r = 0; r < rules.length; r++) {
    const rule = rules[r];
    for (let p = 0; p < rule.patterns.length; p++) {
      const pat = rule.patterns[p];
      const plen = pat.length;
      for (let i = 0; i <= T - plen; i++) {
        let ok = true;
        for (let k = 0; k < plen; k++) {
          if (!tokenMatchesSpec(tokens[i + k], pat[k])) { ok = false; break; }
        }
        if (ok) {
          const target = tokens[i + rule.index];
          if (target) {
            if (rule.attrs.POS !== undefined) target.pos = rule.attrs.POS;
            if (rule.attrs.TAG !== undefined) target.tag = rule.attrs.TAG;
            if (rule.attrs.MORPH !== undefined) {
              target.morph = parseMorphString(rule.attrs.MORPH);
            }
          }
        }
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Full spaCy Doc Pipeline                                                    */
/* -------------------------------------------------------------------------- */

function getSents(tokens) {
  const sents = [];
  if (!tokens.length) return sents;
  let start = 0;
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i].sentStart === 1) {
      sents.push({
        start,
        end: i,
        startChar: tokens[start].idx,
        endChar: tokens[i - 1].endIdx
      });
      start = i;
    }
  }
  sents.push({
    start,
    end: tokens.length,
    startChar: tokens[start].idx,
    endChar: tokens[tokens.length - 1].endIdx
  });
  return sents;
}

function parseDoc(model, text) {
  const tokens = tokenize(model, text);
  if (tokens.length > 0) {
    const tokvecs = runTok2Vec(model, tokens);
    runTaggerOrMorph(model, tokens, tokvecs);
    if (model.language === 'en') readingEraSentences(tokens);
    runParser(model, tokens, tokvecs);
    runAttributeRuler(model, tokens);
  }
  const sents = getSents(tokens);
  // Attach sentStartIndex to each token for O(1) token.sent.start
  for (let s = 0; s < sents.length; s++) {
    for (let i = sents[s].start; i < sents[s].end; i++) {
      tokens[i].sentStartIdx = sents[s].start;
    }
  }
  return { text, tokens, sents };
}

function morphHas(tok, key, val) {
  const arr = tok.morph[key];
  return Array.isArray(arr) && arr.includes(val);
}

function subtreeTokens(doc, tok) {
  return doc.tokens.slice(tok.leftEdge, tok.rightEdge + 1);
}

/* -------------------------------------------------------------------------- */
/* Reading Analysis (Exact port of plugin/analyzer.py)                        */
/* -------------------------------------------------------------------------- */

function readingCuts(doc, chains, language = 'en') {
  const { text, tokens, sents } = doc;
  const cuts = new Set([0, text.length]);
  const words = new Int32Array(text.length + 1);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok.isPunct && !tok.isSpace) words[tok.endIdx] += 1;
  }
  for (let i = 1; i < words.length; i++) words[i] += words[i - 1];

  const size = (a, b) => words[b] - words[a];
  const bounds = tok => [tokens[tok.leftEdge].idx, tokens[tok.rightEdge].endIdx];

  for (let s = 0; s < sents.length; s++) {
    const sent = sents[s];
    const begin = sent.startChar, end = sent.endChar;
    cuts.add(begin);
    cuts.add(end);
    const protectedSpans = chains.slice();
    const structural = new Set();
    const modifiers = new Set();

    for (let i = sent.start; i < sent.end; i++) {
      const token = tokens[i];
      const [a, b] = bounds(token);
      if (token.dep === 'advcl' || token.dep === 'ccomp' || token.dep === 'relcl' ||
          token.dep === 'acl' || token.dep === 'acl:relcl' || token.dep === 'xcomp') {
        const compact = size(a, b) <= COMPACT_WORDS;
        if (compact) protectedSpans.push([a, b]);
        if (token.dep === 'advcl' || token.dep === 'ccomp' || !compact) {
          structural.add(a);
          structural.add(b);
        }
      }
      if ((token.pos === 'NOUN' || token.pos === 'PROPN' || token.pos === 'PRON' || token.pos === 'ADJ' || token.pos === 'NUM') &&
          token.children.some(c => c.dep === 'conj')) {
        let coreStart = token.leftEdge;
        for (let j = coreStart; j < token.i; j++) {
          if (tokens[j].text === ';' || tokens[j].text === ':') coreStart = j + 1;
        }
        const core = [];
        for (let j = coreStart; j <= token.rightEdge; j++) {
          const part = tokens[j];
          if (part.dep === 'prep' || part.dep === 'agent' || part.dep === 'relcl' || part.dep === 'acl' ||
              part.text === ';' || part.text === ':') break;
          core.push(part);
        }
        if (core.length && size(core[0].idx, core[core.length - 1].endIdx) <= COMPACT_WORDS) {
          protectedSpans.push([core[0].idx, core[core.length - 1].endIdx]);
        }
      }
      if ((token.dep === 'nsubj' || token.dep === 'nsubjpass' || token.dep === 'nsubj:pass') &&
          b < tokens[token.head].idx && size(a, b) >= MIN_MODIFIER_WORDS) {
        structural.add(b);
      }
      if (token.dep === 'conj' && size(begin, end) > COMPACT_WORDS * 2) {
        if (token.leftEdge > sent.start && tokens[token.leftEdge - 1].dep === 'cc') {
          modifiers.add(tokens[token.leftEdge - 1].idx);
        }
      }
      if (language === 'es' && token.dep.split(':')[0] === 'obl') {
        const cases = token.children.filter(c => c.dep === 'case');
        if (cases.length && !cases.some(c => c.lower === 'de' || c.lower === 'por')) {
          modifiers.add(a);
        }
      }
      if (token.dep === 'prep' || token.dep === 'agent') {
        const headTok = tokens[token.head];
        if (token.lower === 'of' || token.dep === 'agent' || headTok.pos === 'ADJ' || headTok.pos === 'ADV') {
          continue;
        }
        if ((token.lower === 'to' || token.lower === 'for') && (headTok.pos === 'NOUN' || headTok.pos === 'PROPN')) {
          continue;
        }
        if ((headTok.tag === 'VBG' || headTok.tag === 'VBN') && headTok.i + 1 === token.i) {
          protectedSpans.push([headTok.idx, token.endIdx]);
        }
        modifiers.add(a);
      }
    }

    const parenStack = [];
    for (let i = sent.start; i < sent.end; i++) {
      const token = tokens[i];
      if (token.text === '(' || token.text === '[') {
        parenStack.push(token.idx);
      } else if ((token.text === ')' || token.text === ']') && parenStack.length) {
        const a = parenStack.pop();
        const b = token.endIdx;
        if (size(a, b) <= COMPACT_WORDS) protectedSpans.push([a, b]);
      }
    }

    for (let i = sent.start; i < sent.end; i++) {
      const token = tokens[i];
      if (!token.likeNum) continue;
      let last = token;
      for (let j = token.i + 1; j < sent.end; j++) {
        const part = tokens[j];
        if (part.likeNum || part.text === '\u2013' || part.text === '-' || part.text === 'to' ||
            part.text === 'and' || ERA_ABBREVIATIONS.has(part.text.toUpperCase())) {
          last = part;
          if (ERA_ABBREVIATIONS.has(part.text.toUpperCase())) break;
        } else {
          break;
        }
      }
      protectedSpans.push([token.idx, last.endIdx]);
    }

    const inside = pos => protectedSpans.some(([a, b]) => a < pos && pos < b);

    for (const pos of structural) {
      if (!inside(pos)) cuts.add(pos);
    }
    for (let i = sent.start; i < sent.end; i++) {
      const token = tokens[i];
      const pos = token.endIdx;
      if (token.text === ';' || token.text === ':' ||
          ((token.text === ',' || token.text === '\u2014') && !inside(pos))) {
        cuts.add(pos);
      }
    }
    const sortedMods = [...modifiers].sort((a, b) => a - b);
    for (const pos of sortedMods) {
      if (inside(pos) || !(begin < pos && pos < end)) continue;
      let left = 0, right = text.length;
      for (const c of cuts) {
        if (c < pos && c > left) left = c;
        if (c > pos && c < right) right = c;
      }
      if (size(left, pos) >= MIN_MODIFIER_WORDS && size(pos, right) >= MIN_MODIFIER_WORDS) {
        cuts.add(pos);
      }
    }
  }

  const priorSkip = language === 'es'
    ? new Set(['y', 'e', 'o', 'u', 'pero', 'sino'])
    : new Set(['and', 'but', 'or']);
  const trailingPunct = ',;:.!?\u2014)]}\u2019\u201d';
  const openQuotes = new Set(['\u201c', '"', '\u2018', '(', '[', '\u00bf', '\u00a1']);

  const normalized = new Set([0, text.length]);
  for (let pos of cuts) {
    if (!pos) continue;
    let prevCut = 0;
    for (const c of cuts) if (c < pos && c > prevCut) prevCut = c;
    const prior = text.slice(prevCut, pos).trim().replace(/^[\[\]()]+|[\[\]()]+$/g, '').toLowerCase();
    if (priorSkip.has(prior)) continue;
    while (pos < text.length && (RE_CHAR_SPACE.test(text[pos]) || trailingPunct.includes(text[pos]))) {
      pos++;
    }
    normalized.add(pos);
  }
  const boundaries = [...normalized].sort((a, b) => a - b);
  for (let i = 0; i < boundaries.length - 1; i++) {
    const a = boundaries[i], b = boundaries[i + 1];
    if (size(a, b) === 0) {
      if (openQuotes.has(text.slice(a, b).trim()) && b < text.length) {
        normalized.delete(b);
      } else if (a) {
        normalized.delete(a);
      }
    }
  }
  return [...normalized].sort((a, b) => a - b);
}

function mergeTokenRuns(doc, roleByIndex, spanFn) {
  const spans = [];
  const indices = [...roleByIndex.keys()].sort((a, b) => a - b);
  const { tokens } = doc;
  let i = 0;
  while (i < indices.length) {
    let startI = indices[i], endI = startI;
    const role = roleByIndex.get(startI);
    while (i + 1 < indices.length) {
      const nxt = indices[i + 1];
      if (roleByIndex.get(nxt) !== role) break;
      let ok = true;
      for (let k = endI + 1; k < nxt; k++) {
        const t = tokens[k];
        if (!(t.isSpace || (t.isPunct && (t.text === ',' || t.text === '-' || t.text === '\u2013' || t.text === "'" || t.text === '\u2019')))) {
          ok = false;
          break;
        }
      }
      if (ok) { endI = nxt; i++; } else break;
    }
    spans.push(spanFn(tokens[startI].idx, tokens[endI].endIdx, { role }));
    i++;
  }
  return spans;
}

const BRIDGE_PUNCT = new Set(['-', '\u2013', "'", '\u2019']);
const CORE_DEPS = new Set(['compound', 'flat', 'fixed', 'neg']);
const SKIP_ADVMOD = new Set(['when', 'where', 'why', 'how', 'however', 'therefore', 'thus', 'then', 'still', 'already', 'often', 'never', 'always']);
const SKIP_CLAUSE_DEPS = new Set(['relcl', 'acl', 'advcl', 'ccomp', 'appos', 'parataxis', 'punct']);
const AMOD_BLOCK_DEPS = new Set(['obl', 'prep', 'advcl', 'relcl', 'acl', 'obj', 'dobj', 'iobj']);
const OF_CLAUSE_DEPS = new Set(['relcl', 'acl', 'advcl', 'ccomp', 'appos']);
const COORD_POS = new Set(['NOUN', 'PROPN', 'PRON', 'ADJ', 'NUM']);
const MOD_COORD_POS = new Set(['ADJ', 'NOUN', 'PROPN', 'VERB', 'NUM']);
const EN_MOD_DEPS = new Set(['det', 'predet', 'poss', 'amod', 'nummod', 'quantmod', 'advmod']);
const ES_MOD_DEPS = new Set(['det', 'amod', 'nummod', 'advmod', 'case']);
const SUBMOD_DEPS = new Set(['compound', 'flat', 'fixed', 'det', 'poss', 'amod', 'nummod', 'quantmod', 'advmod', 'neg', 'case']);

function computeParenDepth(tokens) {
  const depth = new Int32Array(tokens.length);
  let d = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i].text;
    if (t === '(' || t === '[') { d++; depth[i] = d; }
    else if (t === ')' || t === ']') { depth[i] = d; d = Math.max(0, d - 1); }
    else { depth[i] = d; }
  }
  return depth;
}

function isBridge(tokens, a, b) {
  for (let k = a + 1; k < b; k++) {
    const t = tokens[k];
    if (!(t.isSpace || (t.isPunct && BRIDGE_PUNCT.has(t.text)))) return false;
  }
  return true;
}

function isGapPureCoord(tokens, a, b, ccSet) {
  for (let k = a + 1; k < b; k++) {
    const t = tokens[k];
    if (t.isSpace || t.text === ',' || (t.isPunct && BRIDGE_PUNCT.has(t.text)) || (ccSet && ccSet.has(k))) continue;
    return false;
  }
  return true;
}

function orthoWords(tokens, idxIterable) {
  const sorted = [...idxIterable].sort((a, b) => a - b);
  let count = 0;
  let prev = -1;
  for (let i = 0; i < sorted.length; i++) {
    const idx = sorted[i];
    const tok = tokens[idx];
    if (!RE_ALNUM.test(tok.text)) continue;
    if (tok.dep === 'case' && (tok.text === "'s" || tok.text === '\u2019s' || tok.text === "'" || tok.text === '\u2019')) continue;
    if (prev >= 0 && idx === prev + 2 && (tokens[prev + 1].text === '-' || tokens[prev + 1].text === '\u2013')) {
      prev = idx;
      continue;
    }
    count++;
    prev = idx;
  }
  return count;
}

function collectAtomicCore(doc, head, pDepth, excludeDeps) {
  const { tokens } = doc;
  const hd = pDepth[head.i];
  const raw = new Set();
  const visited = new Set();

  function walk(tok) {
    if (visited.has(tok.i)) return;
    visited.add(tok.i);
    if ((excludeDeps && excludeDeps.has(tok.dep)) ||
        tok.pos === 'SYM' || tok.pos === 'PUNCT' || tok.pos === 'SPACE' || pDepth[tok.i] !== hd) return;
    if (RE_ALNUM.test(tok.text)) raw.add(tok.i);
    for (const ch of tok.children) {
      if (pDepth[ch.i] !== hd || (excludeDeps && excludeDeps.has(ch.dep))) continue;
      if (CORE_DEPS.has(ch.dep)) {
        walk(ch);
      } else if (ch.dep === 'case' && (ch.text === "'s" || ch.text === '\u2019s' || ch.text === "'" || ch.text === '\u2019')) {
        if (RE_ALNUM.test(ch.text)) raw.add(ch.i);
      }
    }
  }
  walk(head);
  if (!raw.size) return [];
  const sorted = [...raw].sort((a, b) => a - b);
  // Anchor on head if alphanumeric, otherwise take maximal contiguous cluster (handles emoji head -> flat child)
  let anchorPos = sorted.indexOf(head.i);
  if (anchorPos < 0) anchorPos = 0;
  let lo = anchorPos, hi = anchorPos;
  while (lo > 0 && isBridge(tokens, sorted[lo - 1], sorted[lo])) lo--;
  while (hi + 1 < sorted.length && isBridge(tokens, sorted[hi], sorted[hi + 1])) hi++;
  return sorted.slice(lo, hi + 1);
}

function collectModGroup(doc, root, pDepth, excludeDeps) {
  const { tokens } = doc;
  const hd = pDepth[root.i];
  const raw = new Set();
  const ccIdx = new Set();
  const visited = new Set();
  let aborted = false;

  function walk(tok) {
    if (aborted || visited.has(tok.i)) return;
    visited.add(tok.i);
    if ((excludeDeps && excludeDeps.has(tok.dep)) || pDepth[tok.i] !== hd) { aborted = true; return; }
    if (tok.pos === 'SYM' || tok.pos === 'PUNCT' || tok.pos === 'SPACE') return;
    if (RE_ALNUM.test(tok.text)) raw.add(tok.i);
    for (const ch of tok.children) {
      const baseDep = ch.dep.split(':')[0];
      if (pDepth[ch.i] !== hd) continue;
      if (SKIP_CLAUSE_DEPS.has(baseDep)) {
        if (baseDep !== 'punct') { aborted = true; return; }
        continue;
      }
      if (ch.dep === 'advmod' && SKIP_ADVMOD.has(ch.lower)) { aborted = true; return; }
      if (ch.dep === 'amod' && ch.children.some(gc => AMOD_BLOCK_DEPS.has(gc.dep.split(':')[0]))) { aborted = true; return; }
      if (SUBMOD_DEPS.has(ch.dep)) {
        walk(ch);
      } else if (ch.dep === 'conj' && MOD_COORD_POS.has(ch.pos)) {
        for (const gc of [...tok.children, ...ch.children]) {
          if (gc.dep === 'cc' && tok.i < gc.i && gc.i < ch.i && pDepth[gc.i] === hd) {
            raw.add(gc.i);
            ccIdx.add(gc.i);
          }
        }
        walk(ch);
      } else if (ch.dep === 'cc' || ch.dep === 'preconj') {
        continue;
      } else {
        aborted = true; return;
      }
    }
  }
  walk(root);
  if (aborted || !raw.size) return null;
  const sorted = [...raw].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) {
    if (ccIdx.size ? !isGapPureCoord(tokens, sorted[i - 1], sorted[i], ccIdx) : !isBridge(tokens, sorted[i - 1], sorted[i])) {
      return null;
    }
  }
  return { dep: root.dep, indices: sorted, start: sorted[0], end: sorted[sorted.length - 1] };
}

function extractTightNP(doc, head, language, pDepth, maxWords = 4, excludeDeps = null) {
  const { tokens } = doc;
  const hd = pDepth[head.i];
  const core = collectAtomicCore(doc, head, pDepth, excludeDeps);
  if (!core.length) return { indices: [], start: -1, end: -1, fullFit: false };
  const coreSet = new Set(core);
  let L = core[0], R = core[core.length - 1];
  const out = new Set(core);

  // Evaluative comma-separated amod stack filter (e.g. "the astute, dynamic, young Mutsuhito")
  const commaBlocked = new Set();
  const sideAmods = head.children
    .filter(c => c.dep === 'amod' && pDepth[c.i] === hd && (language === 'en' ? c.i < L : c.i > R))
    .sort((a, b) => a.i - b.i);
  if (sideAmods.length >= 2) {
    let hasComma = false;
    for (let i = 1; i < sideAmods.length; i++) {
      for (let k = sideAmods[i - 1].rightEdge + 1; k < sideAmods[i].leftEdge; k++) {
        if (tokens[k].text === ',') { hasComma = true; break; }
      }
      if (hasComma) break;
    }
    if (hasComma) {
      for (const a of sideAmods) commaBlocked.add(a.i);
    }
  }

  let droppedAny = commaBlocked.size > 0;
  const groups = [];
  const seenRoots = new Set();
  for (const ci of core) {
    const ctok = tokens[ci];
    for (const ch of ctok.children) {
      if (coreSet.has(ch.i) || seenRoots.has(ch.i) || pDepth[ch.i] !== hd) continue;
      if (excludeDeps && excludeDeps.has(ch.dep)) continue;
      if (commaBlocked.has(ch.i)) continue;
      const isEnPreNmod = language === 'en' && ch.dep === 'nmod' && ch.i < L && !ch.children.some(gc => gc.dep === 'prep');
      const isEsPreNmod = language === 'es' && ch.dep.split(':')[0] === 'nmod' && ch.i < L && ch.children.some(gc => gc.dep === 'case' && (gc.lower === 'de' || gc.lower === 'del'));
      const allowed = (language === 'en' ? EN_MOD_DEPS.has(ch.dep) : ES_MOD_DEPS.has(ch.dep)) || isEnPreNmod || isEsPreNmod;
      if (!allowed) continue;
      seenRoots.add(ch.i);
      if (ch.dep === 'advmod' && SKIP_ADVMOD.has(ch.lower)) { droppedAny = true; continue; }
      if (ch.dep === 'amod' && ch.children.some(gc => AMOD_BLOCK_DEPS.has(gc.dep.split(':')[0]))) { droppedAny = true; continue; }
      const g = collectModGroup(doc, ch, pDepth, excludeDeps);
      if (!g) { droppedAny = true; continue; }
      groups.push(g);
    }
  }

  const leftGroups = groups.filter(g => g.end < L).sort((a, b) => b.end - a.end);
  const rightGroups = groups.filter(g => g.start > R).sort((a, b) => a.start - b.start);

  const expandLeft = (budget, allowDetGrace) => {
    let progress = true;
    const used = new Set();
    while (progress) {
      progress = false;
      for (let i = 0; i < leftGroups.length; i++) {
        if (used.has(i)) continue;
        const g = leftGroups[i];
        if (!isBridge(tokens, g.end, L)) continue;
        const cand = new Set(out);
        for (const x of g.indices) cand.add(x);
        const w = orthoWords(tokens, cand);
        const detGrace = allowDetGrace && !droppedAny && (g.dep === 'det' || g.dep === 'case') && g.indices.length === 1 && w <= budget + 1;
        if (w <= budget || detGrace) {
          for (const x of g.indices) out.add(x);
          L = g.start;
          used.add(i);
          progress = true;
        } else {
          droppedAny = true;
        }
      }
    }
    if (used.size < leftGroups.length) droppedAny = true;
  };

  const expandRight = budget => {
    let progress = true;
    const used = new Set();
    while (progress) {
      progress = false;
      for (let i = 0; i < rightGroups.length; i++) {
        if (used.has(i)) continue;
        const g = rightGroups[i];
        if (!isBridge(tokens, R, g.start)) continue;
        const cand = new Set(out);
        for (const x of g.indices) cand.add(x);
        if (orthoWords(tokens, cand) <= budget) {
          for (const x of g.indices) out.add(x);
          R = g.end;
          used.add(i);
          progress = true;
        } else {
          droppedAny = true;
        }
      }
    }
    if (used.size < rightGroups.length) droppedAny = true;
  };

  if (language === 'en') {
    expandLeft(maxWords, true);
    expandRight(maxWords);
  } else {
    const hasImmDet = leftGroups.some(g => (g.dep === 'det' || g.dep === 'case') && isBridge(tokens, g.end, L));
    const rightBudget = hasImmDet ? Math.max(orthoWords(tokens, out), maxWords - 1) : maxWords;
    expandRight(rightBudget);
    expandLeft(maxWords, true);
  }

  return { indices: [...out].sort((a, b) => a - b), start: L, end: R, fullFit: !droppedAny };
}

function collectConjChain(doc, head, pDepth, excludeDeps) {
  const { tokens } = doc;
  const hd = pDepth[head.i];
  const chain = [head];
  const visited = new Set([head.i]);
  const queue = [head];
  while (queue.length) {
    const cur = queue.shift();
    for (const ch of cur.children) {
      if (ch.dep !== 'conj' || visited.has(ch.i) || pDepth[ch.i] !== hd) continue;
      if (excludeDeps && excludeDeps.has(ch.dep)) continue;
      if (!COORD_POS.has(ch.pos)) continue;
      // Break chain if ';' or ':' sits between cur and ch
      let blocked = false;
      const a = Math.min(cur.i, ch.i), b = Math.max(cur.i, ch.i);
      for (let k = a + 1; k < b; k++) {
        if (tokens[k].text === ';' || tokens[k].text === ':') { blocked = true; break; }
      }
      if (blocked) continue;
      visited.add(ch.i);
      chain.push(ch);
      queue.push(ch);
    }
  }
  return chain.sort((a, b) => a.i - b.i);
}

function extractAtomicNP(doc, head, language, pDepth, opts = {}) {
  const { maxBase = 4, allowOf = true, maxOfPobj = 3, maxTotalOf = 7, excludeDeps = null } = opts;
  const { tokens } = doc;
  const hd = pDepth[head.i];
  const base = extractTightNP(doc, head, language, pDepth, maxBase, excludeDeps);
  if (!base.indices.length || !allowOf) {
    return { ...base, absorbedOf: false, baseOnly: base };
  }

  let prepTok = null, pobj = null;
  if (language === 'en') {
    const ofC = head.children.find(c => c.dep === 'prep' && c.lower === 'of' && pDepth[c.i] === hd && isBridge(tokens, base.end, c.i));
    if (ofC) {
      const pobjs = ofC.children.filter(gc => gc.dep === 'pobj' && pDepth[gc.i] === hd && !(excludeDeps && excludeDeps.has(gc.dep)));
      if (pobjs.length === 1) { prepTok = ofC; pobj = pobjs[0]; }
    }
  } else {
    for (const m of head.children) {
      if (m.dep.split(':')[0] !== 'nmod' || m.i <= base.end || pDepth[m.i] !== hd) continue;
      if (excludeDeps && excludeDeps.has(m.dep)) continue;
      const c = m.children.find(gc => gc.dep === 'case' && (gc.lower === 'de' || gc.lower === 'del') && pDepth[gc.i] === hd && isBridge(tokens, base.end, gc.i));
      if (c) { prepTok = c; pobj = m; break; }
    }
  }

  if (prepTok && pobj && !pobj.children.some(gc => OF_CLAUSE_DEPS.has(gc.dep.split(':')[0]))) {
    const pobjChain = collectConjChain(doc, pobj, pDepth, excludeDeps);
    if (pobjChain.length === 1) {
      const pSpan = extractTightNP(doc, pobj, language, pDepth, maxOfPobj, excludeDeps);
      if (pSpan.indices.length && pSpan.fullFit && isBridge(tokens, prepTok.i, pSpan.start)) {
        const merged = [...base.indices, prepTok.i, ...pSpan.indices].sort((a, b) => a - b);
        if (orthoWords(tokens, merged) <= maxTotalOf) {
          return { indices: merged, start: base.start, end: pSpan.end, fullFit: base.fullFit, absorbedOf: true, baseOnly: base };
        }
      }
    } else if (pobjChain.length === 2) {
      const hasTrailingMod = pobjChain.some(sib =>
        sib.children.some(gc => gc.i > sib.i && (gc.dep === 'prep' || gc.dep.split(':')[0] === 'nmod' || OF_CLAUSE_DEPS.has(gc.dep.split(':')[0])))
      );
      if (!hasTrailingMod) {
        const cp = extractCoordinatedNP(doc, pobj, language, pDepth, { maxBase: 2, allowOf: false, maxTotal: 4, maxItems: 2, excludeDeps });
        if (cp.admittedAll && cp.indices.length && isBridge(tokens, prepTok.i, cp.start)) {
          const merged = [...base.indices, prepTok.i, ...cp.indices].sort((a, b) => a - b);
          if (orthoWords(tokens, merged) <= maxTotalOf + 1) {
            return { indices: merged, start: base.start, end: cp.end, fullFit: base.fullFit, absorbedOf: true, baseOnly: base };
          }
        }
      }
    }
  }

  return { ...base, absorbedOf: false, baseOnly: base };
}

function extractCoordinatedNP(doc, head, language, pDepth, opts = {}) {
  const { maxBase = 4, allowOf = true, maxOfPobj = 3, maxTotalOf = 7, maxTotal = 9, maxItems = 3, excludeDeps = null } = opts;
  const { tokens } = doc;
  const hd = pDepth[head.i];
  const s0 = extractAtomicNP(doc, head, language, pDepth, { maxBase, allowOf, maxOfPobj, maxTotalOf, excludeDeps });
  if (!s0.indices.length) return { indices: [], start: -1, end: -1, admittedAll: false };

  const chain = collectConjChain(doc, head, pDepth, excludeDeps);

  // Invariant C2: skip comma-wrapped disjunctive gloss ", or X,"
  if (chain.length === 2) {
    const cc = tokens.slice(chain[0].i + 1, chain[1].i).find(t => t.dep === 'cc' && pDepth[t.i] === hd);
    if (cc && (cc.lower === 'or' || cc.lower === 'o' || cc.lower === 'u') &&
        cc.i > 0 && tokens[cc.i - 1].text === ',' &&
        (tokens[chain[1].rightEdge]?.text === ',' || tokens[chain[1].rightEdge + 1]?.text === ',')) {
      return { ...s0, admittedAll: true };
    }
  }

  if (chain.length >= 2 && chain.length <= maxItems && chain[0].i === head.i) {
    const spans = [s0];
    let allOk = true;
    for (let j = 1; j < chain.length; j++) {
      const sj = extractAtomicNP(doc, chain[j], language, pDepth, { maxBase, allowOf, maxOfPobj, maxTotalOf, excludeDeps });
      if (!sj.indices.length) { allOk = false; break; }
      spans.push(sj);
    }
    if (allOk) {
      const ccSet = new Set();
      let gapsOk = true;
      for (let j = 1; j < spans.length; j++) {
        const prevEnd = spans[j - 1].end;
        const curStart = spans[j].start;
        if (curStart <= prevEnd) { gapsOk = false; break; }
        for (let k = prevEnd + 1; k < curStart; k++) {
          if (tokens[k].dep === 'cc' && pDepth[k] === hd) ccSet.add(k);
        }
        if (!isGapPureCoord(tokens, prevEnd, curStart, ccSet)) { gapsOk = false; break; }
      }
      if (gapsOk) {
        const merged = new Set();
        for (const sp of spans) for (const x of sp.indices) merged.add(x);
        for (const x of ccSet) merged.add(x);
        let start = spans[0].start;
        const end = spans[spans.length - 1].end;
        // Correlative preconj immediately before s0 ("neither", "both", ES "Ni")
        const pre = head.children.find(c =>
          pDepth[c.i] === hd && c.i < start && isBridge(tokens, c.i, start) &&
          (language === 'en' ? c.dep === 'preconj' : c.dep === 'cc')
        );
        if (pre) { merged.add(pre.i); start = pre.i; }
        if (orthoWords(tokens, merged) <= maxTotal) {
          return { indices: [...merged].sort((a, b) => a - b), start, end, admittedAll: true };
        }
      }
    }
  }

  // Post-of misattachment rollback guard: never highlight item 1 of an unadmitted coordinated of-list
  if (s0.absorbedOf && chain.length > 1) {
    const nxt = tokens[s0.end + 1];
    if (nxt) {
      if (nxt.dep === 'cc') return { ...s0.baseOnly, admittedAll: false };
      if (nxt.text === ',') {
        const c1 = extractTightNP(doc, chain[1], language, pDepth, maxBase, excludeDeps);
        if (c1.indices.length && c1.start === s0.end + 2) return { ...s0.baseOnly, admittedAll: false };
      }
    }
  }

  return { ...s0, admittedAll: chain.length === 1 };
}

const ES_COPULAR_EXCLUDE = new Set(['nsubj', 'nsubj:pass', 'csubj', 'cop', 'aux', 'advcl', 'obl', 'cc', 'conj', 'punct']);
const EN_COMP_PREPS = new Set(['on', 'upon', 'to', 'in', 'into', 'of', 'for', 'from', 'with', 'about', 'at', 'as']);

function extractCore(doc, mainEntries, spanFn, language = 'en') {
  const { tokens } = doc;
  const pDepth = computeParenDepth(tokens);
  const roleByIndex = new Map();
  const assign = (indices, role) => {
    for (const idx of indices) {
      if (role === 'predicate' || !roleByIndex.has(idx)) roleByIndex.set(idx, role);
    }
  };

  for (const [clauseHead, verbToken, chain] of mainEntries) {
    assign(chain.map(t => t.i), 'predicate');
    if (language === 'es') {
      const isCopular = clauseHead !== verbToken;
      for (const child of clauseHead.children) {
        if (child.dep === 'nsubj' || child.dep === 'nsubj:pass' || child.dep === 'csubj') {
          assign(extractCoordinatedNP(doc, child, 'es', pDepth).indices, 'subject');
        }
      }
      if (isCopular) {
        const comp = extractCoordinatedNP(doc, clauseHead, 'es', pDepth, { excludeDeps: ES_COPULAR_EXCLUDE }).indices;
        assign(comp.filter(idx => !roleByIndex.has(idx)), 'complement');
      } else {
        let hasComp = false;
        for (const child of verbToken.children) {
          if (child.dep === 'obj' || child.dep === 'iobj') {
            assign(extractCoordinatedNP(doc, child, 'es', pDepth).indices, 'complement');
            hasComp = true;
          }
        }
        if (!hasComp) {
          for (const child of verbToken.children) {
            if (child.dep === 'xcomp') {
              const sub = new Set([child.i]);
              for (const gc of child.children) {
                if ((gc.dep === 'mark' || gc.dep === 'case' || gc.dep === 'aux:pass' || gc.dep === 'cop') && gc.i < child.i) {
                  sub.add(gc.i);
                } else if (gc.dep === 'obj' || gc.dep === 'iobj') {
                  const objSpan = extractCoordinatedNP(doc, gc, 'es', pDepth, { maxBase: 3, maxTotal: 5 });
                  if (objSpan.indices.length && isBridge(tokens, child.i, objSpan.start)) {
                    for (const x of objSpan.indices) sub.add(x);
                  }
                }
              }
              if (orthoWords(tokens, sub) <= 6) assign(sub, 'complement');
              break;
            }
          }
        }
      }
    } else {
      for (const child of verbToken.children) {
        if (child.dep === 'nsubj' || child.dep === 'nsubjpass' || child.dep === 'csubj' || child.dep === 'expl') {
          assign(extractCoordinatedNP(doc, child, 'en', pDepth).indices, 'subject');
        }
      }
      let hasComp = false;
      for (const child of verbToken.children) {
        if (child.dep === 'dobj' || child.dep === 'attr' || child.dep === 'acomp' || child.dep === 'oprd') {
          assign(extractCoordinatedNP(doc, child, 'en', pDepth).indices, 'complement');
          hasComp = true;
        }
      }
      for (const child of verbToken.children) {
        if (child.dep === 'xcomp' && (!hasComp || child.i > verbToken.i)) {
          const sub = new Set([child.i]);
          for (const gc of child.children) {
            if ((gc.dep === 'aux' || gc.dep === 'auxpass' || gc.dep === 'mark' || gc.dep === 'prt' || gc.dep === 'neg') && gc.i <= child.i + 1) {
              sub.add(gc.i);
            } else if (gc.dep === 'dobj' || gc.dep === 'attr' || gc.dep === 'acomp') {
              const objSpan = extractCoordinatedNP(doc, gc, 'en', pDepth, { maxBase: 4, maxTotal: 5 });
              if (objSpan.indices.length && isBridge(tokens, child.i, objSpan.start)) {
                for (const x of objSpan.indices) sub.add(x);
              }
            }
          }
          if (orthoWords(tokens, sub) <= 6) { assign(sub, 'complement'); hasComp = true; }
          break;
        }
      }
      if (!hasComp) {
        for (const child of verbToken.children) {
          if (child.dep === 'prep' && child.i <= verbToken.i + 2 && EN_COMP_PREPS.has(child.lower)) {
            const pobjs = child.children.filter(gc => gc.dep === 'pobj');
            if (pobjs.length === 1) {
              const psp = extractCoordinatedNP(doc, pobjs[0], 'en', pDepth, { maxBase: 3, allowOf: false, maxTotal: 5, maxItems: 2 });
              if (psp.indices.length && isBridge(tokens, child.i, psp.start)) {
                assign([child.i, ...psp.indices], 'complement');
                break;
              }
            }
          }
        }
      }
    }
  }
  return mergeTokenRuns(doc, roleByIndex, spanFn);
}

function extractSignals(doc, spanFn, language = 'en') {
  const signals = [];
  const used = new Set();
  const phrases = language === 'es' ? ES_SIGNAL_PHRASES : EN_SIGNAL_PHRASES;
  const singleMap = language === 'es' ? ES_SIGNALS : EN_SIGNALS;
  const { tokens, sents } = doc;

  for (let s = 0; s < sents.length; s++) {
    const sent = sents[s];
    const stoks = tokens.slice(sent.start, sent.end);
    let i = 0;
    while (i < stoks.length) {
      let matched = false;
      for (let p = 0; p < phrases.length; p++) {
        const [words, kind] = phrases[p];
        const n = words.length;
        if (i + n <= stoks.length) {
          let ok = true;
          for (let k = 0; k < n; k++) {
            if (stoks[i + k].lower !== words[k] || used.has(stoks[i + k].i)) { ok = false; break; }
          }
          if (ok) {
            for (let k = 0; k < n; k++) used.add(stoks[i + k].i);
            signals.push(spanFn(stoks[i].idx, stoks[i + n - 1].endIdx, { kind }));
            i += n;
            matched = true;
            break;
          }
        }
      }
      if (!matched) i++;
    }

    for (let k = 0; k < stoks.length; k++) {
      const token = stoks[k];
      if (used.has(token.i)) continue;
      const low = token.lower;
      const dep = token.dep.split(':')[0];
      const headTok = tokens[token.head];
      let kind = null;

      if (language === 'en') {
        if (singleMap.contrast.has(low)) {
          if (low === 'but' || low === 'yet') {
            if (dep === 'cc' && (headTok.pos === 'VERB' || headTok.pos === 'AUX')) kind = 'contrast';
            else if (low === 'yet' && dep === 'advmod' && (headTok.pos === 'VERB' || headTok.pos === 'AUX')) kind = 'contrast';
          } else if (low === 'despite') {
            if (dep === 'prep' && (headTok.pos === 'VERB' || headTok.pos === 'AUX')) kind = 'contrast';
          } else if (low === 'instead') {
            if (dep === 'advmod' && (headTok.pos === 'VERB' || headTok.pos === 'AUX')) kind = 'contrast';
          } else if (dep === 'mark' || dep === 'advmod' || dep === 'cc') {
            kind = 'contrast';
          }
        } else if (singleMap.cause.has(low)) {
          if (low === 'so') {
            if ((dep === 'advmod' || dep === 'cc' || dep === 'mark') && (headTok.pos === 'VERB' || headTok.pos === 'AUX')) kind = 'cause';
          } else if (low === 'since') {
            if (dep === 'mark') kind = 'cause';
          } else if (dep === 'mark' || dep === 'advmod') {
            kind = 'cause';
          }
        } else if (singleMap.condition.has(low)) {
          if (dep === 'mark') kind = 'condition';
        } else if (singleMap.time.has(low)) {
          if ((dep === 'mark' || dep === 'advmod') && (headTok.pos === 'VERB' || headTok.pos === 'AUX')) kind = 'time';
        } else if (singleMap.relative.has(low)) {
          if (dep === 'mark' && (headTok.dep === 'ccomp' || headTok.dep === 'acl' || headTok.dep === 'relcl' || headTok.dep === 'advcl' || headTok.dep === 'csubj')) {
            kind = 'relative';
          } else if ((headTok.dep === 'relcl' || headTok.dep === 'ccomp' || headTok.dep === 'acl') && token.i <= headTok.leftEdge + 1) {
            kind = 'relative';
          }
        } else if ((low === 'and' || low === 'or' || low === 'nor') && dep === 'cc' && (headTok.pos === 'VERB' || headTok.pos === 'AUX')) {
          const conjVerbs = headTok.children.filter(c => c.dep === 'conj' && c.i > token.i);
          if (conjVerbs.some(cv => cv.children.some(gc => gc.dep === 'nsubj' || gc.dep === 'nsubjpass' || gc.dep === 'csubj'))) {
            kind = 'addition';
          }
        }
      } else {
        if (singleMap.contrast.has(low)) {
          if (low === 'aunque' && dep === 'mark') kind = 'contrast';
          else if ((low === 'pero' || low === 'sino') && dep === 'cc') kind = 'contrast';
        } else if (singleMap.cause.has(low)) {
          if (low === 'porque' && dep === 'mark') kind = 'cause';
          else if (low === 'como' && dep === 'mark' && token.i === sent.start) kind = 'cause';
          else if (low === 'pues' && dep === 'mark') kind = 'cause';
        } else if (singleMap.condition.has(low)) {
          if (low === 'si' && token.text.toLowerCase() === 'si' && dep === 'mark') kind = 'condition';
        } else if (singleMap.time.has(low)) {
          if (dep === 'mark') kind = 'time';
        } else if (singleMap.relative.has(low)) {
          const hdep = headTok.dep.split(':')[0];
          if (dep === 'mark' && (hdep === 'acl' || hdep === 'ccomp' || hdep === 'advcl' || hdep === 'csubj')) {
            kind = 'relative';
          } else if ((hdep === 'acl' || hdep === 'ccomp') && token.i <= headTok.leftEdge + 1) {
            kind = 'relative';
          }
        } else if ((low === 'y' || low === 'e' || low === 'o' || low === 'u') && dep === 'cc') {
          if (headTok.dep === 'conj' && headTok.children.some(gc => gc.dep === 'nsubj' || gc.dep === 'nsubj:pass' || gc.dep === 'csubj')) {
            kind = 'addition';
          }
        }
      }

      if (kind) {
        used.add(token.i);
        signals.push(spanFn(token.idx, token.endIdx, { kind }));
      }
    }
  }
  return signals.sort((a, b) => a.start - b.start);
}

function recoveredFiniteRoles(doc) {
  const recovered = new Map();
  const { tokens } = doc;
  for (let i = 0; i < tokens.length; i++) {
    const head = tokens[i];
    if (head.tag !== 'VBG' || (head.dep !== 'ROOT' && head.dep !== 'ccomp')) continue;
    const parts = subtreeTokens(doc, head);
    if (parts.some(t => morphHas(t, 'VerbForm', 'Fin') || t.tag === 'MD')) continue;
    if (head.children.some(c => c.dep === 'aux' || c.dep === 'auxpass')) continue;
    const candidates = parts.filter(t =>
      t.i > head.i && t.tag === 'VBN' &&
      t.children.some(c => c.dep === 'npadvmod' && head.i < c.i && c.i < t.i) &&
      !t.children.some(c => c.dep === 'aux' || c.dep === 'auxpass')
    );
    if (candidates.length === 1) {
      recovered.set(candidates[0].i, head.dep === 'ROOT' ? 'main' : 'subordinate');
    }
  }
  return recovered;
}

function spanishInput(text) {
  // NFC for parsing, with explicit UTF-16 index mapping back to untouched source.
  const normalized = [];
  const boundaries = [0];
  let i = 0;
  const len = text.length;
  while (i < len) {
    const cp = text.codePointAt(i);
    let end = i + (cp > 0xffff ? 2 : 1);
    while (end < len) {
      const nextCp = text.codePointAt(end);
      const nextCh = String.fromCodePoint(nextCp);
      if (RE_COMBINING.test(nextCh)) {
        end += nextCp > 0xffff ? 2 : 1;
      } else {
        break;
      }
    }
    const piece = text.slice(i, end).normalize('NFC').replace(/\u00a0|\u202f/g, ' ');
    normalized.push(piece);
    for (let k = 0; k < piece.length - 1; k++) boundaries.push(i);
    boundaries.push(end);
    i = end;
  }
  return [normalized.join(''), boundaries];
}

function analyzeSpanish(model, texts) {
  const results = [];
  for (let tIdx = 0; tIdx < texts.length; tIdx++) {
    const text = texts[tIdx];
    const [normalized, mapping] = spanishInput(text);
    const doc = parseDoc(model, normalized);
    const { tokens, sents } = doc;

    const span = (start, end, extra = {}) => {
      const a = mapping[start], b = mapping[end];
      return { start: a, end: b, text: text.slice(a, b), ...extra };
    };

    const verbs = [];
    const chains = [];
    const mainEntries = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const participle = token.pos === 'ADJ' && token.dep === 'amod' && morphHas(token, 'VerbForm', 'Part') &&
        token.children.some(child =>
          (child.pos === 'NOUN' || child.pos === 'PROPN' || child.pos === 'PRON') &&
          (child.dep.split(':')[0] === 'obl' || child.dep.split(':')[0] === 'nmod' || child.dep.split(':')[0] === 'obj') &&
          child.children.some(c => c.dep === 'case' && c.lower === 'por')
        );
      if (token.pos !== 'VERB' && token.pos !== 'AUX' && !participle) continue;
      const depBase = token.dep.split(':')[0];
      const headTok = tokens[token.head];
      if ((depBase === 'aux' || depBase === 'cop') && (headTok.pos === 'VERB' || headTok.pos === 'AUX')) continue;

      const chain = [token, ...token.children.filter(c =>
        c.dep.split(':')[0] === 'aux' || c.dep === 'cop' || morphHas(c, 'Polarity', 'Neg')
      )].sort((a, b) => a.i - b.i);

      let finite = chain.some(t => morphHas(t, 'VerbForm', 'Fin'));
      let ancestor = token;
      while (!finite && ancestor.dep === 'conj') {
        ancestor = tokens[ancestor.head];
        finite = morphHas(ancestor, 'VerbForm', 'Fin') ||
          ancestor.children.some(c => (c.dep.split(':')[0] === 'aux' || c.dep.split(':')[0] === 'cop') && morphHas(c, 'VerbForm', 'Fin'));
      }
      const clauseHead = (depBase === 'cop' || depBase === 'aux') ? headTok : token;
      let head = clauseHead;
      while (head.dep === 'conj') head = tokens[head.head];
      const role = finite ? (head.dep === 'ROOT' ? 'main' : 'subordinate') : 'nonfinite';
      const explanation = chain.map(t => t.text).join(' ');
      chains.push([chain[0].idx, chain[chain.length - 1].endIdx]);
      if (role === 'main') mainEntries.push([clauseHead, token, chain]);
      for (const part of chain) {
        verbs.push(span(part.idx, part.endIdx, { role, chain: explanation }));
      }
    }

    const cuts = readingCuts(doc, chains, 'es');
    const groups = [];
    let start = 0;
    for (let i = 1; i < cuts.length; i++) {
      const end = cuts[i];
      if (normalized.slice(start, end).trim()) {
        groups.push(span(start, end));
        start = end;
      }
    }
    if (groups.length && start < normalized.length) {
      groups[groups.length - 1].end = text.length;
      groups[groups.length - 1].text += text.slice(mapping[start]);
    }

    const core = extractCore(doc, mainEntries, span, 'es');
    const signals = extractSignals(doc, span, 'es');
    results.push({
      groups,
      predicates: verbs.sort((a, b) => a.start - b.start),
      sentences: sents.map(s => span(s.startChar, s.endChar)),
      core,
      signals
    });
  }
  return { version: VERSIONS.es, language: 'es', blocks: results };
}

function analyzeEnglish(model, texts) {
  const results = [];
  for (let tIdx = 0; tIdx < texts.length; tIdx++) {
    const text = texts[tIdx];
    const normalized = text.replace(/\u00a0|\u202f/g, ' ');
    const doc = parseDoc(model, normalized);
    const { tokens, sents } = doc;

    const span = (start, end, extra = {}) => ({ start, end, text: text.slice(start, end), ...extra });

    const verbs = [];
    const chains = [];
    const mainEntries = [];
    const recovered = recoveredFiniteRoles(doc);

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if ((token.pos !== 'VERB' && token.pos !== 'AUX') || token.dep === 'aux' || token.dep === 'auxpass') continue;
      const chain = [token, ...token.children.filter(c =>
        c.dep === 'aux' || c.dep === 'auxpass' || c.dep === 'prt' || c.dep === 'neg'
      )].sort((a, b) => a.i - b.i);

      let finite = chain.some(t => morphHas(t, 'VerbForm', 'Fin') || t.tag === 'MD');
      let ancestor = token;
      while (!finite && ancestor.dep === 'conj') {
        ancestor = tokens[ancestor.head];
        finite = morphHas(ancestor, 'VerbForm', 'Fin') || ancestor.tag === 'MD' ||
          ancestor.children.some(c => (c.dep === 'aux' || c.dep === 'auxpass') && (morphHas(c, 'VerbForm', 'Fin') || c.tag === 'MD'));
      }
      const infinitive = chain.some(t => t.tag === 'TO');
      if (infinitive) finite = false;
      if (token.dep === 'ROOT' && token.tag === 'VB' && !infinitive) finite = true;

      let head = token;
      while (head.dep === 'conj') head = tokens[head.head];
      let role = finite ? (head.dep === 'ROOT' ? 'main' : 'subordinate') : 'nonfinite';
      if (finite && head.dep === 'ccomp' && head.leftEdge === head.sentStartIdx) {
        const ch = head.children;
        if (ch.some(c => c.dep === 'nsubj' || c.dep === 'nsubjpass' || c.dep === 'csubj') &&
            !ch.some(c => c.dep === 'mark')) {
          if (head.i < head.head && tokens.slice(head.i, head.head).some(t => t.text === ';' || t.text === ':')) {
            role = 'main';
          }
        }
      }
      if (recovered.has(token.i)) role = recovered.get(token.i);

      const explanation = chain.map(t => t.text).join(' ');
      chains.push([chain[0].idx, chain[chain.length - 1].endIdx]);
      if (role === 'main') mainEntries.push([token, token, chain]);
      for (const part of chain) {
        verbs.push(span(part.idx, part.endIdx, { role, chain: explanation }));
      }
    }

    const sentences = sents.map(s => span(s.startChar, s.endChar));
    const boundaries = readingCuts(doc, chains, 'en');
    const chunks = [];
    let start = 0;
    for (let i = 1; i < boundaries.length; i++) {
      const end = boundaries[i];
      if (text.slice(start, end).trim()) {
        chunks.push(span(start, end));
        start = end;
      }
    }
    if (chunks.length && start < text.length) {
      chunks[chunks.length - 1] = span(chunks[chunks.length - 1].start, text.length);
    }

    const core = extractCore(doc, mainEntries, span, 'en');
    const signals = extractSignals(doc, span, 'en');
    results.push({
      groups: chunks,
      predicates: verbs.sort((a, b) => a.start - b.start),
      sentences,
      core,
      signals
    });
  }
  return { version: VERSIONS.en, language: 'en', blocks: results };
}

function analyze(model, texts) {
  if (!model || !VERSIONS[model.language]) {
    throw new Error('Unsupported or unloaded spacy-lite model');
  }
  if (!Array.isArray(texts)) throw new Error('texts must be an array of strings');
  return model.language === 'es' ? analyzeSpanish(model, texts) : analyzeEnglish(model, texts);
}

const yieldTick = () => new Promise(resolve => (typeof setImmediate === 'function' ? setImmediate(resolve) : setTimeout(resolve, 0)));

async function analyzeAsync(model, texts, options = {}) {
  if (!model || !VERSIONS[model.language]) {
    throw new Error('Unsupported or unloaded spacy-lite model');
  }
  if (!Array.isArray(texts)) throw new Error('texts must be an array of strings');
  const { signal, onProgress, chunkSize = 4 } = options;
  const blocks = [];
  const fn = model.language === 'es' ? analyzeSpanish : analyzeEnglish;
  for (let i = 0; i < texts.length; i += chunkSize) {
    if (signal?.aborted) throw new Error('分析已取消。');
    const slice = texts.slice(i, i + chunkSize);
    const partial = fn(model, slice);
    for (let k = 0; k < partial.blocks.length; k++) blocks.push(partial.blocks[k]);
    if (typeof onProgress === 'function') onProgress(Math.min(i + chunkSize, texts.length), texts.length);
    if (i + chunkSize < texts.length) await yieldTick();
  }
  return { version: VERSIONS[model.language], language: model.language, blocks };
}

module.exports = {
  VERSIONS,
  loadModelFromRawBytes,
  loadModelFromGzipBytes,
  loadModelFromFile,
  parseDoc,
  analyze,
  analyzeAsync,
  _internals: {
    murmurHash64A,
    hashString64,
    getStringId,
    murmurHash3_x86_128_uint64,
    wordShape,
    tokenize,
    spanishInput
  }
};
  return module.exports;
})();
// === END SPACY-LITE ===

const TYPE = 'english-reading-assistant';
const VERSION = 'spacy-en-sm-3.8.0-r7';
const VERSIONS = { en: VERSION, es: 'spacy-es-sm-3.8.0-r3' };
const CLOUD_VERSIONS = { en: 'cloud-en-r1', es: 'cloud-es-r1' };
const PACK_RELEASE_BASE = 'https://github.com/Schemingboy/obsidian-english-reading-assistant/releases/download/models-v1';
const PACKS = {
  en: {
    file: 'en-spacy-sm-3.8.0.era.gz',
    sizeBytes: 3088646,
    sizeLabel: '3.0 MB',
    sha256: 'fa11929b7204855e201ad67bd4c12f6bdd140226ea08061e61b906158c6a7ad6'
  },
  es: {
    file: 'es-spacy-sm-3.8.0.era.gz',
    sizeBytes: 3127946,
    sizeLabel: '3.0 MB',
    sha256: '7fda8a8a7558b0eaa50a6623d81c327879d27a9165c99647a5cb82273b0a8366'
  }
};
const LANGUAGE_NAMES = { en: '英语', es: '西语' };
const LANGUAGE_CODES = { en: 'EN', es: 'ES' };
const LENSES = [
  { id: 'plain', label: '原文', tip: '纯净排版' },
  { id: 'phrasing', label: '意群', tip: '意群与谓语节奏' },
  { id: 'spine', label: '句骨', tip: '主干、路标与修饰分层' }
];
const ROLES = { main: '主干谓语', subordinate: '从句谓语', nonfinite: '非谓语' };
const CORE_ROLES = { subject: '主语', predicate: '谓语', complement: '宾／表' };
const SIGNAL_LABELS = { contrast: '转折', cause: '因果', condition: '条件', time: '时间', relative: '从句', addition: '并列' };
const SKIP = 'code,pre,script,style,math,.math,.internal-embed,.frontmatter,.metadata-container,button,svg';

const EN_STOP = new Set(['the', 'and', 'of', 'to', 'in', 'that', 'is', 'was', 'for', 'with', 'as', 'are', 'from', 'this', 'which', 'they', 'were', 'their', 'have', 'been', 'would', 'could', 'when', 'while', 'although', 'because']);
const ES_STOP = new Set(['el', 'la', 'los', 'las', 'que', 'de', 'del', 'en', 'por', 'para', 'con', 'una', 'uno', 'pero', 'como', 'más', 'también', 'cuando', 'aunque', 'porque', 'está', 'son', 'fue', 'había', 'sus', 'entre', 'sobre', 'hacia', 'donde', 'quien']);

const wordPart = text => /[\p{L}\p{M}'’\-]/u.test(text);
const hash = text => createHash('sha256').update(text).digest('hex');
const today = () => new Date().toLocaleDateString('sv-SE');
const yieldUI = () => new Promise(resolve => setImmediate(resolve));

function detectLanguage(text) {
  const sample = String(text || '').normalize('NFC').slice(0, 8000);
  if (!/\p{Script=Latin}/u.test(sample)) return 'en';
  let es = 0, en = 0;
  const strongMarks = sample.match(/[¿¡ñÑ]/g);
  if (strongMarks) es += strongMarks.length * 4;
  const accents = sample.match(/[áéíóúüÁÉÍÓÚÜ]/g);
  if (accents) es += Math.min(accents.length * 1.5, 18);
  for (const match of sample.toLowerCase().matchAll(/\p{Script=Latin}+/gu)) {
    const w = match[0];
    if (ES_STOP.has(w)) es += 1.2;
    if (EN_STOP.has(w)) en += 1.2;
  }
  return es >= 4 && es > en * 1.35 ? 'es' : 'en';
}

function analysisVersion(language = 'en', engine = 'local') {
  if (!Object.hasOwn(VERSIONS, language)) throw Error('仅支持英语或西语。');
  return engine === 'cloud' ? CLOUD_VERSIONS[language] : VERSIONS[language];
}

function analysisKey(texts, language = 'en', engine = 'local') {
  const version = analysisVersion(language, engine);
  return hash(language + version + JSON.stringify(texts));
}

function defaultCacheRoot() {
  if (process.platform === 'win32') {
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'obsidian-jingdu');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Caches', 'obsidian-jingdu');
  }
  return path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'obsidian-jingdu');
}

function findTokenBounded(source, needle, from) {
  if (!needle) return -1;
  const startsWord = /^[\p{L}\p{N}]/u.test(needle);
  const endsWord = /[\p{L}\p{N}]$/u.test(needle);
  let pos = source.indexOf(needle, from);
  while (pos >= 0) {
    const leftBad = startsWord && pos > 0 && /[\p{L}\p{N}]/u.test(source[pos - 1]);
    const rightBad = endsWord && pos + needle.length < source.length && /[\p{L}\p{N}]/u.test(source[pos + needle.length]);
    if (!leftBad && !rightBad) return pos;
    pos = source.indexOf(needle, pos + 1);
  }
  return -1;
}

function alignCloudBlock(sourceText, rawBlock) {
  const text = String(sourceText || '');
  const block = rawBlock && typeof rawBlock === 'object' ? rawBlock : {};

  // 1. Align contiguous reading groups covering [0, text.length]
  const rawGroups = Array.isArray(block.groups) ? block.groups : [];
  const groups = [];
  let gCur = 0;
  for (const item of rawGroups) {
    const piece = String(typeof item === 'string' ? item : item?.text || '').trim();
    if (!piece) continue;
    const pos = text.indexOf(piece, gCur);
    if (pos < 0) continue;
    if (groups.length === 0) {
      groups.push({ start: 0, end: pos + piece.length });
    } else {
      groups[groups.length - 1].end = pos;
      groups.push({ start: pos, end: pos + piece.length });
    }
    gCur = pos + piece.length;
  }
  if (!groups.length) {
    if (text.length) groups.push({ start: 0, end: text.length });
  } else {
    groups[groups.length - 1].end = text.length;
  }
  const alignedGroups = groups
    .filter(g => g.end > g.start)
    .map(g => ({ start: g.start, end: g.end, text: text.slice(g.start, g.end) }));

  // 2. Align predicates
  const predicates = [];
  let pCur = 0;
  for (const item of Array.isArray(block.predicates) ? block.predicates : []) {
    const role = item?.role;
    const piece = String(item?.text || '').trim();
    if (!piece || !ROLES[role]) continue;
    const pos = findTokenBounded(text, piece, pCur);
    if (pos < 0) continue;
    const end = pos + piece.length;
    predicates.push({ start: pos, end, text: text.slice(pos, end), role, chain: String(item?.chain || piece) });
    pCur = end;
  }

  // 3. Align core (subject / predicate / complement)
  const core = [];
  let cCur = 0;
  for (const item of Array.isArray(block.core) ? block.core : []) {
    const role = item?.role;
    const piece = String(item?.text || '').trim();
    if (!piece || !CORE_ROLES[role]) continue;
    const pos = findTokenBounded(text, piece, cCur);
    if (pos < 0) continue;
    const end = pos + piece.length;
    core.push({ start: pos, end, text: text.slice(pos, end), role });
    cCur = end;
  }

  // 4. Align signals
  const signals = [];
  let sCur = 0;
  for (const item of Array.isArray(block.signals) ? block.signals : []) {
    const kind = item?.kind;
    const piece = String(item?.text || '').trim();
    if (!piece || !SIGNAL_LABELS[kind]) continue;
    const pos = findTokenBounded(text, piece, sCur);
    if (pos < 0) continue;
    const end = pos + piece.length;
    signals.push({ start: pos, end, text: text.slice(pos, end), kind });
    sCur = end;
  }

  // 5. Align sentences (fallback to punctuation split or full block)
  const sentences = [];
  let sentCur = 0;
  for (const item of Array.isArray(block.sentences) ? block.sentences : []) {
    const piece = String(typeof item === 'string' ? item : item?.text || '').trim();
    if (!piece) continue;
    const pos = text.indexOf(piece, sentCur);
    if (pos < 0) continue;
    const end = pos + piece.length;
    sentences.push({ start: pos, end, text: text.slice(pos, end) });
    sentCur = end;
  }
  if (!sentences.length && text.trim()) {
    for (const m of text.matchAll(/[^.!?\n]+[.!?]+(?=["'”’)\]]*)|[^.!?\n]+$/g)) {
      const raw = m[0];
      const lead = raw.length - raw.trimStart().length;
      const trail = raw.length - raw.trimEnd().length;
      const start = m.index + lead;
      const end = m.index + raw.length - trail;
      if (end > start) sentences.push({ start, end, text: text.slice(start, end) });
    }
    if (!sentences.length) sentences.push({ start: 0, end: text.length, text });
  }

  return { groups: alignedGroups, predicates, sentences, core, signals };
}

const excerpts = draft => Array.isArray(draft.excerpts) ? draft.excerpts : draft.quote ? [{ quote: draft.quote, before: draft.before || '', after: draft.after || '' }] : [];
function setExcerpts(draft, items) {
  draft.excerpts = items;
  Object.assign(draft, items[0] || { quote: '', before: '', after: '' });
}

function separateHeadings(content) {
  for (const p of content.querySelectorAll('p')) {
    const first = [...p.childNodes].find(n => n.textContent.trim());
    if (first?.nodeType === 1 && first.tagName === 'STRONG' && first.textContent.trim().length < 160 && /[.!?:]$/.test(first.textContent.trim()) && first.nextSibling?.textContent.trim()) first.classList.add('era-inline-heading');
  }
}

function textNodes(el) {
  const out = [], walker = el.ownerDocument.createTreeWalker(el, 4);
  for (let node; (node = walker.nextNode());) if (!node.parentElement.closest(SKIP)) out.push(node);
  return out;
}

function valid(result, texts, language = 'en', expectedVersion = null) {
  if (!Object.hasOwn(VERSIONS, language)) return false;
  const want = expectedVersion || VERSIONS[language];
  if (result?.version !== want || (result.language || 'en') !== language || !Array.isArray(result.blocks) || result.blocks.length !== texts.length) return false;
  return result.blocks.every((block, i) => block && ['groups', 'predicates', 'sentences', 'core', 'signals'].every(key => {
    if (!Array.isArray(block[key])) return false;
    let end = 0;
    return block[key].every(s => {
      const ok = Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= end && s.end > s.start && s.end <= texts[i].length && texts[i].slice(s.start, s.end) === s.text
        && (key !== 'predicates' || ROLES[s.role])
        && (key !== 'core' || CORE_ROLES[s.role])
        && (key !== 'signals' || SIGNAL_LABELS[s.kind]);
      end = s.end;
      return !!ok;
    });
  }));
}

function locate(text, quote, before = '', after = '') {
  if (!quote) return -1;
  const hits = [];
  for (let pos = text.indexOf(quote); pos >= 0; pos = text.indexOf(quote, pos + 1)) hits.push(pos);
  if (hits.length === 1) return hits[0];
  const contextual = hits.filter(i => (!before || text.slice(Math.max(0, i - before.length), i) === before) && (!after || text.slice(i + quote.length, i + quote.length + after.length) === after));
  return contextual.length === 1 ? contextual[0] : -1;
}

function vocabTarget(text) {
  if (!/^[\p{Script=Latin}\p{M}]+(?:[-'’][\p{Script=Latin}\p{M}]+)*(?: [\p{Script=Latin}\p{M}]+(?:[-'’][\p{Script=Latin}\p{M}]+)*){0,2}$/u.test(text) || !/\p{Script=Latin}/u.test(text) || /^\p{M}/u.test(text) || /[ '\-’]\p{M}/u.test(text) || text.length > 80) throw Error('请选择完整的英语或西语单词，或最多三个词的短语。');
  return text.normalize('NFC').toLowerCase();
}

function linkCandidates(raw, quote, cache) {
  const frontmatter = raw.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*(?:\r?\n|$)/)?.[0].length || 0;
  const excluded = [...(cache.links || []), ...(cache.embeds || []), ...(cache.sections || []).filter(s => ['code', 'yaml', 'html'].includes(s.type))].map(s => [s.position.start.offset, s.position.end.offset]);
  const hits = [];
  for (let start = raw.indexOf(quote, frontmatter); start >= 0; start = raw.indexOf(quote, start + quote.length)) {
    const end = start + quote.length;
    if ((wordPart(raw[start - 1] || '') || raw[start - 1] === '\\') || wordPart(raw[end] || '') || excluded.some(([a, b]) => start < b && end > a)) continue;
    hits.push({ start, end });
  }
  return hits;
}

function applyLinkPatch(raw, expectedHash, start, before, after) {
  if (hash(raw) !== expectedHash || raw.slice(start, start + before.length) !== before) throw Error('源文件已变化，请刷新后再试。');
  return raw.slice(0, start) + after + raw.slice(start + before.length);
}

function quoteMarkdown(items, eol = '\n') {
  return items.map(item => item.quote.split(/\r?\n/).map(line => `> ${line}`).join(eol)).join(eol + eol);
}

function notePrefix(label, link, question, quotes, eol = '\n') {
  const quoted = quoteMarkdown(quotes, eol);
  return `## ${label}${eol}${eol}来源：${link}${eol}${eol}${question ? `问题：${question}${eol}${eol}` : ''}${quoted ? quoted + eol + eol : ''}`;
}

function noteEntries(raw) {
  const entries = []; let previousEnd = 0;
  for (const match of raw.matchAll(/<!-- era:([A-Za-z0-9+/=]+) -->/g)) {
    try {
      const meta = JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
      if (!meta || (typeof meta.quote !== 'string' && !Array.isArray(meta.excerpts))) continue;
      const section = raw.slice(previousEnd, match.index), heading = /^## ([^\r\n]+)\r?\n\r?\n来源：([^\r\n]+)\r?\n\r?\n/m.exec(section);
      if (!heading) continue;
      const start = previousEnd + heading.index, end = match.index + match[0].length;
      const markdown = raw.slice(start, match.index), eol = heading[0].includes('\r\n') ? '\r\n' : '\n';
      const prefix = notePrefix(heading[1], heading[2], meta.question || '', excerpts(meta), eol);
      const editable = markdown.startsWith(prefix) && markdown.endsWith(eol + eol);
      entries.push({
        ...meta, meta, start, end, original: raw.slice(start, end), label: heading[1], link: heading[2], eol, markdown,
        line: raw.slice(0, start).split('\n').length - 1, editable, text: editable ? markdown.slice(prefix.length, -2 * eol.length) : ''
      });
    } catch { /* Malformed or externally restructured notes are never overwritten. */ }
    finally { previousEnd = match.index + match[0].length; }
  }
  return entries;
}

function updatedEntry(edit, draft, sourceHash) {
  const quotes = excerpts(draft), meta = {
    ...edit.meta, id: edit.meta?.id || randomUUID(), ...quotes[0],
    quote: quotes[0]?.quote || '', before: quotes[0]?.before || '', after: quotes[0]?.after || '', excerpts: quotes, question: draft.question || '', sourceHash
  };
  const eol = edit.eol || '\n';
  const marker = Buffer.from(JSON.stringify(meta), 'utf8').toString('base64');
  return notePrefix(edit.label, edit.link, meta.question, quotes, eol) + draft.text + eol + eol + `<!-- era:${marker} -->`;
}

function replaceEntry(raw, edit, next) {
  const start = raw.indexOf(edit.original);
  if (start < 0 || raw.indexOf(edit.original, start + 1) >= 0) throw Error('这条手札已在别处修改，未覆盖。当前内容仍保留。');
  return raw.slice(0, start) + next + raw.slice(start + edit.original.length);
}

function buildAiBundle({ title, language, goal, selection, draftText, excerptsList, vocabulary, paragraphs }) {
  const lines = [`# ${title}（${LANGUAGE_NAMES[language] || '英语'}）`];
  if (goal) lines.push('', `## 当前阅读目标`, goal);
  if (selection) lines.push('', `## 关注选段`, `> ${selection.replace(/\r?\n/g, '\n> ')}`);
  if (excerptsList?.length) lines.push('', `## 已摘录`, excerptsList.map(q => `> ${q.replace(/\r?\n/g, '\n> ')}`).join('\n\n'));
  if (draftText?.trim()) lines.push('', `## 我的手札草稿`, draftText.trim());
  if (vocabulary?.length) lines.push('', `## 本文已标词`, vocabulary.join(' · '));
  if (paragraphs?.length) lines.push('', `## 正文`, paragraphs.join('\n\n'));
  return lines.join('\n');
}

function decorate(el, block, blockId) {
  const starts = block.groups.map(s => s.start + s.text.search(/\S/));
  const ends = block.groups.map(s => s.start + s.text.trimEnd().length);
  const core = block.core || [];
  const signals = block.signals || [];
  const points = [...new Set([
    0,
    ...block.groups.flatMap(s => [s.start, s.end]),
    ...starts, ...ends,
    ...block.predicates.flatMap(s => [s.start, s.end]),
    ...core.flatMap(s => [s.start, s.end]),
    ...signals.flatMap(s => [s.start, s.end]),
    ...block.sentences.flatMap(s => [s.start, s.end])
  ])].sort((a, b) => a - b);

  const segments = [];
  let g = 0, p = 0, c = 0, sig = 0, sentence = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const start = points[i], end = points[i + 1];
    while (g < block.groups.length && block.groups[g].end <= start) g++;
    while (p < block.predicates.length && block.predicates[p].end <= start) p++;
    while (c < core.length && core[c].end <= start) c++;
    while (sig < signals.length && signals[sig].end <= start) sig++;
    while (sentence < block.sentences.length - 1 && block.sentences[sentence].end <= start) sentence++;
    segments.push({
      start, end,
      sentence: `${blockId}-${sentence}`,
      group: starts[g] <= start && start < ends[g] ? g % 2 : -1,
      boundary: g > 0 ? starts[g] : -1,
      pred: block.predicates[p]?.start <= start ? block.predicates[p] : null,
      core: core[c]?.start <= start ? core[c] : null,
      signal: signals[sig]?.start <= start ? signals[sig] : null
    });
  }

  let offset = 0, cursor = 0;
  for (const node of textNodes(el)) {
    const start = offset, end = start + node.data.length;
    offset = end;
    const fragment = el.ownerDocument.createDocumentFragment();
    let pos = start;
    while (pos < end) {
      while (cursor < segments.length && segments[cursor].end <= pos) cursor++;
      const segment = segments[cursor], stop = Math.min(end, segment?.end ?? end);
      const text = node.data.slice(pos - start, stop - start);
      if (!segment || (segment.group < 0 && !segment.pred && !segment.core && !segment.signal)) {
        fragment.append(el.ownerDocument.createTextNode(text));
        pos = stop;
        continue;
      }
      const mark = el.ownerDocument.createElement('span');
      mark.className = 'era-mark';
      mark.textContent = text;
      mark.dataset.sentence = segment.sentence;
      if (segment.group >= 0) mark.dataset.group = String(segment.group);
      if (segment.boundary >= pos && segment.boundary < stop) mark.dataset.groupStart = 'true';
      const tips = [];
      if (segment.pred) {
        mark.dataset.role = segment.pred.role;
        tips.push(`${ROLES[segment.pred.role]} · ${segment.pred.chain}`);
      }
      if (segment.core) {
        mark.dataset.core = segment.core.role;
        if (!segment.pred) tips.push(`主干${CORE_ROLES[segment.core.role]}`);
      }
      if (segment.signal) {
        mark.dataset.signal = segment.signal.kind;
        tips.push(`${SIGNAL_LABELS[segment.signal.kind]} · ${segment.signal.text}`);
      }
      if (tips.length) mark.title = tips.join(' / ');
      fragment.append(mark);
      pos = stop;
    }
    node.replaceWith(fragment);
  }
}

class Reader extends FileView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.generation = 0;
    this.lens = ['plain', 'phrasing', 'spine'].includes(plugin?.data?.lens) ? plugin.data.lens : 'phrasing';
    this.opts = {
      verbs: plugin?.data?.opts?.verbs ?? true,
      nonfinite: plugin?.data?.opts?.nonfinite ?? false,
      signals: plugin?.data?.opts?.signals ?? true
    };
    this.linkHistory = [];
    this.panel = 'notes';
    this.sidebarCollapsed = !!plugin?.data?.sidebarCollapsed;
    this.blockData = new Map();
    this.inspectedSentence = null;
    this.tooltipWarmUntil = 0;
    this.scope = new Scope(this.app.scope);
    this.scope.register(['Mod'], 'f', () => { this.openSearch(); return false; });
  }

  getViewType() { return TYPE; }
  getDisplayText() { return this.file ? `精读 · ${this.file.basename}` : '精读'; }
  getIcon() { return 'book-open-text'; }
  getState() { return { file: this.file?.path }; }
  canAcceptExtension(extension) { return extension === 'md'; }
  async onLoadFile() { await this.render(); }
  async onUnloadFile() {
    this.generation++;
    clearTimeout(this.previewTimer);
    clearTimeout(this.tooltipTimer);
    clearTimeout(this.popoverTimer);
    this.previewGeneration = (this.previewGeneration || 0) + 1;
    this.worker?.kill();
    await this.plugin.flush();
  }
  getMode() { return 'preview'; }

  get scroll() {
    let line = 0;
    const top = this.article?.getBoundingClientRect().top || 0;
    for (const { heading, el } of this.outlineHeadings || []) {
      if (el.getBoundingClientRect().top <= top + 45) line = heading.position.end.line;
    }
    return line;
  }

  setEphemeralState(state) {
    if (!Number.isInteger(state?.line)) return;
    if (this.stale) { this.notifyError('源文件已更新，请先刷新。'); return; }
    const headings = this.outlineHeadings || [];
    const target = headings.find(x => x.heading.position.start.line === state.line)
      || [...headings].reverse().find(x => x.heading.position.start.line <= state.line);
    if (target) { target.el.scrollIntoView({ block: 'start' }); this.app.workspace.trigger('markdown-scroll', this); }
  }

  mapOutlineHeadings() {
    const cached = this.app.metadataCache.getFileCache(this.file)?.headings || [];
    const elements = [...this.article.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(el => !el.closest('.internal-embed'));
    this.outlineHeadings = []; let cursor = 0;
    for (const heading of cached) {
      const index = elements.findIndex((el, i) => i >= cursor && Number(el.tagName.slice(1)) === heading.level
        && (el.dataset.heading === heading.heading || el.textContent.trim() === heading.heading));
      if (index >= 0) { this.outlineHeadings.push({ heading, el: elements[index] }); cursor = index + 1; }
    }
  }

  async onOpen() { this.contentEl.addClass('era-view'); }
  async onClose() {
    this.generation++;
    clearTimeout(this.previewTimer);
    clearTimeout(this.tooltipTimer);
    clearTimeout(this.popoverTimer);
    this.previewGeneration = (this.previewGeneration || 0) + 1;
    if (this.article) this.clearSearchHighlight();
    this.child?.unload();
    this.worker?.kill();
    await this.plugin.flush();
  }

  draft() { return this.plugin.data.drafts[this.file.path] ||= { text: '', quote: '', before: '', after: '', question: '' }; }
  parkedDrafts() { return (this.plugin.data.parkedDrafts ||= {})[this.file.path] ||= []; }

  switchDraft(next) {
    const current = this.draft(), parked = this.parkedDrafts();
    if (next !== current) {
      const index = parked.indexOf(next);
      if (index >= 0) parked.splice(index, 1);
      if (current.text.trim() || current.question || excerpts(current).length || current.edit) parked.push(current);
      this.plugin.data.drafts[this.file.path] = index >= 0 ? next : { text: '', quote: '', before: '', after: '', question: '', ...next };
    }
    this.showDraft(); this.selectPanel('notes'); this.editor.focus(); this.plugin.scheduleFlush();
  }

  showDraft() {
    const d = this.draft();
    this.editor.value = d.text;
    const editing = !!d.edit;
    this.editingBar.hidden = !editing;
    if (editing) this.editingLabel.textContent = `编辑中 · ${d.edit.label}`;
    this.saveNoteButton.querySelector('.era-button-label').textContent = editing ? '更新' : '保存';

    this.quoteEl.empty();
    const items = excerpts(d);
    this.quoteEl.hidden = !items.length;
    this.clearQuoteButton.hidden = !items.length;
    items.forEach((item, i) => {
      const row = this.quoteEl.createDiv('era-excerpt');
      row.createEl('blockquote', { text: item.quote });
      const rm = this.iconButton(row, '移除摘录', 'x', () => {
        setExcerpts(d, excerpts(d).filter((_, index) => index !== i));
        this.showDraft(); this.plugin.scheduleFlush();
      });
      rm.addClass('era-remove-excerpt');
    });

    this.questionChip.hidden = !d.question;
    if (d.question) this.questionChipText.textContent = d.question;

    if (this.preview) {
      this.preview.hidden = !this.previewEnabled;
      this.previewButton?.setAttribute('aria-pressed', String(!!this.previewEnabled));
      this.scheduleNotePreview();
    }

    this.draftSelect.empty();
    const parked = this.parkedDrafts();
    this.draftSelect.createEl('option', { text: `暂存（${parked.length}）`, value: '' });
    parked.forEach((item, i) => this.draftSelect.createEl('option', { text: `${i + 1}. ${item.edit ? '编辑 · ' : ''}${(item.question || item.quote || item.text).slice(0, 60)}`, value: String(i) }));
    this.draftSelect.hidden = !parked.length;
  }

  notifyError(message) {
    this.showToast(message, 'error');
    if (typeof Notice === 'function') new Notice(message);
  }

  showToast(text, state = 'info') {
    if (!this.toastEl) return;
    clearTimeout(this.toastTimer);
    if (!text) { this.toastEl.hidden = true; return; }
    this.toastEl.textContent = text;
    this.toastEl.dataset.state = state;
    this.toastEl.hidden = false;
    if (state !== 'error' && state !== 'busy') {
      this.toastTimer = setTimeout(() => { if (this.toastEl) this.toastEl.hidden = true; }, 2600);
    }
  }

  status(text, state = 'ready') {
    if (state === 'error') this.showToast(text, 'error');
    else if (state === 'busy') this.setBusyIndicator(true, text);
    else this.setBusyIndicator(false);
  }

  setBusyIndicator(busy, tip = '') {
    if (!this.busyDot) return;
    this.busyDot.hidden = !busy;
    if (tip) this.busyDot.setAttribute('aria-label', tip);
  }

  flashSuccess(button) {
    if (!button || !button.isConnected) return;
    const iconSlot = button.querySelector('.era-button-icon');
    const prevIcon = button.dataset.icon;
    button.classList.add('era-confirmed');
    if (iconSlot && prevIcon) setIcon(iconSlot, 'check');
    clearTimeout(button._confirmTimer);
    button._confirmTimer = setTimeout(() => {
      button.classList.remove('era-confirmed');
      if (iconSlot && prevIcon) setIcon(iconSlot, prevIcon);
    }, 1150);
  }

  attachTooltip(el, text) {
    if (!text) return;
    el.dataset.tip = text;
    el.addEventListener('mouseenter', () => this.showTooltip(el));
    el.addEventListener('mouseleave', () => this.hideTooltip());
    el.addEventListener('focus', () => this.showTooltip(el, true));
    el.addEventListener('blur', () => this.hideTooltip());
    el.addEventListener('mousedown', () => this.hideTooltip());
  }

  showTooltip(target, instant = false) {
    if (!this.tooltipEl || !target?.dataset.tip) return;
    clearTimeout(this.tooltipTimer);
    const warm = instant || Date.now() < this.tooltipWarmUntil;
    const reveal = () => {
      if (!target.isConnected) return;
      this.tooltipEl.textContent = target.dataset.tip;
      this.tooltipEl.dataset.instant = warm ? 'true' : 'false';
      this.tooltipEl.hidden = false;
      const viewRect = this.contentEl.getBoundingClientRect();
      const rect = target.getBoundingClientRect();
      const tipRect = this.tooltipEl.getBoundingClientRect();
      let left = rect.left - viewRect.left + (rect.width - tipRect.width) / 2;
      left = Math.max(8, Math.min(viewRect.width - tipRect.width - 8, left));
      const below = rect.bottom - viewRect.top + 6;
      const top = below + tipRect.height > viewRect.height - 8 ? rect.top - viewRect.top - tipRect.height - 6 : below;
      this.tooltipEl.style.left = `${Math.round(left)}px`;
      this.tooltipEl.style.top = `${Math.round(top)}px`;
      this.tooltipEl.dataset.open = 'true';
      this.tooltipWarmUntil = Date.now() + 650;
    };
    if (warm) reveal();
    else this.tooltipTimer = setTimeout(reveal, 340);
  }

  hideTooltip() {
    clearTimeout(this.tooltipTimer);
    if (!this.tooltipEl) return;
    this.tooltipEl.dataset.open = 'false';
    this.tooltipEl.hidden = true;
  }

  button(parent, label, action, icon, tip) {
    const button = parent.createEl('button', { cls: 'era-button', attr: { type: 'button', 'aria-label': tip || label } });
    if (icon) {
      button.dataset.icon = icon;
      setIcon(button.createSpan('era-button-icon'), icon);
    }
    button.createSpan({ cls: 'era-button-label', text: label });
    if (tip) this.attachTooltip(button, tip);
    this.bindAction(button, action);
    return button;
  }

  iconButton(parent, label, icon, action) {
    const button = parent.createEl('button', { cls: 'era-icon-btn', attr: { type: 'button', 'aria-label': label } });
    button.dataset.icon = icon;
    setIcon(button.createSpan('era-button-icon'), icon);
    this.attachTooltip(button, label);
    this.bindAction(button, action);
    return button;
  }

  bindAction(button, action) {
    button.addEventListener('click', async () => {
      if (button.disabled) return;
      this.hideTooltip();
      try {
        const result = action();
        if (result?.then) { button.disabled = true; button.setAttribute('aria-busy', 'true'); await result; }
      } catch (e) { this.notifyError(e.message); }
      finally {
        button.disabled = button === this.undoLinkButton && !this.linkHistory.length;
        button.removeAttribute('aria-busy');
      }
    });
  }

  selectPanel(name) {
    const validName = name === 'questions' ? 'questions' : 'notes';
    this.panel = validName;
    for (const key of ['notes', 'questions']) {
      this[`${key}Panel`].hidden = validName !== key;
      this[`${key}Tab`].setAttribute('aria-selected', String(validName === key));
      this[`${key}Tab`].tabIndex = validName === key ? 0 : -1;
    }
    this.setSidebarCollapsed(false);
  }

  setSidebarCollapsed(collapsed) {
    this.sidebarCollapsed = !!collapsed;
    this.layout?.classList.toggle('era-focus', this.sidebarCollapsed);
    if (this.sidebarButton) {
      this.sidebarButton.setAttribute('aria-pressed', String(!this.sidebarCollapsed));
      this.sidebarButton.dataset.tip = this.sidebarCollapsed ? '展开边栏' : '收起边栏';
    }
    if (this.plugin?.data) {
      this.plugin.data.sidebarCollapsed = this.sidebarCollapsed;
      this.plugin.scheduleFlush();
    }
  }

  setLens(nextLens, keyboard = false) {
    if (!['plain', 'phrasing', 'spine'].includes(nextLens)) return;
    this.lens = nextLens;
    if (this.plugin?.data) {
      this.plugin.data.lens = nextLens;
      this.plugin.scheduleFlush();
    }
    this.syncLensUI(keyboard);
    if (nextLens === 'plain') this.hidePackPrompt();
    if (nextLens !== 'plain' && !this.analysisReady && !this.analysisTask && !this.stale && !this.article?.hasAttribute('aria-busy')) {
      this.analyze().catch(e => this.notifyError(e.message));
    }
  }

  syncLensUI(keyboard = false) {
    if (!this.article) return;
    const active = this.analysisReady && this.lens !== 'plain';
    this.article.classList.toggle('era-colors', active);
    this.article.dataset.lens = this.lens;
    this.article.classList.toggle('era-verbs', !!this.opts.verbs);
    this.article.classList.toggle('era-nonfinite', !!this.opts.nonfinite);
    this.article.classList.toggle('era-signals', !!this.opts.signals);
    for (const item of LENSES) {
      const btn = this.lensButtons?.[item.id];
      if (!btn) continue;
      const selected = this.lens === item.id;
      btn.setAttribute('aria-checked', String(selected));
      btn.tabIndex = selected ? 0 : -1;
    }
    this.positionLensThumb(keyboard);
    if (this.keyTrigger) this.keyTrigger.hidden = this.lens === 'plain';
    if (this.lens === 'plain' && this.keyPopover) this.keyPopover.hidden = true;
    this.syncKeyPopover();
  }

  positionLensThumb(instant = false) {
    const thumb = this.lensThumb, activeBtn = this.lensButtons?.[this.lens];
    if (!thumb || !activeBtn) return;
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    if (!w) return;
    thumb.dataset.instant = instant ? 'true' : 'false';
    thumb.style.width = `${w}px`;
    thumb.style.transform = `translateX(${x}px)`;
  }

  syncKeyPopover() {
    if (!this.keyPopover) return;
    this.keyPopover.dataset.lens = this.lens;
    if (this.optVerbs) this.optVerbs.checked = !!this.opts.verbs;
    if (this.optNonfinite) this.optNonfinite.checked = !!this.opts.nonfinite;
    if (this.optSignals) this.optSignals.checked = !!this.opts.signals;
  }

  syncLangUI(instant = false) {
    for (const code of ['en', 'es']) {
      const btn = this.langButtons?.[code];
      if (!btn) continue;
      const active = this.language === code;
      btn.setAttribute('aria-checked', String(active));
      btn.tabIndex = active ? 0 : -1;
      btn.disabled = !!this.analysisTask;
    }
    const thumb = this.langThumb, activeBtn = this.langButtons?.[this.language];
    if (thumb && activeBtn && activeBtn.offsetWidth) {
      thumb.dataset.instant = instant ? 'true' : 'false';
      thumb.style.width = `${activeBtn.offsetWidth}px`;
      thumb.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
    }
  }

  updateUndoVisibility() {
    if (!this.undoLinkButton) return;
    const hasUndo = this.linkHistory.length > 0;
    this.undoLinkButton.hidden = !hasUndo;
    this.undoLinkButton.disabled = !hasUndo;
  }

  updateProgress() {
    if (!this.article || !this.progressFill) return;
    const max = this.article.scrollHeight - this.article.clientHeight;
    const ratio = max > 20 ? Math.max(0, Math.min(1, this.article.scrollTop / max)) : 0;
    this.progressFill.style.transform = `scaleX(${ratio})`;
  }

  async render() {
    if (this.linkWriting) throw Error('正在保存标词，请稍后刷新。');
    await this.plugin.readyFile(this.file);
    const raw = await this.app.vault.read(this.file);
    if (this.renderedPath === this.file.path && this.sourceHash === hash(raw) && this.article?.isConnected) {
      this.stale = false;
      this.refreshButton?.classList.remove('era-stale');
      this.syncLensUI(true);
      return;
    }
    const generation = ++this.generation;
    clearTimeout(this.previewTimer);
    clearTimeout(this.tooltipTimer);
    clearTimeout(this.popoverTimer);
    this.previewGeneration = (this.previewGeneration || 0) + 1;
    this.worker?.kill(); this.worker = null; this.analysisTask = null; this.analysisReady = false;
    this.blockData = new Map();
    this.inspectedSentence = null;
    if (this.article) this.clearSearchHighlight();
    this.searchHighlightStyle = null;
    this.contentEl.empty();
    this.child?.unload(); this.previewChild = null; this.child = new Component(); this.child.load();
    this.lastWordRange = null; this.bracket = null;
    if (generation !== this.generation) return;

    this.sourceHash = hash(raw); this.sourceRaw = raw; this.stale = false; this.linkHistory = [];
    this.renderedPath = this.file.path;
    const body = raw.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*(?:\r?\n|$)/, '');
    const savedLang = this.plugin.data.languages?.[this.file.path];
    this.language = savedLang === 'es' || savedLang === 'en' ? savedLang : detectLanguage(body);

    const metadata = this.app.metadataCache.getFileCache(this.file);
    const displayTitle = String(metadata?.frontmatter?.title || metadata?.headings?.find(h => h.level === 1)?.heading || this.file.basename);

    // Unified single-row 48px masthead
    const bar = this.contentEl.createEl('header', { cls: 'era-bar' });
    const barInner = bar.createDiv('era-bar-inner');

    const titleWrap = barInner.createDiv('era-bar-title');
    titleWrap.createEl('span', { cls: 'era-doc-title', text: displayTitle, attr: { title: displayTitle } });

    const center = barInner.createDiv('era-bar-center');
    const seg = center.createDiv({ cls: 'era-segmented', attr: { role: 'radiogroup', 'aria-label': '阅读视图' } });
    this.lensThumb = seg.createSpan({ cls: 'era-seg-thumb', attr: { 'aria-hidden': 'true' } });
    this.lensButtons = {};
    for (const item of LENSES) {
      const btn = seg.createEl('button', {
        cls: 'era-seg-btn',
        text: item.label,
        attr: { type: 'button', role: 'radio', 'aria-checked': String(this.lens === item.id) }
      });
      this.attachTooltip(btn, item.tip);
      btn.addEventListener('click', () => this.setLens(item.id, false));
      btn.addEventListener('keydown', e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const ids = LENSES.map(x => x.id);
        const idx = ids.indexOf(item.id);
        const target = e.key === 'Home' ? ids[0] : e.key === 'End' ? ids.at(-1) : ids[(idx + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length];
        this.setLens(target, true);
        this.lensButtons[target].focus();
      });
      this.lensButtons[item.id] = btn;
    }

    const keyWrap = center.createDiv('era-key-wrap');
    this.keyTrigger = this.iconButton(keyWrap, '显示选项与图例', 'sliders-horizontal', () => {
      const open = this.keyPopover.hidden;
      this.keyPopover.hidden = !open;
      this.keyTrigger.setAttribute('aria-expanded', String(open));
    });
    this.keyTrigger.setAttribute('aria-expanded', 'false');
    this.buildKeyPopover(keyWrap);

    const tools = barInner.createDiv('era-bar-tools');
    this.busyDot = tools.createSpan({ cls: 'era-busy-dot', attr: { role: 'status', 'aria-live': 'polite' } });
    this.busyDot.hidden = true;

    const langSeg = tools.createDiv({ cls: 'era-lang-toggle', attr: { role: 'radiogroup', 'aria-label': '文章语言' } });
    this.langThumb = langSeg.createSpan({ cls: 'era-seg-thumb', attr: { 'aria-hidden': 'true' } });
    this.langButtons = {};
    for (const code of ['en', 'es']) {
      const btn = langSeg.createEl('button', {
        cls: 'era-lang-btn',
        text: LANGUAGE_CODES[code],
        attr: { type: 'button', role: 'radio', 'aria-checked': String(this.language === code) }
      });
      this.attachTooltip(btn, LANGUAGE_NAMES[code]);
      btn.addEventListener('click', () => {
        try { this.setLanguage(code, false); }
        catch (err) { this.notifyError(err.message); }
      });
      this.langButtons[code] = btn;
    }

    this.undoLinkButton = this.iconButton(tools, '撤销标词', 'undo-2', () => this.undoLink());
    this.undoLinkButton.hidden = true;
    this.undoLinkButton.disabled = true;

    this.iconButton(tools, '查找 · Ctrl+F', 'search', () => this.openSearch());
    this.copyAiButton = this.iconButton(tools, '带给 AI', 'sparkles', () => this.copyForAi());
    this.iconButton(tools, '源文件', 'file-text', () => this.app.workspace.openLinkText(this.file.path, '', true));
    this.refreshButton = this.iconButton(tools, '刷新', 'refresh-cw', () => this.render());
    this.sidebarButton = this.iconButton(tools, this.sidebarCollapsed ? '展开边栏' : '收起边栏', 'panel-right', () => this.setSidebarCollapsed(!this.sidebarCollapsed));
    this.sidebarButton.setAttribute('aria-pressed', String(!this.sidebarCollapsed));

    // 2px reading progress hairline
    const progress = this.contentEl.createDiv({ cls: 'era-progress', attr: { 'aria-hidden': 'true' } });
    this.progressFill = progress.createSpan('era-progress-fill');

    // Inline find bar (hidden until Ctrl+F)
    this.searchBar = this.contentEl.createDiv('era-search'); this.searchBar.hidden = true;
    const searchBox = this.searchBar.createDiv('era-search-box');
    setIcon(searchBox.createSpan({ cls: 'era-search-icon', attr: { 'aria-hidden': 'true' } }), 'search');
    this.searchInput = searchBox.createEl('input', { attr: { type: 'text', placeholder: '查找…', 'aria-label': '查找正文', autocomplete: 'off', spellcheck: 'false' } });
    this.searchCount = searchBox.createSpan({ cls: 'era-search-count', attr: { role: 'status', 'aria-live': 'polite' } });
    this.findPrevious = this.iconButton(searchBox, '上一处', 'chevron-up', () => this.findText(-1));
    this.findNext = this.iconButton(searchBox, '下一处', 'chevron-down', () => this.findText(1));
    this.findPrevious.disabled = this.findNext.disabled = true;
    this.iconButton(searchBox, '关闭查找', 'x', () => this.closeSearch());
    this.searchInput.addEventListener('input', () => this.findText(0));
    this.searchInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); this.findText(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape') { e.preventDefault(); this.closeSearch(); }
    });

    // Main split layout
    this.layout = this.contentEl.createDiv({ cls: `era-layout${this.sidebarCollapsed ? ' era-focus' : ''}` });
    this.readingCol = this.layout.createDiv('era-reading-col');

    // Optional slim goal strip aligned flush with the reading column (hidden unless active)
    this.goalBar = this.readingCol.createDiv('era-goal-bar');
    const goalInner = this.goalBar.createDiv('era-goal-inner');
    setIcon(goalInner.createSpan({ cls: 'era-goal-icon', attr: { 'aria-hidden': 'true' } }), 'flag');
    this.goalText = goalInner.createSpan('era-goal-text');
    const goalTools = goalInner.createDiv('era-goal-tools');
    this.iconButton(goalTools, '回答', 'pen-line', () => { const q = this.readingGoal(); if (q) this.answerQuestion(q); });
    this.iconButton(goalTools, '清除目标', 'x', () => this.setGoal(''));
    this.showGoal();

    // Quiet on-demand language pack / engine prompt (hidden unless needed)
    this.packBar = this.readingCol.createDiv({ cls: 'era-pack-bar', attr: { role: 'region', 'aria-label': '语言包' } });
    this.packBar.hidden = true;

    this.article = this.readingCol.createDiv('era-article markdown-rendered');
    this.article.setAttribute('tabindex', '0');
    this.article.setAttribute('aria-label', '文章正文');
    this.article.setAttribute('aria-busy', 'true');
    this.article.addEventListener('keydown', e => { if (e.key === 'Escape') { this.clearSentence(); this.hideSelectionPopover(); } });
    this.article.addEventListener('scroll', () => {
      this.updateProgress();
      this.hideSelectionPopover();
      this.app.workspace.trigger('markdown-scroll', this);
    }, { passive: true });

    // In-place bottom-docked Sentence Inspector tray (never mutates .era-content offsets!)
    this.inspectorEl = this.readingCol.createDiv({ cls: 'era-inspector', attr: { role: 'region', 'aria-label': '拆句' } });
    this.inspectorEl.hidden = true;

    // Floating selection popover + custom tooltip + quiet toast
    this.popoverEl = this.contentEl.createDiv({ cls: 'era-popover', attr: { role: 'toolbar', 'aria-label': '选区操作' } });
    this.popoverEl.hidden = true;
    this.popoverEl.addEventListener('mousedown', e => e.preventDefault());

    this.tooltipEl = this.contentEl.createDiv({ cls: 'era-tooltip', attr: { role: 'tooltip' } });
    this.tooltipEl.hidden = true;

    this.toastEl = this.contentEl.createDiv({ cls: 'era-toast', attr: { role: 'status', 'aria-live': 'polite' } });
    this.toastEl.hidden = true;

    const doc = this.article.ownerDocument;
    this.child.registerDomEvent(doc, 'selectionchange', () => {
      const s = doc.getSelection();
      if (s?.rangeCount && !s.isCollapsed && this.article.contains(s.getRangeAt(0).commonAncestorContainer)) {
        this.lastWordRange = s.getRangeAt(0).cloneRange();
        clearTimeout(this.popoverTimer);
        this.popoverTimer = setTimeout(() => this.showSelectionPopover(), 110);
      } else {
        this.hideSelectionPopover();
      }
    });
    this.child.registerDomEvent(doc, 'mousedown', e => {
      if (this.keyPopover && !this.keyPopover.hidden && !this.keyPopover.contains(e.target) && !this.keyTrigger.contains(e.target)) {
        this.keyPopover.hidden = true;
        this.keyTrigger.setAttribute('aria-expanded', 'false');
      }
      if (!this.popoverEl.contains(e.target) && !this.article.contains(e.target)) this.hideSelectionPopover();
    });
    this.article.addEventListener('mousedown', e => {
      this.lastWordRange = null;
      this.bracket = null;
      if (e.altKey && this.analysisReady) {
        const mark = e.target.closest?.('.era-mark');
        if (mark?.dataset.sentence) {
          e.preventDefault();
          this.inspectSentenceId(mark.dataset.sentence);
        }
      }
    });
    this.child.registerDomEvent(doc.defaultView, 'keydown', e => this.readerKey(e), true);
    this.child.registerDomEvent(doc.defaultView, 'resize', () => {
      this.positionLensThumb(true);
      this.syncLangUI(true);
      this.hideSelectionPopover();
    });

    // Native hover preview + link opening
    this.hoverPopover = null;
    this.child.register(() => { this.hoverPopover?.unload(); this.hoverPopover = null; });
    this.child.registerDomEvent(this.article, 'mouseover', event => {
      const anchor = event.target.closest?.('a.internal-link');
      const href = anchor?.getAttribute('data-href');
      if (!href || this.linkWriting || event.buttons || (event.relatedTarget instanceof doc.defaultView.Node && anchor.contains(event.relatedTarget))) return;
      this.app.workspace.trigger('hover-link', { event, source: TYPE, hoverParent: this, targetEl: anchor, linktext: href, sourcePath: this.file.path });
    });
    const openLink = event => {
      if (event.type === 'auxclick' && event.button !== 1) return;
      const anchor = event.target.closest?.('a.internal-link');
      const href = anchor?.getAttribute('data-href');
      if (!href) return;
      event.preventDefault(); event.stopPropagation();
      const pane = Keymap.isModEvent(event);
      const target = href.startsWith('#^') ? this.article.querySelector(`[data-block-id="${CSS.escape(href.slice(2))}"]`) : null;
      if (target && !pane) target.scrollIntoView({ block: 'start' });
      else this.app.workspace.openLinkText(href, this.file.path, pane).catch(e => this.notifyError(e.message));
    };
    this.child.registerDomEvent(this.article, 'click', openLink, true);
    this.child.registerDomEvent(this.article, 'auxclick', openLink, true);

    const loading = this.article.createDiv({ cls: 'era-loading', text: '正在加载…' });

    // Margin sidebar (unified paper surface!)
    this.side = this.layout.createDiv('era-side');
    const tabs = this.side.createDiv({ cls: 'era-tabs', attr: { role: 'tablist', 'aria-label': '边栏' } });
    for (const [key, label] of [['notes', '手札'], ['questions', '问题']]) {
      const tab = this[`${key}Tab`] = tabs.createEl('button', {
        cls: 'era-tab',
        attr: { type: 'button', role: 'tab', id: `era-${this.leaf.id}-${key}-tab`, 'aria-controls': `era-${this.leaf.id}-${key}` }
      });
      tab.createSpan({ cls: 'era-tab-label', text: label });
      if (key === 'questions') this.questionsBadge = tab.createSpan({ cls: 'era-tab-count' });
      tab.addEventListener('click', () => this.selectPanel(key));
      tab.addEventListener('keydown', e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        e.preventDefault();
        const next = key === 'notes' ? 'questions' : 'notes';
        this.selectPanel(next);
        this[`${next}Tab`].focus();
      });
      this[`${key}Panel`] = this.side.createDiv({ cls: `era-panel era-${key}-panel`, attr: { role: 'tabpanel', id: `era-${this.leaf.id}-${key}`, 'aria-labelledby': tab.id } });
    }
    for (const key of ['notes', 'questions']) {
      this[`${key}Panel`].hidden = this.panel !== key;
      this[`${key}Tab`].setAttribute('aria-selected', String(this.panel === key));
      this[`${key}Tab`].tabIndex = this.panel === key ? 0 : -1;
    }

    // Notes panel (D-001: zero filler heading, zero empty placeholder box!)
    this.editingBar = this.notesPanel.createDiv('era-editing-bar');
    this.editingLabel = this.editingBar.createSpan('era-editing-label');
    this.iconButton(this.editingBar, '暂存并退出编辑', 'x', () => this.switchDraft({}));
    this.editingBar.hidden = true;

    this.questionChip = this.notesPanel.createDiv('era-question-chip');
    this.questionChipText = this.questionChip.createSpan('era-question-chip-text');
    this.iconButton(this.questionChip, '取消关联问题', 'x', () => { this.draft().question = ''; this.showDraft(); this.plugin.scheduleFlush(); });
    this.questionChip.hidden = true;

    this.quoteEl = this.notesPanel.createDiv('era-excerpts');
    this.quoteEl.hidden = true;

    this.editor = this.notesPanel.createEl('textarea', { attr: { placeholder: '写下手札…', 'aria-label': '手札' } });
    this.editor.value = this.draft().text;
    this.editor.addEventListener('input', () => { this.draft().text = this.editor.value; this.plugin.scheduleFlush(); this.scheduleNotePreview(); });
    this.editor.addEventListener('keydown', e => this.markdownKey(e));

    this.preview = this.notesPanel.createDiv('era-note-preview markdown-rendered');
    this.preview.hidden = true;

    const noteActions = this.notesPanel.createDiv('era-note-actions');
    this.saveNoteButton = this.button(noteActions, '保存', () => this.saveNote(), 'check');
    this.saveNoteButton.addClass('era-primary');
    const noteTools = noteActions.createDiv('era-note-tools');
    const captureBtn = this.iconButton(noteTools, '摘录', 'quote', () => this.capture());
    captureBtn.addEventListener('mousedown', e => e.preventDefault());
    this.previewButton = this.iconButton(noteTools, '预览', 'eye', () => this.togglePreview());
    this.iconButton(noteTools, '新建', 'plus', () => this.switchDraft({}));
    this.clearQuoteButton = this.iconButton(noteTools, '清空摘录', 'trash-2', () => { setExcerpts(this.draft(), []); this.showDraft(); this.plugin.scheduleFlush(); });
    this.iconButton(noteTools, '打开手札', 'external-link', () => this.openNotes());

    this.draftSelect = this.notesPanel.createEl('select', { cls: 'era-draft-select', attr: { 'aria-label': '暂存草稿' } });
    this.draftSelect.addEventListener('change', () => { if (this.draftSelect.value !== '') this.switchDraft(this.parkedDrafts()[Number(this.draftSelect.value)]); });
    this.showDraft();

    this.saved = this.notesPanel.createDiv('era-saved');
    this.syncLensUI(true);
    this.syncLangUI(true);

    await yieldUI();
    const content = doc.createElement('div'); content.className = 'era-content';
    await MarkdownRenderer.render(this.app, body, content, this.file.path, this.child);
    separateHeadings(content);
    if (generation !== this.generation) return;
    loading.replaceWith(content);
    this.article.removeAttribute('aria-busy');
    this.mapOutlineHeadings();
    const blocks = this.app.metadataCache.getFileCache(this.file)?.blocks || {};
    for (const heading of this.article.querySelectorAll('[data-heading]')) {
      const id = heading.dataset.heading.match(/\^([\w-]+)\s*$/)?.[1];
      if (id && blocks[id]) heading.dataset.blockId = id;
    }
    await this.showSaved();
    await this.showQuestions();
    this.updateProgress();
    requestAnimationFrame(() => { this.positionLensThumb(true); this.syncLangUI(true); });

    // Auto-analyze seamlessly when lens requires syntactic markup (D-010!)
    if (this.lens !== 'plain') {
      this.analyze().catch(e => this.notifyError(e.message));
    }
  }

  buildKeyPopover(parent) {
    const pop = this.keyPopover = parent.createDiv({ cls: 'era-key-popover', attr: { role: 'dialog', 'aria-label': '图例与选项' } });
    pop.hidden = true;

    const phrasingKey = pop.createDiv('era-key-section era-key-phrasing');
    const swRow = phrasingKey.createDiv('era-key-row');
    const sw = swRow.createSpan('era-swatches');
    sw.createSpan({ attr: { 'data-group': '0' } });
    sw.createSpan({ attr: { 'data-group': '1' } });
    swRow.createSpan({ text: '意群交替底色' });
    const vRow = phrasingKey.createDiv('era-key-row era-key-verbs');
    vRow.createSpan({ text: '主干谓语', attr: { 'data-role': 'main' } });
    vRow.createSpan({ text: '从句谓语', attr: { 'data-role': 'subordinate' } });
    vRow.createSpan({ text: '非谓语', attr: { 'data-role': 'nonfinite' } });

    const spineKey = pop.createDiv('era-key-section era-key-spine');
    const sRow = spineKey.createDiv('era-key-row era-key-spine-samples');
    sRow.createSpan({ text: '主语', attr: { 'data-core': 'subject' } });
    sRow.createSpan({ text: '谓语', attr: { 'data-core': 'predicate' } });
    sRow.createSpan({ text: '宾／表', attr: { 'data-core': 'complement' } });
    sRow.createSpan({ text: '路标', attr: { 'data-signal': 'contrast' } });
    sRow.createSpan({ text: '修饰', cls: 'era-key-mod' });

    const toggles = pop.createDiv('era-key-toggles');
    const addToggle = (prop, label, cls) => {
      const row = toggles.createEl('label', { cls: `era-toggle-row ${cls || ''}` });
      row.createSpan({ text: label });
      const input = row.createEl('input', { attr: { type: 'checkbox' } });
      input.checked = !!this.opts[prop];
      input.addEventListener('change', () => {
        this.opts[prop] = input.checked;
        this.plugin.data.opts = { ...this.opts };
        this.plugin.scheduleFlush();
        this.syncLensUI(true);
      });
      return input;
    };
    this.optVerbs = addToggle('verbs', '谓语', 'era-only-phrasing');
    this.optNonfinite = addToggle('nonfinite', '非谓语', 'era-only-phrasing');
    this.optSignals = addToggle('signals', '路标', 'era-only-spine');
  }

  setLanguage(language, keyboard = false) {
    if (!Object.hasOwn(VERSIONS, language)) throw Error('仅支持英语或西语。');
    if (this.analysisTask || this.linkWriting) throw Error('正在处理中，请稍候。');
    if (language === this.language) return;
    this.clearSentence(); this.clearSearchHighlight();
    for (const mark of this.article.querySelectorAll('.era-mark')) mark.replaceWith(...mark.childNodes);
    this.article.normalize();
    this.article.classList.remove('era-colors');
    this.lastWordRange = null; this.analysisReady = false; this.blockData = new Map();
    this.language = language;
    this.plugin.data.languages ||= {};
    this.plugin.data.languages[this.file.path] = language;
    this.plugin.scheduleFlush();
    this.syncLangUI(keyboard);
    this.syncLensUI(true);
    if (this.lens !== 'plain' && !this.stale) {
      this.analyze().catch(e => this.notifyError(e.message));
    }
  }

  analyze() {
    if (this.analysisTask) return this.analysisTask;
    const task = this.analyzeCurrent();
    this.analysisTask = task;
    task.finally(() => { if (this.analysisTask === task) this.analysisTask = null; }).catch(() => {});
    return task;
  }

  hidePackPrompt() {
    if (!this.packBar) return;
    this.packBar.hidden = true;
    this.packBar.empty();
  }

  openEngineSettings() {
    this.app.setting?.open?.();
    this.app.setting?.openTabById?.(this.plugin.manifest.id || TYPE);
  }

  showPackPrompt(info) {
    if (!this.packBar) return;
    this.packBar.empty();
    const inner = this.packBar.createDiv('era-pack-inner');
    const lang = info.language || this.language || 'en';
    const langName = LANGUAGE_NAMES[lang] || '英语';
    const pack = PACKS[lang];

    if (info.code === 'CLOUD_UNCONFIGURED') {
      inner.createSpan({ cls: 'era-pack-text', text: '云端引擎尚未填写接口地址或密钥' });
      const actions = inner.createDiv('era-pack-actions');
      const setBtn = this.button(actions, '引擎设置', () => this.openEngineSettings(), 'settings');
      setBtn.addClass('era-primary');
      this.button(actions, '切回本地离线', async () => {
        await this.plugin.updateEngineConfig({ engine: 'local' });
        this.hidePackPrompt();
        this.analyze().catch(e => this.notifyError(e.message));
      }, 'cpu');
      this.iconButton(actions, '关闭提示', 'x', () => this.hidePackPrompt());
      this.packBar.hidden = false;
      return;
    }

    const msgEl = inner.createSpan({ cls: 'era-pack-text', text: `需要${langName}离线分析包（约 ${pack.sizeLabel}）` });
    const actions = inner.createDiv('era-pack-actions');
    const dlBtn = this.button(actions, '下载', async () => {
      dlBtn.disabled = true;
      importBtn.disabled = true;
      msgEl.textContent = `正在下载${langName}分析包（约 ${pack.sizeLabel}）…`;
      try {
        await this.plugin.downloadPack(lang);
        this.hidePackPrompt();
        await this.analyze();
      } catch (err) {
        dlBtn.disabled = false;
        importBtn.disabled = false;
        msgEl.textContent = `下载失败：${err.message}`;
      }
    }, 'download');
    dlBtn.addClass('era-primary');

    const importBtn = this.button(actions, '导入本地包', () => {
      const input = this.packBar.ownerDocument.createElement('input');
      input.type = 'file';
      input.accept = '.gz,.era.gz';
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        dlBtn.disabled = true;
        importBtn.disabled = true;
        msgEl.textContent = `正在校验${langName}分析包…`;
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          await this.plugin.importPackBuffer(lang, bytes);
          this.hidePackPrompt();
          await this.analyze();
        } catch (err) {
          dlBtn.disabled = false;
          importBtn.disabled = false;
          msgEl.textContent = `导入失败：${err.message}`;
        }
      });
      input.click();
    }, 'folder-open');

    this.button(actions, '引擎设置', () => this.openEngineSettings(), 'settings');
    this.iconButton(actions, '关闭提示', 'x', () => this.hidePackPrompt());
    this.packBar.hidden = false;
  }

  async analyzeCurrent() {
    if (this.stale) throw Error('源文件已变化，请先刷新。');
    if (this.analysisReady) { this.syncLensUI(true); return; }
    if (this.article.hasAttribute('aria-busy')) throw Error('文章正在加载。');
    const generation = this.generation, language = this.language || 'en';
    const engine = this.plugin.activeEngine();
    const expectedVersion = analysisVersion(language, engine);
    this.hidePackPrompt();
    this.syncLangUI(true);
    this.setBusyIndicator(true, `正在分析${LANGUAGE_NAMES[language]}…`);
    await yieldUI();
    if (generation !== this.generation) return;
    try {
      if (this.article.querySelector('.era-mark')) {
        for (const mark of this.article.querySelectorAll('.era-mark')) mark.replaceWith(...mark.childNodes);
        this.article.normalize();
      }
      const elements = [...this.article.querySelectorAll('p,li,td,th')].filter(el => !el.closest(SKIP) && !el.querySelector('p,li,table,pre') && /\p{Script=Latin}/u.test(el.textContent));
      const texts = elements.map(el => textNodes(el).map(n => n.data).join(''));
      if (!texts.length) { this.analysisReady = true; this.syncLensUI(true); return; }
      const key = analysisKey(texts, language, engine);
      const cache = `${this.plugin.manifest.dir}/cache/${key}.json`;
      let result;
      if (await this.app.vault.adapter.exists(cache)) {
        try { result = JSON.parse(await this.app.vault.adapter.read(cache)); } catch { /* Rebuild corrupt cache. */ }
      }
      if (generation !== this.generation || this.stale) return;
      const cached = valid(result, texts, language, expectedVersion);
      if (!cached) {
        try { result = await this.plugin.runAnalyzer(texts, child => this.worker = child, language); }
        catch (err) {
          if (err && (err.code === 'PACK_MISSING' || err.code === 'CLOUD_UNCONFIGURED')) {
            if (generation === this.generation) this.showPackPrompt(err);
            return;
          }
          throw err;
        }
        finally { if (generation === this.generation) this.worker = null; }
        if (!valid(result, texts, language, expectedVersion)) throw Error('分析结果与正文区间不一致，已跳过标色。');
        await this.plugin.mkdir(`${this.plugin.manifest.dir}/cache`);
        await this.app.vault.adapter.write(cache, JSON.stringify(result));
      }
      if (generation !== this.generation || this.stale) return;
      this.blockData = new Map();
      let sliceStart = performance.now();
      for (let i = 0; i < elements.length; i++) {
        if (generation !== this.generation || this.stale) return;
        this.blockData.set(i, { el: elements[i], block: result.blocks[i] });
        decorate(elements[i], result.blocks[i], i);
        if (performance.now() - sliceStart > 8) { await yieldUI(); sliceStart = performance.now(); }
      }
      this.analysisReady = true;
      this.syncLensUI(true);
    } finally {
      if (generation === this.generation) {
        this.setBusyIndicator(false);
        this.syncLangUI(true);
      }
    }
  }

  showSelectionPopover() {
    if (!this.popoverEl || !this.article) return;
    const sel = this.article.ownerDocument.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) { this.hideSelectionPopover(); return; }
    const range = sel.getRangeAt(0);
    if (!this.article.contains(range.commonAncestorContainer)) { this.hideSelectionPopover(); return; }
    const rawText = range.toString().trim();
    if (!rawText) { this.hideSelectionPopover(); return; }
    const rect = range.getBoundingClientRect();
    if (!rect.width && !rect.height) { this.hideSelectionPopover(); return; }

    let canLink = false;
    try { this.selectedWord(); canLink = true; } catch { canLink = false; }
    const node = range.focusNode || range.startContainer;
    const mark = (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('.era-mark');
    const canInspect = !!(this.analysisReady && mark?.dataset.sentence);

    this.popoverEl.empty();
    if (canLink) {
      const btn = this.button(this.popoverEl, '标词', async () => {
        await this.linkSelection();
        this.hideSelectionPopover();
      }, 'link');
      btn.addClass('era-pop-primary');
    }
    this.button(this.popoverEl, '摘录', () => {
      this.capture();
      this.hideSelectionPopover();
    }, 'quote');
    if (canInspect) {
      this.button(this.popoverEl, '拆句', () => {
        this.inspectSentenceId(mark.dataset.sentence);
        this.hideSelectionPopover();
      }, 'split');
    }
    if (!canLink) {
      this.button(this.popoverEl, '带给 AI', async () => {
        await this.copyForAi(rawText);
        this.hideSelectionPopover();
      }, 'sparkles');
    }

    this.popoverEl.hidden = false;
    const viewRect = this.contentEl.getBoundingClientRect();
    const popRect = this.popoverEl.getBoundingClientRect();
    let left = rect.left - viewRect.left + (rect.width - popRect.width) / 2;
    left = Math.max(12, Math.min(viewRect.width - popRect.width - 12, left));
    let top = rect.top - viewRect.top - popRect.height - 8;
    let origin = 'bottom center';
    if (top < 54) {
      top = rect.bottom - viewRect.top + 8;
      origin = 'top center';
    }
    this.popoverEl.style.left = `${Math.round(left)}px`;
    this.popoverEl.style.top = `${Math.round(top)}px`;
    this.popoverEl.style.transformOrigin = origin;
    this.popoverEl.dataset.open = 'true';
  }

  hideSelectionPopover() {
    clearTimeout(this.popoverTimer);
    if (!this.popoverEl) return;
    this.popoverEl.dataset.open = 'false';
    this.popoverEl.hidden = true;
  }

  clearSentence() {
    for (const mark of this.article?.querySelectorAll('[data-detail]') || []) delete mark.dataset.detail;
    this.inspectedSentence = null;
    if (this.inspectorEl) { this.inspectorEl.hidden = true; this.inspectorEl.empty(); }
  }

  detailSentence() {
    if (this.stale || !this.analysisReady) throw Error('当前文章尚未完成分析。');
    const selection = this.article.ownerDocument.getSelection();
    const node = selection?.focusNode || this.lastWordRange?.startContainer;
    const mark = (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('.era-mark');
    if (!mark || !this.article.contains(mark)) throw Error('先点击或选中要拆解的句子。');
    this.inspectSentenceId(mark.dataset.sentence);
  }

  inspectSentenceId(sentenceId) {
    if (!sentenceId) return;
    if (this.inspectedSentence === sentenceId) { this.clearSentence(); return; }
    this.clearSentence();
    const marks = [...this.article.querySelectorAll(`[data-sentence="${CSS.escape(sentenceId)}"]`)];
    if (!marks.length) return;
    for (const m of marks) m.dataset.detail = 'true';
    this.inspectedSentence = sentenceId;
    this.renderInspector(sentenceId);
  }

  renderInspector(sentenceId) {
    const [bStr, sStr] = sentenceId.split('-');
    const entry = this.blockData?.get(Number(bStr));
    const sent = entry?.block?.sentences?.[Number(sStr)];
    if (!entry || !sent || !this.inspectorEl) return;
    const { block } = entry;
    const inSent = span => span.start >= sent.start && span.end <= sent.end;
    const coreSpans = (block.core || []).filter(inSent);
    const sigSpans = (block.signals || []).filter(inSent);
    const predSpans = (block.predicates || []).filter(inSent);

    this.inspectorEl.empty();
    const inner = this.inspectorEl.createDiv('era-inspector-inner');
    const head = inner.createDiv('era-inspector-head');
    head.createSpan({ cls: 'era-inspector-title', text: '拆句' });
    this.iconButton(head, '关闭（Esc）', 'x', () => this.clearSentence());

    const grid = inner.createDiv('era-inspector-grid');

    const spineRow = grid.createDiv('era-inspector-row');
    spineRow.createSpan({ cls: 'era-inspector-k', text: '主干' });
    const spineVal = spineRow.createDiv('era-inspector-v');
    if (coreSpans.length) {
      coreSpans.forEach((c, idx) => {
        if (idx > 0) spineVal.createSpan({ cls: 'era-inspector-arrow', text: '·' });
        const chip = spineVal.createSpan({ cls: `era-chip era-chip-${c.role}` });
        chip.createSpan({ cls: 'era-chip-tag', text: CORE_ROLES[c.role] });
        chip.createSpan({ cls: 'era-chip-text', text: c.text });
      });
    } else {
      spineVal.createSpan({ cls: 'era-inspector-empty', text: '无独立主干' });
    }

    if (sigSpans.length) {
      const sigRow = grid.createDiv('era-inspector-row');
      sigRow.createSpan({ cls: 'era-inspector-k', text: '路标' });
      const sigVal = sigRow.createDiv('era-inspector-v');
      for (const s of sigSpans) {
        const chip = sigVal.createSpan({ cls: 'era-chip era-chip-signal' });
        chip.createSpan({ cls: 'era-chip-tag', text: SIGNAL_LABELS[s.kind] });
        chip.createSpan({ cls: 'era-chip-text', text: s.text });
      }
    }

    if (predSpans.length) {
      const seen = new Set();
      const chains = [];
      for (const p of predSpans) {
        const key = `${p.role}:${p.chain}`;
        if (!seen.has(key)) { seen.add(key); chains.push(p); }
      }
      const predRow = grid.createDiv('era-inspector-row');
      predRow.createSpan({ cls: 'era-inspector-k', text: '动词' });
      const predVal = predRow.createDiv('era-inspector-v');
      for (const p of chains) {
        const chip = predVal.createSpan({ cls: `era-chip era-chip-${p.role}` });
        chip.createSpan({ cls: 'era-chip-tag', text: ROLES[p.role] });
        chip.createSpan({ cls: 'era-chip-text', text: p.chain });
      }
    }

    this.inspectorEl.hidden = false;
  }

  capture() {
    const selection = this.article.ownerDocument.getSelection();
    const range = selection?.rangeCount && !selection.isCollapsed && this.article.contains(selection.anchorNode) && this.article.contains(selection.focusNode)
      ? selection.getRangeAt(0) : this.lastWordRange;
    if (!range || range.collapsed || !this.article.contains(range.commonAncestorContainer)) throw Error('先在正文中选中文字。');
    const quote = range.toString();
    if (!quote.trim()) throw Error('选文为空。');
    const prefix = range.cloneRange(); prefix.selectNodeContents(this.article); prefix.setEnd(range.startContainer, range.startOffset);
    const pos = prefix.toString().length, text = this.article.textContent;
    const d = this.draft(), excerpt = { quote, before: text.slice(Math.max(0, pos - 60), pos), after: text.slice(pos + quote.length, pos + quote.length + 60) };
    const items = excerpts(d);
    if (!items.some(item => ['quote', 'before', 'after'].every(key => item[key] === excerpt[key]))) setExcerpts(d, [...items, excerpt]);
    this.switchDraft(d);
  }

  async copyForAi(explicitSelection = '') {
    this.plugin.checkFile(this.file);
    const content = this.article?.querySelector('.era-content');
    if (!content) throw Error('文章尚未加载完成。');
    const paragraphs = [];
    [...content.children].forEach((node, i) => {
      if (node.matches(SKIP)) return;
      const copy = node.cloneNode(true);
      copy.querySelectorAll(SKIP).forEach(n => n.remove());
      const t = copy.textContent.trim();
      if (t) paragraphs.push(`[P${i + 1}] ${t}`);
    });
    const vocab = [];
    const seen = new Set();
    for (const a of content.querySelectorAll('a.internal-link')) {
      if (a.closest(SKIP)) continue;
      const href = a.getAttribute('data-href') || '';
      if (/[#^]/.test(href)) continue;
      const word = href.replace(/\.md$/i, '').split('/').at(-1);
      const key = word.normalize('NFC').toLowerCase();
      if (!seen.has(key) && /\p{Script=Latin}/u.test(word)) {
        seen.add(key);
        vocab.push(word === a.textContent ? word : `${word}（${a.textContent}）`);
      }
    }
    const sel = explicitSelection || (() => {
      const s = this.article.ownerDocument.getSelection();
      if (s?.rangeCount && !s.isCollapsed && this.article.contains(s.getRangeAt(0).commonAncestorContainer)) return s.toString().trim();
      return '';
    })();
    const d = this.draft();
    const metadata = this.app.metadataCache.getFileCache(this.file);
    const title = String(metadata?.frontmatter?.title || this.file.basename);
    const bundle = buildAiBundle({
      title,
      language: this.language,
      goal: d.question || this.readingGoal(),
      selection: sel,
      draftText: d.text,
      excerptsList: excerpts(d).map(x => x.quote),
      vocabulary: vocab,
      paragraphs
    });
    await this.article.ownerDocument.defaultView.navigator.clipboard.writeText(bundle);
    this.flashSuccess(this.copyAiButton);
  }

  readerKey(e) {
    if (this.app.workspace.activeLeaf?.view !== this || e.isComposing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); e.stopImmediatePropagation(); this.openSearch(); return; }
    if (e.key === 'Escape') {
      if (!this.searchBar?.hidden) { this.closeSearch(); return; }
      if (this.inspectedSentence) { this.clearSentence(); return; }
      if (this.keyPopover && !this.keyPopover.hidden) { this.keyPopover.hidden = true; this.keyTrigger?.setAttribute('aria-expanded', 'false'); return; }
      this.hideSelectionPopover();
      return;
    }
    if (e.target.closest?.('textarea,input,[contenteditable="true"]') || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = ({ '[': '[', '{': '{', ']': ']', '}': '}' })[e.key];
    if (!key) { this.bracket = null; return; }
    let word;
    try { word = this.selectedWord(); } catch { this.bracket = null; return; }
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    const previous = this.bracket;
    this.bracket = { key, start: word.start, end: word.end, time: Date.now() };
    if (previous?.key === key && previous.start === word.start && previous.end === word.end && Date.now() - previous.time < 1500) {
      this.bracket = null;
      this.hideSelectionPopover();
      this.linkSelection().catch(error => this.notifyError(error.message));
    }
  }

  openSearch() { this.searchBar.hidden = false; this.searchInput.focus({ preventScroll: true }); this.searchInput.select(); if (this.searchInput.value) this.findText(0); }
  closeSearch() { this.searchBar.hidden = true; this.article.focus({ preventScroll: true }); this.clearSearchHighlight(); }
  clearSearchHighlight() { this.article.ownerDocument.defaultView.CSS?.highlights?.delete(`era-search-${this.leaf.id}`); }

  findText(direction) {
    const query = this.searchInput.value, text = this.article.textContent;
    const hits = [];
    if (query) {
      const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      for (const match of text.matchAll(pattern)) hits.push({ start: match.index, end: match.index + match[0].length });
    }
    this.clearSearchHighlight();
    this.searchIndex = !direction || this.searchQuery !== query ? 0 : ((this.searchIndex || 0) + direction + hits.length) % hits.length;
    this.searchQuery = query;
    this.searchCount.textContent = hits.length ? `${this.searchIndex + 1} / ${hits.length}` : query ? '0' : '';
    this.findPrevious.disabled = this.findNext.disabled = !hits.length;
    if (!hits.length) return;
    const hit = hits[this.searchIndex], range = this.textRange(hit.start, hit.end), win = this.article.ownerDocument.defaultView;
    if (win.CSS?.highlights && win.Highlight) win.CSS.highlights.set(`era-search-${this.leaf.id}`, new win.Highlight(range));
    const style = this.searchHighlightStyle ||= this.contentEl.createEl('style');
    style.textContent = `::highlight(era-search-${this.leaf.id}) { background-color: var(--text-highlight-bg); color: var(--text-normal); }`;
    range.startContainer.parentElement.scrollIntoView({ block: 'center' });
  }

  markdownKey(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault(); e.stopPropagation();
      this.saveNote().catch(err => this.notifyError(err.message));
      return;
    }
    if (!(e.ctrlKey || e.metaKey) || !['b', 'i'].includes(e.key.toLowerCase())) return;
    e.preventDefault(); e.stopPropagation();
    const token = e.key.toLowerCase() === 'b' ? '**' : '*', start = this.editor.selectionStart, end = this.editor.selectionEnd;
    this.editor.setRangeText(token + this.editor.value.slice(start, end) + token, start, end, 'select');
    this.editor.setSelectionRange(start + token.length, end + token.length);
    this.draft().text = this.editor.value; this.plugin.scheduleFlush(); this.scheduleNotePreview();
  }

  async togglePreview() {
    this.previewEnabled = !this.previewEnabled; this.preview.hidden = !this.previewEnabled;
    this.previewButton.setAttribute('aria-pressed', String(this.previewEnabled));
    clearTimeout(this.previewTimer); this.previewGeneration = (this.previewGeneration || 0) + 1;
    if (this.previewEnabled) await this.renderNotePreview(this.previewGeneration);
    else { if (this.previewChild) this.child.removeChild(this.previewChild); this.previewChild = null; }
  }

  scheduleNotePreview() {
    clearTimeout(this.previewTimer); const version = this.previewGeneration = (this.previewGeneration || 0) + 1;
    if (!this.previewEnabled) return;
    this.previewTimer = setTimeout(() => this.renderNotePreview(version).catch(error => this.notifyError(error.message)), 180);
  }

  async renderNotePreview(version) {
    const target = this.preview, child = new Component(), owner = this.child;
    owner.addChild(child);
    const content = target.ownerDocument.createElement('div');
    try {
      await MarkdownRenderer.render(this.app, this.draft().text || '', content, this.plugin.notePath(this.file.path), child);
      if (version !== this.previewGeneration || !this.previewEnabled || target !== this.preview || !target.isConnected) { owner.removeChild(child); return; }
      if (this.previewChild) owner.removeChild(this.previewChild);
      this.previewChild = child; target.replaceChildren(content);
    } catch (error) { owner.removeChild(child); throw error; }
  }

  selectedWord() {
    const selection = this.article.ownerDocument.getSelection();
    const live = selection?.rangeCount ? selection.getRangeAt(0) : null;
    let range = live && !live.collapsed && this.article.contains(live.commonAncestorContainer) ? live : this.lastWordRange;
    if (!range || range.collapsed) throw Error('先选中正文中的英语或西语单词。');
    if (!this.article.contains(range.startContainer) || !this.article.contains(range.endContainer)) throw Error('请在正文中选择单词。');
    const selected = range.toString(), quote = selected.trim(); vocabTarget(quote);
    const prefix = range.cloneRange(); prefix.selectNodeContents(this.article); prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length + selected.length - selected.trimStart().length, text = this.article.textContent;
    range = this.textRange(start, start + quote.length);
    const blocked = `${SKIP},a`;
    if ([range.startContainer, range.endContainer].some(n => (n.nodeType === 1 ? n : n.parentElement)?.closest(blocked)) || range.cloneContents().querySelector(blocked)) throw Error('已有链接、代码、公式和嵌入内容不能重复标词。');
    if (wordPart(text[start - 1] || '') || wordPart(text[start + quote.length] || '')) throw Error('请选择完整单词。');
    return { quote, start, end: start + quote.length, text };
  }

  async sourcePosition(selected, raw, file) {
    const candidates = linkCandidates(raw, selected.quote, this.app.metadataCache.getFileCache(file));
    if (!candidates.length) throw Error('这段选文无法安全映射到源文件。');
    const key = randomUUID(), marker = (id, edge) => `\uE000${key}:${id}:${edge}\uE001`;
    let probeRaw = '', previous = 0;
    candidates.forEach((c, i) => { probeRaw += raw.slice(previous, c.start) + marker(i, 's') + selected.quote + marker(i, 'e'); previous = c.end; });
    probeRaw += raw.slice(previous);
    probeRaw = probeRaw.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*(?:\r?\n|$)/, '');
    const probe = this.article.ownerDocument.createElement('div'), child = new Component(); child.load();
    try {
      await MarkdownRenderer.render(this.app, probeRaw, probe, file.path, child);
      const text = probe.textContent, pattern = new RegExp(`\uE000${key}:(\\d+):([se])\uE001`, 'g'), positions = new Map();
      let plain = '', last = 0;
      for (const m of text.matchAll(pattern)) {
        plain += text.slice(last, m.index); last = m.index + m[0].length;
        const id = Number(m[1]), item = positions.get(id) || {};
        if (item[m[2]] !== undefined) throw Error('选文存在重复渲染，未修改源文件。');
        item[m[2]] = plain.length; positions.set(id, item);
      }
      plain += text.slice(last);
      if (plain !== selected.text) throw Error('显示与源文件映射不一致，未修改源文件。');
      const hits = [...positions].filter(([, p]) => p.s === selected.start && p.e === selected.end);
      if (hits.length !== 1) throw Error('无法唯一确认选中位置，未修改源文件。');
      return candidates[hits[0][0]].start;
    } finally { child.unload(); }
  }

  textRange(start, end) {
    const nodes = [], walker = this.article.ownerDocument.createTreeWalker(this.article, 4);
    let offset = 0;
    for (let n; (n = walker.nextNode());) { nodes.push({ n, start: offset, end: offset + n.length }); offset += n.length; }
    const first = nodes.find(x => x.end > start), last = nodes.find(x => x.end >= end && x.start < end);
    if (!first || !last) throw Error('选区已变化，请重新选择。');
    const range = this.article.ownerDocument.createRange();
    range.setStart(first.n, start - first.start); range.setEnd(last.n, end - last.start);
    return range;
  }

  restoreSelection(start, end) {
    const range = this.textRange(start, end);
    this.article.focus({ preventScroll: true });
    const selection = this.article.ownerDocument.getSelection(); selection.removeAllRanges(); selection.addRange(range);
  }

  async linkSelection() {
    if (this.linkWriting || this.analysisTask) throw Error('正在更新阅读页，请稍候。');
    if (this.stale) throw Error('源文件已变化，请先刷新。');
    const selected = this.selectedWord(), file = this.file, generation = this.generation, raw = this.sourceRaw;
    this.linkWriting = true;
    try {
      await this.plugin.readyFile(file);
      const start = await this.sourcePosition(selected, raw, file);
      const target = vocabTarget(selected.quote);
      const existing = this.app.vault.getAbstractFileByPath(`Words/vocab/${target}.md`) || this.app.metadataCache.getFirstLinkpathDest(target, file.path);
      const destination = existing instanceof TFile ? this.app.metadataCache.fileToLinktext(existing, file.path, true) : target;
      if (/[\[\]|#^\r\n]/.test(destination)) throw Error('目标文件名无法安全生成双链。');
      const inserted = `[[${destination}${destination === selected.quote ? '' : `|${selected.quote}`}]]`;
      const after = applyLinkPatch(raw, this.sourceHash, start, selected.quote, inserted);
      await this.app.vault.process(file, current => applyLinkPatch(current, hash(raw), start, selected.quote, inserted));
      if (generation !== this.generation || this.file !== file) return;
      if (await this.app.vault.read(file) !== after) { this.stale = true; throw Error('双链已写入，但源文件随后又有改动，请刷新。'); }
      const scroll = this.article.scrollTop, anchors = [], walker = this.article.ownerDocument.createTreeWalker(this.article, 4), nodes = [];
      let offset = 0;
      for (let n; (n = walker.nextNode());) { nodes.push({ n, start: offset, end: offset + n.length }); offset += n.length; }
      for (const item of nodes.filter(x => x.start < selected.end && x.end > selected.start)) {
        let node = item.n;
        const from = Math.max(0, selected.start - item.start), to = Math.min(node.length, selected.end - item.start);
        if (to < node.length) node.splitText(to);
        if (from) node = node.splitText(from);
        const anchor = this.article.ownerDocument.createElement('a');
        anchor.className = `internal-link${existing ? '' : ' is-unresolved'}`;
        anchor.dataset.href = destination; anchor.setAttribute('href', destination); anchor.setAttribute('aria-label', destination);
        node.replaceWith(anchor); anchor.append(node); anchors.push(anchor);
      }
      this.sourceRaw = after; this.sourceHash = hash(after); this.stale = false;
      this.syncLensUI(true);
      this.linkHistory.push({ start, before: selected.quote, inserted, afterHash: hash(after), anchors, selection: selected });
      this.updateUndoVisibility();
      this.restoreSelection(selected.start, selected.end);
      this.article.scrollTop = scroll;
      this.flashSuccess(this.undoLinkButton);
    } finally { this.linkWriting = false; }
  }

  async undoLink() {
    const item = this.linkHistory.at(-1);
    if (!item || this.linkWriting) return;
    if (this.stale) throw Error('源文件已变化，未撤销。');
    const file = this.file, generation = this.generation;
    this.linkWriting = true;
    try {
      await this.plugin.readyFile(file);
      const after = applyLinkPatch(this.sourceRaw, item.afterHash, item.start, item.inserted, item.before);
      await this.app.vault.process(file, raw => applyLinkPatch(raw, item.afterHash, item.start, item.inserted, item.before));
      if (generation !== this.generation || this.file !== file) return;
      if (await this.app.vault.read(file) !== after) { this.stale = true; throw Error('已撤销，但源文件随后又有改动，请刷新。'); }
      const scroll = this.article.scrollTop;
      for (const anchor of item.anchors) if (anchor.isConnected) anchor.replaceWith(...anchor.childNodes);
      this.sourceRaw = after; this.sourceHash = hash(after); this.stale = false;
      this.syncLensUI(true);
      this.linkHistory.pop();
      this.updateUndoVisibility();
      this.restoreSelection(item.selection.start, item.selection.end);
      this.article.scrollTop = scroll;
    } finally { this.linkWriting = false; }
  }

  readingGoal() { return this.plugin.data.goals?.[this.file.path] || ''; }
  showGoal() {
    const q = this.readingGoal();
    if (!this.goalBar) return;
    this.goalBar.hidden = !q;
    if (this.goalText) this.goalText.textContent = q;
  }
  setGoal(text) {
    (this.plugin.data.goals ||= {})[this.file.path] = text.trim().slice(0, 500);
    this.showGoal(); this.plugin.scheduleFlush();
  }

  answerQuestion(question) {
    this.setGoal(question);
    const d = this.draft(), next = d.question === question ? d : this.parkedDrafts().find(item => item.question === question);
    if (next) this.switchDraft(next);
    else if (!d.question && !d.text.trim()) { d.question = question; this.switchDraft(d); }
    else this.switchDraft({ question });
  }

  async saveNote() {
    if (this.saving) return;
    const original = this.draft(), snapshot = JSON.stringify(original), d = JSON.parse(snapshot);
    if (!d.text.trim()) throw Error('先写下内容再保存。');
    this.saving = true;
    try {
      const result = d.edit ? await this.plugin.updateNote(this.file, d) : { file: await this.plugin.appendNote(this.file, d, this.sourceHash) };
      if (JSON.stringify(original) === snapshot) {
        if (this.draft() === original) { Object.assign(original, { text: '', question: '' }); delete original.edit; setExcerpts(original, []); }
        else { const index = this.parkedDrafts().indexOf(original); if (index >= 0) this.parkedDrafts().splice(index, 1); }
        this.showDraft();
      } else if (d.edit && original.edit?.original === d.edit.original) {
        original.edit = { ...original.edit, ...result.edit };
      }
      await this.plugin.flush();
      await this.showSaved();
      await this.showQuestions();
      this.flashSuccess(this.saveNoteButton);
    } finally { this.saving = false; }
  }

  async openNotes(line = 0) {
    const file = this.app.vault.getAbstractFileByPath(this.plugin.notePath(this.file.path));
    if (!file) throw Error('尚未保存手札。');
    return this.app.workspace.getLeaf('split', 'vertical').openFile(file, { state: { mode: 'source' }, eState: { line, focus: true } });
  }

  async showSaved() {
    const expanded = this.saved.querySelector('details')?.open;
    this.saved.empty(); this.entries = [];
    const note = this.app.vault.getAbstractFileByPath(this.plugin.notePath(this.file.path));
    if (!note) return;
    await this.plugin.readyFile(note);
    const raw = await this.app.vault.read(note);
    this.entries = noteEntries(raw);
    if (this.entries.length) {
      const details = this.saved.createEl('details', { cls: 'era-saved-group' });
      const summary = details.createEl('summary');
      summary.createSpan({ text: '已保存' });
      summary.createSpan({ cls: 'era-saved-count', text: String(this.entries.length) });
      details.open = !!expanded;
      for (const item of this.entries) {
        const card = details.createEl('details', { cls: 'era-saved-entry' });
        card.createEl('summary', { text: item.question || item.label });
        const bar = card.createDiv('era-saved-actions');
        this.button(bar, '编辑', () => this.editSaved(item, note.path), 'pencil');
        for (const quote of excerpts(item)) {
          this.button(bar, quote.quote.slice(0, 42) + (quote.quote.length > 42 ? '…' : ''), () => this.jumpQuote(quote), 'corner-up-left');
        }
        const preview = card.createDiv('markdown-rendered era-saved-preview');
        card.addEventListener('toggle', async () => {
          if (!card.open || preview.childNodes.length) return;
          try { await MarkdownRenderer.render(this.app, item.markdown, preview, note.path, this.child); }
          catch (error) { this.notifyError(error.message); }
        });
      }
    }
  }

  editSaved(item, notePath = this.plugin.notePath(this.file.path)) {
    if (!item.editable) throw Error('这条手札已在外部调整结构，请打开手札文件编辑。');
    const drafts = [this.draft(), ...this.parkedDrafts()];
    const existing = drafts.find(d => d.edit?.path === notePath && (d.edit.original === item.original || (item.id && d.edit.meta?.id === item.id)));
    if (existing) { this.switchDraft(existing); return; }
    const edit = { path: notePath, original: item.original, label: item.label, link: item.link, eol: item.eol, meta: item.meta };
    const next = { text: item.text, question: item.question || '', edit };
    setExcerpts(next, JSON.parse(JSON.stringify(excerpts(item))));
    this.switchDraft(next);
    this.notesPanel.scrollTop = 0;
  }

  jumpQuote(item) {
    if (this.stale) throw Error('源文件已变化，请先刷新。');
    const pos = locate(this.article.textContent, item.quote, item.before, item.after);
    if (pos < 0) throw Error('引文已变化或有重复，请打开手札核对。');
    const walker = this.article.ownerDocument.createTreeWalker(this.article, 4);
    let offset = 0;
    for (let node; (node = walker.nextNode());) {
      if (offset + node.data.length > pos) {
        node.parentElement.scrollIntoView({ block: 'center' });
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          node.parentElement.animate([{ backgroundColor: 'color-mix(in srgb, var(--interactive-accent) 18%, transparent)' }, { backgroundColor: 'transparent' }], 1400);
        }
        return;
      }
      offset += node.data.length;
    }
  }

  async showQuestions() {
    this.questionsPanel.empty();
    const answered = new Set((this.entries || []).map(item => item.question).filter(Boolean));
    let questions = this.plugin.questions.filter(q => q.file === this.file.path);
    const headings = [...this.article.querySelectorAll('h1,h2,h3')].filter(e => !e.closest('.internal-embed'));
    if (!questions.length) {
      const found = [...this.article.querySelectorAll('p,li,h1,h2,h3')].filter(el => !el.closest(SKIP) && !el.querySelector('p,li') && /\?\s*$/.test(el.textContent.trim()) && el.textContent.length < 500).slice(0, 12);
      questions = found.map((el, i) => ({ id: `text-${i}`, text: el.textContent.trim(), el }));
      if (!questions.length) questions = [
        { text: `What is the central claim of “${headings[0]?.textContent || this.file.basename}”?`, el: headings[0] },
        { text: 'Which evidence supports it, and how?', el: headings[1] || headings[0] },
        { text: 'What remains unclear, and how does it connect to what you already know?', el: headings.at(-1) }
      ];
    }

    if (this.questionsBadge) this.questionsBadge.textContent = String(questions.length);

    // D-003: graphical progress bar (1 cell per question, colored by actual answered status)
    if (questions.length > 0) {
      const strip = this.questionsPanel.createDiv({ cls: 'era-q-progress', attr: { role: 'img', 'aria-label': `已答 ${questions.filter(q => answered.has(q.text)).length} / ${questions.length}` } });
      questions.forEach(q => {
        const done = answered.has(q.text);
        const cell = strip.createSpan({ cls: `era-q-cell${done ? ' is-done' : ''}` });
        this.attachTooltip(cell, q.text.slice(0, 64));
      });
    }

    // Custom reading goal input
    const goalForm = this.questionsPanel.createDiv('era-goal-form');
    const goalInput = goalForm.createEl('input', { attr: { type: 'text', maxlength: '500', placeholder: '自定阅读目标…', 'aria-label': '自定阅读目标' } });
    goalInput.value = this.readingGoal();
    goalInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.setGoal(goalInput.value);
        this.flashSuccess(pinBtn);
      }
    });
    const pinBtn = this.iconButton(goalForm, '设为目标', 'flag', () => {
      this.setGoal(goalInput.value);
      this.flashSuccess(pinBtn);
    });

    for (const q of questions) {
      const done = answered.has(q.text);
      const card = this.questionsPanel.createDiv({ cls: `era-question${done ? ' era-answered' : ''}` });
      const row = card.createDiv('era-question-row');
      const dot = row.createSpan({ cls: 'era-q-dot', attr: { 'aria-label': done ? '已回答' : '未回答' } });
      this.attachTooltip(dot, done ? '已回答' : '未回答');
      row.createEl('p', { text: q.text });
      const actions = card.createDiv('era-question-actions');
      this.button(actions, '定位', () => {
        if (this.stale) throw Error('源文件已变化，请先刷新。');
        if (q.el) q.el.scrollIntoView({ block: 'start' });
        else {
          const target = this.article.querySelector(`[data-block-id="${CSS.escape(q.target)}"]`);
          if (target) target.scrollIntoView({ block: 'start' });
          else return this.app.workspace.openLinkText(`${this.file.path}#^${q.target}`, this.file.path, true);
        }
      }, 'locate');
      this.button(actions, '目标', () => { this.setGoal(q.text); goalInput.value = q.text; }, 'flag');
      this.button(actions, '回答', () => this.answerQuestion(q.text), 'pen-line');
    }
  }
}

class ReadingSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass('era-settings');
    const cfg = this.plugin.engineConfig();

    new Setting(containerEl).setName('分析引擎').setHeading();
    new Setting(containerEl)
      .setName('默认引擎')
      .setDesc('本地离线免 Python，首次按需下载约 3 MB 语言包；云端接口为可选高精度增强。')
      .addDropdown(dd => dd
        .addOption('local', '本地离线（推荐）')
        .addOption('cloud', '云端接口（可选）')
        .addOption('python', '本地 Python（旧版）')
        .setValue(cfg.engine)
        .onChange(async val => {
          await this.plugin.updateEngineConfig({ engine: val });
          this.display();
        }));

    new Setting(containerEl).setName('本地语言包').setHeading();
    for (const lang of ['en', 'es']) {
      const info = this.plugin.packStatus(lang);
      const pack = PACKS[lang];
      const name = `${LANGUAGE_NAMES[lang]}（${LANGUAGE_CODES[lang]}）`;
      const desc = info.installed
        ? `已就绪 · ${(info.bytes / 1024 / 1024).toFixed(2)} MB`
        : `未安装 · 约 ${pack.sizeLabel}`;
      const row = new Setting(containerEl).setName(name).setDesc(desc);
      if (!info.installed) {
        row.addButton(btn => btn.setButtonText('下载').setCta().onClick(async () => {
          btn.setDisabled(true);
          btn.setButtonText('下载中…');
          try {
            await this.plugin.downloadPack(lang);
            new Notice(`${LANGUAGE_NAMES[lang]}分析包已安装。`);
            this.display();
          } catch (err) {
            new Notice(`下载失败：${err.message}`);
            btn.setDisabled(false);
            btn.setButtonText('下载');
          }
        }));
      }
      row.addButton(btn => btn.setButtonText(info.installed ? '替换本地包' : '导入本地包').onClick(() => {
        const input = containerEl.ownerDocument.createElement('input');
        input.type = 'file';
        input.accept = '.gz,.era.gz';
        input.addEventListener('change', async () => {
          const file = input.files?.[0];
          if (!file) return;
          try {
            await this.plugin.importPackBuffer(lang, new Uint8Array(await file.arrayBuffer()));
            new Notice(`${LANGUAGE_NAMES[lang]}分析包已导入。`);
            this.display();
          } catch (err) {
            new Notice(`导入失败：${err.message}`);
          }
        });
        input.click();
      }));
      if (info.installed && info.removable) {
        row.addButton(btn => btn.setButtonText('移除').onClick(async () => {
          await this.plugin.removePack(lang);
          new Notice(`已移除${LANGUAGE_NAMES[lang]}分析包。`);
          this.display();
        }));
      }
    }

    new Setting(containerEl)
      .setName('缓存目录')
      .setDesc(`${this.plugin.modelsDir()}（位于库外，不进入同步）`);

    new Setting(containerEl)
      .setName('语言包镜像地址（可选）')
      .setDesc('留空使用 GitHub Releases；如遇网络受限可填写包含 .era.gz 文件的目录地址。')
      .addText(txt => txt
        .setPlaceholder(PACK_RELEASE_BASE)
        .setValue(cfg.packMirror)
        .onChange(async val => {
          await this.plugin.updateEngineConfig({ packMirror: val.trim().replace(/\/+$/, '') });
        }));

    if (cfg.engine === 'cloud') {
      new Setting(containerEl).setName('云端接口').setHeading();
      new Setting(containerEl)
        .setName('接口地址')
        .setDesc('兼容 OpenAI Chat Completions 协议的 Base URL。')
        .addText(txt => txt
          .setPlaceholder('https://api.openai.com/v1')
          .setValue(cfg.cloudBaseUrl)
          .onChange(async val => {
            await this.plugin.updateEngineConfig({ cloudBaseUrl: val.trim().replace(/\/+$/, '') });
          }));

      new Setting(containerEl)
        .setName('模型名称')
        .addText(txt => txt
          .setPlaceholder('gpt-4.1-mini')
          .setValue(cfg.cloudModel)
          .onChange(async val => {
            await this.plugin.updateEngineConfig({ cloudModel: val.trim() });
          }));

      new Setting(containerEl)
        .setName('API 密钥')
        .setDesc('仅保存于本机缓存目录，不写入库内 data.json。')
        .addText(txt => {
          txt.inputEl.type = 'password';
          txt.setPlaceholder('sk-…')
            .setValue(this.plugin.readCloudApiKey())
            .onChange(val => this.plugin.writeCloudApiKey(val.trim()));
        });

      new Setting(containerEl)
        .setName('连接验证')
        .setDesc('发送一句短句验证接口与 JSON 对齐是否正常，结果不计入缓存。')
        .addButton(btn => btn.setButtonText('测试连接').onClick(async () => {
          btn.setDisabled(true);
          btn.setButtonText('测试中…');
          try {
            await this.plugin.testCloudConnection();
            new Notice('云端接口连接正常。');
          } catch (err) {
            new Notice(`连接失败：${err.message}`);
          } finally {
            btn.setDisabled(false);
            btn.setButtonText('测试连接');
          }
        }));
    }

    if (cfg.engine === 'python') {
      new Setting(containerEl).setName('本地 Python（旧版）').setHeading();
      new Setting(containerEl)
        .setName('Python 可执行路径')
        .setDesc('留空使用 runtime.json 或插件目录下 .runtime。')
        .addText(txt => txt
          .setPlaceholder(this.plugin.pythonPath)
          .setValue(cfg.pythonPath || '')
          .onChange(async val => {
            await this.plugin.updateEngineConfig({ pythonPath: val.trim() });
          }));
    }
  }
}

class ReadingPlugin extends Plugin {
  async onload() {
    this.data = { drafts: {}, notes: {} };
    this.loadedModels = new Map();
    this.pending = Promise.resolve();
    const dataPath = `${this.manifest.dir}/data.json`;
    if (await this.app.vault.adapter.exists(dataPath)) {
      this.data = { ...this.data, ...JSON.parse(await this.app.vault.adapter.read(dataPath)) };
    }
    const questionPath = `${this.manifest.dir}/focus-questions.json`;
    this.questions = await this.app.vault.adapter.exists(questionPath) ? JSON.parse(await this.app.vault.adapter.read(questionPath)) : [];
    if (!Array.isArray(this.questions)) throw Error('focus-questions.json 应为问题数组。');
    const runtimePath = `${this.manifest.dir}/runtime.json`;
    const runtime = await this.app.vault.adapter.exists(runtimePath) ? JSON.parse(await this.app.vault.adapter.read(runtimePath)) : {};
    this.pythonPath = runtime.pythonPath || path.join(this.app.vault.adapter.getBasePath(), this.manifest.dir, '.runtime', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');

    this.registerView(TYPE, leaf => new Reader(leaf, this));
    if (typeof PluginSettingTab === 'function' && typeof Setting === 'function') {
      this.addSettingTab(new ReadingSettingTab(this.app, this));
    }

    // Adapt core Outline instances safely and restore on unload.
    this.outlineAdapters = new Map();
    const adaptOutline = () => {
      for (const leaf of this.app.workspace.getLeavesOfType('outline')) {
        const view = leaf.view;
        if (this.outlineAdapters.has(view) || typeof view.findCorrespondingLeaf !== 'function' || typeof view.getOwner !== 'function') continue;
        const find = view.findCorrespondingLeaf, owner = view.getOwner;
        const reader = () => {
          const active = this.app.workspace.getActiveFileView();
          const candidates = leaf.group ? this.app.workspace.getGroupLeaves(leaf.group) : active ? [active.leaf] : [];
          return candidates.find(l => l.view instanceof Reader && l.view.file === view.file);
        };
        const adaptedFind = function () { return reader() || find.call(this); };
        const adaptedOwner = function () { return reader()?.view || owner.call(this); };
        view.findCorrespondingLeaf = adaptedFind; view.getOwner = adaptedOwner;
        this.outlineAdapters.set(view, () => {
          if (view.findCorrespondingLeaf === adaptedFind) view.findCorrespondingLeaf = find;
          if (view.getOwner === adaptedOwner) view.getOwner = owner;
        });
        view.requestUpdate?.();
      }
    };
    this.registerEvent(this.app.workspace.on('layout-change', adaptOutline));
    this.registerEvent(this.app.workspace.on('active-leaf-change', adaptOutline));
    adaptOutline();

    this.registerEvent(this.app.metadataCache.on('changed', file => {
      for (const leaf of this.app.workspace.getLeavesOfType(TYPE)) if (leaf.view.file === file && !leaf.view.stale) leaf.view.mapOutlineHeadings();
    }));

    this.registerHoverLinkSource(TYPE, { display: this.manifest.name || '精读', defaultMod: true });

    this.addCommand({ id: 'open-current', name: '打开当前文章精读', callback: () => this.open().catch(e => new Notice(e.message)) });
    for (const [id, name, method] of [
      ['link-selection', '标词（写入双链）', 'linkSelection'],
      ['undo-link', '撤销上次标词', 'undoLink'],
      ['detail-sentence', '拆句（查看当前句结构）', 'detailSentence'],
      ['copy-for-ai', '带给 AI（复制阅读上下文）', 'copyForAi']
    ]) {
      this.addCommand({
        id, name,
        checkCallback: checking => {
          const view = this.app.workspace.activeLeaf?.view;
          if (!(view instanceof Reader)) return false;
          if (!checking) Promise.resolve().then(() => view[method]()).catch(e => view.notifyError(e.message));
          return true;
        }
      });
    }

    this.addRibbonIcon('book-open-text', '打开精读', () => this.open().catch(e => new Notice(e.message)));

    this.registerEvent(this.app.vault.on('modify', file => {
      for (const leaf of this.app.workspace.getLeavesOfType(TYPE)) if (leaf.view.file?.path === file.path) {
        if (leaf.view.linkWriting) continue;
        leaf.view.stale = true;
        leaf.view.article?.classList.remove('era-colors');
        leaf.view.refreshButton?.classList.add('era-stale');
      }
    }));

    this.registerEvent(this.app.vault.on('rename', (file, old) => {
      for (const key of ['drafts', 'parkedDrafts', 'notes', 'goals', 'languages']) {
        if (this.data[key]?.[old]) { this.data[key][file.path] = this.data[key][old]; delete this.data[key][old]; }
      }
      for (const q of this.questions) if (q.file === old) q.file = file.path;
      this.flush().catch(e => new Notice(e.message));
    }));
  }

  checkFile(file) {
    if (!(file instanceof TFile) || file.extension !== 'md') throw Error('先打开一篇 Markdown 文章。');
    const cache = this.app.metadataCache.getFileCache(file);
    if (!cache) throw Error('文件元数据尚未就绪，请稍后再试。');
    if (cache.frontmatter?.sensitive === true || /^(true|yes)$/i.test(String(cache.frontmatter?.sensitive || '')) || ['skip', 'meta'].includes(cache.frontmatter?.scope)) {
      throw Error('此文件标记为敏感或限制读取，精读不会读取正文。');
    }
  }

  async readyFile(file) {
    if (file instanceof TFile) for (let i = 0; i < 20 && !this.app.metadataCache.getFileCache(file); i++) await new Promise(resolve => setTimeout(resolve, 50));
    this.checkFile(file);
  }

  async open(file = this.app.workspace.getActiveFile()) {
    await this.readyFile(file);
    let leaf = this.app.workspace.getLeavesOfType(TYPE).find(l => l.view.file?.path === file.path);
    if (!leaf) { leaf = this.app.workspace.getLeaf('tab'); await leaf.setViewState({ type: TYPE, state: { file: file.path }, active: true }); }
    await this.app.workspace.revealLeaf(leaf);
    return leaf.view;
  }

  async mkdir(dir) { if (!(await this.app.vault.adapter.exists(dir))) await this.app.vault.adapter.mkdir(dir); }
  scheduleFlush() { clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => this.flush().catch(e => new Notice(`草稿保存失败：${e.message}`)), 300); }
  flush() {
    clearTimeout(this.saveTimer);
    const content = JSON.stringify(this.data, null, 2);
    this.pending = this.pending.catch(() => {}).then(() => this.app.vault.adapter.write(`${this.manifest.dir}/data.json`, content));
    return this.pending;
  }

  notePath(source) { return this.data.notes[source] || `Notes/reading-notes/reading-${hash(source).slice(0, 16)}.md`; }

  async updateNote(source, draft) {
    const edit = draft.edit;
    if (edit.path !== this.notePath(source.path)) throw Error('手札路径已变化，请核对后再保存。');
    const file = this.app.vault.getAbstractFileByPath(edit.path);
    await this.readyFile(source); await this.readyFile(file);
    const next = updatedEntry(edit, draft, edit.meta?.sourceHash || '');
    await this.app.vault.process(file, raw => replaceEntry(raw, edit, next).replace(/^modified:.*$/m, `modified: ${today()}`));
    const current = await this.app.vault.read(file);
    if (!current.includes(next)) throw Error('保存后手札又有变化，请核对。当前编辑仍保留。');
    const item = noteEntries(next)[0];
    if (!item?.editable) throw Error('更新后的手札结构需要核对，当前编辑仍保留。');
    return { file, edit: { ...edit, original: next, meta: item.meta } };
  }

  async appendNote(source, draft, sourceHash) {
    await this.readyFile(source);
    const target = this.notePath(source.path), date = today();
    await this.mkdir('Notes/reading-notes');
    const link = this.app.fileManager.generateMarkdownLink(source, target);
    const quotes = excerpts(draft);
    const item = { id: randomUUID(), ...quotes[0], quote: quotes[0]?.quote || '', excerpts: quotes, question: draft.question, sourceHash };
    const marker = Buffer.from(JSON.stringify(item), 'utf8').toString('base64');
    const quoted = quotes.map(q => q.quote.split('\n').map(line => `> ${line}`).join('\n')).join('\n\n');
    const entry = `\n## ${new Date().toLocaleString('zh-CN')}\n\n来源：${link}\n\n${draft.question ? `问题：${draft.question}\n\n` : ''}${quoted ? quoted + '\n\n' : ''}${draft.text}\n\n<!-- era:${marker} -->\n`;
    let file = this.app.vault.getAbstractFileByPath(target);
    if (file) {
      await this.readyFile(file);
      await this.app.vault.process(file, raw => raw.replace(/^modified:.*$/m, `modified: ${date}`) + entry);
    } else {
      const title = `${source.basename} 阅读手札`;
      file = await this.app.vault.create(target, `---\ntitle: ${JSON.stringify(title)}\ncreated: ${date}\nmodified: ${date}\ntags: [english-reading]\ntype: note\n---\n\n# ${title}\n${entry}`);
    }
    this.data.notes[source.path] = target; return file;
  }

  engineConfig() {
    const saved = this.data?.engineConfig || {};
    return {
      engine: ['local', 'cloud', 'python'].includes(saved.engine) ? saved.engine : 'local',
      packMirror: typeof saved.packMirror === 'string' ? saved.packMirror : '',
      cloudBaseUrl: typeof saved.cloudBaseUrl === 'string' && saved.cloudBaseUrl ? saved.cloudBaseUrl : 'https://api.openai.com/v1',
      cloudModel: typeof saved.cloudModel === 'string' && saved.cloudModel ? saved.cloudModel : 'gpt-4.1-mini',
      pythonPath: typeof saved.pythonPath === 'string' ? saved.pythonPath : ''
    };
  }

  activeEngine() { return this.engineConfig().engine; }

  async updateEngineConfig(patch) {
    const prev = this.engineConfig();
    this.data.engineConfig = { ...prev, ...patch };
    await this.flush();
    if (patch.engine && patch.engine !== prev.engine) {
      for (const leaf of this.app.workspace.getLeavesOfType(TYPE)) {
        if (leaf.view instanceof Reader) {
          leaf.view.analysisReady = false;
          if (leaf.view.lens !== 'plain' && !leaf.view.stale && !leaf.view.article?.hasAttribute('aria-busy')) {
            leaf.view.analyze().catch(e => leaf.view.notifyError(e.message));
          }
        }
      }
    }
  }

  modelsDir() { return path.join(defaultCacheRoot(), 'models'); }
  secretsPath() { return path.join(defaultCacheRoot(), 'secrets.json'); }

  readCloudApiKey() {
    try {
      const secretApi = this.app?.secretStorage;
      if (secretApi && typeof secretApi.getSecret === 'function') {
        const val = secretApi.getSecret('english-reading-assistant-cloud-key');
        if (typeof val === 'string' && val) return val;
      }
    } catch { /* fallback to machine-local file */ }
    try {
      const p = this.secretsPath();
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
        return typeof parsed?.cloudApiKey === 'string' ? parsed.cloudApiKey : '';
      }
    } catch { /* ignore unreadable secret */ }
    return '';
  }

  writeCloudApiKey(key) {
    try {
      const secretApi = this.app?.secretStorage;
      if (secretApi && typeof secretApi.setSecret === 'function') {
        secretApi.setSecret('english-reading-assistant-cloud-key', key);
      }
    } catch { /* also persist machine-local fallback */ }
    const p = this.secretsPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    if (!key) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
      return;
    }
    fs.writeFileSync(p, JSON.stringify({ cloudApiKey: key }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 });
  }

  resolvePackPath(language) {
    const pack = PACKS[language];
    if (!pack) return null;
    const candidates = [path.join(this.modelsDir(), pack.file)];
    try {
      const base = this.app?.vault?.adapter?.getBasePath?.();
      if (base && this.manifest?.dir) {
        candidates.push(path.join(base, this.manifest.dir, 'models', pack.file));
      }
    } catch { /* ignore */ }
    for (const candidate of candidates) {
      try {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.size > 0) return { path: candidate, bytes: stat.size, removable: candidate.startsWith(this.modelsDir()) };
      } catch { /* try next */ }
    }
    return null;
  }

  packStatus(language) {
    const found = this.resolvePackPath(language);
    return found ? { installed: true, ...found } : { installed: false, path: null, bytes: 0, removable: false };
  }

  async downloadPack(language) {
    const pack = PACKS[language];
    if (!pack) throw Error('仅支持英语或西语分析包。');
    if (typeof requestUrl !== 'function') throw Error('当前环境不支持网络下载，请使用导入本地包。');
    const base = this.engineConfig().packMirror || PACK_RELEASE_BASE;
    const url = `${base.replace(/\/+$/, '')}/${pack.file}`;
    const res = await requestUrl({ url, method: 'GET', throw: false });
    if (res.status !== 200) throw Error(`HTTP ${res.status}（可检查网络或改用导入本地包）`);
    const bytes = new Uint8Array(res.arrayBuffer);
    const digest = createHash('sha256').update(bytes).digest('hex');
    if (digest !== pack.sha256) throw Error('文件校验未通过（SHA-256 不匹配），已丢弃。');
    const targetDir = this.modelsDir();
    await fs.promises.mkdir(targetDir, { recursive: true });
    const target = path.join(targetDir, pack.file);
    const tmp = `${target}.${randomUUID().slice(0, 8)}.tmp`;
    await fs.promises.writeFile(tmp, bytes);
    await fs.promises.rename(tmp, target);
    this.loadedModels?.delete(language);
    return target;
  }

  async importPackBuffer(language, bytes) {
    const pack = PACKS[language];
    if (!pack) throw Error('仅支持英语或西语分析包。');
    if (!spacyLite) throw Error('内置分析引擎未加载。');
    const model = await spacyLite.loadModelFromGzipBytes(bytes);
    if (model.language !== language) {
      throw Error(`所选文件是${LANGUAGE_NAMES[model.language] || model.language}分析包，与当前语言不符。`);
    }
    const targetDir = this.modelsDir();
    await fs.promises.mkdir(targetDir, { recursive: true });
    const target = path.join(targetDir, pack.file);
    const tmp = `${target}.${randomUUID().slice(0, 8)}.tmp`;
    await fs.promises.writeFile(tmp, bytes);
    await fs.promises.rename(tmp, target);
    this.loadedModels ||= new Map();
    this.loadedModels.set(language, model);
    return target;
  }

  async removePack(language) {
    const pack = PACKS[language];
    if (!pack) return;
    const target = path.join(this.modelsDir(), pack.file);
    try { await fs.promises.unlink(target); } catch { /* already gone */ }
    this.loadedModels?.delete(language);
  }

  async getLoadedModel(language) {
    this.loadedModels ||= new Map();
    if (this.loadedModels.has(language)) return this.loadedModels.get(language);
    const found = this.resolvePackPath(language);
    if (!found) {
      const err = Error(`缺少${LANGUAGE_NAMES[language]}分析包（约 ${PACKS[language].sizeLabel}）`);
      err.code = 'PACK_MISSING';
      err.language = language;
      throw err;
    }
    const model = await spacyLite.loadModelFromFile(found.path);
    this.loadedModels.set(language, model);
    return model;
  }

  async runLocalJsAnalyzer(texts, onHandle = () => {}, language = 'en') {
    if (!spacyLite) throw Error('内置分析引擎未就绪。');
    const model = await this.getLoadedModel(language);
    const controller = typeof AbortController === 'function' ? new AbortController() : { signal: { aborted: false }, abort() { this.signal.aborted = true; } };
    onHandle({ kill: () => controller.abort() });
    return spacyLite.analyzeAsync(model, texts, { signal: controller.signal, chunkSize: 3 });
  }

  async requestCloudBatch(texts, language, cfg, apiKey) {
    if (typeof requestUrl !== 'function') throw Error('当前环境不支持网络请求。');
    const langLabel = language === 'es' ? 'Spanish' : 'English';
    const systemPrompt = [
      `You are a precise ${langLabel} syntactic reading analyzer. Return ONLY valid JSON with key "blocks" (an array with exact length matching the input paragraphs).`,
      'For each paragraph string, return an object with exact verbatim substrings from that paragraph:',
      '- "groups": array of contiguous non-empty reading-chunk strings covering the entire paragraph in order (keep short modifiers/noun lists together; break at clause boundaries and long modifiers).',
      '- "predicates": array of {"text": "<single verb/aux/neg token>", "role": "main"|"subordinate"|"nonfinite", "chain": "<full verb phrase>"} in text order.',
      '- "core": array of {"text": "<compact main-clause span>", "role": "subject"|"predicate"|"complement"} for main clauses only, in text order.',
      '- "signals": array of {"text": "<connector/discourse marker>", "kind": "contrast"|"cause"|"condition"|"time"|"relative"|"addition"} in text order.',
      '- "sentences": array of sentence strings in order.',
      'Every "text" must appear verbatim in its source paragraph in sequential order.'
    ].join('\n');
    const url = `${cfg.cloudBaseUrl.replace(/\/+$/, '')}/chat/completions`;
    const body = {
      model: cfg.cloudModel,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: JSON.stringify({ language, paragraphs: texts }) }
      ]
    };
    let res = await requestUrl({
      url,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      throw: false
    });
    if (res.status === 400) {
      delete body.response_format;
      res = await requestUrl({
        url,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        throw: false
      });
    }
    if (res.status < 200 || res.status >= 300) {
      throw Error(`云端接口返回 HTTP ${res.status}`);
    }
    const payload = res.json || JSON.parse(res.text);
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw Error('云端接口未返回内容。');
    const cleaned = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed?.blocks) || parsed.blocks.length !== texts.length) {
      throw Error('云端返回的段落数量与原文不符。');
    }
    return parsed.blocks.map((rawBlock, i) => alignCloudBlock(texts[i], rawBlock));
  }

  async runCloudAnalyzer(texts, onHandle = () => {}, language = 'en') {
    const cfg = this.engineConfig();
    const apiKey = this.readCloudApiKey();
    if (!cfg.cloudBaseUrl || !cfg.cloudModel || !apiKey) {
      const err = Error('云端引擎尚未配置接口地址、模型或 API 密钥。');
      err.code = 'CLOUD_UNCONFIGURED';
      err.language = language;
      throw err;
    }
    let aborted = false;
    onHandle({ kill: () => { aborted = true; } });
    const blocks = [];
    const batchSize = 4;
    for (let i = 0; i < texts.length; i += batchSize) {
      if (aborted) throw Error('分析已取消。');
      const slice = texts.slice(i, i + batchSize);
      const part = await this.requestCloudBatch(slice, language, cfg, apiKey);
      blocks.push(...part);
    }
    if (aborted) throw Error('分析已取消。');
    return { version: CLOUD_VERSIONS[language], language, blocks };
  }

  async testCloudConnection() {
    const cfg = this.engineConfig();
    const apiKey = this.readCloudApiKey();
    if (!cfg.cloudBaseUrl || !cfg.cloudModel || !apiKey) throw Error('请先填写接口地址、模型名称与 API 密钥。');
    const sample = ['Although the rain delayed the train, she arrived on time.'];
    const blocks = await this.requestCloudBatch(sample, 'en', cfg, apiKey);
    const result = { version: CLOUD_VERSIONS.en, language: 'en', blocks };
    if (!valid(result, sample, 'en', CLOUD_VERSIONS.en)) throw Error('接口返回格式无法对齐。');
    return result;
  }

  runPythonAnalyzer(texts, onChild = () => {}, language = 'en') {
    const base = this.app.vault.adapter.getBasePath();
    const py = this.engineConfig().pythonPath || this.pythonPath;
    return new Promise((resolve, reject) => {
      const child = spawn(py, [path.join(base, this.manifest.dir, 'analyzer.py')], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
      onChild(child); let output = '', errors = '';
      const timer = setTimeout(() => { child.kill(); reject(Error('本地分析超时，原文与手札仍可使用。')); }, 120000);
      child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
      child.stdout.on('data', data => { output += data; if (output.length > 50_000_000) child.kill(); });
      child.stderr.on('data', data => errors = (errors + data).slice(-3000));
      child.on('error', error => { clearTimeout(timer); reject(Error(`本地 Python 分析器不可用：${error.message}`)); });
      child.stdin.on('error', () => {});
      child.on('close', code => { clearTimeout(timer); if (code !== 0) return reject(Error(`本地分析失败：${errors || code}`)); try { resolve(JSON.parse(output)); } catch { reject(Error('分析器返回了无效数据。')); } });
      child.stdin.end(JSON.stringify({ texts, language }), 'utf8');
    });
  }

  runAnalyzer(texts, onChild = () => {}, language = 'en') {
    if (!Object.hasOwn(VERSIONS, language)) return Promise.reject(Error('仅支持英语或西语。'));
    const engine = this.activeEngine();
    if (engine === 'cloud') return this.runCloudAnalyzer(texts, onChild, language);
    if (engine === 'python') return this.runPythonAnalyzer(texts, onChild, language);
    return this.runLocalJsAnalyzer(texts, onChild, language);
  }

  onunload() {
    for (const restore of this.outlineAdapters?.values() || []) restore();
    this.outlineAdapters?.clear();
    this.loadedModels?.clear();
    this.app.workspace.detachLeavesOfType(TYPE);
    this.flush().catch(e => console.error('精读草稿保存失败', e));
  }
}

module.exports = ReadingPlugin;
module.exports.checks = {
  Reader, detectLanguage, analysisVersion, analysisKey, wordPart, valid, locate, hash,
  vocabTarget, linkCandidates, applyLinkPatch, noteEntries, updatedEntry, replaceEntry,
  buildAiBundle, alignCloudBlock, PACKS, CLOUD_VERSIONS, spacyLite
};
