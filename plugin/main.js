const { Plugin, FileView, PluginSettingTab, Setting, MarkdownRenderer, Component, Notice, TFile, Scope, Keymap, setIcon, requestUrl } = require('obsidian');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createHash, randomUUID } = require('crypto');
const { setImmediate } = require('timers');

// === BEGIN SPACY-LITE (generated from plugin/spacy-lite.js) ===
const __spacyLiteFactory = function () {
  const module = { exports: {} };
/**
 * Pure-JS lightweight spaCy v3.8 inference engine & bilingual reading analyzer.
 * Zero external dependencies. Runs on Node.js, Electron (Obsidian Desktop), and WebView.
 */

const VERSIONS = { en: 'spacy-en-sm-3.8.0-r14', es: 'spacy-es-sm-3.8.0-r3' };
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

const ASCII_WS = new Uint8Array(128);
ASCII_WS[9] = 1; ASCII_WS[10] = 1; ASCII_WS[11] = 1; ASCII_WS[12] = 1; ASCII_WS[13] = 1; ASCII_WS[32] = 1;
function isWsChar(code, ch) {
  return code < 128 ? ASCII_WS[code] === 1 : RE_CHAR_SPACE.test(ch);
}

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
/* Inline Zero-Dependency WASM SIMD128 + Relaxed-FMA + i64 Compute Kernels    */
/* -------------------------------------------------------------------------- */

const ERAC_MAGIC = [0x45, 0x52, 0x41, 0x43]; // "ERAC"
const ERAC_VERSION = 1;

function lebU(v) {
  const o = [];
  do { let b = v & 0x7f; v >>>= 7; if (v) b |= 0x80; o.push(b); } while (v);
  return o;
}
function lebS(v) {
  const o = [];
  let more = true;
  while (more) {
    let b = v & 0x7f; v >>= 7;
    if ((v === 0 && (b & 0x40) === 0) || (v === -1 && (b & 0x40) !== 0)) more = false;
    else b |= 0x80;
    o.push(b);
  }
  return o;
}
function lebS64(v) {
  let x = BigInt.asIntN(64, v);
  const o = [];
  let more = true;
  while (more) {
    let b = Number(x & 0x7fn); x >>= 7n;
    if ((x === 0n && (b & 0x40) === 0) || (x === -1n && (b & 0x40) !== 0)) more = false;
    else b |= 0x80;
    o.push(b);
  }
  return o;
}

const _wSec = (id, b) => [id, ...lebU(b.length), ...b];
const _wVec = items => [...lebU(items.length), ...items.flat()];
const _wStr = s => { const b = [...encodeUtf8(s)]; return [...lebU(b.length), ...b]; };
const W_I32 = 0x7f, W_I64 = 0x7e, W_F32 = 0x7d, W_V128 = 0x7b;
const _lg = i => [0x20, ...lebU(i)];
const _ls = i => [0x21, ...lebU(i)];
const _lt = i => [0x22, ...lebU(i)];
const _ic = n => [0x41, ...lebS(n)];
const _lc = n => [0x42, ...lebS64(n)];
const _fcBuf = new ArrayBuffer(4);
const _fcF32 = new Float32Array(_fcBuf);
const _fcU8 = new Uint8Array(_fcBuf);
const _fc = x => { _fcF32[0] = x; return [0x43, _fcU8[0], _fcU8[1], _fcU8[2], _fcU8[3]]; };
const _call = idx => [0x10, ...lebU(idx)];

const _iEqz = [0x45], _iEq = [0x46], _iNe = [0x47], _iLtS = [0x48], _iGtS = [0x4a], _iLeS = [0x4c], _iGeS = [0x4e];
const _iAdd = [0x6a], _iSub = [0x6b], _iMul = [0x6c], _iAnd = [0x71], _iOr = [0x72], _iShl = [0x74], _iShrU = [0x76];
const _lAdd = [0x7c], _lMul = [0x7e], _lXor = [0x85], _lShl = [0x86], _lShrU = [0x88], _lRotl = [0x89];
const _lExtU = [0xad];
const _fGt = [0x5e], _fSqrt = [0x91], _fAdd = [0x92], _fSub = [0x93], _fMul = [0x94], _fDiv = [0x95];
const _i32Load = (o = 0) => [0x28, 0x02, ...lebU(o)];
const _i32Store = (o = 0) => [0x36, 0x02, ...lebU(o)];
const _i32Load8U = (o = 0) => [0x2d, 0x00, ...lebU(o)];
const _i32Store8 = (o = 0) => [0x3a, 0x00, ...lebU(o)];
const _i64Load = (align = 0, o = 0) => [0x29, align, ...lebU(o)];
const _i64Store = (align = 2, o = 0) => [0x37, align, ...lebU(o)];
const _f32Load = (o = 0) => [0x2a, 0x02, ...lebU(o)];
const _vLoad = (o = 0) => [0xfd, 0x00, 0x04, ...lebU(o)];
const _vStore = (o = 0) => [0xfd, 0x0b, 0x04, ...lebU(o)];
const _vSplat32 = (o = 0) => [0xfd, 0x09, 0x02, ...lebU(o)];
const _f4Splat = [0xfd, ...lebU(0x13)];
const _f4Ext = lane => [0xfd, ...lebU(0x1f), lane];
const _f4Add = [0xfd, ...lebU(0xe4)], _f4Sub = [0xfd, ...lebU(0xe5)], _f4Mul = [0xfd, ...lebU(0xe6)], _f4Max = [0xfd, ...lebU(0xe9)];
const _f4Madd = [0xfd, ...lebU(0x105)];
const _vZero = [0xfd, 0x0c, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
const _vShuffle = lanes => [0xfd, 0x0d, ...lanes];

let _cachedBackend = null;
const _wasmKernelCache = { fma: null, simd: null };
const _wasmModuleCache = { fma: null, simd: null };

function probeSimd128() {
  if (typeof WebAssembly !== 'object' || typeof WebAssembly.validate !== 'function') return false;
  try {
    const b = [0, ..._vZero, ..._vZero, ..._f4Add, 0x0b];
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, b.length + 2, 1, b.length, ...b]));
  } catch { return false; }
}

function probeRelaxedFma() {
  if (typeof WebAssembly !== 'object' || typeof WebAssembly.validate !== 'function') return false;
  try {
    const b = [0, ..._vZero, ..._vZero, ..._vZero, ..._f4Madd, 0x0b];
    return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, b.length + 2, 1, b.length, ...b]));
  } catch { return false; }
}

function detectBackend() {
  if (_cachedBackend) return _cachedBackend;
  if (probeRelaxedFma()) _cachedBackend = 'fma';
  else if (probeSimd128()) _cachedBackend = 'simd';
  else _cachedBackend = 'js';
  return _cachedBackend;
}

