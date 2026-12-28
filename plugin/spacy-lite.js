'use strict';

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
