'use strict';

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