function buildWasmKernels(useFma) {
  const key = useFma ? 'fma' : 'simd';
  if (_wasmKernelCache[key]) return _wasmKernelCache[key];

  const madd = (a, b, c) => useFma ? [...a, ...b, ...c, ..._f4Madd] : [...a, ...b, ..._f4Mul, ...c, ..._f4Add];

  function emitKLoop4x8({ pA0, pA1, pA2, pA3, pB, k, kEnd4, kTotal, a0, b0, b1, c00, c01, c10, c11, c20, c21, c30, c31 }) {
    const step = kOff => {
      const aO = kOff * 4, bO = kOff * 32;
      return [
        ..._lg(pB), ..._vLoad(bO), ..._ls(b0), ..._lg(pB), ..._vLoad(bO + 16), ..._ls(b1),
        ...madd([..._lg(pA0), ..._vSplat32(aO), ..._lt(a0)], _lg(b0), _lg(c00)), ..._ls(c00),
        ...madd(_lg(a0), _lg(b1), _lg(c01)), ..._ls(c01),
        ...madd([..._lg(pA1), ..._vSplat32(aO), ..._lt(a0)], _lg(b0), _lg(c10)), ..._ls(c10),
        ...madd(_lg(a0), _lg(b1), _lg(c11)), ..._ls(c11),
        ...madd([..._lg(pA2), ..._vSplat32(aO), ..._lt(a0)], _lg(b0), _lg(c20)), ..._ls(c20),
        ...madd(_lg(a0), _lg(b1), _lg(c21)), ..._ls(c21),
        ...madd([..._lg(pA3), ..._vSplat32(aO), ..._lt(a0)], _lg(b0), _lg(c30)), ..._ls(c30),
        ...madd(_lg(a0), _lg(b1), _lg(c31)), ..._ls(c31),
      ];
    };
    return [
      ..._ic(0), ..._ls(k),
      0x02, 0x40, 0x03, 0x40,
        ..._lg(k), ..._lg(kEnd4), ..._iGeS, 0x0d, 1,
        ...step(0), ...step(1), ...step(2), ...step(3),
        ..._lg(pA0), ..._ic(16), ..._iAdd, ..._ls(pA0),
        ..._lg(pA1), ..._ic(16), ..._iAdd, ..._ls(pA1),
        ..._lg(pA2), ..._ic(16), ..._iAdd, ..._ls(pA2),
        ..._lg(pA3), ..._ic(16), ..._iAdd, ..._ls(pA3),
        ..._lg(pB), ..._ic(128), ..._iAdd, ..._ls(pB),
        ..._lg(k), ..._ic(4), ..._iAdd, ..._ls(k),
        0x0c, 0,
      0x0b, 0x0b,
      // Tail for K % 4 != 0 (0 iterations when K % 4 == 0)
      0x02, 0x40, 0x03, 0x40,
        ..._lg(k), ..._lg(kTotal), ..._iGeS, 0x0d, 1,
        ...step(0),
        ..._lg(pA0), ..._ic(4), ..._iAdd, ..._ls(pA0),
        ..._lg(pA1), ..._ic(4), ..._iAdd, ..._ls(pA1),
        ..._lg(pA2), ..._ic(4), ..._iAdd, ..._ls(pA2),
        ..._lg(pA3), ..._ic(4), ..._iAdd, ..._ls(pA3),
        ..._lg(pB), ..._ic(32), ..._iAdd, ..._ls(pB),
        ..._lg(k), ..._ic(1), ..._iAdd, ..._ls(k),
        0x0c, 0,
      0x0b, 0x0b
    ];
  }

  // fn0: gemm_packed_4x8(A, Bp, bias, C, M, N, K, strideA, strideC) with M_TILE=128 L2 blocking
  // Params: 0:A, 1:Bp, 2:bias, 3:C, 4:M, 5:N, 6:K, 7:strideA, 8:strideC
  // i32 (9..23): 9:r, 10:n, 11:pA0, 12:pA1, 13:pA2, 14:pA3, 15:pB, 16:k, 17:kEnd4, 18:tmp, 19:bStride, 20:mEnd4, 21:m0, 22:mEnd, 23:pBBase
  // v128 (24..34): 24:a0, 25:b0, 26:b1, 27..34:c00..c31
  const type0 = [0x60, 9, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, 0];
  const fn0 = [
    ..._wVec([[15, W_I32], [11, W_V128]]),
    ..._lg(6), ..._ic(32), ..._iMul, ..._ls(19),
    ..._lg(6), ..._ic(-4), ..._iAnd, ..._ls(17),
    ..._ic(0), ..._ls(21),
    // Outer M-tile loop (step 128: keeps 128x96 seq=48KB + out=48KB + 27KB Bp = 123KB < 256KB L2!)
    0x02, 0x40, 0x03, 0x40,
      ..._lg(21), ..._lg(4), ..._iGeS, 0x0d, 1,
      ..._lg(21), ..._ic(128), ..._iAdd, ..._lt(22), ..._lg(4), ..._iGtS,
      0x04, 0x40, ..._lg(4), ..._ls(22), 0x0b,
      ..._lg(21), ..._lg(22), ..._lg(21), ..._iSub, ..._ic(-4), ..._iAnd, ..._iAdd, ..._ls(20),
      ..._ic(0), ..._ls(10),
      // N loop (step 8)
      0x02, 0x40, 0x03, 0x40,
        ..._lg(10), ..._lg(5), ..._iGeS, 0x0d, 1,
        ..._lg(1), ..._lg(10), ..._ic(3), ..._iShrU, ..._lg(19), ..._iMul, ..._iAdd, ..._ls(23),
        ..._lg(21), ..._ls(9),
        // 4-row micro-kernel loop
        0x02, 0x40, 0x03, 0x40,
          ..._lg(9), ..._lg(20), ..._iGeS, 0x0d, 1,
          ..._lg(2), ..._iEqz,
          0x04, 0x40,
            ..._vZero, ..._lt(27), ..._lt(29), ..._lt(31), ..._ls(33),
            ..._vZero, ..._lt(28), ..._lt(30), ..._lt(32), ..._ls(34),
          0x05,
            ..._lg(2), ..._lg(10), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(18),
            ..._vLoad(0), ..._lt(27), ..._lt(29), ..._lt(31), ..._ls(33),
            ..._lg(18), ..._vLoad(16), ..._lt(28), ..._lt(30), ..._lt(32), ..._ls(34),
          0x0b,
          ..._lg(0), ..._lg(9), ..._lg(7), ..._iMul, ..._iAdd, ..._lt(11), ..._lg(7), ..._iAdd, ..._lt(12), ..._lg(7), ..._iAdd, ..._lt(13), ..._lg(7), ..._iAdd, ..._ls(14),
          ..._lg(23), ..._ls(15),
          ...emitKLoop4x8({ pA0: 11, pA1: 12, pA2: 13, pA3: 14, pB: 15, k: 16, kEnd4: 17, kTotal: 6, a0: 24, b0: 25, b1: 26, c00: 27, c01: 28, c10: 29, c11: 30, c20: 31, c21: 32, c30: 33, c31: 34 }),
          ..._lg(3), ..._lg(9), ..._lg(8), ..._iMul, ..._iAdd, ..._lg(10), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(18),
          ..._lg(27), ..._vStore(0), ..._lg(18), ..._lg(28), ..._vStore(16),
          ..._lg(18), ..._lg(8), ..._iAdd, ..._lt(18), ..._lg(29), ..._vStore(0), ..._lg(18), ..._lg(30), ..._vStore(16),
          ..._lg(18), ..._lg(8), ..._iAdd, ..._lt(18), ..._lg(31), ..._vStore(0), ..._lg(18), ..._lg(32), ..._vStore(16),
          ..._lg(18), ..._lg(8), ..._iAdd, ..._lt(18), ..._lg(33), ..._vStore(0), ..._lg(18), ..._lg(34), ..._vStore(16),
          ..._lg(9), ..._ic(4), ..._iAdd, ..._ls(9),
          0x0c, 0,
        0x0b, 0x0b,
        // 1-row tail loop
        0x02, 0x40, 0x03, 0x40,
          ..._lg(9), ..._lg(22), ..._iGeS, 0x0d, 1,
          ..._lg(2), ..._iEqz,
          0x04, 0x40, ..._vZero, ..._ls(27), ..._vZero, ..._ls(28),
          0x05, ..._lg(2), ..._lg(10), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(18), ..._vLoad(0), ..._ls(27), ..._lg(18), ..._vLoad(16), ..._ls(28),
          0x0b,
          ..._lg(0), ..._lg(9), ..._lg(7), ..._iMul, ..._iAdd, ..._ls(11),
          ..._lg(23), ..._ls(15),
          ..._ic(0), ..._ls(16),
          0x02, 0x40, 0x03, 0x40,
            ..._lg(16), ..._lg(6), ..._iGeS, 0x0d, 1,
            ...madd([..._lg(11), ..._vSplat32(0), ..._lt(24)], [..._lg(15), ..._vLoad(0)], _lg(27)), ..._ls(27),
            ...madd(_lg(24), [..._lg(15), ..._vLoad(16)], _lg(28)), ..._ls(28),
            ..._lg(11), ..._ic(4), ..._iAdd, ..._ls(11), ..._lg(15), ..._ic(32), ..._iAdd, ..._ls(15), ..._lg(16), ..._ic(1), ..._iAdd, ..._ls(16),
            0x0c, 0,
          0x0b, 0x0b,
          ..._lg(3), ..._lg(9), ..._lg(8), ..._iMul, ..._iAdd, ..._lg(10), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(18),
          ..._lg(27), ..._vStore(0), ..._lg(18), ..._lg(28), ..._vStore(16),
          ..._lg(9), ..._ic(1), ..._iAdd, ..._ls(9),
          0x0c, 0,
        0x0b, 0x0b,
        ..._lg(10), ..._ic(8), ..._iAdd, ..._ls(10),
        0x0c, 0,
      0x0b, 0x0b,
      ..._lg(21), ..._ic(128), ..._iAdd, ..._ls(21),
      0x0c, 0,
    0x0b, 0x0b, 0x0b
  ];

  // fn1: gemm_maxout3_4x8_indexed(seqPtr, Bp, bias, outPtr, rowIdxPtr, M, nO, K)
  // Zero-copy expandWindow + layer-wise pad shrinkage via rowIdx[] + M_TILE=128 L2 blocking + fused maxout(3)
  // Keeping p=0..2 inside 4-row micro-tile reuses the 2.3KB overlapping A window 3x in L1d and writes out only ONCE.
  // Params: 0:seqPtr, 1:Bp, 2:bias, 3:outPtr, 4:rowIdxPtr, 5:M, 6:nO, 7:K
  // i32 (8..27): 8:r, 9:n, 10:p, 11:pA0, 12:pA1, 13:pA2, 14:pA3, 15:pB, 16:k, 17:kEnd4, 18:tmp, 19:bStride, 20:mEnd4, 21:strideOut, 22:m0, 23:mEnd, 24:bA0, 25:bA1, 26:bA2, 27:bA3
  // v128 (28..46): 28:a0, 29:b0, 30:b1, 31..38:c00..c31, 39..46:max00..max31
  const type1 = [0x60, 8, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, 0];
  const loadSeqWin = idxOff => [
    ..._lg(0),
    ..._lg(4), ..._lg(8), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(idxOff), ..._ic(1), ..._iSub, ..._ic(384), ..._iMul,
    ..._iAdd
  ];
  const fn1 = [
    ..._wVec([[20, W_I32], [19, W_V128]]),
    ..._lg(7), ..._ic(32), ..._iMul, ..._ls(19),
    ..._lg(7), ..._ic(-4), ..._iAnd, ..._ls(17),
    ..._lg(6), ..._ic(2), ..._iShl, ..._ls(21),
    ..._ic(0), ..._ls(22),
    // Outer M-tile loop (step 128: keeps seq=48KB + out=48KB + Bp=27KB = 123KB < 256KB L2!)
    0x02, 0x40, 0x03, 0x40,
      ..._lg(22), ..._lg(5), ..._iGeS, 0x0d, 1,
      ..._lg(22), ..._ic(128), ..._iAdd, ..._lt(23), ..._lg(5), ..._iGtS,
      0x04, 0x40, ..._lg(5), ..._ls(23), 0x0b,
      ..._lg(22), ..._lg(23), ..._lg(22), ..._iSub, ..._ic(-4), ..._iAnd, ..._iAdd, ..._ls(20),
      ..._ic(0), ..._ls(9),
      // N loop (step 8)
      0x02, 0x40, 0x03, 0x40,
        ..._lg(9), ..._lg(6), ..._iGeS, 0x0d, 1,
        ..._lg(22), ..._ls(8),
        // 4-row micro-kernel
        0x02, 0x40, 0x03, 0x40,
          ..._lg(8), ..._lg(20), ..._iGeS, 0x0d, 1,
          ...loadSeqWin(0), ..._ls(24),
          ...loadSeqWin(4), ..._ls(25),
          ...loadSeqWin(8), ..._ls(26),
          ...loadSeqWin(12), ..._ls(27),
          ..._ic(0), ..._ls(10),
          0x02, 0x40, 0x03, 0x40,
            ..._lg(10), ..._ic(3), ..._iGeS, 0x0d, 1,
            ..._lg(2), ..._lg(9), ..._ic(3), ..._iShrU, ..._ic(3), ..._iMul, ..._lg(10), ..._iAdd, ..._ic(5), ..._iShl, ..._iAdd, ..._lt(18),
            ..._vLoad(0), ..._lt(31), ..._lt(33), ..._lt(35), ..._ls(37),
            ..._lg(18), ..._vLoad(16), ..._lt(32), ..._lt(34), ..._lt(36), ..._ls(38),
            ..._lg(24), ..._ls(11), ..._lg(25), ..._ls(12), ..._lg(26), ..._ls(13), ..._lg(27), ..._ls(14),
            ..._lg(1), ..._lg(9), ..._ic(3), ..._iShrU, ..._ic(3), ..._iMul, ..._lg(10), ..._iAdd, ..._lg(19), ..._iMul, ..._iAdd, ..._ls(15),
            ...emitKLoop4x8({ pA0: 11, pA1: 12, pA2: 13, pA3: 14, pB: 15, k: 16, kEnd4: 17, kTotal: 7, a0: 28, b0: 29, b1: 30, c00: 31, c01: 32, c10: 33, c11: 34, c20: 35, c21: 36, c30: 37, c31: 38 }),
            ..._lg(10), ..._iEqz,
            0x04, 0x40, ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap(j => [..._lg(31 + j), ..._ls(39 + j)]),
            0x05, ...[0, 1, 2, 3, 4, 5, 6, 7].flatMap(j => [..._lg(39 + j), ..._lg(31 + j), ..._f4Max, ..._ls(39 + j)]),
            0x0b,
            ..._lg(10), ..._ic(1), ..._iAdd, ..._ls(10),
            0x0c, 0,
          0x0b, 0x0b,
          ..._lg(3), ..._lg(8), ..._lg(21), ..._iMul, ..._iAdd, ..._lg(9), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(18),
          ..._lg(39), ..._vStore(0), ..._lg(18), ..._lg(40), ..._vStore(16),
          ..._lg(18), ..._lg(21), ..._iAdd, ..._lt(18), ..._lg(41), ..._vStore(0), ..._lg(18), ..._lg(42), ..._vStore(16),
          ..._lg(18), ..._lg(21), ..._iAdd, ..._lt(18), ..._lg(43), ..._vStore(0), ..._lg(18), ..._lg(44), ..._vStore(16),
          ..._lg(18), ..._lg(21), ..._iAdd, ..._lt(18), ..._lg(45), ..._vStore(0), ..._lg(18), ..._lg(46), ..._vStore(16),
          ..._lg(8), ..._ic(4), ..._iAdd, ..._ls(8),
          0x0c, 0,
        0x0b, 0x0b,
        // 1-row tail
        0x02, 0x40, 0x03, 0x40,
          ..._lg(8), ..._lg(23), ..._iGeS, 0x0d, 1,
          ...loadSeqWin(0), ..._ls(24),
          ..._ic(0), ..._ls(10),
          0x02, 0x40, 0x03, 0x40,
            ..._lg(10), ..._ic(3), ..._iGeS, 0x0d, 1,
            ..._lg(2), ..._lg(9), ..._ic(3), ..._iShrU, ..._ic(3), ..._iMul, ..._lg(10), ..._iAdd, ..._ic(5), ..._iShl, ..._iAdd, ..._lt(18),
            ..._vLoad(0), ..._ls(31), ..._lg(18), ..._vLoad(16), ..._ls(32),
            ..._lg(24), ..._ls(11),
            ..._lg(1), ..._lg(9), ..._ic(3), ..._iShrU, ..._ic(3), ..._iMul, ..._lg(10), ..._iAdd, ..._lg(19), ..._iMul, ..._iAdd, ..._ls(15),
            ..._ic(0), ..._ls(16),
            0x02, 0x40, 0x03, 0x40,
              ..._lg(16), ..._lg(7), ..._iGeS, 0x0d, 1,
              ...madd([..._lg(11), ..._vSplat32(0), ..._lt(28)], [..._lg(15), ..._vLoad(0)], _lg(31)), ..._ls(31),
              ...madd(_lg(28), [..._lg(15), ..._vLoad(16)], _lg(32)), ..._ls(32),
              ..._lg(11), ..._ic(4), ..._iAdd, ..._ls(11), ..._lg(15), ..._ic(32), ..._iAdd, ..._ls(15), ..._lg(16), ..._ic(1), ..._iAdd, ..._ls(16),
              0x0c, 0,
            0x0b, 0x0b,
            ..._lg(10), ..._iEqz,
            0x04, 0x40, ..._lg(31), ..._ls(39), ..._lg(32), ..._ls(40),
            0x05, ..._lg(39), ..._lg(31), ..._f4Max, ..._ls(39), ..._lg(40), ..._lg(32), ..._f4Max, ..._ls(40),
            0x0b,
            ..._lg(10), ..._ic(1), ..._iAdd, ..._ls(10),
            0x0c, 0,
          0x0b, 0x0b,
          ..._lg(3), ..._lg(8), ..._lg(21), ..._iMul, ..._iAdd, ..._lg(9), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(18),
          ..._lg(39), ..._vStore(0), ..._lg(18), ..._lg(40), ..._vStore(16),
          ..._lg(8), ..._ic(1), ..._iAdd, ..._ls(8),
          0x0c, 0,
        0x0b, 0x0b,
        ..._lg(9), ..._ic(8), ..._iAdd, ..._ls(9),
        0x0c, 0,
      0x0b, 0x0b,
      ..._lg(22), ..._ic(128), ..._iAdd, ..._ls(22),
      0x0c, 0,
    0x0b, 0x0b, 0x0b
  ];

  // fn2: layernorm_residual_96_indexed(seqPtr, outPtr, GPtr, bPtr, rowIdxPtr, nRows, dstPtr)
  // Computes: dst[m] (or seq[rowIdx[m]] if dstPtr==0) = seq[rowIdx[m]] + LayerNorm(out[m], G, b) for width=96
  // Params: 0:seq, 1:out, 2:G, 3:b, 4:rowIdx, 5:nRows, 6:dst
  // i32 (7..11): 7:m, 8:j, 9:pS, 10:pO, 11:pD
  // f32 (12..13): 12:mu, 13:invStd
  // v128 (14..18): 14:vsum, 15:vsq, 16:vmu, 17:vinv, 18:vx
  const type2 = [0x60, 7, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, 0];
  const fn2 = [
    ..._wVec([[5, W_I32], [2, W_F32], [5, W_V128]]),
    ..._ic(0), ..._ls(7),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(7), ..._lg(5), ..._iGeS, 0x0d, 1,
      ..._lg(0), ..._lg(4), ..._lg(7), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ic(384), ..._iMul, ..._iAdd, ..._ls(9),
      ..._lg(1), ..._lg(7), ..._ic(384), ..._iMul, ..._iAdd, ..._ls(10),
      ..._lg(6), ..._iEqz,
      0x04, 0x40, ..._lg(9), ..._ls(11),
      0x05, ..._lg(6), ..._lg(7), ..._ic(384), ..._iMul, ..._iAdd, ..._ls(11),
      0x0b,
      ..._vZero, ..._ls(14),
      ..._ic(0), ..._ls(8),
      0x02, 0x40, 0x03, 0x40,
        ..._lg(8), ..._ic(384), ..._iGeS, 0x0d, 1,
        ..._lg(14), ..._lg(10), ..._lg(8), ..._iAdd, ..._vLoad(0), ..._f4Add, ..._lg(10), ..._lg(8), ..._iAdd, ..._vLoad(16), ..._f4Add, ..._ls(14),
        ..._lg(8), ..._ic(32), ..._iAdd, ..._ls(8),
        0x0c, 0,
      0x0b, 0x0b,
      ..._lg(14), ..._f4Ext(0), ..._lg(14), ..._f4Ext(1), ..._fAdd, ..._lg(14), ..._f4Ext(2), ..._fAdd, ..._lg(14), ..._f4Ext(3), ..._fAdd,
      ..._fc(1 / 96), ..._fMul, ..._ls(12),
      ..._lg(12), ..._f4Splat, ..._ls(16),
      ..._vZero, ..._ls(15),
      ..._ic(0), ..._ls(8),
      0x02, 0x40, 0x03, 0x40,
        ..._lg(8), ..._ic(384), ..._iGeS, 0x0d, 1,
        ...madd([..._lg(10), ..._lg(8), ..._iAdd, ..._vLoad(0), ..._lg(16), ..._f4Sub, ..._lt(18)], _lg(18), _lg(15)), ..._ls(15),
        ...madd([..._lg(10), ..._lg(8), ..._iAdd, ..._vLoad(16), ..._lg(16), ..._f4Sub, ..._lt(18)], _lg(18), _lg(15)), ..._ls(15),
        ..._lg(8), ..._ic(32), ..._iAdd, ..._ls(8),
        0x0c, 0,
      0x0b, 0x0b,
      ..._fc(1.0),
      ..._lg(15), ..._f4Ext(0), ..._lg(15), ..._f4Ext(1), ..._fAdd, ..._lg(15), ..._f4Ext(2), ..._fAdd, ..._lg(15), ..._f4Ext(3), ..._fAdd,
      ..._fc(1 / 96), ..._fMul, ..._fc(1e-8), ..._fAdd, ..._fSqrt, ..._fDiv, ..._ls(13),
      ..._lg(13), ..._f4Splat, ..._ls(17),
      ..._ic(0), ..._ls(8),
      0x02, 0x40, 0x03, 0x40,
        ..._lg(8), ..._ic(384), ..._iGeS, 0x0d, 1,
        ..._lg(11), ..._lg(8), ..._iAdd,
        ..._lg(9), ..._lg(8), ..._iAdd, ..._vLoad(0),
        ...madd(
          [..._lg(10), ..._lg(8), ..._iAdd, ..._vLoad(0), ..._lg(16), ..._f4Sub, ..._lg(17), ..._f4Mul],
          [..._lg(2), ..._lg(8), ..._iAdd, ..._vLoad(0)],
          [..._lg(3), ..._lg(8), ..._iAdd, ..._vLoad(0)]
        ),
        ..._f4Add, ..._vStore(0),
        ..._lg(11), ..._lg(8), ..._iAdd,
        ..._lg(9), ..._lg(8), ..._iAdd, ..._vLoad(16),
        ...madd(
          [..._lg(10), ..._lg(8), ..._iAdd, ..._vLoad(16), ..._lg(16), ..._f4Sub, ..._lg(17), ..._f4Mul],
          [..._lg(2), ..._lg(8), ..._iAdd, ..._vLoad(16)],
          [..._lg(3), ..._lg(8), ..._iAdd, ..._vLoad(16)]
        ),
        ..._f4Add, ..._vStore(16),
        ..._lg(8), ..._ic(32), ..._iAdd, ..._ls(8),
        0x0c, 0,
      0x0b, 0x0b,
      ..._lg(7), ..._ic(1), ..._iAdd, ..._ls(7),
      0x0c, 0,
    0x0b, 0x0b, 0x0b
  ];

  // fn3 (internal): first_live_child(headArr, h, T, pArcNext, pArcChild) -> i32
  // Params: 0:headArr, 1:h, 2:T, 3:pArcNext, 4:pArcChild; Locals: 5:idx, 6:c
  const type3 = [0x60, 5, W_I32, W_I32, W_I32, W_I32, W_I32, 1, W_I32];
  const fn3 = [
    ..._wVec([[2, W_I32]]),
    ..._lg(1), ..._ic(0), ..._iLtS, ..._lg(1), ..._lg(2), ..._iGeS, ..._iOr,
    0x04, 0x40, ..._ic(-1), 0x0f, 0x0b,
    ..._lg(0), ..._lg(1), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(5),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(5), ..._ic(-1), ..._iEq, 0x0d, 1,
      ..._lg(4), ..._lg(5), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lt(6), ..._ic(-1), ..._iNe,
      0x04, 0x40, ..._lg(6), 0x0f, 0x0b,
      ..._lg(3), ..._lg(5), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(5),
      0x0c, 0,
    0x0b, 0x0b,
    ..._ic(-1), 0x0b
  ];

  // fn4 (internal): add_arc(h, c, clsIdx, pHeads, pLHead, pRHead, pArcNext, pArcChild, pArcLbl, arcN) -> newArcN
  // Params: 0:h, 1:c, 2:clsIdx, 3:pHeads, 4:pLHead, 5:pRHead, 6:pArcNext, 7:pArcChild, 8:pArcLbl, 9:arcN
  // Locals i32 (10..13): 10:oldH, 11:headArr, 12:top, 13:idx
  const type4 = [0x60, 10, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, W_I32, 1, W_I32];
  const fn4 = [
    ..._wVec([[4, W_I32]]),
    ..._lg(3), ..._lg(1), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lt(10), ..._ic(0), ..._iGeS,
    0x04, 0x40,
      // delArc(oldH, c)
      ..._lg(10), ..._lg(1), ..._iGtS,
      0x04, 0x40, ..._lg(4), ..._ls(11), 0x05, ..._lg(5), ..._ls(11), 0x0b,
      ..._lg(11), ..._lg(10), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lt(12), ..._ic(-1), ..._iNe,
      0x04, 0x40,
        ..._lg(7), ..._lg(12), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lg(1), ..._iEq,
        0x04, 0x40,
          ..._lg(11), ..._lg(10), ..._ic(2), ..._iShl, ..._iAdd,
          ..._lg(6), ..._lg(12), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._i32Store(0),
        0x05,
          ..._lg(6), ..._lg(12), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(13),
          0x02, 0x40, 0x03, 0x40,
            ..._lg(13), ..._ic(-1), ..._iEq, 0x0d, 1,
            ..._lg(7), ..._lg(13), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lg(1), ..._iEq,
            0x04, 0x40,
              ..._lg(7), ..._lg(13), ..._ic(2), ..._iShl, ..._iAdd, ..._ic(-1), ..._i32Store(0),
              0x0c, 2,
            0x0b,
            ..._lg(6), ..._lg(13), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(13),
            0x0c, 0,
          0x0b, 0x0b,
        0x0b,
      0x0b,
    0x0b,
    // Push new arc onto lHead[h] or rHead[h]
    ..._lg(0), ..._lg(1), ..._iGtS,
    0x04, 0x40, ..._lg(4), ..._ls(11), 0x05, ..._lg(5), ..._ls(11), 0x0b,
    ..._lg(6), ..._lg(9), ..._ic(2), ..._iShl, ..._iAdd,
    ..._lg(11), ..._lg(0), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._i32Store(0),
    ..._lg(7), ..._lg(9), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(1), ..._i32Store(0),
    ..._lg(8), ..._lg(9), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(2), ..._i32Store(0),
    ..._lg(11), ..._lg(0), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(9), ..._i32Store(0),
    ..._lg(3), ..._lg(1), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(0), ..._i32Store(0),
    ..._lg(9), ..._ic(1), ..._iAdd, 0x0b
  ];

  // fn5 (internal): parser_step_lazy(pX64, pCached02, pCfg, s0EqB0m1) -> bestClass
  // Lazy f3..f7 128-dim GEMV on first hit + SIMD stateVec + maxout(2) + upper GEMV + valid-move argmax!
  // Params: 0:pX64, 1:pCached02, 2:pCfg, 3:s0EqB0m1
  // i32 (4..24): 4:pScratch, 5:pStateVec, 6:pHidden, 7:pScores, 8:pLB, 9:pLPad, 10:pPre37W,
  //              11:pCached37(->pMoveTypes), 12:pComputed37(->pMoveFlags), 13:f/o/c, 14:j/k, 15:id/flags,
  //              16:src/pX, 17:dst/pW, 18:slot/mv, 19:bestClass, 20:nMoves, 21:nMoves8, 22:pUWp, 23:pUB, 24:o2
  // f32 (25..26): 25:bestScore, 26:sc
  // v128 (27..31): 27:v0, 28:v1, 29:a0, 30:c0, 31:c1
  const type5 = [0x60, 4, W_I32, W_I32, W_I32, W_I32, 1, W_I32];
  const shufEven = [0, 1, 2, 3, 8, 9, 10, 11, 16, 17, 18, 19, 24, 25, 26, 27];
  const shufOdd  = [4, 5, 6, 7, 12, 13, 14, 15, 20, 21, 22, 23, 28, 29, 30, 31];
  const fn5 = [
    ..._wVec([[21, W_I32], [2, W_F32], [5, W_V128]]),
    ..._lg(2), ..._i32Load(44), ..._lt(4), ..._ic(64), ..._iAdd, ..._ls(5),
    ..._lg(4), ..._ic(576), ..._iAdd, ..._ls(6),
    ..._lg(4), ..._ic(832), ..._iAdd, ..._ls(7),
    ..._lg(2), ..._i32Load(12), ..._ls(8),
    ..._lg(2), ..._i32Load(16), ..._ls(9),
    ..._lg(2), ..._i32Load(8), ..._ls(10),
    ..._lg(2), ..._i32Load(0), ..._ls(11),
    ..._lg(2), ..._i32Load(4), ..._ls(12),
    // 1a. Copy lB -> stateVec (512 bytes)
    ..._ic(0), ..._ls(14),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(14), ..._ic(512), ..._iGeS, 0x0d, 1,
      ..._lg(5), ..._lg(14), ..._iAdd, ..._lg(8), ..._lg(14), ..._iAdd, ..._vLoad(0), ..._vStore(0),
      ..._lg(5), ..._lg(14), ..._iAdd, ..._lg(8), ..._lg(14), ..._iAdd, ..._vLoad(16), ..._vStore(16),
      ..._lg(14), ..._ic(32), ..._iAdd, ..._ls(14),
      0x0c, 0,
    0x0b, 0x0b,
    // 1b. Accumulate 8 features (f0..f2 precomputed, f3..f7 lazy on first hit!)
    ..._ic(0), ..._ls(13),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(13), ..._ic(8), ..._iGeS, 0x0d, 1,
      ..._lg(4), ..._lg(13), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lt(15), ..._ic(0), ..._iLtS,
      0x04, 0x40,
        // id < 0 -> lPad + f * 512
        ..._lg(9), ..._lg(13), ..._ic(9), ..._iShl, ..._iAdd, ..._ls(16),
      0x05,
        ..._lg(13), ..._ic(3), ..._iLtS,
        0x04, 0x40,
          // f < 3 -> cached02 + id * 1536 + f * 512
          ..._lg(1), ..._lg(15), ..._ic(1536), ..._iMul, ..._iAdd, ..._lg(13), ..._ic(9), ..._iShl, ..._iAdd, ..._ls(16),
        0x05,
          // f >= 3 -> slot = id * 5 + (f - 3)
          ..._lg(15), ..._ic(5), ..._iMul, ..._lg(13), ..._ic(3), ..._iSub, ..._iAdd, ..._lt(18),
          ..._ic(9), ..._iShl, ..._lg(11), ..._iAdd, ..._ls(16),
          // if (computed37[slot] == 0) compute lazy GEMV X64[id] @ pre37W[f-3] -> src
          ..._lg(12), ..._lg(18), ..._iAdd, ..._i32Load8U(0), ..._iEqz,
          0x04, 0x40,
            ..._lg(12), ..._lg(18), ..._iAdd, ..._ic(1), ..._i32Store8(0),
            // pX = pX64 + (id << 8), baseW = pPre37W + ((f - 3) << 15)
            ..._lg(0), ..._lg(15), ..._ic(8), ..._iShl, ..._iAdd, ..._ls(18), // reuse local 18 as pX!
            ..._ic(0), ..._ls(24),
            0x02, 0x40, 0x03, 0x40,
              ..._lg(24), ..._ic(128), ..._iGeS, 0x0d, 1,
              ..._vZero, ..._ls(30), ..._vZero, ..._ls(31),
              // pW = pPre37W + ((f - 3) << 15) + (o2 << 8)
              ..._lg(10), ..._lg(13), ..._ic(3), ..._iSub, ..._ic(15), ..._iShl, ..._iAdd, ..._lg(24), ..._ic(8), ..._iShl, ..._iAdd, ..._ls(17),
              ..._ic(0), ..._ls(14),
              0x02, 0x40, 0x03, 0x40,
                ..._lg(14), ..._ic(256), ..._iGeS, 0x0d, 1,
                ...[0, 1, 2, 3].flatMap(j => [
                  ...madd([..._lg(18), ..._lg(14), ..._iAdd, ..._vSplat32(j * 4), ..._lt(29)], [..._lg(17), ..._vLoad(j * 32)], _lg(30)), ..._ls(30),
                  ...madd(_lg(29), [..._lg(17), ..._vLoad(j * 32 + 16)], _lg(31)), ..._ls(31),
                ]),
                ..._lg(17), ..._ic(128), ..._iAdd, ..._ls(17),
                ..._lg(14), ..._ic(16), ..._iAdd, ..._ls(14),
                0x0c, 0,
              0x0b, 0x0b,
              ..._lg(16), ..._lg(24), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(17),
              ..._lg(30), ..._vStore(0), ..._lg(17), ..._lg(31), ..._vStore(16),
              ..._lg(24), ..._ic(8), ..._iAdd, ..._ls(24),
              0x0c, 0,
            0x0b, 0x0b,
          0x0b,
        0x0b,
      0x0b,
      // stateVec += src (512 bytes)
      ..._ic(0), ..._ls(14),
      0x02, 0x40, 0x03, 0x40,
        ..._lg(14), ..._ic(512), ..._iGeS, 0x0d, 1,
        ..._lg(5), ..._lg(14), ..._iAdd, ..._lt(17), ..._lg(17), ..._vLoad(0), ..._lg(16), ..._lg(14), ..._iAdd, ..._vLoad(0), ..._f4Add, ..._vStore(0),
        ..._lg(17), ..._lg(17), ..._vLoad(16), ..._lg(16), ..._lg(14), ..._iAdd, ..._vLoad(16), ..._f4Add, ..._vStore(16),
        ..._lg(14), ..._ic(32), ..._iAdd, ..._ls(14),
        0x0c, 0,
      0x0b, 0x0b,
      ..._lg(13), ..._ic(1), ..._iAdd, ..._ls(13),
      0x0c, 0,
    0x0b, 0x0b,
    // 2. Maxout(2) stateVec[128] -> hidden[64]
    ..._ic(0), ..._ls(13),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(13), ..._ic(256), ..._iGeS, 0x0d, 1,
      ..._lg(5), ..._lg(13), ..._ic(1), ..._iShl, ..._iAdd, ..._lt(16), ..._vLoad(0), ..._ls(27), ..._lg(16), ..._vLoad(16), ..._ls(28),
      ..._lg(6), ..._lg(13), ..._iAdd, ..._lg(27), ..._lg(28), ..._vShuffle(shufEven), ..._lg(27), ..._lg(28), ..._vShuffle(shufOdd), ..._f4Max, ..._vStore(0),
      ..._lg(13), ..._ic(16), ..._iAdd, ..._ls(13),
      0x0c, 0,
    0x0b, 0x0b,
    // 3. Upper GEMV hidden[64] @ uWp + uB -> scores[nMoves8] (skipping 8-col panels with zero valid move types!)
    // Build 5-bit activeMask in local 18 from validMT[0..4] at pScratch+32..36
    ..._lg(4), ..._i32Load8U(32),
    ..._lg(4), ..._i32Load8U(33), ..._ic(1), ..._iShl, ..._iOr,
    ..._lg(4), ..._i32Load8U(34), ..._ic(2), ..._iShl, ..._iOr,
    ..._lg(4), ..._i32Load8U(35), ..._ic(3), ..._iShl, ..._iOr,
    ..._lg(4), ..._i32Load8U(36), ..._ic(4), ..._iShl, ..._iOr, ..._ls(18),
    ..._lg(2), ..._i32Load(20), ..._ls(22),
    ..._lg(2), ..._i32Load(24), ..._ls(23),
    ..._lg(2), ..._i32Load(36), ..._ls(20),
    ..._lg(2), ..._i32Load(40), ..._ls(21),
    ..._ic(0), ..._ls(13),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(13), ..._lg(21), ..._iGeS, 0x0d, 1,
      // Check (panelMask[o >> 3] & activeMask) != 0 before computing 64-K GEMV
      ..._lg(4), ..._lg(13), ..._ic(3), ..._iShrU, ..._iAdd, ..._i32Load8U(40), ..._lg(18), ..._iAnd,
      0x04, 0x40,
        ..._lg(23), ..._lg(13), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(17), ..._vLoad(0), ..._ls(30), ..._lg(17), ..._vLoad(16), ..._ls(31),
        ..._lg(22), ..._lg(13), ..._ic(3), ..._iShrU, ..._ic(11), ..._iShl, ..._iAdd, ..._ls(17),
        ..._ic(0), ..._ls(14),
        0x02, 0x40, 0x03, 0x40,
          ..._lg(14), ..._ic(256), ..._iGeS, 0x0d, 1,
          ...[0, 1, 2, 3].flatMap(j => [
            ...madd([..._lg(6), ..._lg(14), ..._iAdd, ..._vSplat32(j * 4), ..._lt(29)], [..._lg(17), ..._vLoad(j * 32)], _lg(30)), ..._ls(30),
            ...madd(_lg(29), [..._lg(17), ..._vLoad(j * 32 + 16)], _lg(31)), ..._ls(31),
          ]),
          ..._lg(17), ..._ic(128), ..._iAdd, ..._ls(17),
          ..._lg(14), ..._ic(16), ..._iAdd, ..._ls(14),
          0x0c, 0,
        0x0b, 0x0b,
        ..._lg(7), ..._lg(13), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(17), ..._lg(30), ..._vStore(0), ..._lg(17), ..._lg(31), ..._vStore(16),
      0x0b,
      ..._lg(13), ..._ic(8), ..._iAdd, ..._ls(13),
      0x0c, 0,
    0x0b, 0x0b,
    // 4. Valid-move argmax
    ..._lg(2), ..._i32Load(28), ..._ls(11), // pMoveTypes
    ..._lg(2), ..._i32Load(32), ..._ls(12), // pMoveFlags
    ..._ic(-1), ..._ls(19),
    ..._fc(-Infinity), ..._ls(25),
    ..._ic(0), ..._ls(13),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(13), ..._lg(20), ..._iGeS, 0x0d, 1,
      ..._lg(11), ..._lg(13), ..._iAdd, ..._i32Load8U(0), ..._ls(18),
      ..._lg(4), ..._ic(32), ..._iAdd, ..._lg(18), ..._iAdd, ..._i32Load8U(0),
      0x04, 0x40,
        ..._lg(12), ..._lg(13), ..._iAdd, ..._i32Load8U(0), ..._lt(15), ..._ic(2), ..._iAnd, ..._iEqz,
        0x04, 0x40,
          ..._lg(15), ..._ic(1), ..._iAnd, ..._iEqz, ..._lg(3), ..._iOr,
          0x04, 0x40,
            ..._lg(7), ..._lg(13), ..._ic(2), ..._iShl, ..._iAdd, ..._f32Load(0), ..._ls(26),
            ..._lg(19), ..._ic(-1), ..._iEq, ..._lg(26), ..._lg(25), ..._fGt, ..._iOr,
            0x04, 0x40,
              ..._lg(26), ..._ls(25),
              ..._lg(13), ..._ls(19),
            0x0b,
          0x0b,
        0x0b,
      0x0b,
      ..._lg(13), ..._ic(1), ..._iAdd, ..._ls(13),
      0x0c, 0,
    0x0b, 0x0b,
    ..._lg(19), 0x0b
  ];

  // fn6 (exported): arc_eager_run(T, pX64, pCached02, pCfg)
  // Runs ENTIRE ArcEager transition loop + lazy f3..f7 + writeback inside ONE WASM call!
  // Params: 0:T, 1:pX64, 2:pCached02, 3:pCfg
  // i32 (4..32): 4:pScratch, 5:pSent, 6:pHeads, 7:pDepCls, 8:pStack, 9:pRebuf, 10:pUnsh,
  //              11:pLHead, 12:pRHead, 13:pArcNext, 14:pArcChild, 15:pArcLbl,
  //              16:sp, 17:rp, 18:bi, 19:arcN, 20:guard, 21:maxSteps, 22:i,
  //              23:bLen, 24:b0, 25:b1, 26:s0, 27:s1, 28:s2, 29:bestClass, 30:mv, 31:pMoveTypes, 32:tmp
  const type6 = [0x60, 4, W_I32, W_I32, W_I32, W_I32, 0];
  const fn6 = [
    ..._wVec([[29, W_I32]]),
    ..._lg(0), ..._ic(0), ..._iLeS, 0x04, 0x40, 0x0f, 0x0b,
    ..._lg(3), ..._i32Load(44), ..._ls(4),
    ..._lg(3), ..._i32Load(48), ..._ls(5),
    ..._lg(3), ..._i32Load(52), ..._ls(6),
    ..._lg(3), ..._i32Load(56), ..._ls(7),
    ..._lg(3), ..._i32Load(28), ..._ls(31),
    // maxSteps = T * 8 + 64
    ..._lg(0), ..._ic(3), ..._iShl, ..._ic(64), ..._iAdd, ..._ls(21),
    // Slice pDyn layout: stack[(T+8)*4], rebuf[(T+8)*4], unsh[((T+7)&~7)], lHead[T*4], rHead[T*4], arcNext/Child/Lbl[maxSteps*4]
    ..._lg(3), ..._i32Load(60), ..._lt(8),
    ..._lg(0), ..._ic(8), ..._iAdd, ..._ic(2), ..._iShl, ..._iAdd, ..._lt(9),
    ..._lg(0), ..._ic(8), ..._iAdd, ..._ic(2), ..._iShl, ..._iAdd, ..._lt(10),
    ..._lg(0), ..._ic(7), ..._iAdd, ..._ic(-8), ..._iAnd, ..._iAdd, ..._lt(11),
    ..._lg(0), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(12),
    ..._lg(0), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(13),
    ..._lg(21), ..._ic(2), ..._iShl, ..._iAdd, ..._lt(14),
    ..._lg(21), ..._ic(2), ..._iShl, ..._iAdd, ..._ls(15),
    // Zero computed37[0..5*T-1]
    ..._lg(3), ..._i32Load(4), ..._ls(32),
    ..._lg(0), ..._ic(5), ..._iMul, ..._ls(23),
    ..._ic(0), ..._ls(22),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(22), ..._lg(23), ..._iGeS, 0x0d, 1,
      ..._lg(32), ..._lg(22), ..._iAdd, ..._ic(0), ..._i32Store8(0),
      ..._lg(22), ..._ic(1), ..._iAdd, ..._ls(22),
      0x0c, 0,
    0x0b, 0x0b,
    // Init heads/lHead/rHead = -1, unsh = 0
    ..._ic(0), ..._ls(22),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(22), ..._lg(0), ..._iGeS, 0x0d, 1,
      ..._lg(6), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._ic(-1), ..._i32Store(0),
      ..._lg(11), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._ic(-1), ..._i32Store(0),
      ..._lg(12), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._ic(-1), ..._i32Store(0),
      ..._lg(10), ..._lg(22), ..._iAdd, ..._ic(0), ..._i32Store8(0),
      ..._lg(22), ..._ic(1), ..._iAdd, ..._ls(22),
      0x0c, 0,
    0x0b, 0x0b,
    // State counters
    ..._ic(0), ..._ls(16), ..._ic(0), ..._ls(17), ..._ic(0), ..._ls(18), ..._ic(0), ..._ls(19), ..._ic(0), ..._ls(20),
    // Main ArcEager loop
    0x02, 0x40, 0x03, 0x40,
      // break if !(sp > 0 || bi < T || rp > 0) || guard >= maxSteps
      ..._lg(16), ..._ic(0), ..._iGtS,
      ..._lg(18), ..._lg(0), ..._iLtS, ..._iOr,
      ..._lg(17), ..._ic(0), ..._iGtS, ..._iOr,
      ..._iEqz,
      ..._lg(20), ..._lg(21), ..._iGeS, ..._iOr,
      0x0d, 1,
      ..._lg(20), ..._ic(1), ..._iAdd, ..._ls(20),
      // bLen = (T - bi) + rp
      ..._lg(0), ..._lg(18), ..._iSub, ..._lg(17), ..._iAdd, ..._ls(23),
      // b0 = rp > 0 ? rebuf[rp-1] : (bi < T ? bi : -1)
      ..._lg(17), ..._ic(0), ..._iGtS,
      0x04, 0x40, ..._lg(9), ..._lg(17), ..._ic(1), ..._iSub, ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(24),
      0x05,
        ..._lg(18), ..._lg(0), ..._iLtS,
        0x04, 0x40, ..._lg(18), ..._ls(24), 0x05, ..._ic(-1), ..._ls(24), 0x0b,
      0x0b,
      // b1 = rp > 1 ? rebuf[rp-2] : (rp == 1 ? (bi < T ? bi : -1) : (bi + 1 < T ? bi + 1 : -1))
      ..._lg(17), ..._ic(1), ..._iGtS,
      0x04, 0x40, ..._lg(9), ..._lg(17), ..._ic(2), ..._iSub, ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(25),
      0x05,
        ..._lg(17), ..._ic(1), ..._iEq,
        0x04, 0x40,
          ..._lg(18), ..._lg(0), ..._iLtS, 0x04, 0x40, ..._lg(18), ..._ls(25), 0x05, ..._ic(-1), ..._ls(25), 0x0b,
        0x05,
          ..._lg(18), ..._ic(1), ..._iAdd, ..._lt(32), ..._lg(0), ..._iLtS, 0x04, 0x40, ..._lg(32), ..._ls(25), 0x05, ..._ic(-1), ..._ls(25), 0x0b,
        0x0b,
      0x0b,
      // s0, s1, s2
      ..._lg(16), ..._ic(0), ..._iGtS, 0x04, 0x40, ..._lg(8), ..._lg(16), ..._ic(1), ..._iSub, ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(26), 0x05, ..._ic(-1), ..._ls(26), 0x0b,
      ..._lg(16), ..._ic(1), ..._iGtS, 0x04, 0x40, ..._lg(8), ..._lg(16), ..._ic(2), ..._iSub, ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(27), 0x05, ..._ic(-1), ..._ls(27), 0x0b,
      ..._lg(16), ..._ic(2), ..._iGtS, 0x04, 0x40, ..._lg(8), ..._lg(16), ..._ic(3), ..._iSub, ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(28), 0x05, ..._ic(-1), ..._ls(28), 0x0b,
      // validMT[0] = (sp == 0) ? 1 : (bLen < 2 || (b0 >= 0 && (sent[b0] == 1 || unsh[b0] != 0))) ? 0 : 1
      ..._lg(16), ..._iEqz,
      0x04, 0x40, ..._lg(4), ..._ic(1), ..._i32Store8(32),
      0x05,
        ..._lg(23), ..._ic(2), ..._iLtS,
        0x04, 0x40, ..._lg(4), ..._ic(0), ..._i32Store8(32),
        0x05,
          ..._lg(24), ..._ic(0), ..._iGeS,
          0x04, 0x40,
            ..._lg(5), ..._lg(24), ..._iAdd, ..._i32Load8U(0), ..._ic(1), ..._iEq,
            ..._lg(10), ..._lg(24), ..._iAdd, ..._i32Load8U(0), ..._ic(0), ..._iNe, ..._iOr,
            0x04, 0x40, ..._lg(4), ..._ic(0), ..._i32Store8(32),
            0x05, ..._lg(4), ..._ic(1), ..._i32Store8(32), 0x0b,
          0x05, ..._lg(4), ..._ic(1), ..._i32Store8(32), 0x0b,
        0x0b,
      0x0b,
      // validMT[1] = (sp == 0) ? 0 : (bLen == 0) ? 1 : (sp == 1 && b0 >= 0 && sent[b0] == 2) ? 0 : 1
      ..._lg(16), ..._iEqz,
      0x04, 0x40, ..._lg(4), ..._ic(0), ..._i32Store8(33),
      0x05,
        ..._lg(23), ..._iEqz,
        0x04, 0x40, ..._lg(4), ..._ic(1), ..._i32Store8(33),
        0x05,
          ..._lg(16), ..._ic(1), ..._iEq, ..._lg(24), ..._ic(0), ..._iGeS, ..._iAnd,
          0x04, 0x40,
            ..._lg(5), ..._lg(24), ..._iAdd, ..._i32Load8U(0), ..._ic(2), ..._iEq,
            0x04, 0x40, ..._lg(4), ..._ic(0), ..._i32Store8(33),
            0x05, ..._lg(4), ..._ic(1), ..._i32Store8(33), 0x0b,
          0x05, ..._lg(4), ..._ic(1), ..._i32Store8(33), 0x0b,
        0x0b,
      0x0b,
      // validMT[2] = validMT[3] = (sp == 0 || bLen == 0 || (b0 >= 0 && sent[b0] == 1)) ? 0 : 1
      ..._lg(16), ..._iEqz, ..._lg(23), ..._iEqz, ..._iOr,
      0x04, 0x40, ..._ic(0), ..._ls(32),
      0x05,
        ..._lg(24), ..._ic(0), ..._iGeS,
        0x04, 0x40,
          ..._lg(5), ..._lg(24), ..._iAdd, ..._i32Load8U(0), ..._ic(1), ..._iEq,
          0x04, 0x40, ..._ic(0), ..._ls(32), 0x05, ..._ic(1), ..._ls(32), 0x0b,
        0x05, ..._ic(1), ..._ls(32), 0x0b,
      0x0b,
      ..._lg(4), ..._lg(32), ..._i32Store8(34),
      ..._lg(4), ..._lg(32), ..._i32Store8(35),
      // validMT[4] = (bLen < 2 || b1 != b0 + 1 || (b1 >= 0 && sent[b1] != 0)) ? 0 : 1
      ..._lg(23), ..._ic(2), ..._iLtS, ..._lg(25), ..._lg(24), ..._ic(1), ..._iAdd, ..._iNe, ..._iOr,
      0x04, 0x40, ..._lg(4), ..._ic(0), ..._i32Store8(36),
      0x05,
        ..._lg(25), ..._ic(0), ..._iGeS,
        0x04, 0x40,
          ..._lg(5), ..._lg(25), ..._iAdd, ..._i32Load8U(0), ..._ic(0), ..._iNe,
          0x04, 0x40, ..._lg(4), ..._ic(0), ..._i32Store8(36),
          0x05, ..._lg(4), ..._ic(1), ..._i32Store8(36), 0x0b,
        0x05, ..._lg(4), ..._ic(1), ..._i32Store8(36), 0x0b,
      0x0b,
      // Write ctxIds[0..7] at pScratch+0..28
      ..._lg(4), ..._lg(24), ..._i32Store(0),
      ..._lg(4), ..._lg(25), ..._i32Store(4),
      ..._lg(4), ..._lg(26), ..._i32Store(8),
      ..._lg(4), ..._lg(27), ..._i32Store(12),
      ..._lg(4), ..._lg(28), ..._i32Store(16),
      ..._lg(4), ..._lg(11), ..._lg(24), ..._lg(0), ..._lg(13), ..._lg(14), ..._call(3), ..._i32Store(20),
      ..._lg(4), ..._lg(11), ..._lg(26), ..._lg(0), ..._lg(13), ..._lg(14), ..._call(3), ..._i32Store(24),
      ..._lg(4), ..._lg(12), ..._lg(26), ..._lg(0), ..._lg(13), ..._lg(14), ..._call(3), ..._i32Store(28),
      // Call fn5 parser_step_lazy(pX64, pCached02, pCfg, s0 == b0 - 1)
      ..._lg(1), ..._lg(2), ..._lg(3), ..._lg(26), ..._lg(24), ..._ic(1), ..._iSub, ..._iEq,
      ..._call(5), ..._lt(29), ..._ic(0), ..._iLtS, 0x0d, 1,
      // Apply transition mv = moveTypes[bestClass]
      ..._lg(31), ..._lg(29), ..._iAdd, ..._i32Load8U(0), ..._lt(30), ..._iEqz,
      0x04, 0x40,
        // mv == 0: SHIFT
        ..._lg(8), ..._lg(16), ..._ic(2), ..._iShl, ..._iAdd,
        ..._lg(17), ..._ic(0), ..._iGtS,
        0x04, W_I32, ..._lg(17), ..._ic(1), ..._iSub, ..._lt(17), ..._ic(2), ..._iShl, ..._lg(9), ..._iAdd, ..._i32Load(0),
        0x05, ..._lg(18), ..._lg(18), ..._ic(1), ..._iAdd, ..._ls(18),
        0x0b,
        ..._i32Store(0),
        ..._lg(16), ..._ic(1), ..._iAdd, ..._ls(16),
      0x05,
        ..._lg(30), ..._ic(1), ..._iEq,
        0x04, 0x40,
          // mv == 1: REDUCE / UNSHIFT
          ..._lg(6), ..._lg(26), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ic(0), ..._iGeS,
          ..._lg(16), ..._ic(1), ..._iEq, ..._iOr,
          0x04, 0x40,
            ..._lg(16), ..._ic(1), ..._iSub, ..._ls(16),
          0x05,
            ..._lg(16), ..._ic(1), ..._iSub, ..._lt(16), ..._ic(2), ..._iShl, ..._lg(8), ..._iAdd, ..._i32Load(0), ..._ls(32),
            ..._lg(10), ..._lg(32), ..._iAdd, ..._ic(1), ..._i32Store8(0),
            ..._lg(9), ..._lg(17), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(32), ..._i32Store(0),
            ..._lg(17), ..._ic(1), ..._iAdd, ..._ls(17),
          0x0b,
        0x05,
          ..._lg(30), ..._ic(2), ..._iEq,
          0x04, 0x40,
            // mv == 2: LEFT (b0 -> s0)
            ..._lg(24), ..._lg(26), ..._lg(29), ..._lg(6), ..._lg(11), ..._lg(12), ..._lg(13), ..._lg(14), ..._lg(15), ..._lg(19),
            ..._call(4), ..._ls(19),
            ..._lg(24), ..._ic(0), ..._iGeS,
            0x04, 0x40, ..._lg(10), ..._lg(24), ..._iAdd, ..._ic(0), ..._i32Store8(0), 0x0b,
            ..._lg(16), ..._ic(1), ..._iSub, ..._ls(16),
          0x05,
            ..._lg(30), ..._ic(3), ..._iEq,
            0x04, 0x40,
              // mv == 3: RIGHT (s0 -> b0) + SHIFT
              ..._lg(26), ..._lg(24), ..._lg(29), ..._lg(6), ..._lg(11), ..._lg(12), ..._lg(13), ..._lg(14), ..._lg(15), ..._lg(19),
              ..._call(4), ..._ls(19),
              ..._lg(8), ..._lg(16), ..._ic(2), ..._iShl, ..._iAdd,
              ..._lg(17), ..._ic(0), ..._iGtS,
              0x04, W_I32, ..._lg(17), ..._ic(1), ..._iSub, ..._lt(17), ..._ic(2), ..._iShl, ..._lg(9), ..._iAdd, ..._i32Load(0),
              0x05, ..._lg(18), ..._lg(18), ..._ic(1), ..._iAdd, ..._ls(18),
              0x0b,
              ..._i32Store(0),
              ..._lg(16), ..._ic(1), ..._iAdd, ..._ls(16),
            0x05,
              // mv == 4: BREAK -> sent[b1] = 1
              ..._lg(5), ..._lg(25), ..._iAdd, ..._ic(1), ..._i32Store8(0),
            0x0b,
          0x0b,
        0x0b,
      0x0b,
      0x0c, 0,
    0x0b, 0x0b,
    // Finalize heads[0..T-1] = i, depCls[0..T-1] = -1
    ..._ic(0), ..._ls(22),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(22), ..._lg(0), ..._iGeS, 0x0d, 1,
      ..._lg(6), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(22), ..._i32Store(0),
      ..._lg(7), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._ic(-1), ..._i32Store(0),
      ..._lg(22), ..._ic(1), ..._iAdd, ..._ls(22),
      0x0c, 0,
    0x0b, 0x0b,
    // Write live arcs from lHead & rHead -> heads[c] = h, depCls[c] = arcLbl[idx]
    ..._ic(0), ..._ls(22),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(22), ..._lg(0), ..._iGeS, 0x0d, 1,
      // Walk lHead[h]
      ..._lg(11), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(23),
      0x02, 0x40, 0x03, 0x40,
        ..._lg(23), ..._ic(-1), ..._iEq, 0x0d, 1,
        ..._lg(14), ..._lg(23), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lt(32), ..._ic(-1), ..._iNe,
        0x04, 0x40,
          ..._lg(6), ..._lg(32), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(22), ..._i32Store(0),
          ..._lg(7), ..._lg(32), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(15), ..._lg(23), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._i32Store(0),
        0x0b,
        ..._lg(13), ..._lg(23), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(23),
        0x0c, 0,
      0x0b, 0x0b,
      // Walk rHead[h]
      ..._lg(12), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(23),
      0x02, 0x40, 0x03, 0x40,
        ..._lg(23), ..._ic(-1), ..._iEq, 0x0d, 1,
        ..._lg(14), ..._lg(23), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lt(32), ..._ic(-1), ..._iNe,
        0x04, 0x40,
          ..._lg(6), ..._lg(32), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(22), ..._i32Store(0),
          ..._lg(7), ..._lg(32), ..._ic(2), ..._iShl, ..._iAdd, ..._lg(15), ..._lg(23), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._i32Store(0),
        0x0b,
        ..._lg(13), ..._lg(23), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._ls(23),
        0x0c, 0,
      0x0b, 0x0b,
      ..._lg(22), ..._ic(1), ..._iAdd, ..._ls(22),
      0x0c, 0,
    0x0b, 0x0b,
    // Enforce depCls[i] = -1 if heads[i] == i
    ..._ic(0), ..._ls(22),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(22), ..._lg(0), ..._iGeS, 0x0d, 1,
      ..._lg(6), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._i32Load(0), ..._lg(22), ..._iEq,
      0x04, 0x40, ..._lg(7), ..._lg(22), ..._ic(2), ..._iShl, ..._iAdd, ..._ic(-1), ..._i32Store(0), 0x0b,
      ..._lg(22), ..._ic(1), ..._iAdd, ..._ls(22),
      0x0c, 0,
    0x0b, 0x0b, 0x0b
  ];

  // fn7 (exported): murmur64a_mem(ptr, len, outPtr) — native WASM i64 MurmurHash64A (seed=1)
  // Params: 0:ptr, 1:len, 2:outPtr
  // i32 (3..6): 3:nblocks, 4:i, 5:tail, 6:rem
  // i64 (7..9): 7:h, 8:k, 9:m
  const type7 = [0x60, 3, W_I32, W_I32, W_I32, 0];
  const fn7 = [
    ..._wVec([[4, W_I32], [3, W_I64]]),
    ..._lc(M64A), ..._ls(9),
    ..._lc(1n), ..._lg(1), ..._lExtU, ..._lg(9), ..._lMul, ..._lXor, ..._ls(7),
    ..._lg(1), ..._ic(3), ..._iShrU, ..._ls(3),
    ..._ic(0), ..._ls(4),
    0x02, 0x40, 0x03, 0x40,
      ..._lg(4), ..._lg(3), ..._iGeS, 0x0d, 1,
      ..._lg(0), ..._lg(4), ..._ic(3), ..._iShl, ..._iAdd, ..._i64Load(0, 0),
      ..._lg(9), ..._lMul, ..._lt(8), ..._lg(8), ..._lc(47n), ..._lShrU, ..._lXor, ..._lg(9), ..._lMul,
      ..._lg(7), ..._lXor, ..._lg(9), ..._lMul, ..._ls(7),
      ..._lg(4), ..._ic(1), ..._iAdd, ..._ls(4),
      0x0c, 0,
    0x0b, 0x0b,
    ..._lg(1), ..._ic(7), ..._iAnd, ..._lt(6), ..._ic(0), ..._iGtS,
    0x04, 0x40,
      ..._lg(0), ..._lg(3), ..._ic(3), ..._iShl, ..._iAdd, ..._ls(5),
      ..._lg(6), ..._ic(1), ..._iSub, ..._ls(4),
      0x02, 0x40, 0x03, 0x40,
        ..._lg(4), ..._ic(0), ..._iLtS, 0x0d, 1,
        ..._lg(7),
        ..._lg(5), ..._lg(4), ..._iAdd, ..._i32Load8U(0), ..._lExtU,
        ..._lg(4), ..._ic(3), ..._iShl, ..._lExtU, ..._lShl,
        ..._lXor, ..._ls(7),
        ..._lg(4), ..._ic(1), ..._iSub, ..._ls(4),
        0x0c, 0,
      0x0b, 0x0b,
      ..._lg(7), ..._lg(9), ..._lMul, ..._ls(7),
    0x0b,
    ..._lg(7), ..._lg(7), ..._lc(47n), ..._lShrU, ..._lXor, ..._lg(9), ..._lMul, ..._lt(7),
    ..._lg(7), ..._lc(47n), ..._lShrU, ..._lXor, ..._ls(7),
    ..._lg(2), ..._lg(7), ..._i64Store(2, 0),
    0x0b
  ];

  // fn8 (exported): murmur3_u64_mem(idPtr, seed, outPtr) — native WASM i64 MurmurHash3_x86_128_uint64
  // Params: 0:idPtr, 1:seed, 2:outPtr; i64 (3..5): 3:h1, 4:h2, 5:s
  const fn8 = [
    ..._wVec([[3, W_I64]]),
    ..._lg(1), ..._lExtU, ..._ls(5),
    ..._lg(0), ..._i64Load(2, 0), ..._lc(C1_M3), ..._lMul,
    ..._lc(31n), ..._lRotl,
    ..._lc(C2_M3), ..._lMul,
    ..._lg(5), ..._lXor, ..._lc(8n), ..._lXor, ..._ls(3),
    ..._lg(5), ..._lc(8n), ..._lXor, ..._ls(4),
    ..._lg(3), ..._lg(4), ..._lAdd, ..._ls(3),
    ..._lg(4), ..._lg(3), ..._lAdd, ..._ls(4),
    ..._lg(3), ..._lg(3), ..._lc(33n), ..._lShrU, ..._lXor, ..._lc(F1_M3), ..._lMul, ..._lt(3),
    ..._lg(3), ..._lc(33n), ..._lShrU, ..._lXor, ..._lc(F2_M3), ..._lMul, ..._lt(3),
    ..._lg(3), ..._lc(33n), ..._lShrU, ..._lXor, ..._ls(3),
    ..._lg(4), ..._lg(4), ..._lc(33n), ..._lShrU, ..._lXor, ..._lc(F1_M3), ..._lMul, ..._lt(4),
    ..._lg(4), ..._lc(33n), ..._lShrU, ..._lXor, ..._lc(F2_M3), ..._lMul, ..._lt(4),
    ..._lg(4), ..._lc(33n), ..._lShrU, ..._lXor, ..._ls(4),
    ..._lg(3), ..._lg(4), ..._lAdd, ..._ls(3),
    ..._lg(4), ..._lg(3), ..._lAdd, ..._ls(4),
    ..._lg(2), ..._lg(3), ..._i64Store(2, 0),
    ..._lg(2), ..._lg(4), ..._i64Store(2, 8),
    0x0b
  ];

  const bytes = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ..._wSec(1, _wVec([type0, type1, type2, type3, type4, type5, type6, type7])),
    ..._wSec(2, _wVec([[..._wStr('env'), ..._wStr('memory'), 0x02, 0x00, ...lebU(128)]])),
    ..._wSec(3, _wVec([[0], [1], [2], [3], [4], [5], [6], [7], [7]])),
    ..._wSec(7, _wVec([
      [..._wStr('gemm_packed_4x8'), 0x00, 0],
      [..._wStr('gemm_maxout3_4x8_indexed'), 0x00, 1],
      [..._wStr('layernorm_residual_96_indexed'), 0x00, 2],
      [..._wStr('arc_eager_run'), 0x00, 6],
      [..._wStr('murmur64a_mem'), 0x00, 7],
      [..._wStr('murmur3_u64_mem'), 0x00, 8],
    ])),
    ..._wSec(10, _wVec([
      [...lebU(fn0.length), ...fn0],
      [...lebU(fn1.length), ...fn1],
      [...lebU(fn2.length), ...fn2],
      [...lebU(fn3.length), ...fn3],
      [...lebU(fn4.length), ...fn4],
      [...lebU(fn5.length), ...fn5],
      [...lebU(fn6.length), ...fn6],
      [...lebU(fn7.length), ...fn7],
      [...lebU(fn8.length), ...fn8],
    ]))
  ]);
  _wasmKernelCache[key] = bytes;
  return bytes;
}

/* -------------------------------------------------------------------------- */
/* Weight Packing, .erac Pre-packed Binary Cache & Runtime Instantiation      */
/* -------------------------------------------------------------------------- */

function packW8(W, N, K) {
  const N8 = (N + 7) & ~7;
  const out = new Float32Array(N8 * K);
  for (let nb = 0; nb < N8; nb += 8) {
    const pB = (nb >> 3) * K * 8;
    for (let k = 0; k < K; k++) {
      const dst = pB + k * 8;
      for (let j = 0; j < 8; j++) {
        const n = nb + j;
        out[dst + j] = n < N ? W[n * K + k] : 0;
      }
    }
  }
  return out;
}

function packMaxout3W8(W, b, nO, K) {
  const outW = new Float32Array(nO * 3 * K);
  const outB = new Float32Array(nO * 3);
  for (let ob = 0; ob < nO; ob += 8) {
    for (let p = 0; p < 3; p++) {
      const pi = (ob >> 3) * 3 + p;
      const bDst = pi * 8;
      for (let j = 0; j < 8; j++) outB[bDst + j] = b[(ob + j) * 3 + p];
      const wDstBase = pi * K * 8;
      for (let k = 0; k < K; k++) {
        const wDst = wDstBase + k * 8;
        for (let j = 0; j < 8; j++) outW[wDst + j] = W[((ob + j) * 3 + p) * K + k];
      }
    }
  }
  return { outW, outB };
}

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

function compileIndexedAttributeRuler(rawRules) {
  const compiled = compileAttributeRuler(rawRules).map(r => ({
    ...r,
    parsedMorph: r.attrs.MORPH !== undefined ? parseMorphString(r.attrs.MORPH) : null
  }));
  // Split into ordered stages separated by any multi-token rule to preserve 100% exact rule order
  const stages = [];
  let curSingles = [];
  const flushSingles = () => {
    if (!curSingles.length) return;
    const byTag = new Map(), byPos = new Map(), fallback = [];
    let tagCount = 0, posCount = 0;
    for (const { rIdx, rule } of curSingles) {
      if (rule.patterns.every(p => p[0].some(c => c.k === 'TAG' && c.op === 'EQ'))) tagCount++;
      else if (rule.patterns.every(p => p[0].some(c => c.k === 'POS' && c.op === 'EQ'))) posCount++;
    }
    const indexKey = tagCount >= posCount && tagCount > 0 ? 'TAG' : (posCount > 0 ? 'POS' : null);
    const bucketMap = indexKey === 'TAG' ? byTag : byPos;
    let mutatesKey = false;
    for (const { rIdx, rule } of curSingles) {
      if (indexKey && rule.attrs[indexKey] !== undefined) mutatesKey = true;
      if (indexKey && rule.patterns.every(p => p[0].some(c => c.k === indexKey && c.op === 'EQ'))) {
        for (let p = 0; p < rule.patterns.length; p++) {
          const pat = rule.patterns[p];
          const eqCheck = pat[0].find(c => c.k === indexKey && c.op === 'EQ');
          const keyVal = eqCheck.val;
          let list = bucketMap.get(keyVal);
          if (!list) { list = []; bucketMap.set(keyVal, list); }
          list.push({
            rIdx,
            checks: pat[0].filter(c => !(c.k === indexKey && c.op === 'EQ')),
            attrs: rule.attrs,
            parsedMorph: rule.parsedMorph
          });
        }
      } else {
        for (let p = 0; p < rule.patterns.length; p++) {
          fallback.push({
            rIdx,
            checks: rule.patterns[p][0],
            attrs: rule.attrs,
            parsedMorph: rule.parsedMorph
          });
        }
      }
    }
    stages.push({ kind: 'single', indexKey, bucketMap, fallback, mutatesKey });
    curSingles = [];
  };
  for (let rIdx = 0; rIdx < compiled.length; rIdx++) {
    const rule = compiled[rIdx];
    if (rule.patterns.some(p => p.length > 1)) {
      flushSingles();
      stages.push({ kind: 'multi', rule });
    } else {
      curSingles.push({ rIdx, rule });
    }
  }
  flushSingles();
  return stages;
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

function packFromRawHeaderAndBlobs(header, decode, options = {}) {
  const t2v = header.tok2vec;
  const tg = header.tagger;
  const p = header.parser;
  const chunks = [];
  const layout = {};
  let off = 0;
  const add = (key, arr) => {
    off = (off + 15) & ~15;
    layout[key] = off;
    chunks.push({ off, arr });
    off += arr.length;
  };

  // Decode embeddings 0..3 into packed buffer; pre-bake 4 (SPACY) & 5 (IS_SPACE) into init_base_0..3!
  const embedsDecoded = t2v.embeds.map(e => ({
    column: e.column, nV: e.nV, nO: e.nO, seed: e.seed >>> 0, E: decode(e.E)
  }));
  for (let i = 0; i < 4; i++) add(`emb_${i}`, embedsDecoded[i].E);

  const Winit = decode(t2v.init.maxout.W);
  const bInit = decode(t2v.init.maxout.b);
  for (let c = 0; c < 4; c++) {
    const Wc = new Float32Array(288 * 96);
    for (let q = 0; q < 288; q++) {
      Wc.set(Winit.subarray(q * 576 + c * 96, q * 576 + (c + 1) * 96), q * 96);
    }
    add(`init_Wcol_${c}`, packW8(Wc, 288, 96));
  }
  const hashes = new Uint32Array(4);
  const getE = (emb, bit) => {
    murmurHash3_x86_128_uint64(bit ? 1n : 0n, emb.seed, hashes, 0);
    const out = new Float32Array(96);
    const r0 = (hashes[0] % emb.nV) * 96, r1 = (hashes[1] % emb.nV) * 96;
    const r2 = (hashes[2] % emb.nV) * 96, r3 = (hashes[3] % emb.nV) * 96;
    for (let j = 0; j < 96; j++) out[j] = emb.E[r0 + j] + emb.E[r1 + j] + emb.E[r2 + j] + emb.E[r3 + j];
    return out;
  };
  const e4 = [getE(embedsDecoded[4], 0), getE(embedsDecoded[4], 1)];
  const e5 = [getE(embedsDecoded[5], 0), getE(embedsDecoded[5], 1)];
  for (let s = 0; s < 2; s++) {
    for (let sp = 0; sp < 2; sp++) {
      const base = new Float32Array(288);
      for (let q = 0; q < 288; q++) {
        let acc = bInit[q];
        const w4 = q * 576 + 4 * 96, w5 = q * 576 + 5 * 96;
        for (let k = 0; k < 96; k++) acc += e4[s][k] * Winit[w4 + k] + e5[sp][k] * Winit[w5 + k];
        base[q] = acc;
      }
      add(`init_base_${s * 2 + sp}`, base);
    }
  }
  add('init_ln_G', decode(t2v.init.ln.G));
  add('init_ln_b', decode(t2v.init.ln.b));

  for (let l = 0; l < t2v.layers.length; l++) {
    const layer = t2v.layers[l];
    const pk = packMaxout3W8(decode(layer.maxout.W), decode(layer.maxout.b), layer.maxout.nO, layer.maxout.nI);
    add(`L${l}_W`, pk.outW);
    add(`L${l}_b`, pk.outB);
    add(`L${l}_ln_G`, decode(layer.ln.G));
    add(`L${l}_ln_b`, decode(layer.ln.b));
  }

  const tagNO = tg.labels.length, tagNI = tg.W.shape[1], tagN8 = (tagNO + 7) & ~7;
  const tagB = new Float32Array(tagN8);
  tagB.set(decode(tg.b));
  add('tagger_W', packW8(decode(tg.W), tagNO, tagNI));
  add('tagger_b', tagB);

  const t2lNO = p.tok2vecToLower.W.shape[0], t2lNI = p.tok2vecToLower.W.shape[1];
  add('parser_t2l_W', packW8(decode(p.tok2vecToLower.W), t2lNO, t2lNI));
  add('parser_t2l_b', decode(p.tok2vecToLower.b));

  // Split precompAffine.W into f0..f2 (384x64 eager) and f3..f7 (5 x 128x64 lazy contiguous!)
  const preW = decode(p.precompAffine.W);
  add('parser_pre02_W', packW8(preW.subarray(0, 384 * 64), 384, 64));
  const pre37 = new Float32Array(5 * 128 * 64);
  for (let f = 3; f < 8; f++) {
    pre37.set(packW8(preW.subarray(f * 128 * 64, (f + 1) * 128 * 64), 128, 64), (f - 3) * 128 * 64);
  }
  add('parser_pre37_W', pre37);
  add('parser_lB', decode(p.precompAffine.b));
  add('parser_lPad', decode(p.precompAffine.pad));

  const mN = p.moves.length, mN8 = (mN + 7) & ~7;
  const uB = new Float32Array(mN8);
  uB.set(decode(p.upper.b));
  add('parser_uWp', packW8(decode(p.upper.W), mN, 64));
  add('parser_uB', uB);

  const useShared = options.shared !== false && typeof SharedArrayBuffer === 'function';
  const buf = useShared ? new SharedArrayBuffer(off * 4) : new ArrayBuffer(off * 4);
  const view = new Float32Array(buf);
  for (let i = 0; i < chunks.length; i++) view.set(chunks[i].arr, chunks[i].off);

  const meta = {
    format: 'era-spacy-lite-packed-v1',
    meta: header.meta,
    symbols: header.symbols || Object.create(null),
    tokenizer: header.tokenizer,
    tok2vec: {
      columns: t2v.columns,
      pad: t2v.pad || 0,
      layerCount: t2v.layers.length,
      embeds: embedsDecoded.slice(0, 4).map(e => ({ column: e.column, nV: e.nV, nO: e.nO, seed: e.seed, length: e.E.length }))
    },
    tagger: { kind: tg.kind, labels: tg.labels, nO: tagNO, nI: tagNI },
    parser: { moves: p.moves, unseenClasses: p.unseenClasses || [], nF: p.nrFeature, nO: p.hiddenWidth, nP: p.maxoutPieces },
    attributeRuler: header.attributeRuler || []
  };

  return { meta, layout, buf, packedFloats: off, isShared: useShared };
}

function serializePackedModel(packed, sourceSha256 = '') {
  const headerObj = {
    version: ERAC_VERSION,
    sourceSha256: String(sourceSha256 || ''),
    meta: packed.meta,
    layout: packed.layout,
    packedFloats: packed.packedFloats
  };
  const headerBytes = encodeUtf8(JSON.stringify(headerObj));
  const rawOffset = 12 + headerBytes.length;
  const padLen = (-rawOffset) & 15;
  const dataOffset = rawOffset + padLen;
  const weightBytes = packed.packedFloats * 4;
  const out = new Uint8Array(dataOffset + weightBytes);
  out[0] = ERAC_MAGIC[0]; out[1] = ERAC_MAGIC[1]; out[2] = ERAC_MAGIC[2]; out[3] = ERAC_MAGIC[3];
  const dv = new DataView(out.buffer);
  dv.setUint32(4, ERAC_VERSION, true);
  dv.setUint32(8, headerBytes.length, true);
  out.set(headerBytes, 12);
  out.set(new Uint8Array(packed.buf, 0, weightBytes), dataOffset);
  return out;
}

function deserializePackedModel(rawBytes, expectedSha256 = '', options = {}) {
  const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
  if (bytes.length < 16 || bytes[0] !== ERAC_MAGIC[0] || bytes[1] !== ERAC_MAGIC[1] || bytes[2] !== ERAC_MAGIC[2] || bytes[3] !== ERAC_MAGIC[3]) {
    throw new Error('Invalid .erac magic');
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ver = dv.getUint32(4, true);
  if (ver !== ERAC_VERSION) throw new Error(`Unsupported .erac version: ${ver}`);
  const headerLen = dv.getUint32(8, true);
  if (12 + headerLen > bytes.length) throw new Error('Truncated .erac header');
  const parsed = JSON.parse(decodeUtf8(bytes.subarray(12, 12 + headerLen)));
  if (parsed?.meta?.format !== 'era-spacy-lite-packed-v1') throw new Error('Invalid .erac metadata');
  if (expectedSha256 && parsed.sourceSha256 !== expectedSha256) throw new Error('.erac source SHA-256 mismatch');
  const rawOffset = 12 + headerLen;
  const dataOffset = rawOffset + ((-rawOffset) & 15);
  const weightBytes = parsed.packedFloats * 4;
  if (!Number.isInteger(parsed.packedFloats) || parsed.packedFloats <= 0 || dataOffset + weightBytes !== bytes.length) {
    throw new Error('Truncated or invalid .erac weight payload');
  }
  const useShared = options.shared !== false && typeof SharedArrayBuffer === 'function';
  const buf = useShared ? new SharedArrayBuffer(weightBytes) : new ArrayBuffer(weightBytes);
  new Uint8Array(buf).set(bytes.subarray(dataOffset, dataOffset + weightBytes));
  return { meta: parsed.meta, layout: parsed.layout, buf, packedFloats: parsed.packedFloats, isShared: useShared };
}

function createRuntimeFromPacked(packed, options = {}) {
  const { meta, layout, buf } = packed;
  const lang = meta.meta.language;
  const reqBackend = options.backend || 'auto';
  const backend = reqBackend === 'auto' ? detectBackend() : reqBackend;

  // Tokenizer + LexInfo cache
  const tkH = meta.tokenizer;
  const rulesMap = new Map(Object.entries(tkH.rules || {}));
  const multiSpecials = [];
  for (const [k, specs] of rulesMap) {
    if (/\s/.test(k) && !RE_SPACE.test(k)) multiSpecials.push({ key: k, specs });
  }
  multiSpecials.sort((a, b) => b.key.length - a.key.length);
  const tokenizer = {
    prefixRe: compileRegex(tkH.prefix),
    suffixRe: compileRegex(tkH.suffix),
    infixRe: compileRegex(tkH.infix, 'g'),
    urlRe: compileRegex(tkH.url),
    tokenRe: compileRegex(tkH.token),
    rules: rulesMap,
    multiSpecials,
    normMap: tkH.normMap || Object.create(null),
    cache: new Map(),
    lexCache: new Map()
  };

  const moves = meta.parser.moves.map(parseMove);
  const nMoves = moves.length;
  const nMoves8 = (nMoves + 7) & ~7;
  const unseenSet = new Set(meta.parser.unseenClasses || []);
  const taggerLabels = meta.tagger.labels;
  const taggerKind = meta.tagger.kind;
  const tagN8 = (taggerLabels.length + 7) & ~7;
  const taggerParsedMorphs = taggerKind === 'tagger' ? null : taggerLabels.map(lbl => {
    const m = parseMorphString(lbl);
    const pos = m.POS && m.POS[0] ? m.POS[0] : '';
    delete m.POS;
    return { pos, morph: m };
  });

  const packedF32 = new Float32Array(buf);
  const arStages = compileIndexedAttributeRuler(meta.attributeRuler);

  // Build WASM SIMD128 runtime or Pure-JS packed runtime
  let wasmRT = null;
  if (backend === 'fma' || backend === 'simd') {
    const useFma = backend === 'fma';
    const wasmBytes = options.wasmBytes || buildWasmKernels(useFma);
    const modKey = useFma ? 'fma' : 'simd';
    const wasmMod = options.wasmModule || _wasmModuleCache[modKey] || (_wasmModuleCache[modKey] = new WebAssembly.Module(wasmBytes));

    const align64 = n => (n + 63) & ~63;
    const pStatic = 0;
    const staticEnd = align64(packedF32.length * 4);

    function computeScratchLayout(capT, capSeqRows, capParaT) {
      let off = staticEnd;
      const allocBytes = n => { const p = off; off += align64(n); return p; };
      // Tiny permanent metadata (~6 KB)
      const pMoveTypes = allocBytes(nMoves8);
      const pMoveFlags = allocBytes(nMoves8);
      const pAeCfg = allocBytes(64);
      const pAeScratch = allocBytes(832 + nMoves8 * 4 + 64);
      const pHashBuf = allocBytes(4096);
      const arena0 = off;

      // Phase A (fillTokenInitBatch): pInitIn + pInitOut (reuses arena0!)
      let aA = arena0;
      const pInitIn = aA; aA += align64(capT * 96 * 4);
      const pInitOut = aA; aA += align64(capT * 288 * 4);

      // Phase B/C/D keep pTokVecs at arena0, then overlap stage-local buffers at arena1!
      const pTokVecs = arena0;
      const arena1 = arena0 + align64(capT * 96 * 4);

      // Phase B (tok2vec 4 layers): pSeq + pOut + pRowIdx
      let aB = arena1;
      const pSeq = aB; aB += align64(capSeqRows * 96 * 4);
      const pOut = aB; aB += align64(capSeqRows * 96 * 4);
      const pRowIdx = aB; aB += align64(capSeqRows * 4);

      // Phase C (tagger): pTagOut
      const pTagOut = arena1;
      const aC = arena1 + align64(capT * tagN8 * 4);

      // Phase D (parser): pX64 + pCached02 + per-paragraph pCached37/pComputed37/pAeDyn
      let aD = arena1;
      const pX64 = aD; aD += align64(capT * 64 * 4);
      const pCached02 = aD; aD += align64(capT * 384 * 4);
      const pCached37 = aD; aD += align64(capParaT * 5 * 128 * 4);
      const pComputed37 = aD; aD += align64(capParaT * 5 + 16);
      const pSentStarts = aD; aD += align64(capParaT + 16);
      const pHeads = aD; aD += align64(capParaT * 4);
      const pDepCls = aD; aD += align64(capParaT * 4);
      const maxSteps = capParaT * 8 + 64;
      const dynBytes = (capParaT + 8) * 8 + ((capParaT + 7) & ~7) + capParaT * 8 + maxSteps * 12 + 64;
      const pAeDyn = aD; aD += align64(dynBytes);

      const totalBytes = Math.max(aA, aB, aC, aD);
      return {
        capT, capSeqRows, capParaT, totalBytes,
        pSeq, pOut, pRowIdx, pTokVecs, pInitIn, pInitOut, pTagOut, pX64, pCached02, pCached37, pComputed37,
        pMoveTypes, pMoveFlags, pAeCfg, pAeScratch, pSentStarts, pHeads, pDepCls, pAeDyn, pHashBuf
      };
    }

    let sl = computeScratchLayout(1024, 1280, 256);
    const initPages = Math.max(128, Math.ceil(sl.totalBytes / 65536) + 2);
    const mem = new WebAssembly.Memory({ initial: initPages });
    const inst = new WebAssembly.Instance(wasmMod, { env: { memory: mem } });

    const rt = {
      mem, inst, exports: inst.exports, sl,
      wf32: null, wi32: null, wu32: null, wu8: null,
      ptr: k => pStatic + layout[k] * 4,
      refreshViews() {
        const b = this.mem.buffer;
        this.wf32 = new Float32Array(b);
        this.wi32 = new Int32Array(b);
        this.wu32 = new Uint32Array(b);
        this.wu8 = new Uint8Array(b);
      },
      writeStaticMeta() {
        const s = this.sl;
        for (let c = 0; c < nMoves; c++) {
          this.wu8[s.pMoveTypes + c] = moves[c].move;
          this.wu8[s.pMoveFlags + c] = ((moves[c].label === 'subtok' && (moves[c].move === 2 || moves[c].move === 3)) ? 1 : 0) | (unseenSet.has(c) ? 2 : 0);
        }
        // Precompute 5-bit move-type presence mask per 8-col upper panel at pAeScratch+40 (supports up to 24 panels = 192 moves)
        const nPanels = nMoves8 >> 3;
        for (let p = 0; p < nPanels && p < 24; p++) {
          let mask = 0;
          for (let j = 0; j < 8; j++) {
            const c = p * 8 + j;
            if (c < nMoves && !unseenSet.has(c)) mask |= (1 << moves[c].move);
          }
          this.wu8[s.pAeScratch + 40 + p] = mask;
        }
        const cfgI = s.pAeCfg >> 2;
        this.wi32[cfgI + 0] = s.pCached37;
        this.wi32[cfgI + 1] = s.pComputed37;
        this.wi32[cfgI + 2] = this.ptr('parser_pre37_W');
        this.wi32[cfgI + 3] = this.ptr('parser_lB');
        this.wi32[cfgI + 4] = this.ptr('parser_lPad');
        this.wi32[cfgI + 5] = this.ptr('parser_uWp');
        this.wi32[cfgI + 6] = this.ptr('parser_uB');
        this.wi32[cfgI + 7] = s.pMoveTypes;
        this.wi32[cfgI + 8] = s.pMoveFlags;
        this.wi32[cfgI + 9] = nMoves;
        this.wi32[cfgI + 10] = nMoves8;
        this.wi32[cfgI + 11] = s.pAeScratch;
        this.wi32[cfgI + 12] = s.pSentStarts;
        this.wi32[cfgI + 13] = s.pHeads;
        this.wi32[cfgI + 14] = s.pDepCls;
        this.wi32[cfgI + 15] = s.pAeDyn;
      },
      ensureCapacity(needT, needSeqRows, needParaT) {
        if (needT <= this.sl.capT && needSeqRows <= this.sl.capSeqRows && needParaT <= this.sl.capParaT) return;
        const nextT = Math.max(needT, this.sl.capT);
        const nextSeq = Math.max(needSeqRows, this.sl.capSeqRows);
        const nextPara = Math.max(needParaT, this.sl.capParaT);
        this.sl = computeScratchLayout(nextT, nextSeq, nextPara);
        const needPages = Math.ceil(this.sl.totalBytes / 65536) + 2;
        const curPages = this.mem.buffer.byteLength >> 16;
        if (needPages > curPages) this.mem.grow(needPages - curPages);
        this.refreshViews();
        this.writeStaticMeta();
      }
    };
    rt.refreshViews();
    rt.wf32.set(packedF32, 0);
    rt.writeStaticMeta();
    wasmRT = rt;
  }

  const slicePacked = (k, len) => packedF32.subarray(layout[k], layout[k] + len);
  const embeds = meta.tok2vec.embeds.map((e, i) => ({
    column: e.column, nV: e.nV, nO: e.nO, seed: e.seed >>> 0, E: slicePacked(`emb_${i}`, e.length)
  }));

  const runtime = {
    meta: meta.meta,
    language: lang,
    backend,
    _packed: packed,
    symbols: meta.symbols || Object.create(null),
    stringIdCache: new Map(),
    stringIdU32Cache: new Map(),
    tokenizer,
    embeds,
    initBase: [0, 1, 2, 3].map(i => slicePacked(`init_base_${i}`, 288)),
    initLnG: slicePacked('init_ln_G', 96),
    initLnB: slicePacked('init_ln_b', 96),
    layerCount: meta.tok2vec.layerCount,
    pad: meta.tok2vec.pad,
    tagger: { kind: taggerKind, labels: taggerLabels, nO: taggerLabels.length, nI: meta.tagger.nI, n8: tagN8, parsedMorphs: taggerParsedMorphs },
    parser: { moves, nMoves, nMoves8, unseenSet, nF: meta.parser.nF, nO: meta.parser.nO, nP: meta.parser.nP },
    arStages,
    colCache: [new Map(), new Map(), new Map(), new Map()],
    tokInitCache: new Map(),
    wasmRT,
    // Views for pure-JS Tier 3 fallback
    jsWeights: wasmRT ? null : {
      initWcol: [0, 1, 2, 3].map(c => slicePacked(`init_Wcol_${c}`, 288 * 96)),
      layers: Array.from({ length: meta.tok2vec.layerCount }, (_, l) => ({
        W: slicePacked(`L${l}_W`, 96 * 3 * 288),
        b: slicePacked(`L${l}_b`, 96 * 3),
        lnG: slicePacked(`L${l}_ln_G`, 96),
        lnB: slicePacked(`L${l}_ln_b`, 96)
      })),
      taggerW: slicePacked('tagger_W', tagN8 * meta.tagger.nI),
      taggerB: slicePacked('tagger_b', tagN8),
      t2lW: slicePacked('parser_t2l_W', 64 * 96),
      t2lB: slicePacked('parser_t2l_b', 64),
      pre02W: slicePacked('parser_pre02_W', 384 * 64),
      pre37W: slicePacked('parser_pre37_W', 5 * 128 * 64),
      lB: slicePacked('parser_lB', 128),
      lPad: slicePacked('parser_lPad', 1024),
      uWp: slicePacked('parser_uWp', nMoves8 * 64),
      uB: slicePacked('parser_uB', nMoves8)
    }
  };
  return runtime;
}

function packModelFromRawBytes(rawBytes, options = {}) {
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
  return packFromRawHeaderAndBlobs(header, decode, options);
}

function loadModelFromRawBytes(rawBytes, options = {}) {
  const packed = packModelFromRawBytes(rawBytes, options);
  return createRuntimeFromPacked(packed, options);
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

async function loadModelFromGzipBytes(gzBytes, options = {}) {
  const raw = await gunzipBytes(gzBytes);
  return loadModelFromRawBytes(raw, options);
}

async function loadModelFromFile(filePath, options = {}) {
  const fs = require('fs');
  const data = await fs.promises.readFile(filePath);
  if (data.length >= 4 && data[0] === ERAC_MAGIC[0] && data[1] === ERAC_MAGIC[1] && data[2] === ERAC_MAGIC[2] && data[3] === ERAC_MAGIC[3]) {
    const packed = deserializePackedModel(data, options.expectedSha256 || '', options);
    return createRuntimeFromPacked(packed, options);
  }
  if (data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b) {
    return loadModelFromGzipBytes(data, options);
  }
  return loadModelFromRawBytes(data, options);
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

function getLexInfo(tk, lang, t) {
  let info = tk.lexCache.get(t);
  if (info) return info;
  const lower = t.toLowerCase();
  const defaultNorm = Object.prototype.hasOwnProperty.call(tk.normMap, t) ? tk.normMap[t] : lower;
  let isAscii = true;
  for (let i = 0; i < t.length; i++) {
    if (t.charCodeAt(i) >= 128) { isAscii = false; break; }
  }
  let prefix, suffix, isSpace;
  if (isAscii) {
    prefix = t.length ? t[0] : '';
    suffix = t.length <= 3 ? t : t.slice(-3);
    if (t.length > 0 && ASCII_WS[t.charCodeAt(0)] === 1) {
      isSpace = true;
      for (let i = 1; i < t.length; i++) {
        if (ASCII_WS[t.charCodeAt(i)] !== 1) { isSpace = false; break; }
      }
    } else {
      isSpace = false;
    }
  } else {
    const cps = Array.from(t);
    prefix = cps[0] || '';
    suffix = cps.length <= 3 ? t : cps.slice(-3).join('');
    isSpace = RE_SPACE.test(t);
  }
  const isPunct = !isSpace && RE_PUNCT.test(t);
  const hasAlnum = !isSpace && !isPunct && RE_ALNUM.test(t) ? true : (!isSpace && RE_ALNUM.test(t));
  info = { lower, defaultNorm, prefix, suffix, shape: wordShape(t), isSpace, isPunct, hasAlnum, likeNum: isLikeNum(t, lang) };
  if (tk.lexCache.size < 32768) tk.lexCache.set(t, info);
  return info;
}

function tokenize(model, text) {
  const tk = model.tokenizer;
  const lang = model.language;
  if (!text) return [];
  const rawTokens = [];
  const len = text.length;
  let inWs = isWsChar(text.charCodeAt(0), text[0]);
  let start = 0;

  for (let i = 0; i < len; i++) {
    const code = text.charCodeAt(i);
    const ws = code < 128 ? ASCII_WS[code] === 1 : RE_CHAR_SPACE.test(text[i]);
    if (ws !== inWs) {
      if (start < i) {
        const span = text.slice(start, i);
        const before = rawTokens.length;
        tokenizeSpan(tk, span, rawTokens);
        let curIdx = start;
        for (let k = before; k < rawTokens.length; k++) {
          const rk = rawTokens[k];
          rawTokens[k] = {
            text: rk.o,
            normOverride: rk.n,
            idx: curIdx,
            spacy: false
          };
          curIdx += rk.o.length;
        }
      }
      if (code === 32) {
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
      const rk = rawTokens[k];
      rawTokens[k] = {
        text: rk.o,
        normOverride: rk.n,
        idx: curIdx,
        spacy: false
      };
      curIdx += rk.o.length;
    }
    if (rawTokens.length > 0) {
      rawTokens[rawTokens.length - 1].spacy = text.charCodeAt(len - 1) === 32 && !inWs;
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

  const n = rawTokens.length;
  const tokens = new Array(n);
  for (let i = 0; i < n; i++) {
    const rt = rawTokens[i];
    const t = rt.text;
    const info = getLexInfo(tk, lang, t);
    const norm = rt.normOverride !== undefined ? rt.normOverride : info.defaultNorm;
    tokens[i] = {
      i,
      text: t,
      idx: rt.idx,
      endIdx: rt.idx + t.length,
      spacy: rt.spacy,
      lower: info.lower,
      norm,
      prefix: info.prefix,
      suffix: info.suffix,
      shape: info.shape,
      isSpace: info.isSpace,
      isPunct: info.isPunct,
      hasAlnum: info.hasAlnum,
      likeNum: info.likeNum,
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
/* Neural Primitives (Tier 1/2 WASM SIMD128+FMA + Tier 3 Pure-JS Packed)      */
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

/* --- Tier 3 Pure-JS Packed Fallbacks (bit-exact with WASM SIMD kernels) --- */

function jsGemmPacked(A, Bp, bias, C, M, N, K, strideA, strideC) {
  for (let nb = 0; nb < N; nb += 8) {
    const pBBase = (nb >> 3) * K * 8;
    const b0 = bias ? bias[nb] : 0, b1 = bias ? bias[nb + 1] : 0, b2 = bias ? bias[nb + 2] : 0, b3 = bias ? bias[nb + 3] : 0;
    const b4 = bias ? bias[nb + 4] : 0, b5 = bias ? bias[nb + 5] : 0, b6 = bias ? bias[nb + 6] : 0, b7 = bias ? bias[nb + 7] : 0;
    for (let r = 0; r < M; r++) {
      let c0 = b0, c1 = b1, c2 = b2, c3 = b3, c4 = b4, c5 = b5, c6 = b6, c7 = b7;
      const aBase = r * strideA;
      let pB = pBBase;
      for (let k = 0; k < K; k++) {
        const a = A[aBase + k];
        c0 += a * Bp[pB]; c1 += a * Bp[pB + 1]; c2 += a * Bp[pB + 2]; c3 += a * Bp[pB + 3];
        c4 += a * Bp[pB + 4]; c5 += a * Bp[pB + 5]; c6 += a * Bp[pB + 6]; c7 += a * Bp[pB + 7];
        pB += 8;
      }
      const cBase = r * strideC + nb;
      C[cBase] = c0; C[cBase + 1] = c1; C[cBase + 2] = c2; C[cBase + 3] = c3;
      C[cBase + 4] = c4; C[cBase + 5] = c5; C[cBase + 6] = c6; C[cBase + 7] = c7;
    }
  }
}

function jsMaxout3Indexed(seq, Bp, bias, out, rowIdx, M, nO, K) {
  for (let nb = 0; nb < nO; nb += 8) {
    const panelBase = (nb >> 3) * 3;
    for (let m = 0; m < M; m++) {
      const aBase = (rowIdx[m] - 1) * 96;
      let m0 = -Infinity, m1 = -Infinity, m2 = -Infinity, m3 = -Infinity;
      let m4 = -Infinity, m5 = -Infinity, m6 = -Infinity, m7 = -Infinity;
      for (let p = 0; p < 3; p++) {
        const pi = panelBase + p;
        const bi = pi * 8;
        let c0 = bias[bi], c1 = bias[bi + 1], c2 = bias[bi + 2], c3 = bias[bi + 3];
        let c4 = bias[bi + 4], c5 = bias[bi + 5], c6 = bias[bi + 6], c7 = bias[bi + 7];
        let pB = pi * K * 8;
        for (let k = 0; k < K; k++) {
          const a = seq[aBase + k];
          c0 += a * Bp[pB]; c1 += a * Bp[pB + 1]; c2 += a * Bp[pB + 2]; c3 += a * Bp[pB + 3];
          c4 += a * Bp[pB + 4]; c5 += a * Bp[pB + 5]; c6 += a * Bp[pB + 6]; c7 += a * Bp[pB + 7];
          pB += 8;
        }
        if (c0 > m0) m0 = c0; if (c1 > m1) m1 = c1; if (c2 > m2) m2 = c2; if (c3 > m3) m3 = c3;
        if (c4 > m4) m4 = c4; if (c5 > m5) m5 = c5; if (c6 > m6) m6 = c6; if (c7 > m7) m7 = c7;
      }
      const oBase = m * nO + nb;
      out[oBase] = m0; out[oBase + 1] = m1; out[oBase + 2] = m2; out[oBase + 3] = m3;
      out[oBase + 4] = m4; out[oBase + 5] = m5; out[oBase + 6] = m6; out[oBase + 7] = m7;
    }
  }
}

function jsLayerNormResidual96Indexed(seq, out, G, b, rowIdx, nRows, dst) {
  const invW = 1 / 96;
  for (let m = 0; m < nRows; m++) {
    const oBase = m * 96;
    const sBase = rowIdx[m] * 96;
    const dArr = dst || seq;
    const dBase = dst ? oBase : sBase;
    let sum = 0;
    for (let j = 0; j < 96; j++) sum += out[oBase + j];
    const mu = sum * invW;
    let sq = 0;
    for (let j = 0; j < 96; j++) { const d = out[oBase + j] - mu; sq += d * d; }
    const invStd = 1 / Math.sqrt(sq * invW + 1e-8);
    for (let j = 0; j < 96; j++) {
      dArr[dBase + j] = seq[sBase + j] + ((out[oBase + j] - mu) * invStd * G[j] + b[j]);
    }
  }
}

function jsArcEagerRun(model, tokens, X64, xTokOff, cached02, cTokOff) {
  const T = tokens.length;
  if (T === 0) return;
  const P = model.parser;
  const W = model.jsWeights;
  const { moves, nMoves, nMoves8, unseenSet } = P;

  const heads = new Int32Array(T).fill(-1);
  const stack = new Int32Array(T + 8);
  const rebuf = new Int32Array(T + 8);
  const unsh = new Uint8Array(T);
  const sent = new Uint8Array(T);
  for (let i = 0; i < T; i++) sent[i] = tokens[i].sentStart === 1 ? 1 : tokens[i].sentStart === -1 ? 2 : 0;

  const maxSteps = T * 8 + 64;
  const lHead = new Int32Array(T).fill(-1);
  const rHead = new Int32Array(T).fill(-1);
  const arcNext = new Int32Array(maxSteps);
  const arcChild = new Int32Array(maxSteps);
  const arcLbl = new Int32Array(maxSteps);
  const cached37 = new Float32Array(T * 5 * 128);
  const computed37 = new Uint8Array(T * 5);
  const stateVec = new Float32Array(128);
  const hidden = new Float32Array(64);
  const scores = new Float32Array(nMoves8);
  const ctxIds = new Int32Array(8);
  const validMT = new Uint8Array(5);

  let sp = 0, rp = 0, bi = 0, arcN = 0, guard = 0;
  const firstChild = (arr, h) => {
    if (h < 0 || h >= T) return -1;
    for (let idx = arr[h]; idx !== -1; idx = arcNext[idx]) {
      if (arcChild[idx] !== -1) return arcChild[idx];
    }
    return -1;
  };
  const addArc = (h, c, clsIdx) => {
    const oldH = heads[c];
    if (oldH >= 0) {
      const oldArr = oldH > c ? lHead : rHead;
      const top = oldArr[oldH];
      if (top !== -1) {
        if (arcChild[top] === c) oldArr[oldH] = arcNext[top];
        else {
          for (let idx = arcNext[top]; idx !== -1; idx = arcNext[idx]) {
            if (arcChild[idx] === c) { arcChild[idx] = -1; break; }
          }
        }
      }
    }
    const arr = h > c ? lHead : rHead;
    arcNext[arcN] = arr[h];
    arcChild[arcN] = c;
    arcLbl[arcN] = clsIdx;
    arr[h] = arcN++;
    heads[c] = h;
  };

  while ((sp > 0 || bi < T || rp > 0) && guard++ < maxSteps) {
    const bLen = (T - bi) + rp;
    const b0 = rp > 0 ? rebuf[rp - 1] : (bi < T ? bi : -1);
    const b1 = rp > 1 ? rebuf[rp - 2] : (rp === 1 ? (bi < T ? bi : -1) : (bi + 1 < T ? bi + 1 : -1));
    const s0 = sp > 0 ? stack[sp - 1] : -1;
    const s1 = sp > 1 ? stack[sp - 2] : -1;
    const s2 = sp > 2 ? stack[sp - 3] : -1;

    validMT[0] = (sp === 0) ? 1 : (bLen < 2 || (b0 >= 0 && (sent[b0] === 1 || unsh[b0]))) ? 0 : 1;
    validMT[1] = (sp === 0) ? 0 : (bLen === 0) ? 1 : (sp === 1 && b0 >= 0 && sent[b0] === 2) ? 0 : 1;
    validMT[2] = (sp === 0 || bLen === 0 || (b0 >= 0 && sent[b0] === 1)) ? 0 : 1;
    validMT[3] = validMT[2];
    validMT[4] = (bLen < 2 || b1 !== b0 + 1 || (b1 >= 0 && sent[b1] !== 0)) ? 0 : 1;

    ctxIds[0] = b0; ctxIds[1] = b1; ctxIds[2] = s0; ctxIds[3] = s1; ctxIds[4] = s2;
    ctxIds[5] = firstChild(lHead, b0);
    ctxIds[6] = firstChild(lHead, s0);
    ctxIds[7] = firstChild(rHead, s0);

    stateVec.set(W.lB);
    for (let f = 0; f < 8; f++) {
      const id = ctxIds[f];
      if (id < 0) {
        const pOff = f * 128;
        for (let j = 0; j < 128; j++) stateVec[j] += W.lPad[pOff + j];
      } else if (f < 3) {
        const base = (cTokOff + id) * 384 + f * 128;
        for (let j = 0; j < 128; j++) stateVec[j] += cached02[base + j];
      } else {
        const slot = id * 5 + (f - 3);
        const dstBase = slot * 128;
        if (!computed37[slot]) {
          computed37[slot] = 1;
          const xBase = (xTokOff + id) * 64;
          const wFeatBase = (f - 3) * 128 * 64;
          for (let nb = 0; nb < 128; nb += 8) {
            let c0 = 0, c1 = 0, c2 = 0, c3 = 0, c4 = 0, c5 = 0, c6 = 0, c7 = 0;
            let pB = wFeatBase + (nb >> 3) * 64 * 8;
            for (let k = 0; k < 64; k++) {
              const a = X64[xBase + k];
              c0 += a * W.pre37W[pB]; c1 += a * W.pre37W[pB + 1]; c2 += a * W.pre37W[pB + 2]; c3 += a * W.pre37W[pB + 3];
              c4 += a * W.pre37W[pB + 4]; c5 += a * W.pre37W[pB + 5]; c6 += a * W.pre37W[pB + 6]; c7 += a * W.pre37W[pB + 7];
              pB += 8;
            }
            cached37[dstBase + nb] = c0; cached37[dstBase + nb + 1] = c1; cached37[dstBase + nb + 2] = c2; cached37[dstBase + nb + 3] = c3;
            cached37[dstBase + nb + 4] = c4; cached37[dstBase + nb + 5] = c5; cached37[dstBase + nb + 6] = c6; cached37[dstBase + nb + 7] = c7;
          }
        }
        for (let j = 0; j < 128; j++) stateVec[j] += cached37[dstBase + j];
      }
    }
    for (let o = 0; o < 64; o++) {
      const a = stateVec[o * 2], bVal = stateVec[o * 2 + 1];
      hidden[o] = a >= bVal ? a : bVal;
    }
    jsGemmPacked(hidden, W.uWp, W.uB, scores, 1, nMoves8, 64, 64, nMoves8);

    let bestClass = -1, bestScore = -Infinity;
    for (let c = 0; c < nMoves; c++) {
      const mv = moves[c];
      if (!validMT[mv.move]) continue;
      if (mv.label === 'subtok' && (mv.move === 2 || mv.move === 3) && s0 !== b0 - 1) continue;
      if (unseenSet.size && unseenSet.has(c)) continue;
      const sc = scores[c];
      if (bestClass === -1 || sc > bestScore) { bestScore = sc; bestClass = c; }
    }
    if (bestClass < 0) break;
    const mv = moves[bestClass].move;
    if (mv === 0) stack[sp++] = rp > 0 ? rebuf[--rp] : bi++;
    else if (mv === 1) { if (heads[s0] >= 0 || sp === 1) sp--; else { const x = stack[--sp]; unsh[x] = 1; rebuf[rp++] = x; } }
    else if (mv === 2) { addArc(b0, s0, bestClass); if (b0 >= 0) unsh[b0] = 0; sp--; }
    else if (mv === 3) { addArc(s0, b0, bestClass); stack[sp++] = rp > 0 ? rebuf[--rp] : bi++; }
    else sent[b1] = 1;
  }

  for (let i = 0; i < T; i++) { tokens[i].head = i; tokens[i].dep = 'ROOT'; }
  for (let h = 0; h < T; h++) {
    for (let idx = lHead[h]; idx !== -1; idx = arcNext[idx]) {
      const c = arcChild[idx];
      if (c !== -1) { tokens[c].head = h; tokens[c].dep = moves[arcLbl[idx]].label; }
    }
    for (let idx = rHead[h]; idx !== -1; idx = arcNext[idx]) {
      const c = arcChild[idx];
      if (c !== -1) { tokens[c].head = h; tokens[c].dep = moves[arcLbl[idx]].label; }
    }
  }
  for (let i = 0; i < T; i++) if (tokens[i].head === i) tokens[i].dep = 'ROOT';
  setChildrenFromHeads(tokens);
  deprojectivize(tokens);
}

/* --- Factorized Exact Token-Init Cache (Q1) --- */

function fillTokenInitBatch(model, allTokens) {
  const { tokInitCache, colCache, embeds, initBase, initLnG, initLnB, symbols, wasmRT } = model;
  const missCols = [[], [], [], []];
  const missColSeen = [new Set(), new Set(), new Set(), new Set()];
  const missToks = [];
  const missTokSeen = new Set();

  for (let i = 0; i < allTokens.length; i++) {
    const tok = allTokens[i];
    const tkey = `${tok.norm}\0${tok.prefix}\0${tok.suffix}\0${tok.shape}\0${tok.spacy ? 1 : 0}\0${tok.isSpace ? 1 : 0}`;
    tok._tkey = tkey;
    if (tokInitCache.has(tkey) || missTokSeen.has(tkey)) continue;
    missTokSeen.add(tkey);
    missToks.push({ tkey, norm: tok.norm, pre: tok.prefix, suf: tok.suffix, shape: tok.shape, baseIdx: (tok.spacy ? 2 : 0) | (tok.isSpace ? 1 : 0) });
    const v0 = tok.norm, v1 = tok.prefix, v2 = tok.suffix, v3 = tok.shape;
    if (!colCache[0].has(v0) && !missColSeen[0].has(v0)) { missColSeen[0].add(v0); missCols[0].push(v0); }
    if (!colCache[1].has(v1) && !missColSeen[1].has(v1)) { missColSeen[1].add(v1); missCols[1].push(v1); }
    if (!colCache[2].has(v2) && !missColSeen[2].has(v2)) { missColSeen[2].add(v2); missCols[2].push(v2); }
    if (!colCache[3].has(v3) && !missColSeen[3].has(v3)) { missColSeen[3].add(v3); missCols[3].push(v3); }
  }
  if (!missToks.length) return;

  if (wasmRT) {
    const rt = wasmRT;
    const { gemm_packed_4x8, murmur64a_mem, murmur3_u64_mem } = rt.exports;
    const pHash = rt.sl.pHashBuf;
    const pId = pHash, pOut16 = pHash + 16, pUtf8 = pHash + 32;
    const pId4 = pId >> 2, pOut4 = pOut16 >> 2;
    const idU32Cache = model.stringIdU32Cache;
    const capT = rt.sl.capT;

    const hashToId = str => {
      if (!str) { rt.wu32[pId4] = 0; rt.wu32[pId4 + 1] = 0; return; }
      let pair = idU32Cache.get(str);
      if (pair) { rt.wu32[pId4] = pair[0]; rt.wu32[pId4 + 1] = pair[1]; return; }
      const sym = symbols[str];
      if (sym !== undefined) {
        const big = BigInt(sym);
        const lo = Number(big & MASK32), hi = Number((big >> 32n) & MASK32);
        pair = [lo, hi];
      } else {
        let isAscii = str.length <= 4000;
        if (isAscii) {
          for (let i = 0; i < str.length; i++) {
            const c = str.charCodeAt(i);
            if (c >= 128) { isAscii = false; break; }
            rt.wu8[pUtf8 + i] = c;
          }
        }
        if (isAscii) {
          murmur64a_mem(pUtf8, str.length, pId);
          pair = [rt.wu32[pId4], rt.wu32[pId4 + 1]];
        } else {
          const utf8 = encodeUtf8(str);
          if (utf8.length <= 4000) {
            rt.wu8.set(utf8, pUtf8);
            murmur64a_mem(pUtf8, utf8.length, pId);
            pair = [rt.wu32[pId4], rt.wu32[pId4 + 1]];
          } else {
            const big = murmurHash64A(utf8, 1n);
            pair = [Number(big & MASK32), Number((big >> 32n) & MASK32)];
          }
        }
      }
      if (idU32Cache.size < 65536) idU32Cache.set(str, pair);
      rt.wu32[pId4] = pair[0]; rt.wu32[pId4 + 1] = pair[1];
    };

    for (let c = 0; c < 4; c++) {
      const list = missCols[c];
      if (!list.length) continue;
      const { nV, seed, E } = embeds[c];
      const pW = rt.ptr(`init_Wcol_${c}`);
      const pInitIn = rt.sl.pInitIn, pInitOut = rt.sl.pInitOut;
      const inBase = pInitIn >> 2, outBase = pInitOut >> 2;
      for (let s = 0; s < list.length; s += capT) {
        const m = Math.min(capT, list.length - s);
        for (let r = 0; r < m; r++) {
          hashToId(list[s + r]);
          murmur3_u64_mem(pId, seed, pOut16);
          const r0 = (rt.wu32[pOut4] % nV) * 96;
          const r1 = (rt.wu32[pOut4 + 1] % nV) * 96;
          const r2 = (rt.wu32[pOut4 + 2] % nV) * 96;
          const r3 = (rt.wu32[pOut4 + 3] % nV) * 96;
          const dst = inBase + r * 96;
          for (let j = 0; j < 96; j++) rt.wf32[dst + j] = E[r0 + j] + E[r1 + j] + E[r2 + j] + E[r3 + j];
        }
        gemm_packed_4x8(pInitIn, pW, 0, pInitOut, m, 288, 96, 96 * 4, 288 * 4);
        for (let r = 0; r < m; r++) {
          const v = new Float32Array(288);
          v.set(rt.wf32.subarray(outBase + r * 288, outBase + (r + 1) * 288));
          colCache[c].set(list[s + r], v);
        }
      }
    }
  } else {
    const hashes = new Uint32Array(4);
    for (let c = 0; c < 4; c++) {
      const list = missCols[c];
      if (!list.length) continue;
      const { nV, seed, E } = embeds[c];
      const Wcol = model.jsWeights.initWcol[c];
      const m = list.length;
      const inp = new Float32Array(m * 96);
      const out = new Float32Array(m * 288);
      for (let r = 0; r < m; r++) {
        const id = getStringId(list[r], symbols, model.stringIdCache);
        murmurHash3_x86_128_uint64(id, seed, hashes, 0);
        const r0 = (hashes[0] % nV) * 96, r1 = (hashes[1] % nV) * 96;
        const r2 = (hashes[2] % nV) * 96, r3 = (hashes[3] % nV) * 96;
        const dst = r * 96;
        for (let j = 0; j < 96; j++) inp[dst + j] = E[r0 + j] + E[r1 + j] + E[r2 + j] + E[r3 + j];
      }
      jsGemmPacked(inp, Wcol, null, out, m, 288, 96, 96, 288);
      for (let r = 0; r < m; r++) colCache[c].set(list[r], out.slice(r * 288, (r + 1) * 288));
    }
  }

  const tmp96 = new Float32Array(96);
  for (let i = 0; i < missToks.length; i++) {
    const mt = missToks[i];
    const bV = initBase[mt.baseIdx];
    const v0 = colCache[0].get(mt.norm);
    const v1 = colCache[1].get(mt.pre);
    const v2 = colCache[2].get(mt.suf);
    const v3 = colCache[3].get(mt.shape);
    let sum = 0;
    for (let o = 0; o < 96; o++) {
      const ix = o * 3;
      const p0 = bV[ix] + v0[ix] + v1[ix] + v2[ix] + v3[ix];
      const p1 = bV[ix + 1] + v0[ix + 1] + v1[ix + 1] + v2[ix + 1] + v3[ix + 1];
      const p2 = bV[ix + 2] + v0[ix + 2] + v1[ix + 2] + v2[ix + 2] + v3[ix + 2];
      const m = p0 >= p1 ? (p0 >= p2 ? p0 : p2) : (p1 >= p2 ? p1 : p2);
      tmp96[o] = m;
      sum += m;
    }
    const mu = sum * (1 / 96);
    let sq = 0;
    for (let o = 0; o < 96; o++) { const d = tmp96[o] - mu; sq += d * d; }
    const inv = 1 / Math.sqrt(sq * (1 / 96) + 1e-8);
    const out96 = new Float32Array(96);
    for (let o = 0; o < 96; o++) out96[o] = (tmp96[o] - mu) * inv * initLnG[o] + initLnB[o];
    tokInitCache.set(mt.tkey, out96);
  }
}

/* --- Batched Multi-Paragraph Neural Pipeline (WASM SIMD128+FMA / JS) --- */

function runBatchDocs(model, items) {
  const allTokens = [];
  for (let i = 0; i < items.length; i++) {
    const toks = items[i].tokens;
    for (let j = 0; j < toks.length; j++) allTokens.push(toks[j]);
  }
  if (!allTokens.length) return;
  fillTokenInitBatch(model, allTokens);

  const BATCH_TARGET_T = 1024;
  const lang = model.language;
  const tg = model.tagger;
  const nLab = tg.nO;
  const tagN8 = tg.n8;
  const moves = model.parser.moves;
  const wasmRT = model.wasmRT;

  let idx = 0;
  while (idx < items.length) {
    const batch = [];
    // Each para occupies T + 7 rows in seq (left 3 pad + T tokens + right 3 pad + 1 shared zero sentinel), plus 1 leading sentinel at row 0.
    let totalSeqRows = 1;
    let totalToks = 0;
    let maxParaT = 0;
    while (idx < items.length) {
      const T = items[idx].tokens.length;
      if (!T) { idx++; continue; }
      if (batch.length && (totalToks + T > BATCH_TARGET_T || totalSeqRows + T + 7 > 1270)) break;
      batch.push({ item: items[idx], seqBase: totalSeqRows, tokStart: totalToks, T });
      totalSeqRows += T + 7;
      totalToks += T;
      if (T > maxParaT) maxParaT = T;
      idx++;
    }
    if (!batch.length) break;

    if (wasmRT) {
      const rt = wasmRT;
      rt.ensureCapacity(totalToks, totalSeqRows + 2, maxParaT);
      const { gemm_packed_4x8, gemm_maxout3_4x8_indexed, layernorm_residual_96_indexed, arc_eager_run } = rt.exports;
      const sl = rt.sl;
      const wf32 = rt.wf32, wi32 = rt.wi32, wu8 = rt.wu8;
      const seqF = sl.pSeq >> 2;
      wf32.fill(0, seqF, seqF + (totalSeqRows + 1) * 96);
      for (let bi = 0; bi < batch.length; bi++) {
        const b = batch[bi], toks = b.item.tokens, tokRow0 = b.seqBase + 3;
        for (let t = 0; t < b.T; t++) {
          wf32.set(model.tokInitCache.get(toks[t]._tkey), seqF + (tokRow0 + t) * 96);
        }
      }

      // 4 residual layers with exact layer-wise pad shrinkage (keepPad = 3, 2, 1, 0)
      // Para tokens sit at seqBase+3 .. seqBase+2+T; row seqBase-1 is leading zero sentinel, row seqBase+6+T is trailing zero sentinel!
      const rowIdxBase = sl.pRowIdx >> 2;
      for (let l = 0; l < 4; l++) {
        const keep = 3 - l;
        let mCount = 0;
        for (let bi = 0; bi < batch.length; bi++) {
          const b = batch[bi];
          const rStart = b.seqBase + 3 - keep;
          const rEnd = b.seqBase + 3 + b.T + keep;
          for (let r = rStart; r < rEnd; r++) wi32[rowIdxBase + mCount++] = r;
        }
        gemm_maxout3_4x8_indexed(sl.pSeq, rt.ptr(`L${l}_W`), rt.ptr(`L${l}_b`), sl.pOut, sl.pRowIdx, mCount, 96, 288);
        // On final layer (l===3), write directly to compacted pTokVecs!
        layernorm_residual_96_indexed(sl.pSeq, sl.pOut, rt.ptr(`L${l}_ln_G`), rt.ptr(`L${l}_ln_b`), sl.pRowIdx, mCount, l === 3 ? sl.pTokVecs : 0);
      }

      // Tagger / Morphologizer
      gemm_packed_4x8(sl.pTokVecs, rt.ptr('tagger_W'), rt.ptr('tagger_b'), sl.pTagOut, totalToks, tagN8, 96, 96 * 4, tagN8 * 4);
      const tagBase = sl.pTagOut >> 2;
      for (let bi = 0; bi < batch.length; bi++) {
        const b = batch[bi], toks = b.item.tokens;
        for (let t = 0; t < b.T; t++) {
          const row = tagBase + (b.tokStart + t) * tagN8;
          let best = 0, bs = -Infinity;
          for (let o = 0; o < nLab; o++) {
            const v = wf32[row + o];
            if (v > bs) { bs = v; best = o; }
          }
          if (tg.kind === 'tagger') toks[t].tag = tg.labels[best];
          else {
            const pm = tg.parsedMorphs[best];
            if (pm.pos) toks[t].pos = pm.pos;
            toks[t].morph = pm.morph;
          }
        }
      }

      // Parser: tok2vec_to_lower + eager f0..f2 precompAffine (f3..f7 computed lazily inside WASM arc_eager_run!)
      gemm_packed_4x8(sl.pTokVecs, rt.ptr('parser_t2l_W'), rt.ptr('parser_t2l_b'), sl.pX64, totalToks, 64, 96, 96 * 4, 64 * 4);
      gemm_packed_4x8(sl.pX64, rt.ptr('parser_pre02_W'), 0, sl.pCached02, totalToks, 384, 64, 64 * 4, 384 * 4);

      const pHeads4 = sl.pHeads >> 2, pDep4 = sl.pDepCls >> 2;
      for (let bi = 0; bi < batch.length; bi++) {
        const b = batch[bi], toks = b.item.tokens, T = b.T;
        if (lang === 'en') readingEraSentences(toks);
        for (let t = 0; t < T; t++) wu8[sl.pSentStarts + t] = toks[t].sentStart === 1 ? 1 : toks[t].sentStart === -1 ? 2 : 0;
        arc_eager_run(T, sl.pX64 + b.tokStart * 256, sl.pCached02 + b.tokStart * 1536, sl.pAeCfg);
        for (let t = 0; t < T; t++) {
          toks[t].head = wi32[pHeads4 + t];
          const cls = wi32[pDep4 + t];
          toks[t].dep = cls < 0 ? 'ROOT' : moves[cls].label;
        }
        setChildrenFromHeads(toks);
        deprojectivize(toks);
        runAttributeRuler(model, toks);
      }
    } else {
      // Tier 3 Pure-JS Packed Path
      const W = model.jsWeights;
      const seq = new Float32Array((totalSeqRows + 1) * 96);
      const out = new Float32Array((totalSeqRows + 1) * 96);
      const rowIdx = new Int32Array(totalSeqRows + 1);
      const tokVecs = new Float32Array(totalToks * 96);
      for (let bi = 0; bi < batch.length; bi++) {
        const b = batch[bi], toks = b.item.tokens, tokRow0 = b.seqBase + 3;
        for (let t = 0; t < b.T; t++) seq.set(model.tokInitCache.get(toks[t]._tkey), (tokRow0 + t) * 96);
      }
      for (let l = 0; l < 4; l++) {
        const keep = 3 - l;
        let mCount = 0;
        for (let bi = 0; bi < batch.length; bi++) {
          const b = batch[bi];
          const rStart = b.seqBase + 3 - keep, rEnd = b.seqBase + 3 + b.T + keep;
          for (let r = rStart; r < rEnd; r++) rowIdx[mCount++] = r;
        }
        const L = W.layers[l];
        jsMaxout3Indexed(seq, L.W, L.b, out, rowIdx, mCount, 96, 288);
        jsLayerNormResidual96Indexed(seq, out, L.lnG, L.lnB, rowIdx, mCount, l === 3 ? tokVecs : null);
      }
      const tagOut = new Float32Array(totalToks * tagN8);
      jsGemmPacked(tokVecs, W.taggerW, W.taggerB, tagOut, totalToks, tagN8, 96, 96, tagN8);
      for (let bi = 0; bi < batch.length; bi++) {
        const b = batch[bi], toks = b.item.tokens;
        for (let t = 0; t < b.T; t++) {
          const row = (b.tokStart + t) * tagN8;
          let best = 0, bs = -Infinity;
          for (let o = 0; o < nLab; o++) { const v = tagOut[row + o]; if (v > bs) { bs = v; best = o; } }
          if (tg.kind === 'tagger') toks[t].tag = tg.labels[best];
          else { const pm = tg.parsedMorphs[best]; if (pm.pos) toks[t].pos = pm.pos; toks[t].morph = pm.morph; }
        }
      }
      const X64 = new Float32Array(totalToks * 64);
      const cached02 = new Float32Array(totalToks * 384);
      jsGemmPacked(tokVecs, W.t2lW, W.t2lB, X64, totalToks, 64, 96, 96, 64);
      jsGemmPacked(X64, W.pre02W, null, cached02, totalToks, 384, 64, 64, 384);
      for (let bi = 0; bi < batch.length; bi++) {
        const b = batch[bi], toks = b.item.tokens;
        if (lang === 'en') readingEraSentences(toks);
        jsArcEagerRun(model, toks, X64, b.tokStart, cached02, b.tokStart);
        runAttributeRuler(model, toks);
      }
    }
  }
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
  const stages = model.arStages;
  if (!stages || !stages.length) return;
  const T = tokens.length;
  for (let s = 0; s < stages.length; s++) {
    const st = stages[s];
    if (st.kind === 'single') {
      const { indexKey, bucketMap, fallback, mutatesKey } = st;
      const bl = fallback.length;
      for (let i = 0; i < T; i++) {
        const tok = tokens[i];
        let bk = indexKey ? bucketMap.get(indexKey === 'TAG' ? tok.tag : tok.pos) : null;
        let a = 0, b = 0, al = bk ? bk.length : 0;
        while (a < al || b < bl) {
          const it = (b >= bl || (a < al && bk[a].rIdx < fallback[b].rIdx)) ? bk[a++] : fallback[b++];
          if (tokenMatchesSpec(tok, it.checks)) {
            const prevKey = mutatesKey ? (indexKey === 'TAG' ? tok.tag : tok.pos) : null;
            if (it.attrs.POS !== undefined) tok.pos = it.attrs.POS;
            if (it.attrs.TAG !== undefined) tok.tag = it.attrs.TAG;
            if (it.parsedMorph !== null) tok.morph = it.parsedMorph;
            if (mutatesKey) {
              const curKey = indexKey === 'TAG' ? tok.tag : tok.pos;
              if (curKey !== prevKey) {
                bk = bucketMap.get(curKey);
                al = bk ? bk.length : 0;
                a = 0;
                while (a < al && bk[a].rIdx <= it.rIdx) a++;
              }
            }
          }
        }
      }
    } else {
      const rule = st.rule;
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
              if (rule.parsedMorph !== null) target.morph = rule.parsedMorph;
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
  if (tokens.length > 0) runBatchDocs(model, [{ tokens }]);
  const sents = getSents(tokens);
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

function readingCuts(doc, chains, language = 'en', coordination = new Map()) {
  const { text, tokens, sents } = doc;
  const cuts = new Set([0, text.length]);
  // The raw noun subtree can cross a recovered clause boundary. Preserve
  // the object list and cut at the coordinator and the new predicate.
  for (const { subject } of coordination.values()) {
    const cc = tokens[subject.leftEdge - 1];
    cuts.add(cc.idx);
    const predicateStart = subject.rightEdge + 1;
    if (predicateStart - subject.leftEdge >= MIN_MODIFIER_WORDS) cuts.add(tokens[predicateStart].idx);
  }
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

    const inside = pos => {
      for (let p = 0; p < protectedSpans.length; p++) {
        const s = protectedSpans[p];
        if (s[0] < pos && pos < s[1]) return true;
      }
      return false;
    };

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
    if (modifiers.size) {
      const sortedMods = [...modifiers].sort((a, b) => a - b);
      const sentCuts = [...cuts].filter(c => c >= begin && c <= end).sort((a, b) => a - b);
      for (let m = 0; m < sortedMods.length; m++) {
        const pos = sortedMods[m];
        if (inside(pos) || !(begin < pos && pos < end)) continue;
        let lo = 0, hi = sentCuts.length - 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (sentCuts[mid] < pos) lo = mid + 1;
          else hi = mid - 1;
        }
        const left = hi >= 0 ? sentCuts[hi] : 0;
        const right = (lo < sentCuts.length && sentCuts[lo] === pos)
          ? (lo + 1 < sentCuts.length ? sentCuts[lo + 1] : text.length)
          : (lo < sentCuts.length ? sentCuts[lo] : text.length);
        if (size(left, pos) >= MIN_MODIFIER_WORDS && size(pos, right) >= MIN_MODIFIER_WORDS) {
          cuts.add(pos);
          if (!(lo < sentCuts.length && sentCuts[lo] === pos)) sentCuts.splice(lo, 0, pos);
        }
      }
    }
  }

  const priorSkip = language === 'es'
    ? new Set(['y', 'e', 'o', 'u', 'pero', 'sino'])
    : new Set(['and', 'but', 'or']);
  const trailingPunct = ',;:.!?\u2014)]}\u2019\u201d';
  const openQuotes = new Set(['\u201c', '"', '\u2018', '(', '[', '\u00bf', '\u00a1']);

  const sortedCuts = [...cuts].sort((a, b) => a - b);
  const normalized = new Set([0, text.length]);
  for (let i = 1; i < sortedCuts.length; i++) {
    let pos = sortedCuts[i];
    const prevCut = sortedCuts[i - 1];
    const prior = text.slice(prevCut, pos).trim().replace(/^[\[\]()]+|[\[\]()]+$/g, '').toLowerCase();
    if (priorSkip.has(prior)) continue;
    while (pos < text.length && (isWsChar(text.charCodeAt(pos), text[pos]) || trailingPunct.includes(text[pos]))) {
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
    if (!(tok.hasAlnum !== undefined ? tok.hasAlnum : RE_ALNUM.test(tok.text))) continue;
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
    if (tok.hasAlnum !== undefined ? tok.hasAlnum : RE_ALNUM.test(tok.text)) raw.add(tok.i);
    for (const ch of tok.children) {
      if (pDepth[ch.i] !== hd || (excludeDeps && excludeDeps.has(ch.dep))) continue;
      if (CORE_DEPS.has(ch.dep)) {
        walk(ch);
      } else if (ch.dep === 'case' && (ch.text === "'s" || ch.text === '\u2019s' || ch.text === "'" || ch.text === '\u2019')) {
        if (ch.hasAlnum !== undefined ? ch.hasAlnum : RE_ALNUM.test(ch.text)) raw.add(ch.i);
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
    if (tok.hasAlnum !== undefined ? tok.hasAlnum : RE_ALNUM.test(tok.text)) raw.add(tok.i);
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

  if (prepTok && pobj && ((language === "en" && EN_UNIT.test(head.lower)) || !pobj.children.some(gc => OF_CLAUSE_DEPS.has(gc.dep.split(':')[0])))) {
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

  let chain = collectConjChain(doc, head, pDepth, excludeDeps);
  if (opts.stopBefore != null) chain = chain.filter(t => t.i < opts.stopBefore);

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

// Common prepositional frames rank arguments above nearby adjuncts. The lite
// parser exposes surface forms only, so both engines use the same inflections.
const EN_FRAMES = new Map();
for (const [forms, preps] of [
  ['consist consists consisted consisting', 'of in'],
  ['depend depends depended depending rely relies relied relying insist insists insisted insisting count counts counted counting', 'on upon'],
  ['agree agrees agreed agreeing', 'on upon with to'],
  ['object objects objected objecting refer refers referred referring lead leads led leading belong belongs belonged belonging contribute contributes contributed contributing', 'to'],
  ['suffer suffers suffered suffering prevent prevents prevented preventing derive derives derived deriving learn learns learned learnt learning protect protects protected protecting', 'from'],
  ['accuse accuses accused accusing deprive deprives deprived depriving remind reminds reminded reminding convince convinces convinced convincing', 'of'],
  ['place places placed placing put puts putting', 'on in at into under'],
  ['turn turns turned turning transform transforms transformed transforming convert converts converted converting', 'into'],
  ['look looks looked looking', 'after for at'],
  ['base bases based basing focus focuses focused focusing concentrate concentrates concentrated concentrating', 'on'],
  ['last lasts lasted lasting account accounts accounted accounting', 'for'],
  ['deal deals dealt dealing cope copes coped coping', 'with'],
]) {
  for (const form of forms.split(' ')) EN_FRAMES.set(form, preps.split(' '));
}
const EN_UNIT = /^(?:numbers?|amounts?|groups?|collections?|sets?|series|pairs?|pieces?|parts?|portions?|slices?|bowls?|cups?|glasses|glass|bottles?|boxes|box|kinds?|types?|sources?|variety|varieties|majority|minority|lots?|dozens?|hundreds?|thousands?|millions?|billions?|half|most|many|some|all|each|one|two|three|few|several|much|rest|plenty|range|percent)$/;
const EN_TIME = /^(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|noon|midnight|dawn|dusk|century|centuries|decades?|years?|months?|weeks?|days?|hours?|minutes?|seconds?|mornings?|evenings?|nights?)$/;
const EN_BE = /^(?:am|is|are|was|were|be|been|being|'s|'re|'m)$/;

function timePhrase(prep, obj) {
  return ['at', 'in', 'on', 'for', 'from', 'after'].includes(prep.lower) &&
    (EN_TIME.test(obj.lower) || (/^\d{3,4}$/.test(obj.text) && prep.lower !== 'for'));
}

// Only recover a displaced attachment through an intervening time or manner
// phrase. Never descend into the noun of an already selected argument.
function selectPrep(verb, hasObject, depth) {
  const frame = EN_FRAMES.get(verb.lower) || [];
  const inverted = verb.children.some(c => c.dep === 'nsubj' && c.i > verb.i);
  const candidates = [];
  for (const p of verb.children) {
    if (p.dep !== 'prep' && !(p.dep === 'dative' && p.pos === 'ADP')) continue;
    if (depth[p.i] !== depth[verb.i] || (p.i < verb.i && !inverted)) continue;
    const obj = p.children.find(t => ['pobj', 'pcomp'].includes(t.dep));
    if (!obj) continue;
    const temporal = timePhrase(p, obj);
    if (p.lower === 'as' && verb.children.some(c => c.dep === 'advcl' && c.i > obj.i &&
        !c.children.some(t => t.dep === 'mark'))) continue;
    const governed = frame.includes(p.lower) || p.dep === 'dative';
    if (!governed && p.i > verb.i && (temporal || obj.dep === 'pcomp')) {
      const nested = obj.children.find(t => t.dep === 'prep' && frame.includes(t.lower) &&
        t.i > obj.i && t.i <= obj.i + 2 && depth[t.i] === depth[verb.i] &&
        t.children.some(c => c.dep === 'pobj' || c.dep === 'pcomp'));
      if (nested) candidates.push([2, nested]);
    }
    if (temporal && !(governed && obj.children.some(t => t.dep === 'det')) && !EN_BE.test(verb.lower) && !/^last(?:s|ed|ing)?$/.test(verb.lower)) continue;
    if (governed) candidates.push([3, p]);
    else if (!hasObject && EN_COMP_PREPS.has(p.lower) && p.i <= verb.i + 2 && obj.dep === 'pobj') {
      candidates.push([p.i < verb.i ? 0 : 1, p]);
    }
  }
  return candidates.sort((a, b) => b[0] - a[0])[0]?.[1];
}

// In lists with parallel modifiers, the parser may attach the next nominal
// to the verb. Demand an overt list and keep distinguishing modifiers, not
// parenthetical glosses. Reject any unaccounted words between list items.
function parallelObjects(doc, verb, head, depth) {
  const { tokens } = doc;
  const chain = collectConjChain(doc, head, depth);
  for (const c of verb.children) {
    if (c.dep === 'conj' && c.i > head.i && depth[c.i] === depth[head.i] && ['NOUN', 'PROPN'].includes(c.pos)) {
      chain.push(...collectConjChain(doc, c, depth));
    }
  }
  if (chain.length < 2 || chain.length > 4 || chain[0] !== head) return null;
  const out = [];
  let prev, linked = false, modifiers = 0;
  for (const item of chain) {
    const base = extractTightNP(doc, item, 'en', depth);
    if (!base.indices.length) return null;
    if (prev != null) {
      const gap = tokens.slice(prev + 1, base.start).filter(t => depth[t.i] === depth[head.i] && !t.isSpace);
      if (!gap.length || gap.some(t => t.text !== ',' && t.dep !== 'cc')) return null;
      for (const t of gap) if (t.dep === 'cc') { out.push(t.i); linked = true; }
    }
    out.push(...base.indices);
    prev = base.end;
    const p = item.children.find(c => c.dep === 'prep' && ['with', 'without'].includes(c.lower) && c.i === prev + 1);
    const obj = p?.children.find(t => t.dep === 'pobj');
    if (obj) {
      const np = extractTightNP(doc, obj, 'en', depth);
      if (np.start !== p.i + 1) return null;
      out.push(p.i, ...np.indices);
      prev = np.end;
      modifiers++;
    }
  }
  return linked && modifiers >= 2 && out.length <= 18 ? out : null;
}

function prepObject(doc, verb, p, depth, level) {
  const obj = p.children.find(t => t.dep === 'pobj' || t.dep === 'pcomp');
  if (!obj || depth[obj.i] !== depth[p.i] || obj.i <= p.i) return [];
  if (obj.dep === 'pcomp') {
    const out = clauseObject(doc, obj, depth, level + 1);
    // An enumerated gerund can attach to the governing verb as an adjunct.
    // Require parallel object-taking gerunds and an overt final coordinator.
    if (obj.tag === 'VBG' && obj.children.some(t => t.dep === 'dobj') && out.length) {
      const last = Math.max(...out);
      const next = verb.children.find(t => t.dep === 'advcl' && t.tag === 'VBG' &&
        t.i === last + 2 && doc.tokens[last + 1].text === ',' &&
        t.children.some(c => c.dep === 'dobj') && t.children.some(c => c.dep === 'cc') &&
        t.children.some(c => c.dep === 'conj' && c.tag === 'VBG' && c.children.some(x => x.dep === 'dobj')));
      if (next) out.push(...clauseObject(doc, next, depth, level + 1));
    }
    return out;
  }
  const list = parallelObjects(doc, verb, obj, depth);
  if (list) return list;
  const np = extractCoordinatedNP(doc, obj, 'en', depth, {
    maxBase: 7, maxTotalOf: 10, maxTotal: 12, maxItems: 4, allowOf: EN_UNIT.test(obj.lower)
  });
  // A nominally tagged gerund may still govern a direct object.
  const last = doc.tokens[np.end];
  const object = last?.lower.endsWith('ing') && last.children.find(t => t.dep === 'dobj' && t.i > last.i);
  if (object) np.indices.push(...extractCoordinatedNP(doc, object, 'en', depth).indices);
  return np.indices;
}

function prepComplement(doc, verb, hasObject, depth, level = 0) {
  const p = selectPrep(verb, hasObject, depth);
  if (!p) return [];
  const indices = prepObject(doc, verb, p, depth, level);
  if (!indices.length) return [];
  const out = [p.i, ...indices];
  for (const c of p.children) {
    if (c.dep === 'neg') out.push(c.i);
    if (c.dep !== 'conj' || c.pos !== 'ADP' || depth[c.i] !== depth[p.i]) continue;
    const cc = p.children.find(t => t.dep === 'cc' && t.i > p.i && t.i < c.i);
    const rest = prepObject(doc, verb, c, depth, level);
    if (!cc || !rest.length) continue;
    out.push(cc.i, c.i, ...rest);
    const pre = p.children.find(t => t.dep === 'preconj' || (t.dep === 'advmod' && t.lower === 'both'));
    if (pre) out.push(pre.i);
  }
  return out;
}

// Follow only selected argument edges. A finite embedded verb remains
// subordinate even when its text belongs to a preposition's complement.
function clauseObject(doc, head, depth, level = 0) {
  if (level > 5) return [];
  const out = [head.i];
  let hasObject = false;
  for (const c of head.children) {
    if (depth[c.i] !== depth[head.i]) continue;
    if (['aux', 'auxpass', 'mark', 'prt', 'neg'].includes(c.dep) ||
        (head.dep === 'pcomp' && c.dep === 'advmod' && c.i === head.i + 1)) out.push(c.i);
    else if (['dobj', 'attr', 'nsubj', 'nsubjpass', 'oprd'].includes(c.dep) || (c.dep === 'dative' && c.pos !== 'ADP')) {
      out.push(...extractCoordinatedNP(doc, c, 'en', depth).indices);
      if (!c.dep.startsWith('nsubj')) hasObject = true;
    } else if (c.dep === 'acomp' || c.dep === 'xcomp' || smallClause(c)) {
      out.push(...clauseObject(doc, c, depth, level + 1));
      hasObject = true;
    } else if (c.dep === 'conj' && ['VB', 'VBG', 'VBN', 'JJ'].includes(c.tag) &&
        !c.children.some(t => ['nsubj', 'nsubjpass', 'mark'].includes(t.dep)) && !finiteHead(c)) {
      const cc = head.children.find(t => t.dep === 'cc' && t.i > head.i && t.i < c.i);
      const rest = clauseObject(doc, c, depth, level + 1);
      if (cc && rest.length) out.push(cc.i, ...rest);
    }
  }
  if (level < 5 && (head.dep === 'pcomp' || EN_FRAMES.has(head.lower) || head.children.some(t => t.dep === 'dative'))) out.push(...prepComplement(doc, head, hasObject, depth, level));
  return out;
}

function smallClause(c) {
  return c.dep === 'ccomp' && (c.tag === 'VB' || c.pos === 'ADJ') &&
    c.children.some(t => t.dep === 'nsubj' && t.i < c.i) &&
    !c.children.some(t => ['mark', 'aux', 'auxpass', 'cop'].includes(t.dep));
}

function extractCore(doc, mainEntries, spanFn, language = 'en', coordination = new Map()) {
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
      const split = coordination.get(verbToken.i);
      const subjects = split ? [split.subject] : verbToken.children.filter(c =>
        ['nsubj', 'nsubjpass', 'csubj', 'expl'].includes(c.dep));
      // In inversion a parser may attach the subject as a compound of the
      // bare verb. Require a complete nominal between the auxiliary and verb.
      if (!subjects.length && verbToken.dep === 'ROOT' && verbToken.tag === 'VB') {
        const aux = verbToken.children.find(c => c.dep === 'aux' && c.i < verbToken.i);
        const gap = aux && tokens.slice(aux.i + 1, verbToken.i);
        if (gap?.[0]?.dep === 'det' && gap.at(-1).dep === 'compound' &&
            gap.at(-1).pos === 'NOUN' && gap.every(t => ['det', 'amod', 'compound'].includes(t.dep))) {
          assign(gap.map(t => t.i), 'subject');
        }
      }
      const attr = verbToken.children.find(c => c.dep === 'attr' && c.i > verbToken.i);
      // A definite noun introducing a content clause can be the postposed
      // subject of a fronted participle. Keep ordinary gerund subjects intact.
      const front = subjects.find(c => c.dep === 'csubj' && c.tag === 'VBG' &&
        c.leftEdge === verbToken.sentStartIdx && c.children.some(t => t.dep === 'dobj'));
      const inverted = front && attr && ['is', 'are', 'was', 'were'].includes(verbToken.lower) &&
        attr.children.some(t => t.dep === 'det' && t.lower === 'the') &&
        tokens.slice(attr.i + 1, doc.sents.find(s => s.start === verbToken.sentStartIdx).end).some(t => t.lower === 'that' && t.dep === 'mark');
      for (const child of subjects) {
        const indices = child.dep === 'csubj'
          ? subtreeTokens(doc, child).filter(t => !t.isPunct && !t.isSpace).map(t => t.i)
          : extractCoordinatedNP(doc, child, 'en', pDepth).indices;
        assign(indices, inverted && child === front ? 'complement' : 'subject');
      }
      if (clauseHead !== verbToken && clauseHead.dep === 'ROOT') {
        assign(extractCoordinatedNP(doc, clauseHead, 'en', pDepth).indices, 'subject');
      }
      const objects = new Map();
      for (const child of verbToken.children) {
        if (['dobj', 'attr', 'acomp', 'oprd'].includes(child.dep) ||
            (child.dep === 'dative' && child.pos !== 'ADP')) objects.set(child, undefined);
        if (child.dep === 'advmod' && child.lower === 'longer') {
          const neg = child.children.find(t => t.dep === 'neg' && t.lower === 'no');
          if (neg) assign([neg.i, child.i], 'predicate');
        }
      }
      for (const { first, object, subject } of coordination.values()) {
        if (first === verbToken) objects.set(object, subject.i);
      }
      let hasComp = objects.size > 0;
      for (const [child, stopBefore] of objects) {
        const np = extractCoordinatedNP(doc, child, 'en', pDepth, { stopBefore });
        assign(np.indices, inverted && child === attr ? 'subject' : 'complement');
      }
      for (const child of verbToken.children) {
        if (child.i > verbToken.i && (child.dep === 'xcomp' || smallClause(child))) {
          assign(clauseObject(doc, child, pDepth), 'complement');
          hasComp = true;
        }
      }
      assign(prepComplement(doc, verbToken, hasComp, pDepth), 'complement');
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

// English regular past and participle forms coincide. A clause with its own
// active subject can resolve a VBN tag, but a noun modifier cannot do so.
function finiteHead(tok, restoredSubject = null) {
  if (!['VERB', 'AUX'].includes(tok.pos) || ['aux', 'auxpass'].includes(tok.dep)) return false;
  const auxiliaries = tok.children.filter(c => c.dep === 'aux' || c.dep === 'auxpass');
  const inflected = t => morphHas(t, 'VerbForm', 'Fin') || t.tag === 'MD';
  if (auxiliaries.some(t => t.tag === 'TO')) return false;
  if (inflected(tok) || auxiliaries.some(inflected)) return true;
  if (tok.dep === 'ROOT' && tok.tag === 'VB') return true;
  if (tok.tag !== 'VBN' || !tok.lower.endsWith('ed') || auxiliaries.length ||
      tok.children.some(c => c.dep === 'agent' || c.dep === 'nsubjpass')) return false;
  if (restoredSubject) return restoredSubject.i < tok.i;
  if (!['ROOT', 'conj', 'ccomp', 'advcl', 'relcl'].includes(tok.dep)) return false;
  // A bare participial adjunct may be parsed with its own nominal subject.
  // Require a subordinator or relative word before overriding its morphology.
  const marked = tok.children.some(c => c.dep === 'mark');
  if (tok.dep === 'ROOT' && marked) return false;
  if ((tok.dep === 'ccomp' || tok.dep === 'advcl') && !marked) return false;
  if (tok.dep === 'relcl' && !tok.children.some(c => c.tag.startsWith('W'))) return false;
  return tok.children.some(c => (c.dep === 'nsubj' || c.dep === 'csubj') && c.i < tok.i);
}

function recoveredFiniteRoles(doc) {
  const recovered = new Map();
  const { tokens, sents } = doc;
  const hasSubject = tok => tok.children.some(c => c.dep === 'nsubj' || c.dep === 'nsubjpass' || c.dep === 'nsubj:pass' || c.dep === 'csubj');

  const coordination = new Map();
  const closing = new Map([['“', '”'], ['«', '»'], ['‘', '’'], ['"', '"']]);
  for (const sent of sents) {
    const parts = tokens.slice(sent.start, sent.end);
    // Two adjacent, independently tagged third-person verbs and a shared
    // subject distinguish this pattern from an ordinary plural object list.
    for (const second of parts) {
      if (second.tag !== 'VBZ' || !['ROOT', 'conj'].includes(second.dep) || second.i < sent.start + 2) continue;
      const first = tokens[second.i - 2];
      if (tokens[first.i + 1].text !== ',' || first.tag !== 'VBZ' || !hasSubject(first) || hasSubject(second)) continue;
      if (!(first.dep === 'parataxis' && first.head === second.i && second.dep === 'ROOT') &&
          !(second.head === first.i && first.dep === 'ROOT')) continue;
      const cc = tokens[second.i + 1]?.text === ',' ? tokens[second.i + 2] : tokens[second.i + 1];
      if (cc?.dep !== 'cc' || cc.head !== second.i) continue;
      const final = tokens[cc.i + 1];
      if (final?.dep !== 'conj' || final.head !== second.i || !['VBZ', 'NNS'].includes(final.tag)) continue;
      if (final.tag === 'NNS' && final.children.some(t => !t.isPunct)) continue;
      recovered.set(first.i, 'main');
      recovered.set(final.i, 'main');
    }
    // Repair only arcs that point into quoted content. Ordinary reported
    // speech and introductory subordinate clauses keep their parser roles.
    for (const open of parts) {
      const close = closing.get(open.text);
      if (!close || open.i === sent.start || tokens[open.i - 1].lower !== 'that') continue;
      const end = parts.find(t => t.i > open.i && t.text === close)?.i ?? sent.end;
      const outer = parts.find(t => t.i < open.i && t.dep === 'ccomp' &&
        t.head > open.i && t.head < end && finiteHead(t) && hasSubject(t) &&
        !t.children.some(c => c.dep === 'mark'));
      if (outer) recovered.set(outer.i, 'main');
      if (!outer && !parts.some(t => t.i < open.i && t.dep === 'ROOT' && finiteHead(t))) continue;
      for (const inner of tokens.slice(open.i + 1, end)) {
        if (finiteHead(inner)) recovered.set(inner.i, 'subordinate');
      }
    }

    // A clause subject can be attached as the last noun in an object list.
    // Split the noun chain before applying its size budget, and use the
    // same boundary for the second subject and the first verb's object.
    for (const verb of parts) {
      if (recovered.has(verb.i) || verb.children.some(c => c.dep === 'mark' || c.dep === 'agent')) continue;
      const reduced = verb.dep === 'acl' && verb.tag === 'VBN';
      if (!reduced && verb.dep !== 'ccomp') continue;
      const first = reduced ? tokens[tokens[verb.head].head] : tokens[verb.head];
      if (first.dep !== 'ROOT' || !finiteHead(first)) continue;

      // The parser can attach the subject to the object list, the list to
      // the second verb, or just the second verb to the first as a ccomp.
      const firstObject = first.children.find(c => c.dep === 'dobj');
      const parsedSubject = verb.children.find(c => c.dep === 'nsubj');
      const object = firstObject || parsedSubject;
      if (!object || first.i >= object.i || object.i >= verb.i ||
          (reduced && verb.head !== object.i)) continue;
      const gap = tokens.slice(object.i + 1, verb.i);
      const cc = gap.findLast(t => t.dep === 'cc');
      if (!cc || !gap.some(t => t.dep === 'cc' && t.i < cc.i)) continue;
      const subject = firstObject && parsedSubject ? parsedSubject :
        gap.find(t => t.i > cc.i && t.dep === 'conj' && COORD_POS.has(t.pos));
      if (!subject || subject.leftEdge !== cc.i + 1 || subject.rightEdge >= verb.i) continue;
      // Repeated conjunctions alone can simply enumerate nouns modified
      // by one participle. Require independent evidence for a new clause.
      if (reduced && tokens[cc.i - 1].text !== ',' &&
          !(gap.some(t => t.i < cc.i && t.text === ',') && tokens[cc.i + 1].dep === 'det')) continue;
      if (subject !== parsedSubject) {
        let root = subject;
        while (root.dep === 'conj') root = tokens[root.head];
        if (root !== object) continue;
      }
      if (!finiteHead(verb, subject)) continue;
      const intervening = tokens.slice(subject.rightEdge + 1, verb.i);
      if (intervening.some(t => t.head !== verb.i || !['aux', 'auxpass', 'neg', 'advmod'].includes(t.dep))) continue;
      coordination.set(verb.i, { first, object, subject });
      recovered.set(verb.i, 'main');
    }
  }

  // A nominal ROOT followed by a finite passive relative clause is often the
  // model's analysis of an ordinary copular/passive main clause.
  for (const tok of tokens) {
    if (tok.dep !== 'relcl' || !finiteHead(tok) || tok.head < 0) continue;
    const root = tokens[tok.head];
    if (root?.dep !== 'ROOT' || !tok.children.some(c => c.dep === 'nsubjpass' || c.dep === 'nsubj:pass')) continue;
    if (!tok.children.some(c => c.dep === 'mark' || c.tag.startsWith('W'))) recovered.set(tok.i, 'main');
  }

  // Preserve the existing gerund-clause recovery for coordinated participles
  // such as “mixing sand and water produced mud”.
  for (const head of tokens) {
    if (head.tag !== 'VBG' || (head.dep !== 'ROOT' && head.dep !== 'ccomp')) continue;
    const parts = subtreeTokens(doc, head);
    if (parts.some(t => morphHas(t, 'VerbForm', 'Fin') || t.tag === 'MD')) continue;
    if (head.children.some(c => c.dep === 'aux' || c.dep === 'auxpass')) continue;
    const candidates = parts.filter(t =>
      t.i > head.i && t.tag === 'VBN' &&
      t.children.some(c => c.dep === 'npadvmod' && head.i < c.i && c.i < t.i) &&
      !t.children.some(c => c.dep === 'aux' || c.dep === 'auxpass')
    );
    if (candidates.length === 1) recovered.set(candidates[0].i, head.dep === 'ROOT' ? 'main' : 'subordinate');
  }

  return { recovered, coordination };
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

function prepareAndParseBatch(model, texts) {
  const isEs = model.language === 'es';
  const items = new Array(texts.length);
  for (let i = 0; i < texts.length; i++) {
    const text = texts[i];
    if (isEs) {
      const [normalized, mapping] = spanishInput(text);
      items[i] = { text, normalized, mapping, tokens: tokenize(model, normalized) };
    } else {
      const normalized = text.replace(/\u00a0|\u202f/g, ' ');
      items[i] = { text, normalized, mapping: null, tokens: tokenize(model, normalized) };
    }
  }
  runBatchDocs(model, items);
  for (let i = 0; i < items.length; i++) {
    const tokens = items[i].tokens;
    const sents = getSents(tokens);
    for (let s = 0; s < sents.length; s++) {
      for (let k = sents[s].start; k < sents[s].end; k++) tokens[k].sentStartIdx = sents[s].start;
    }
    items[i].doc = { text: items[i].normalized, tokens, sents };
  }
  return items;
}

function buildSpanishBlock(item) {
  const { text, normalized, mapping, doc } = item;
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
  return {
    groups,
    predicates: verbs.sort((a, b) => a.start - b.start),
    sentences: sents.map(s => span(s.startChar, s.endChar)),
    core,
    signals
  };
}

function buildEnglishBlock(item) {
  const { text, doc } = item;
  const { tokens, sents } = doc;
  const span = (start, end, extra = {}) => ({ start, end, text: text.slice(start, end), ...extra });

  const verbs = [];
  const chains = [];
  const mainEntries = [];
  const { recovered, coordination } = recoveredFiniteRoles(doc);

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if ((!recovered.has(token.i) && token.pos !== 'VERB' && token.pos !== 'AUX') ||
        token.dep === 'aux' || token.dep === 'auxpass') continue;
    const chain = [token, ...token.children.filter(c =>
      c.dep === 'aux' || c.dep === 'auxpass' || c.dep === 'prt' || c.dep === 'neg'
    )].sort((a, b) => a.i - b.i);

    let head = token;
    let finite = finiteHead(token, coordination.get(token.i)?.subject);
    while (head.dep === 'conj') {
      head = tokens[head.head];
      if (!finite) finite = finiteHead(head, coordination.get(head.i)?.subject);
    }
    if (chain.some(t => t.tag === 'TO')) finite = false;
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
    else if (finite && recovered.has(head.i)) role = recovered.get(head.i);

    const explanation = chain.map(t => t.text).join(' ');
    chains.push([chain[0].idx, chain[chain.length - 1].endIdx]);
    if (role === 'main') {
      const clauseHead = token.dep === 'relcl' && tokens[token.head]?.dep === 'ROOT' ? tokens[token.head] : token;
      mainEntries.push([clauseHead, token, chain]);
    }
    for (const part of chain) {
      verbs.push(span(part.idx, part.endIdx, { role, chain: explanation }));
    }
  }

  const sentences = sents.map(s => span(s.startChar, s.endChar));
  const boundaries = readingCuts(doc, chains, 'en', coordination);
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

  const core = extractCore(doc, mainEntries, span, 'en', coordination);
  const signals = extractSignals(doc, span, 'en');
  return {
    groups: chunks,
    predicates: verbs.sort((a, b) => a.start - b.start),
    sentences,
    core,
    signals
  };
}

function analyzeSpanish(model, texts) {
  const items = prepareAndParseBatch(model, texts);
  const results = new Array(items.length);
  for (let i = 0; i < items.length; i++) results[i] = buildSpanishBlock(items[i]);
  return { version: VERSIONS.es, language: 'es', blocks: results };
}

function analyzeEnglish(model, texts) {
  const items = prepareAndParseBatch(model, texts);
  const results = new Array(items.length);
  for (let i = 0; i < items.length; i++) results[i] = buildEnglishBlock(items[i]);
  return { version: VERSIONS.en, language: 'en', blocks: results };
}

function analyze(model, texts) {
  if (!model || !VERSIONS[model.language]) {
    throw new Error('Unsupported or unloaded spacy-lite model');
  }
  if (!Array.isArray(texts)) throw new Error('texts must be an array of strings');
  return model.language === 'es' ? analyzeSpanish(model, texts) : analyzeEnglish(model, texts);
}

/* -------------------------------------------------------------------------- */
/* Compact Zero-Copy Worker IPC Codec (Int32Array Transferable + Chain Table) */
/* -------------------------------------------------------------------------- */

const ROLE_TO_ID = { main: 0, subordinate: 1, nonfinite: 2 };
const CORE_TO_ID = { subject: 0, predicate: 1, complement: 2 };
const SIG_TO_ID = { contrast: 0, cause: 1, condition: 2, time: 3, relative: 4, addition: 5 };
const ID_TO_ROLE = ['main', 'subordinate', 'nonfinite'];
const ID_TO_CORE = ['subject', 'predicate', 'complement'];
const ID_TO_SIG = ['contrast', 'cause', 'condition', 'time', 'relative', 'addition'];

function encodeBlocksCompact(blocks) {
  let totalInts = 0;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    totalInts += 5 + b.groups.length * 2 + b.predicates.length * 4 + b.sentences.length * 2 + b.core.length * 3 + b.signals.length * 3;
  }
  const buf = new Int32Array(totalInts);
  const chainStrings = [];
  let p = 0;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    buf[p++] = b.groups.length;
    buf[p++] = b.predicates.length;
    buf[p++] = b.sentences.length;
    buf[p++] = b.core.length;
    buf[p++] = b.signals.length;
    for (let k = 0; k < b.groups.length; k++) { buf[p++] = b.groups[k].start; buf[p++] = b.groups[k].end; }
    for (let k = 0; k < b.predicates.length; k++) {
      const v = b.predicates[k];
      const ci = chainStrings.length;
      chainStrings.push(v.chain);
      buf[p++] = v.start; buf[p++] = v.end; buf[p++] = ROLE_TO_ID[v.role]; buf[p++] = ci;
    }
    for (let k = 0; k < b.sentences.length; k++) { buf[p++] = b.sentences[k].start; buf[p++] = b.sentences[k].end; }
    for (let k = 0; k < b.core.length; k++) { const c = b.core[k]; buf[p++] = c.start; buf[p++] = c.end; buf[p++] = CORE_TO_ID[c.role]; }
    for (let k = 0; k < b.signals.length; k++) { const s = b.signals[k]; buf[p++] = s.start; buf[p++] = s.end; buf[p++] = SIG_TO_ID[s.kind]; }
  }
  return { buf, chainStrings };
}

function decodeCompactBlocks(texts, buf, chainStrings) {
  const out = new Array(texts.length);
  let p = 0;
  for (let i = 0; i < texts.length; i++) {
    const text = texts[i];
    const nG = buf[p++], nV = buf[p++], nS = buf[p++], nC = buf[p++], nSg = buf[p++];
    const groups = new Array(nG);
    for (let k = 0; k < nG; k++) { const a = buf[p++], b = buf[p++]; groups[k] = { start: a, end: b, text: text.slice(a, b) }; }
    const predicates = new Array(nV);
    for (let k = 0; k < nV; k++) {
      const a = buf[p++], b = buf[p++], r = buf[p++], ci = buf[p++];
      predicates[k] = { start: a, end: b, text: text.slice(a, b), role: ID_TO_ROLE[r], chain: chainStrings[ci] };
    }
    const sentences = new Array(nS);
    for (let k = 0; k < nS; k++) { const a = buf[p++], b = buf[p++]; sentences[k] = { start: a, end: b, text: text.slice(a, b) }; }
    const core = new Array(nC);
    for (let k = 0; k < nC; k++) { const a = buf[p++], b = buf[p++], r = buf[p++]; core[k] = { start: a, end: b, text: text.slice(a, b), role: ID_TO_CORE[r] }; }
    const signals = new Array(nSg);
    for (let k = 0; k < nSg; k++) { const a = buf[p++], b = buf[p++], r = buf[p++]; signals[k] = { start: a, end: b, text: text.slice(a, b), kind: ID_TO_SIG[r] }; }
    out[i] = { groups, predicates, sentences, core, signals };
  }
  return out;
}

function analyzeCompact(model, texts) {
  return encodeBlocksCompact(analyze(model, texts).blocks);
}

const yieldTick = () => new Promise(resolve => (typeof setImmediate === 'function' ? setImmediate(resolve) : setTimeout(resolve, 0)));

async function analyzeAsync(model, texts, options = {}) {
  if (!model || !VERSIONS[model.language]) {
    throw new Error('Unsupported or unloaded spacy-lite model');
  }
  if (!Array.isArray(texts)) throw new Error('texts must be an array of strings');
  const { signal, onProgress, chunkSize = 12 } = options;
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
  detectBackend,
  buildWasmKernels,
  packModelFromRawBytes,
  serializePackedModel,
  deserializePackedModel,
  createRuntimeFromPacked,
  loadModelFromRawBytes,
  loadModelFromGzipBytes,
  loadModelFromFile,
  parseDoc,
  analyze,
  analyzeAsync,
  analyzeCompact,
  encodeBlocksCompact,
  decodeCompactBlocks,
  _internals: {
    murmurHash64A,
    hashString64,
    getStringId,
    murmurHash3_x86_128_uint64,
    wordShape,
    tokenize,
    spanishInput,
    probeSimd128,
    probeRelaxedFma,
    packW8,
    packMaxout3W8,
    gunzipBytes
  }
};
  return module.exports;
};
const spacyLite = __spacyLiteFactory();
// === END SPACY-LITE ===

const TYPE = 'english-reading-assistant';
const VERSION = 'spacy-en-sm-3.8.0-r14';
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
const SKIP = 'code,pre,script,style,math,.math,.internal-embed,.frontmatter,.metadata-container,button,svg,.footnote-link';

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

const COMPACT_ROLE_TO_ID = { main: 0, subordinate: 1, nonfinite: 2 };
const COMPACT_ID_TO_ROLE = ['main', 'subordinate', 'nonfinite'];
const COMPACT_CORE_TO_ID = { subject: 0, predicate: 1, complement: 2 };
const COMPACT_ID_TO_CORE = ['subject', 'predicate', 'complement'];
const COMPACT_SIG_TO_ID = { contrast: 0, cause: 1, condition: 2, time: 3, relative: 4, addition: 5 };
const COMPACT_ID_TO_SIG = ['contrast', 'cause', 'condition', 'time', 'relative', 'addition'];

function validBlock(block, text) {
  if (!block || typeof text !== 'string') return false;
  return ['groups', 'predicates', 'sentences', 'core', 'signals'].every(key => {
    if (!Array.isArray(block[key])) return false;
    let end = 0;
    return block[key].every(s => {
      const ok = Number.isInteger(s.start) && Number.isInteger(s.end) && s.start >= end && s.end > s.start && s.end <= text.length && text.slice(s.start, s.end) === s.text
        && (key !== 'predicates' || ROLES[s.role])
        && (key !== 'core' || CORE_ROLES[s.role])
        && (key !== 'signals' || SIGNAL_LABELS[s.kind]);
      end = s.end;
      return !!ok;
    });
  });
}

function valid(result, texts, language = 'en', expectedVersion = null) {
  if (!Object.hasOwn(VERSIONS, language)) return false;
  const want = expectedVersion || VERSIONS[language];
  if (result?.version !== want || (result.language || 'en') !== language || !Array.isArray(result.blocks) || result.blocks.length !== texts.length) return false;
  return result.blocks.every((block, i) => validBlock(block, texts[i]));
}

function packBlockCompact(block) {
  const g = [], p = [], chains = [], chainMap = new Map(), s = [], c = [], sg = [];
  for (const x of block.groups) g.push(x.start, x.end);
  for (const x of block.predicates) {
    let ci = chainMap.get(x.chain);
    if (ci === undefined) { ci = chains.length; chains.push(x.chain); chainMap.set(x.chain, ci); }
    p.push(x.start, x.end, COMPACT_ROLE_TO_ID[x.role], ci);
  }
  for (const x of block.sentences) s.push(x.start, x.end);
  for (const x of block.core) c.push(x.start, x.end, COMPACT_CORE_TO_ID[x.role]);
  for (const x of block.signals) sg.push(x.start, x.end, COMPACT_SIG_TO_ID[x.kind]);
  return [g, p, chains, s, c, sg];
}

function unpackBlockCompact(packed, text) {
  if (!Array.isArray(packed) || packed.length !== 6) return null;
  const [g, p, chains, s, c, sg] = packed;
  if (!Array.isArray(g) || !Array.isArray(p) || !Array.isArray(chains) || !Array.isArray(s) || !Array.isArray(c) || !Array.isArray(sg)) return null;
  const groups = [], predicates = [], sentences = [], core = [], signals = [];
  for (let i = 0; i < g.length; i += 2) groups.push({ start: g[i], end: g[i + 1], text: text.slice(g[i], g[i + 1]) });
  for (let i = 0; i < p.length; i += 4) predicates.push({ start: p[i], end: p[i + 1], text: text.slice(p[i], p[i + 1]), role: COMPACT_ID_TO_ROLE[p[i + 2]], chain: chains[p[i + 3]] });
  for (let i = 0; i < s.length; i += 2) sentences.push({ start: s[i], end: s[i + 1], text: text.slice(s[i], s[i + 1]) });
  for (let i = 0; i < c.length; i += 3) core.push({ start: c[i], end: c[i + 1], text: text.slice(c[i], c[i + 1]), role: COMPACT_ID_TO_CORE[c[i + 2]] });
  for (let i = 0; i < sg.length; i += 3) signals.push({ start: sg[i], end: sg[i + 1], text: text.slice(sg[i], sg[i + 1]), kind: COMPACT_ID_TO_SIG[sg[i + 2]] });
  return { groups, predicates, sentences, core, signals };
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

const GROUP_EDGE_TRIM = /[\s\p{P}\p{S}]/u;
const GROUP_ERA_ABBR_END = /(?:^|[\s(\["“‘])(?:B\.C\.E\.|B\.C\.|A\.D\.|C\.E\.)$/;
const GROUP_OPEN_PAIR = { '(': ')', '[': ']', '{': '}', '“': '”', '‘': '’', '«': '»' };
const GROUP_CLOSE_PAIR = { ')': '(', ']': '[', '}': '{', '”': '“', '’': '‘', '»': '«' };

function countCharInRange(str, ch, from, to) {
  let n = 0;
  for (let i = from; i < to; i++) if (str[i] === ch) n++;
  return n;
}

function trimGroupSpan(group) {
  const text = group?.text || '';
  const len = text.length;
  let firstWord = 0;
  while (firstWord < len && GROUP_EDGE_TRIM.test(text[firstWord])) firstWord++;
  let lastWord = len;
  while (lastWord > firstWord && GROUP_EDGE_TRIM.test(text[lastWord - 1])) lastWord--;

  let a = 0, b = len;
  while (a < b && GROUP_EDGE_TRIM.test(text[a])) {
    const ch = text[a];
    if (/[$€£¥₩₹¢+#]/.test(ch) && a + 1 < b && /\d/.test(text[a + 1])) break;
    const closer = GROUP_OPEN_PAIR[ch];
    if (closer && a + 1 < lastWord && countCharInRange(text, closer, a + 1, lastWord) > countCharInRange(text, ch, a + 1, lastWord)) break;
    a++;
  }
  while (b > a && GROUP_EDGE_TRIM.test(text[b - 1])) {
    const ch = text[b - 1];
    if (/[%‰°]/.test(ch) && b - 2 >= a && /\d/.test(text[b - 2])) break;
    if (ch === '.' && GROUP_ERA_ABBR_END.test(text.slice(a, b))) break;
    const opener = GROUP_CLOSE_PAIR[ch];
    if (opener && countCharInRange(text, opener, a, b - 1) > countCharInRange(text, ch, a, b - 1)) break;
    b--;
  }
  let boundary = -1;
  if (a < b) {
    let k = a;
    while (k > 0 && !/\s/.test(text[k - 1])) k--;
    boundary = group.start + k;
  }
  return { start: group.start + a, end: group.start + b, boundary };
}

function decorate(el, block, blockId) {
  const trimmed = block.groups.map(trimGroupSpan);
  const starts = trimmed.map(t => t.start);
  const ends = trimmed.map(t => t.end);
  const boundaries = trimmed.map((t, idx) => (idx > 0 ? t.boundary : -1));
  const core = block.core || [];
  const signals = block.signals || [];
  const points = [...new Set([
    0,
    ...block.groups.flatMap(s => [s.start, s.end]),
    ...starts, ...ends,
    ...boundaries.filter(x => x >= 0),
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
      boundary: boundaries[g] ?? -1,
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
      const hasGroupStart = !!(segment && segment.boundary >= pos && segment.boundary < stop);
      if (!segment || (segment.group < 0 && !segment.pred && !segment.core && !segment.signal && !hasGroupStart)) {
        fragment.append(el.ownerDocument.createTextNode(text));
        pos = stop;
        continue;
      }
      const tips = [];
      if (segment.pred) tips.push(`${ROLES[segment.pred.role]} · ${segment.pred.chain}`);
      if (segment.core && !segment.pred) tips.push(`主干${CORE_ROLES[segment.core.role]}`);
      if (segment.signal) tips.push(`${SIGNAL_LABELS[segment.signal.kind]} · ${segment.signal.text}`);
      const appendMark = value => {
        if (!value) return;
        const mark = el.ownerDocument.createElement('span');
        mark.className = 'era-mark';
        mark.textContent = value;
        mark.dataset.sentence = segment.sentence;
        if (segment.group >= 0) mark.dataset.group = String(segment.group);
        if (groupStartPending) {
          mark.dataset.groupStart = 'true';
          groupStartPending = false;
        }
        if (segment.pred) mark.dataset.role = segment.pred.role;
        if (segment.core) mark.dataset.core = segment.core.role;
        if (segment.signal) mark.dataset.signal = segment.signal.kind;
        if (tips.length) mark.title = tips.join(' / ');
        fragment.append(mark);
      };
      let groupStartPending = hasGroupStart;
      const appendRaw = value => {
        if (!value) return;
        if (groupStartPending) {
          const edge = el.ownerDocument.createElement('span');
          edge.className = 'era-mark';
          edge.textContent = value;
          edge.dataset.sentence = segment.sentence;
          edge.dataset.groupStart = 'true';
          fragment.append(edge);
          groupStartPending = false;
        } else {
          fragment.append(el.ownerDocument.createTextNode(value));
        }
      };
      // Keep whitespace and punctuation as plain text so phrasing fills and
      // spine weight never bleed into the gaps between words or onto commas.
      let rawStart = 0;
      for (let k = 0; k < text.length; k++) {
        const ch = text[k];
        const adjacentWord = k > 0 && k + 1 < text.length && /[\p{L}\p{N}]/u.test(text[k - 1]) && /[\p{L}\p{N}]/u.test(text[k + 1]);
        const punctuation = /\p{P}/u.test(ch);
        const keepInternalPunctuation = punctuation && adjacentWord && (ch === "'" || ch === '’' || ch === '-' || ch === '–');
        const raw = /\s/u.test(ch) || (punctuation && !keepInternalPunctuation);
        if (!raw) continue;
        appendMark(text.slice(rawStart, k));
        appendRaw(ch);
        rawStart = k + 1;
      }
      appendMark(text.slice(rawStart));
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
    this.elToBlockId = new WeakMap();
    this.decorateObserver = null;
    this.detailMarks = [];
    this._textIndex = null;
    this.searchHits = null;
    this.searchTextRef = null;
    this.scrollRaf = 0;
    this.inspectedSentence = null;
    this.tooltipWarmUntil = 0;
    this.scope = new Scope(this.app.scope);
    this.scope.register(['Mod'], 'f', () => { this.openSearch(); return false; });
  }

  invalidateTextIndex() {
    this._textIndex = null;
    this.searchHits = null;
    this.searchTextRef = null;
  }

  disconnectDecorateObserver() {
    this.decorateObserver?.disconnect?.();
    this.decorateObserver = null;
  }

  cancelScrollRaf() {
    if (!this.scrollRaf) return;
    const cancel = this.article?.ownerDocument?.defaultView?.cancelAnimationFrame || clearTimeout;
    cancel(this.scrollRaf);
    this.scrollRaf = 0;
  }

  ensureBlockDecorated(blockId) {
    const entry = this.blockData?.get(blockId);
    if (!entry || entry.decorated || !entry.block || !entry.el?.isConnected) return;
    entry.decorated = true;
    this.decorateObserver?.unobserve?.(entry.el);
    decorate(entry.el, entry.block, blockId);
  }

  ensureElementDecorated(node) {
    if (!node || !this.elToBlockId) return;
    const directId = this.elToBlockId.get(node);
    if (directId !== undefined) { this.ensureBlockDecorated(directId); return; }
    if (node.nodeType === 1 && typeof node.querySelectorAll === 'function') {
      for (const el of node.querySelectorAll('p,li,td,th')) {
        const id = this.elToBlockId.get(el);
        if (id !== undefined) this.ensureBlockDecorated(id);
      }
    }
  }

  getTextIndex() {
    if (this._textIndex) return this._textIndex;
    const content = this.article.childNodes.length === 1 && this.article.firstChild?.classList?.contains('era-content')
      ? this.article.firstChild
      : this.article;
    const parts = [];
    const children = [];
    let offset = 0;
    for (let cn = content.firstChild; cn; cn = cn.nextSibling) {
      const t = cn.textContent || '';
      children.push({ node: cn, start: offset, end: offset + t.length });
      parts.push(t);
      offset += t.length;
    }
    this._textIndex = { text: parts.join(''), children };
    return this._textIndex;
  }

  findChildAtOffset(children, pos) {
    let lo = 0, hi = children.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const c = children[mid];
      if (pos < c.start) hi = mid - 1;
      else if (pos >= c.end) lo = mid + 1;
      else return c;
    }
    return null;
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
    this.cancelScrollRaf();
    this.disconnectDecorateObserver();
    this.invalidateTextIndex();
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
    if (target) {
      let sib = target.el.nextElementSibling;
      for (let k = 0; k < 6 && sib; k++, sib = sib.nextElementSibling) this.ensureElementDecorated?.(sib);
      target.el.scrollIntoView({ block: 'start' });
      this.app.workspace.trigger('markdown-scroll', this);
    }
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
    this.cancelScrollRaf();
    this.disconnectDecorateObserver();
    this.invalidateTextIndex();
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
    this.cancelScrollRaf();
    this.disconnectDecorateObserver();
    this.invalidateTextIndex();
    this.previewGeneration = (this.previewGeneration || 0) + 1;
    this.worker?.kill(); this.worker = null; this.analysisTask = null; this.analysisReady = false;
    this.blockData = new Map();
    this.elToBlockId = new WeakMap();
    this.detailMarks = [];
    this.inspectedSentence = null;
    if (this.article) this.clearSearchHighlight();
    this.searchHighlight = null;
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
      this.hideSelectionPopover();
      if (this.scrollRaf) return;
      const raf = this.article.ownerDocument.defaultView?.requestAnimationFrame || (fn => setTimeout(fn, 16));
      this.scrollRaf = raf(() => {
        this.scrollRaf = 0;
        if (!this.article?.isConnected) return;
        this.updateProgress();
        this.app.workspace.trigger('markdown-scroll', this);
      });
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
    this.invalidateTextIndex();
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
    this.disconnectDecorateObserver?.();
    this.clearSentence(); this.clearSearchHighlight();
    for (const mark of this.article.querySelectorAll('.era-mark')) mark.replaceWith(...mark.childNodes);
    this.article.normalize();
    this.article.classList.remove('era-colors');
    this.invalidateTextIndex?.();
    this.lastWordRange = null; this.analysisReady = false; this.blockData = new Map(); this.elToBlockId = new WeakMap(); this.detailMarks = [];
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
      this.disconnectDecorateObserver();
      if (this.article.querySelector('.era-mark')) {
        for (const mark of this.article.querySelectorAll('.era-mark')) mark.replaceWith(...mark.childNodes);
        this.article.normalize();
        this.invalidateTextIndex();
      }
      const elements = [...this.article.querySelectorAll('p,li,td,th')].filter(el => !el.closest(SKIP) && !el.querySelector('p,li,table,pre') && /\p{Script=Latin}/u.test(el.textContent));
      const texts = elements.map(el => textNodes(el).map(n => n.data).join(''));
      if (!texts.length) { this.analysisReady = true; this.syncLensUI(true); return; }

      // 1. Load compact per-block content-addressed cache (b2), falling back once to legacy full-doc cache
      const blockHashes = texts.map(t => hash(t).slice(0, 16));
      const fileCacheId = hash(`${this.file?.path || ''}\0${language}\0${expectedVersion}`).slice(0, 24);
      const compactCachePath = `${this.plugin.manifest.dir}/cache/b2-${fileCacheId}.json`;
      const blocks = new Array(elements.length).fill(null);
      let loadedFromCompact = false;
      let cacheHits = 0;

      if (await this.app.vault.adapter.exists(compactCachePath)) {
        try {
          const parsed = JSON.parse(await this.app.vault.adapter.read(compactCachePath));
          if (parsed?.format === 'era-blocks-v2' && parsed.version === expectedVersion && parsed.language === language && parsed.blocks && typeof parsed.blocks === 'object') {
            loadedFromCompact = true;
            for (let i = 0; i < elements.length; i++) {
              const rawPacked = parsed.blocks[blockHashes[i]];
              if (!rawPacked) continue;
              const inflated = unpackBlockCompact(rawPacked, texts[i]);
              if (inflated && validBlock(inflated, texts[i])) {
                blocks[i] = inflated;
                cacheHits++;
              }
            }
          }
        } catch { /* Rebuild corrupt compact cache silently. */ }
      }
      if (generation !== this.generation || this.stale) return;

      if (!loadedFromCompact && cacheHits === 0) {
        const legacyPath = `${this.plugin.manifest.dir}/cache/${analysisKey(texts, language, engine)}.json`;
        if (await this.app.vault.adapter.exists(legacyPath)) {
          try {
            const legacy = JSON.parse(await this.app.vault.adapter.read(legacyPath));
            if (valid(legacy, texts, language, expectedVersion)) {
              for (let i = 0; i < elements.length; i++) { blocks[i] = legacy.blocks[i]; cacheHits++; }
            }
          } catch { /* Ignore corrupt legacy cache. */ }
        }
      }
      if (generation !== this.generation || this.stale) return;

      // 2. Identify viewport-priority blocks (~6-10 visible blocks + bottom buffer)
      const artRect = this.article.getBoundingClientRect();
      const hasLayout = artRect && artRect.height > 0;
      const vpSet = new Set();
      if (hasLayout) {
        for (let i = 0; i < elements.length; i++) {
          const r = elements[i].getBoundingClientRect();
          if (r.top <= artRect.bottom + 600 && r.bottom >= artRect.top - 200) {
            vpSet.add(i);
            if (vpSet.size >= 16) break;
          } else if (vpSet.size > 0 && r.top > artRect.bottom + 600) break;
        }
      }
      if (!vpSet.size) {
        for (let i = 0; i < Math.min(8, elements.length); i++) vpSet.add(i);
      }

      this.blockData = new Map();
      this.elToBlockId = new WeakMap();
      for (let i = 0; i < elements.length; i++) {
        this.elToBlockId.set(elements[i], i);
        if (blocks[i]) this.blockData.set(i, { el: elements[i], block: blocks[i], decorated: false });
      }

      // Lazy IntersectionObserver for off-screen blocks (800px lookahead margin)
      const IO = this.article.ownerDocument.defaultView?.IntersectionObserver || (typeof IntersectionObserver === 'function' ? IntersectionObserver : null);
      if (IO && hasLayout) {
        this.decorateObserver = new IO(entries => {
          if (generation !== this.generation || this.stale) return;
          for (let k = 0; k < entries.length; k++) {
            const ioEntry = entries[k];
            if (!ioEntry.isIntersecting) continue;
            const id = this.elToBlockId.get(ioEntry.target);
            if (id !== undefined) this.ensureBlockDecorated(id);
          }
        }, { root: this.article, rootMargin: '800px 0px' });
      }

      const runSlice = async (indices, priority) => {
        const sliceTexts = indices.map(i => texts[i]);
        let res;
        try {
          res = await this.plugin.runAnalyzer(sliceTexts, child => this.worker = child, language, { priority });
        } finally {
          if (generation === this.generation) this.worker = null;
        }
        if (generation !== this.generation || this.stale) return false;
        if (!valid(res, sliceTexts, language, expectedVersion)) throw Error('分析结果与正文区间不一致，已跳过标色。');
        for (let k = 0; k < indices.length; k++) {
          const idx = indices[k];
          blocks[idx] = res.blocks[k];
          this.blockData.set(idx, { el: elements[idx], block: res.blocks[k], decorated: false });
        }
        return true;
      };

      // 3. Stage 1 (Viewport-first): compute missing visible blocks & reveal colors immediately!
      const vpMiss = [];
      for (const i of vpSet) {
        if (blocks[i]) this.ensureBlockDecorated(i);
        else vpMiss.push(i);
      }
      if (vpMiss.length) {
        try {
          const ok = await runSlice(vpMiss, 'viewport');
          if (!ok) return;
        } catch (err) {
          if (err && (err.code === 'PACK_MISSING' || err.code === 'CLOUD_UNCONFIGURED')) {
            if (generation === this.generation) this.showPackPrompt(err);
            return;
          }
          throw err;
        }
        for (const i of vpMiss) this.ensureBlockDecorated(i);
      }
      if (generation !== this.generation || this.stale) return;
      this.analysisReady = true;
      this.syncLensUI(true);

      // 4. Stage 2 (Background): compute remaining off-screen blocks cleanly in parallel without blocking first paint!
      const bgMiss = [];
      for (let i = 0; i < elements.length; i++) {
        if (!blocks[i]) bgMiss.push(i);
      }
      if (bgMiss.length) {
        try {
          const ok = await runSlice(bgMiss, 'background');
          if (!ok) return;
        } catch (err) {
          if (err && (err.code === 'PACK_MISSING' || err.code === 'CLOUD_UNCONFIGURED')) {
            if (generation === this.generation) this.showPackPrompt(err);
            return;
          }
          throw err;
        }
      }
      if (generation !== this.generation || this.stale) return;

      // 5. Observe off-screen blocks (decorate any that scrolled into view while background ran)
      if (this.decorateObserver) {
        const curRect = this.article.getBoundingClientRect();
        for (let i = 0; i < elements.length; i++) {
          const entry = this.blockData.get(i);
          if (!entry || entry.decorated) continue;
          const r = elements[i].getBoundingClientRect();
          if (r.top <= curRect.bottom + 800 && r.bottom >= curRect.top - 800) {
            this.ensureBlockDecorated(i);
          } else {
            this.decorateObserver.observe(elements[i]);
          }
        }
      } else {
        let sliceStart = performance.now();
        for (let i = 0; i < elements.length; i++) {
          if (generation !== this.generation || this.stale) return;
          this.ensureBlockDecorated(i);
          if (performance.now() - sliceStart > 8) { await yieldUI(); sliceStart = performance.now(); }
        }
      }

      // 6. Persist compact per-block cache asynchronously (never blocks reading UI!)
      if (vpMiss.length || bgMiss.length || !loadedFromCompact) {
        const packedMap = Object.create(null);
        for (let i = 0; i < elements.length; i++) {
          if (blocks[i]) packedMap[blockHashes[i]] = packBlockCompact(blocks[i]);
        }
        const payload = JSON.stringify({ format: 'era-blocks-v2', version: expectedVersion, language, blocks: packedMap });
        const cacheDir = `${this.plugin.manifest.dir}/cache`;
        this.plugin.mkdir(cacheDir)
          .then(() => this.app.vault.adapter.write(compactCachePath, payload))
          .catch(() => {});
      }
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
    if (this.detailMarks?.length) {
      for (let i = 0; i < this.detailMarks.length; i++) delete this.detailMarks[i].dataset.detail;
      this.detailMarks = [];
    } else {
      for (const mark of this.article?.querySelectorAll('[data-detail]') || []) delete mark.dataset.detail;
    }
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
    const dash = sentenceId.indexOf('-');
    const blockId = dash > 0 ? Number(sentenceId.slice(0, dash)) : NaN;
    if (Number.isInteger(blockId)) this.ensureBlockDecorated(blockId);
    const scopeRoot = Number.isInteger(blockId) && this.blockData?.get(blockId)?.el ? this.blockData.get(blockId).el : this.article;
    const marks = [...scopeRoot.querySelectorAll(`[data-sentence="${CSS.escape(sentenceId)}"]`)];
    if (!marks.length) return;
    for (let i = 0; i < marks.length; i++) marks[i].dataset.detail = 'true';
    this.detailMarks = marks;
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
    const pos = prefix.toString().length, text = this.getTextIndex().text;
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
  // One static highlight name per window (styled in styles.css); only the view that set it may clear it.
  clearSearchHighlight() {
    const registry = this.article.ownerDocument.defaultView.CSS?.highlights;
    if (registry && this.searchHighlight && registry.get('era-search') === this.searchHighlight) registry.delete('era-search');
    this.searchHighlight = null;
  }

  findText(direction) {
    const query = this.searchInput.value;
    const { text, children } = this.getTextIndex();
    let hits;
    if (this.searchQuery === query && this.searchHits && this.searchTextRef === text) {
      hits = this.searchHits;
    } else {
      hits = [];
      if (query) {
        const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        for (const match of text.matchAll(pattern)) hits.push({ start: match.index, end: match.index + match[0].length });
      }
      this.searchHits = hits;
      this.searchTextRef = text;
    }
    this.searchIndex = !direction || this.searchQuery !== query ? 0 : ((this.searchIndex || 0) + direction + hits.length) % hits.length;
    this.searchQuery = query;
    if (!hits.length) {
      this.clearSearchHighlight();
      this.searchCount.textContent = query ? '0' : '';
      this.findPrevious.disabled = this.findNext.disabled = true;
      return;
    }
    const hit = hits[this.searchIndex];
    const targetChild = this.findChildAtOffset(children, hit.start);
    if (targetChild) this.ensureElementDecorated(targetChild.node);
    const range = this.textRange(hit.start, hit.end), win = this.article.ownerDocument.defaultView;
    range.startContainer.parentElement.scrollIntoView({ block: 'center' });
    if (win.CSS?.highlights && win.Highlight) {
      this.searchHighlight = new win.Highlight(range);
      win.CSS.highlights.set('era-search', this.searchHighlight);
    }
    this.searchCount.textContent = `${this.searchIndex + 1} / ${hits.length}`;
    this.findPrevious.disabled = this.findNext.disabled = false;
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
    const { text, children } = this.getTextIndex();
    const prefix = range.cloneRange(); prefix.selectNodeContents(this.article); prefix.setEnd(range.startContainer, range.startOffset);
    const start = prefix.toString().length + selected.length - selected.trimStart().length;
    const end = start + quote.length;
    range = this.textRange(start, end);
    const blocked = `${SKIP},a`;
    if ([range.startContainer, range.endContainer].some(n => (n.nodeType === 1 ? n : n.parentElement)?.closest(blocked)) || range.cloneContents().querySelector(blocked)) throw Error('已有链接、代码、公式和嵌入内容不能重复标词。');
    if (wordPart(text[start - 1] || '') || wordPart(text[end] || '')) throw Error('请选择完整单词。');
    const cStart = this.findChildAtOffset(children, start);
    const cEnd = this.findChildAtOffset(children, end - 1);
    const blockEntry = cStart && cEnd && cStart.node === cEnd.node && cStart.node.nodeType === 1 ? cStart : null;
    return { quote, start, end, text, blockEl: blockEntry?.node || null, blockStart: blockEntry?.start ?? -1 };
  }

  async _probeMarkdownSource(mdSource, candidatesInScope, quote, expectedPlain, targetStart, targetEnd, file) {
    const key = randomUUID(), marker = (id, edge) => `\uE000${key}:${id}:${edge}\uE001`;
    let probeRaw = '', previous = 0;
    for (let i = 0; i < candidatesInScope.length; i++) {
      const c = candidatesInScope[i];
      probeRaw += mdSource.slice(previous, c.localStart) + marker(i, 's') + quote + marker(i, 'e');
      previous = c.localEnd;
    }
    probeRaw += mdSource.slice(previous);
    const probe = this.article.ownerDocument.createElement('div'), child = new Component(); child.load();
    try {
      await MarkdownRenderer.render(this.app, probeRaw, probe, file.path, child);
      const text = probe.textContent, pattern = new RegExp(`\uE000${key}:(\\d+):([se])\uE001`, 'g'), positions = new Map();
      let plain = '', last = 0;
      for (const m of text.matchAll(pattern)) {
        plain += text.slice(last, m.index); last = m.index + m[0].length;
        const id = Number(m[1]), item = positions.get(id) || {};
        if (item[m[2]] !== undefined) return { status: 'duplicate' };
        item[m[2]] = plain.length; positions.set(id, item);
      }
      plain += text.slice(last);
      if (plain !== expectedPlain) return { status: 'mismatch' };
      const hits = [...positions].filter(([, p]) => p.s === targetStart && p.e === targetEnd);
      if (hits.length !== 1) return { status: 'ambiguous' };
      return { status: 'ok', offset: candidatesInScope[hits[0][0]].rawStart };
    } finally { child.unload(); }
  }

  async sourcePosition(selected, raw, file) {
    const cache = this.app.metadataCache.getFileCache(file);
    const candidates = linkCandidates(raw, selected.quote, cache);
    if (!candidates.length) throw Error('这段选文无法安全映射到源文件。');

    // Fast path: probe ONLY the single Markdown section (~500B) when the block text is uniquely identifiable in the article!
    if (selected.blockEl && selected.blockStart >= 0 && Array.isArray(cache?.sections) && cache.sections.length > 0) {
      const blockText = selected.blockEl.textContent || '';
      const localStart = selected.start - selected.blockStart;
      const localEnd = selected.end - selected.blockStart;
      const isUniqueBlock = blockText.length >= 16
        && selected.text.indexOf(blockText) === selected.blockStart
        && selected.text.indexOf(blockText, selected.blockStart + 1) === -1;
      if (isUniqueBlock && localStart >= 0 && localEnd <= blockText.length && blockText.slice(localStart, localEnd) === selected.quote) {
        const expectedRatio = selected.text.length ? selected.blockStart / selected.text.length : 0;
        const secCandidates = [];
        for (let s = 0; s < cache.sections.length; s++) {
          const sec = cache.sections[s];
          if (['yaml', 'code', 'html'].includes(sec.type)) continue;
          const sStart = sec.position?.start?.offset, sEnd = sec.position?.end?.offset;
          if (!Number.isInteger(sStart) || !Number.isInteger(sEnd) || sEnd <= sStart) continue;
          const inSec = [];
          for (let i = 0; i < candidates.length; i++) {
            const c = candidates[i];
            if (c.start >= sStart && c.end <= sEnd) {
              inSec.push({ rawStart: c.start, localStart: c.start - sStart, localEnd: c.end - sStart });
            }
          }
          if (!inSec.length) continue;
          const rawSec = raw.slice(sStart, sEnd);
          const stripped = rawSec.replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1').replace(/\[\[([^\]]+)\]\]/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`~]/g, '');
          const anchor = blockText.slice(Math.max(0, localStart - 16), Math.min(blockText.length, localEnd + 16)).trim();
          const score = (anchor && stripped.includes(anchor) ? 0 : 1) + Math.abs((sStart / Math.max(1, raw.length)) - expectedRatio);
          secCandidates.push({ rawSec, inSec, score });
        }
        secCandidates.sort((a, b) => a.score - b.score);
        // Probe at most top 2 candidate sections (~500B each); any mismatch/ambiguity cleanly falls back to full-document probe!
        for (let t = 0; t < Math.min(2, secCandidates.length); t++) {
          const sc = secCandidates[t];
          const fastRes = await this._probeMarkdownSource(sc.rawSec, sc.inSec, selected.quote, blockText, localStart, localEnd, file);
          if (fastRes.status === 'ok') return fastRes.offset;
          if (fastRes.status === 'duplicate') throw Error('选文存在重复渲染，未修改源文件。');
        }
      }
    }

    // Exact full-document fallback (handles duplicate paragraphs, cross-section selections, embeds, or missing metadataCache.sections)
    const fmLen = raw.match(/^\uFEFF?---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*(?:\r?\n|$)/)?.[0].length || 0;
    const bodyRaw = raw.slice(fmLen);
    const fullCands = candidates
      .filter(c => c.start >= fmLen)
      .map(c => ({ rawStart: c.start, localStart: c.start - fmLen, localEnd: c.end - fmLen }));
    const res = await this._probeMarkdownSource(bodyRaw, fullCands, selected.quote, selected.text, selected.start, selected.end, file);
    if (res.status === 'duplicate') throw Error('选文存在重复渲染，未修改源文件。');
    if (res.status === 'mismatch') throw Error('显示与源文件映射不一致，未修改源文件。');
    if (res.status !== 'ok') throw Error('无法唯一确认选中位置，未修改源文件。');
    return res.offset;
  }

  _locateTextPoint(root, baseOffset, targetOffset, isEnd) {
    if (root.nodeType === 3) {
      const len = root.length;
      if (isEnd ? (baseOffset + len >= targetOffset && baseOffset < targetOffset) : (baseOffset + len > targetOffset)) {
        return { node: root, offset: targetOffset - baseOffset };
      }
      return null;
    }
    const walker = this.article.ownerDocument.createTreeWalker(root, 4);
    let off = baseOffset;
    for (let n; (n = walker.nextNode());) {
      const next = off + n.length;
      if (isEnd ? (next >= targetOffset && off < targetOffset) : (next > targetOffset)) {
        return { node: n, offset: targetOffset - off };
      }
      off = next;
    }
    return null;
  }

  textRange(start, end) {
    const { children } = this.getTextIndex();
    const c1 = this.findChildAtOffset(children, start);
    const c2 = this.findChildAtOffset(children, Math.max(start, end - 1));
    if (!c1 || !c2) throw Error('选区已变化，请重新选择。');
    let firstPt = null, lastPt = null;
    if (c1.node === c2.node) {
      if (c1.node.nodeType === 3) {
        firstPt = { node: c1.node, offset: start - c1.start };
        lastPt = { node: c1.node, offset: end - c1.start };
      } else {
        const walker = this.article.ownerDocument.createTreeWalker(c1.node, 4);
        let off = c1.start;
        for (let n; (n = walker.nextNode());) {
          const next = off + n.length;
          if (!firstPt && next > start) firstPt = { node: n, offset: start - off };
          if (next >= end && off < end) { lastPt = { node: n, offset: end - off }; break; }
          off = next;
        }
      }
    } else {
      firstPt = this._locateTextPoint(c1.node, c1.start, start, false);
      lastPt = this._locateTextPoint(c2.node, c2.start, end, true);
    }
    if (!firstPt || !lastPt) throw Error('选区已变化，请重新选择。');
    const range = this.article.ownerDocument.createRange();
    range.setStart(firstPt.node, firstPt.offset);
    range.setEnd(lastPt.node, lastPt.offset);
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
      const scroll = this.article.scrollTop, anchors = [], nodes = [];
      const walkRoot = selected.blockEl?.isConnected ? selected.blockEl : this.article;
      let offset = selected.blockEl?.isConnected ? selected.blockStart : 0;
      const walker = this.article.ownerDocument.createTreeWalker(walkRoot, 4);
      for (let n; (n = walker.nextNode());) {
        const next = offset + n.length;
        if (offset < selected.end && next > selected.start) nodes.push({ n, start: offset, end: next });
        offset = next;
        if (offset >= selected.end) break;
      }
      for (const item of nodes) {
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
      this.invalidateTextIndex();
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
      this.invalidateTextIndex();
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
    const { text, children } = this.getTextIndex();
    const pos = locate(text, item.quote, item.before, item.after);
    if (pos < 0) throw Error('引文已变化或有重复，请打开手札核对。');
    const child = this.findChildAtOffset(children, pos);
    if (child) this.ensureElementDecorated(child.node);
    const range = this.textRange(pos, Math.min(text.length, pos + 1));
    const el = range.startContainer.parentElement;
    el.scrollIntoView({ block: 'center' });
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate([{ backgroundColor: 'color-mix(in srgb, var(--interactive-accent) 18%, transparent)' }, { backgroundColor: 'transparent' }], 1400);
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

let _workerThreadsMod = undefined;
function getWorkerThreads() {
  if (_workerThreadsMod !== undefined) return _workerThreadsMod;
  try { _workerThreadsMod = require('worker_threads'); } catch { _workerThreadsMod = null; }
  return _workerThreadsMod;
}

function detectCpuCount() {
  if (typeof navigator !== 'undefined' && Number.isInteger(navigator.hardwareConcurrency) && navigator.hardwareConcurrency > 0) {
    return navigator.hardwareConcurrency;
  }
  if (typeof os.cpus === 'function') {
    const list = os.cpus();
    if (Array.isArray(list) && list.length > 0) return list.length;
  }
  return 4;
}

function detectWorkerTransport() {
  if (typeof window !== 'undefined' && typeof document !== 'undefined'
    && typeof Worker === 'function' && typeof Blob === 'function'
    && typeof URL === 'function' && typeof URL.createObjectURL === 'function') {
    return 'web';
  }
  if (getWorkerThreads()?.Worker) return 'node';
  return null;
}

class SpacyWorkerPool {
  constructor(packed, options = {}) {
    const transport = options.transport || detectWorkerTransport();
    if (!transport || !packed?.isShared || typeof __spacyLiteFactory !== 'function') {
      throw Error('Worker pool unavailable in this runtime');
    }
    const cpuCount = detectCpuCount();
    const requested = options.workerCount || Math.max(1, Math.min(6, Math.floor(cpuCount / 2)));
    this.transport = transport;
    this.workerCount = Math.max(1, requested);
    this.language = packed.meta.meta.language;
    this.backend = options.backend || spacyLite.detectBackend();
    this.wasmBytes = (this.backend === 'fma' || this.backend === 'simd') ? spacyLite.buildWasmKernels(this.backend === 'fma') : null;
    this.workers = [];
    this.inFlight = [];
    this.pending = new Map();
    this.msgId = 0;
    this.rr = 0;
    this.ready = false;
    this.dead = false;
    this.closed = false;
    this.blobUrl = null;

    const packedPayload = {
      meta: packed.meta,
      layout: packed.layout,
      buf: packed.buf,
      packedFloats: packed.packedFloats,
      isShared: true
    };

    const factorySource = __spacyLiteFactory.toString();
    if (transport === 'web') {
      const webScript = `'use strict';
const spacyLite = (${factorySource})();
let model = null;
self.onmessage = function (ev) {
  const msg = ev.data;
  if (msg && msg.init) {
    try {
      model = spacyLite.createRuntimeFromPacked(msg.packed, { wasmBytes: msg.wasmBytes, backend: msg.backend });
      self.postMessage({ ready: true });
    } catch (err) {
      self.postMessage({ initError: err && err.message ? err.message : String(err) });
    }
    return;
  }
  try {
    const res = spacyLite.analyzeCompact(model, msg.texts);
    self.postMessage({ id: msg.id, buf: res.buf, chainStrings: res.chainStrings }, [res.buf.buffer]);
  } catch (err) {
    self.postMessage({ id: msg.id, error: err && err.message ? err.message : String(err) });
  }
};`;
      this.blobUrl = URL.createObjectURL(new Blob([webScript], { type: 'application/javascript' }));
    }

    const nodeScript = transport === 'node' ? `'use strict';
const { parentPort, workerData } = require('worker_threads');
const spacyLite = (${factorySource})();
const model = spacyLite.createRuntimeFromPacked(workerData.packed, { wasmBytes: workerData.wasmBytes, backend: workerData.backend });
parentPort.on('message', msg => {
  try {
    const res = spacyLite.analyzeCompact(model, msg.texts);
    parentPort.postMessage({ id: msg.id, buf: res.buf, chainStrings: res.chainStrings }, [res.buf.buffer]);
  } catch (err) {
    parentPort.postMessage({ id: msg.id, error: err && err.message ? err.message : String(err) });
  }
});
parentPort.postMessage({ ready: true });` : '';
    const wt = transport === 'node' ? getWorkerThreads() : null;

    this.readyPromise = Promise.all(Array.from({ length: this.workerCount }, (_, wi) => new Promise((resolve, reject) => {
      let settled = false;
      const failWorker = err => {
        if (this.closed) return;
        this.dead = true;
        if (!settled) { settled = true; reject(err); }
        for (const [id, entry] of this.pending) {
          if (entry.wi === wi) {
            this.pending.delete(id);
            if (!entry.aborted) entry.reject(err);
          }
        }
      };
      const onMsg = msg => {
        if (msg?.initError) {
          failWorker(Error(msg.initError));
          return;
        }
        if (msg?.ready) {
          if (!settled) {
            settled = true;
            this.workers[wi]?.unref?.();
            resolve();
          }
          return;
        }
        const entry = this.pending.get(msg.id);
        if (entry) {
          this.pending.delete(msg.id);
          this.inFlight[wi] = Math.max(0, this.inFlight[wi] - 1);
          if (this.inFlight[wi] === 0) this.workers[wi]?.unref?.();
          if (!entry.aborted) {
            if (msg.error) entry.reject(Error(msg.error));
            else entry.resolve(msg);
          }
        }
      };
      this.inFlight[wi] = 0;
      if (transport === 'web') {
        const w = new Worker(this.blobUrl);
        this.workers[wi] = w;
        w.onmessage = ev => onMsg(ev.data);
        w.onerror = ev => failWorker(Error(ev?.message || 'Web Worker error'));
        w.postMessage({ init: true, packed: packedPayload, wasmBytes: this.wasmBytes, backend: this.backend });
      } else {
        const w = new wt.Worker(nodeScript, {
          eval: true,
          workerData: { packed: packedPayload, wasmBytes: this.wasmBytes, backend: this.backend }
        });
        this.workers[wi] = w;
        w.on('message', onMsg);
        w.on('error', failWorker);
        w.on('exit', code => {
          if (!this.closed && code !== 0) failWorker(Error(`Worker exited with code ${code}`));
        });
      }
    }))).then(() => {
      if (!this.closed && !this.dead) this.ready = true;
    }, err => {
      this.dead = true;
      this.close();
      throw err;
    });
  }

  _dispatchOne(wi, texts, signal) {
    return new Promise((resolve, reject) => {
      if (this.closed || this.dead) return reject(Error('Worker pool closed'));
      if (signal?.aborted) return reject(Error('分析已取消。'));
      const id = ++this.msgId;
      const entry = { wi, resolve, reject, aborted: false };
      const onAbort = () => {
        if (entry.aborted) return;
        entry.aborted = true;
        reject(Error('分析已取消。'));
      };
      if (signal) {
        if (signal.aborted) return onAbort();
        if (typeof signal.addEventListener === 'function') signal.addEventListener('abort', onAbort, { once: true });
      }
      const origResolve = resolve, origReject = reject;
      entry.resolve = v => { signal?.removeEventListener?.('abort', onAbort); origResolve(v); };
      entry.reject = e => { signal?.removeEventListener?.('abort', onAbort); origReject(e); };
      this.pending.set(id, entry);
      this.inFlight[wi]++;
      this.workers[wi].ref?.();
      this.workers[wi].postMessage({ id, texts });
    });
  }

  async analyze(texts, options = {}) {
    const signal = options.signal;
    if (signal?.aborted) throw Error('分析已取消。');
    if (!this.ready) await this.readyPromise;
    if (this.dead || this.closed) throw Error('Worker pool unavailable');
    if (signal?.aborted) throw Error('分析已取消。');
    if (!texts.length) return { version: VERSIONS[this.language], language: this.language, blocks: [] };

    const nW = this.workerCount;
    if (nW === 1 || texts.length === 1) {
      const wi = this.rr++ % nW;
      const msg = await this._dispatchOne(wi, texts, signal);
      if (signal?.aborted) throw Error('分析已取消。');
      return {
        version: VERSIONS[this.language],
        language: this.language,
        blocks: spacyLite.decodeCompactBlocks(texts, msg.buf, msg.chainStrings)
      };
    }

    // LPT greedy bin packing across active workers
    const activeW = Math.min(nW, texts.length);
    const buckets = Array.from({ length: activeW }, () => ({ chars: 0, indices: [], texts: [] }));
    const order = texts.map((t, i) => [i, t.length]).sort((a, b) => b[1] - a[1]);
    for (let k = 0; k < order.length; k++) {
      const [origIdx, len] = order[k];
      let best = 0;
      for (let b = 1; b < activeW; b++) if (buckets[b].chars < buckets[best].chars) best = b;
      buckets[best].chars += len + 32;
      buckets[best].indices.push(origIdx);
      buckets[best].texts.push(texts[origIdx]);
    }

    const startW = this.rr++ % nW;
    const results = new Array(texts.length);
    await Promise.all(buckets.map(async (bk, bi) => {
      if (!bk.texts.length) return;
      const wi = (startW + bi) % nW;
      const msg = await this._dispatchOne(wi, bk.texts, signal);
      if (signal?.aborted) throw Error('分析已取消。');
      const decoded = spacyLite.decodeCompactBlocks(bk.texts, msg.buf, msg.chainStrings);
      for (let k = 0; k < decoded.length; k++) results[bk.indices[k]] = decoded[k];
    }));
    if (signal?.aborted) throw Error('分析已取消。');
    return { version: VERSIONS[this.language], language: this.language, blocks: results };
  }

  close() {
    if (this.closed) return Promise.resolve();
    this.closed = true;
    this.ready = false;
    for (const [, entry] of this.pending) {
      if (!entry.aborted) {
        entry.aborted = true;
        entry.reject(Error('分析已取消。'));
      }
    }
    this.pending.clear();
    if (this.blobUrl) {
      try { URL.revokeObjectURL(this.blobUrl); } catch { /* ignore */ }
      this.blobUrl = null;
    }
    return Promise.all(this.workers.map(w => w ? Promise.resolve().then(() => w.terminate()).catch(() => {}) : Promise.resolve()));
  }
}

class ReadingPlugin extends Plugin {
  async onload() {
    this.data = { drafts: {}, notes: {} };
    this.loadedModels = new Map();
    this.workerPools = new Map();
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
        if (stat.isFile() && stat.size > 0) {
          return { path: candidate, bytes: stat.size, mtimeMs: stat.mtimeMs, removable: candidate.startsWith(this.modelsDir()) };
        }
      } catch { /* try next */ }
    }
    return null;
  }

  eracPath(language) {
    const pack = PACKS[language];
    if (!pack) return null;
    return path.join(this.modelsDir(), pack.file.replace(/\.era\.gz$/, '.erac'));
  }

  packSourceTag(info) {
    return `gz:${info.bytes}:${Math.trunc(info.mtimeMs || 0)}`;
  }

  disposeLanguage(language) {
    this.loadedModels?.delete(language);
    const pool = this.workerPools?.get(language);
    if (pool) {
      this.workerPools.delete(language);
      pool.close().catch(() => {});
    }
  }

  disposeAllWorkers() {
    if (!this.workerPools) return;
    for (const pool of this.workerPools.values()) pool.close().catch(() => {});
    this.workerPools.clear();
  }

  writeEracCache(language, packed, sourceTag) {
    const target = this.eracPath(language);
    if (!target || !packed || typeof spacyLite?.serializePackedModel !== 'function') return Promise.resolve();
    const tmp = `${target}.${randomUUID().slice(0, 8)}.tmp`;
    return fs.promises.mkdir(path.dirname(target), { recursive: true })
      .then(() => fs.promises.writeFile(tmp, spacyLite.serializePackedModel(packed, sourceTag)))
      .then(() => fs.promises.rename(tmp, target))
      .catch(() => { fs.promises.unlink(tmp).catch(() => {}); });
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
    try { const ep = this.eracPath(language); if (ep) await fs.promises.unlink(ep); } catch { /* ignore */ }
    this.disposeLanguage(language);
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
    const stat = await fs.promises.stat(target);
    this.disposeLanguage(language);
    this.loadedModels ||= new Map();
    this.loadedModels.set(language, model);
    this.writeEracCache(language, model._packed, this.packSourceTag({ bytes: stat.size, mtimeMs: stat.mtimeMs }));
    return target;
  }

  async removePack(language) {
    const pack = PACKS[language];
    if (!pack) return;
    const target = path.join(this.modelsDir(), pack.file);
    try { await fs.promises.unlink(target); } catch { /* already gone */ }
    try { const ep = this.eracPath(language); if (ep) await fs.promises.unlink(ep); } catch { /* already gone */ }
    this.disposeLanguage(language);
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
    const sourceTag = this.packSourceTag(found);
    const eracFile = this.eracPath(language);
    if (eracFile) {
      try {
        const eracBytes = await fs.promises.readFile(eracFile);
        const packed = spacyLite.deserializePackedModel(eracBytes, sourceTag);
        const model = spacyLite.createRuntimeFromPacked(packed);
        this.loadedModels.set(language, model);
        return model;
      } catch { /* missing, stale, or corrupt .erac -> rebuild silently from .era.gz */ }
    }
    const model = await spacyLite.loadModelFromFile(found.path);
    this.loadedModels.set(language, model);
    this.writeEracCache(language, model._packed, sourceTag);
    return model;
  }

  getOrCreateWorkerPool(language, model) {
    this.workerPools ||= new Map();
    const existing = this.workerPools.get(language);
    if (existing && !existing.dead && !existing.closed) return existing;
    if (existing) {
      this.workerPools.delete(language);
      existing.close().catch(() => {});
    }
    const cpuCount = detectCpuCount();
    if (cpuCount <= 2 || !model?._packed?.isShared || !detectWorkerTransport()) return null;
    try {
      const pool = new SpacyWorkerPool(model._packed, { backend: model.backend });
      this.workerPools.set(language, pool);
      pool.readyPromise.catch(() => {
        if (this.workerPools?.get(language) === pool) this.workerPools.delete(language);
      });
      return pool;
    } catch {
      return null;
    }
  }

  async runLocalJsAnalyzer(texts, onHandle = () => {}, language = 'en', options = {}) {
    if (!spacyLite) throw Error('内置分析引擎未就绪。');
    const controller = typeof AbortController === 'function' ? new AbortController() : { signal: { aborted: false }, abort() { this.signal.aborted = true; } };
    onHandle({ kill: () => controller.abort() });
    if (controller.signal.aborted) throw Error('分析已取消。');
    const model = await this.getLoadedModel(language);
    if (controller.signal.aborted) throw Error('分析已取消。');
    if (!texts.length) return { version: VERSIONS[language], language, blocks: [] };

    let totalChars = 0;
    for (let i = 0; i < texts.length; i++) totalChars += texts[i].length;

    const existingPool = this.workerPools?.get(language);
    const poolReady = !!(existingPool && existingPool.ready && !existingPool.dead && !existingPool.closed);

    // If pool isn't spawned yet and this is a viewport slice or tiny job, run immediately on main-thread WASM (~10-18ms)
    // and kick off background worker pool creation AFTER returning viewport blocks so worker spawn never blocks TTFS!
    if (!poolReady && (options.priority === 'viewport' || (texts.length <= 3 && totalChars < 1600))) {
      const res = await spacyLite.analyzeAsync(model, texts, { signal: controller.signal, chunkSize: 12 });
      if (options.priority === 'viewport' && !controller.signal.aborted) {
        setImmediate(() => { if (!this._unloaded) this.getOrCreateWorkerPool(language, model); });
      }
      return res;
    }

    const pool = poolReady ? existingPool : this.getOrCreateWorkerPool(language, model);
    if (pool) {
      try {
        return await pool.analyze(texts, { signal: controller.signal });
      } catch (err) {
        if (controller.signal.aborted || err?.message === '分析已取消。') throw err;
        // Worker pool failed unexpectedly -> drop pool and transparently fall back to main-thread WASM
        if (this.workerPools?.get(language) === pool) this.workerPools.delete(language);
        pool.close().catch(() => {});
      }
    }
    return spacyLite.analyzeAsync(model, texts, { signal: controller.signal, chunkSize: 12 });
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
    if (!texts.length) return { version: CLOUD_VERSIONS[language], language, blocks: [] };

    // Pack batches by character budget (up to 3,600 chars / 6 paragraphs) and execute with bounded 4x concurrency
    const batches = [];
    let cur = [], curChars = 0, curStart = 0;
    for (let i = 0; i < texts.length; i++) {
      const len = texts[i].length;
      if (cur.length && (cur.length >= 6 || curChars + len > 3600)) {
        batches.push({ start: curStart, texts: cur });
        cur = []; curChars = 0; curStart = i;
      }
      cur.push(texts[i]);
      curChars += len;
    }
    if (cur.length) batches.push({ start: curStart, texts: cur });

    const blocks = new Array(texts.length);
    const concurrency = Math.min(4, batches.length);
    let cursor = 0;
    const worker = async () => {
      while (cursor < batches.length) {
        if (aborted) throw Error('分析已取消。');
        const batch = batches[cursor++];
        const part = await this.requestCloudBatch(batch.texts, language, cfg, apiKey);
        if (aborted) throw Error('分析已取消。');
        for (let k = 0; k < part.length; k++) blocks[batch.start + k] = part[k];
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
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

  runAnalyzer(texts, onChild = () => {}, language = 'en', options = {}) {
    if (!Object.hasOwn(VERSIONS, language)) return Promise.reject(Error('仅支持英语或西语。'));
    const engine = this.activeEngine();
    if (engine === 'cloud') return this.runCloudAnalyzer(texts, onChild, language, options);
    if (engine === 'python') return this.runPythonAnalyzer(texts, onChild, language);
    return this.runLocalJsAnalyzer(texts, onChild, language, options);
  }

  onunload() {
    this._unloaded = true;
    for (const restore of this.outlineAdapters?.values() || []) restore();
    this.outlineAdapters?.clear();
    this.disposeAllWorkers();
    this.loadedModels?.clear();
    this.flush().catch(e => console.error('精读草稿保存失败', e));
  }
}

module.exports = ReadingPlugin;
module.exports.checks = {
  Reader, SpacyWorkerPool, detectLanguage, analysisVersion, analysisKey, wordPart, valid, validBlock,
  packBlockCompact, unpackBlockCompact, trimGroupSpan, decorate, locate, hash,
  vocabTarget, linkCandidates, applyLinkPatch, noteEntries, updatedEntry, replaceEntry,
  buildAiBundle, alignCloudBlock, PACKS, CLOUD_VERSIONS, spacyLite
};
