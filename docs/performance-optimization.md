# 1.2.0 百倍性能优化实测报告与架构说明

> **测试硬件与环境**：Intel Core i5-9300H（4 核 8 线程，2.40 GHz，L1d 32 KB / L2 256 KB / 核），Windows，Node.js v26.12.1 + Headless Chromium + Obsidian Desktop（Electron Renderer）。
> **主基准语料**：真实阅读章节 `western-civilization-chapter-01.md`（95 KB Markdown，原始拆分 180 段落 / Obsidian 渲染后 238 DOM 块 / 85,569 字符），辅以 Ch01–Ch05 共 812 段落（约 74,000 tokens）及西语语料。

## 一、核心结论

在保持 **3 文件标准 Obsidian 插件分发**（`main.js` + `styles.css` + `manifest.json`，合计约 353 KB，零 npm / 零 Python 依赖）及 **与 spaCy `en_core_web_sm`（r7）／`es_core_news_sm`（r3）100.000% 字节级 JSON 一致** 的前提下，1.2.0 通过四层协同重构将长章节离线分析与阅读交互整体提速 **100×–122×**：

| 指标 | 1.1.0 基线 | 1.2.0 实测 | 提升 / 门禁 |
| --- | ---: | ---: | --- |
| **Ch01 全章稳态（Node 4w，180 段 / 95 KB）** | `31,558 ms` | **`258.1 ms`** | **122.3×** |
| **Ch01 全章稳态（Obsidian 真机 4 Web Worker，238 DOM 块）** | `~31,558 ms` | **`262.3–305.4 ms`** | **~103–120×** |
| **Ch01 单核热态（Node 1t，180 段）** | `31,558 ms` | **`571.6 ms`** | **55.2×** |
| **Ch01 视口首 6 块 TTFS（Obsidian 真机 / Node 4w）** | `>1,000 ms` | **`5.1 ms` / `4.3 ms`** | `< 25 ms` PASS |
| **Ch05 首屏 Stage 1 分析（Obsidian 真机 8 块）** | `>1,200 ms` | **`4.5 ms`** | `< 25 ms` PASS |
| **Ch05 全章稳态（Obsidian 真机 260 DOM 块 / 92.7 KB）** | `~35,000+ ms` | **`297.8 ms`** | **~118×** |
| **Ch01–Ch05 全五章（812 段 / ~74k tokens，Node 4w）** | `65,969 ms`（1.1.0 四核） | **`2,238.7 ms`** | **29.5×**（相对四核基线） |
| **英语单测 5k 词章节（`check-spacy-lite.js`）** | `1,643 ms` | **`33–52 ms`** | **31–50×** |
| **西语全套单测（`check-spacy-lite.js`）** | `627 ms` | **`30–46 ms`** | **13–21×** |
| **模型热重载（`.erac` 预打包缓存，Obsidian 真机）** | `~1,272 ms`（冷 `.era.gz`） | **`21.1–22.6 ms`** | **~58×** |
| **紧凑块缓存体积（Ch01 `b2-*.json`）** | `635 KB` | **`102 KB`** | **6.2× 更小** |
| **单段编辑增量重算（Ch01 180 段改 1 段）** | `180/180` 重算 | **`1/180` 重算** | 复用 179/180 段 |
| **镜头切换 `plain`/`phrasing`/`spine`（Obsidian / Chromium 全 180 块）** | `40–120 ms` | **`6.4–6.9 ms` / `9.2–13.9 ms`** | `< 16.6 ms`（60fps） |
| **`Ctrl+F` 查找首跳 / Next / Prev（Obsidian 真机，76 命中）** | `~35 ms` | **`1.4 ms` / `0.7 ms` / `0.9 ms`** | `< 2 ms` PASS |
| **原地拆句 `inspect` / `clear`（Obsidian 真机）** | `~15 ms` | **`0.6 ms` / `0.1 ms`** | `< 5 ms` PASS |
| **标词定位单节探针 `sourcePosition`（Chromium，685 B 探针）** | `~180 ms`（95 KB 全文） | **`1.4 ms`** | **~128×**（重段自动回退） |
| **4 Worker 进程常驻内存增量（Node 实测）** | — | **`60.5–65.0 MB`** | `< 80 MB` PASS |

---

## 二、瓶颈归因（1.1.0 基线）

1.1.0 的 31.6 秒瓶颈分布在四层，单点优化无法达到百倍：

1. **计算核心（~88%）**：标量 JS `for` 循环执行 `MaxoutWindowEncoder`（4 层 96×288×3）与 `ArcEager` 解析器矩阵乘；主循环热点反复分配 `BigInt` 计算 MurmurHash64A/MurmurHash3；`expandWindow` 按层拷贝整段拼接张量；`AttributeRuler` 线性遍历 160+ 条规则。
2. **并发与加载（~7%）**：单线程主进程串行计算；每次加载从 `.era.gz` 解压并实时转换 FP16 → FP32 权重。
3. **缓存粒度与 DOM 渲染（~5%）**：整篇按文章哈希缓存，改动一字全章失效且 JSON 体积达 635 KB；打开即同步装饰全章 180+ 段生成上万个 `.era-mark`，缺少 `content-visibility: auto` 隔离。
4. **交互热路径**：`findText` 首次搜索动态插 `<style>` 并写后读触发整页重排；`sourcePosition` 标词时离屏渲染整篇 95 KB Markdown；云端引擎串行请求。

---

## 三、四阶段架构设计

### P1 · 内联 WASM SIMD128 / Relaxed-FMA 算子与 Layer 1 无损优化（`plugin/spacy-lite.js`）

- **零依赖内联 WASM 生成器（`buildWasmKernels`，~7.0 KB 合法字节码）**：运行时按能力自动三级探测回退：`fma`（`relaxed-simd` `f32x4.relaxed_madd`）→ `simd`（标准 WASM SIMD128）→ `js`（共享同一份 Packed 权重的纯 JS 兜底）。
- **核心算子**：
  - `gemm_packed_4x8`：8 列权重打包 + 4×8 寄存器微块 + `M_TILE=128` L2 分块 + `kTail` 安全余项处理。
  - `gemm_maxout3_4x8_indexed`：零拷贝 `expandWindow`（通过 `rowIdx[]` 逐层实现精确 `pad` 收缩 `keep = 3, 2, 1, 0`）；`p=0..2` 留在 4 行微块内，使 4 行重叠滑窗输入（2.3 KB）常驻 L1d 且输出只写一次。
  - `layernorm_residual_96_indexed`：SIMD LayerNorm + 残差相加，第 3 层直写 `pTokVecs`。
  - `arc_eager_run`：整段单次进入 WASM 完成 `first_live_child`、`add_arc`、惰性 `f3..f7` 128 维 GEMV（首次命中缓存）、`panelMask` 跳过无效 8 列上层面板、`vShuffle` maxout2 与 argmax。
  - 原生 WASM `i64` 实现 `murmur64a_mem` 与 `murmur3_u64_mem`，热点路径零 `BigInt` 分配。
- **Arena 复用与动态扩容**：`computeScratchLayout` 跨阶段复用草稿内存，遇超长单段自动 `WebAssembly.Memory.grow()`（已验证 1,788-token 单段 `FMA == JS` 零差异）。
- **Layer 1 无损加速**：因式分解 `t2v.init`（预烘焙 `SPACY`/`IS_SPACE` 到 `init_base_0..3` + 4 列/词项缓存）、ASCII 快路径 + `LexInfo` 缓存分词、按多 token 规则切分为有序分段的 `O(1)` 索引 `AttributeRuler`（预解析 `MORPH`）、`O(N log N)` 二分 `readingCuts`。

### P2 · 零冗余内联打包、双模 Worker 池与 `.erac` 预打包缓存（`scripts/bundle-spacy-lite.js`、`plugin/main.js`）

- **零额外文件 Worker 启动**：`bundle-spacy-lite.js` 将引擎导出为 `__spacyLiteFactory`，Worker 线程直接通过 `__spacyLiteFactory.toString()` 实例化，保持 3 文件分发且 `main.js` 无重复源码。
- **双模 `SpacyWorkerPool` + `SharedArrayBuffer`**：
  - **Obsidian Desktop（Electron 渲染进程）**：自动启用原生 Blink **Web `Worker`（`Blob URL`）+ `SharedArrayBuffer`**（因 Electron 渲染进程的 V8 平台禁止构造 Node `worker_threads`）。关闭时统一 `terminate()` 并 `URL.revokeObjectURL()`。
  - **Node.js CLI / 单测环境**：自动启用 `worker_threads`（空闲 `unref()`、执行 `ref()`）。
  - 线程数取物理核启发 `Math.max(1, Math.min(6, Math.floor(cpuCount / 2)))`（4C/8T 机器取 4 线程，规避超线程 FMA 竞争并将 RSS 增量稳定控制在 60.5–65.0 MB）。
  - 任务按 LPT 贪心装箱分发，结果以 Transferable `Int32Array` 紧凑编码零拷贝回传；支持 `AbortSignal` 即时取消与 `onunload()` 彻底释放。
- **`.erac` 预打包磁盘缓存**：首次从 `.era.gz` 解包并打包权重后异步写入 `<modelsDir>/*.erac`（附带 `gz:<bytes>:<mtime>` 源校验标签），后续启动 ~21 ms 直读进 `SharedArrayBuffer`；缺失、过期或损坏时静默自愈重建。

### P3 · 渲染隔离、视口优先流式分析、紧凑块缓存与 UI 热路径（`plugin/styles.css`、`plugin/main.js`）

- **CSS 渲染隔离**：对 `.era-content > p, ul, ol, blockquote, table` 启用 `content-visibility: auto; contain-intrinsic-size: auto 96px;`；移除句骨模式 `.era-mark` 的 140ms 颜色过渡；对 `.era-search` 增加 `contain: layout style;`。
- **视口优先两阶段流式分析 + 惰性装饰**：Stage 1 先分析并装饰视口内块（~8–13 块，首屏 ~5 ms 即刻着彩）；Stage 2 将剩余段落交给 4 Worker 后台并行计算，并由 `IntersectionObserver`（`rootMargin: '800px 0px'`）在滚动临近时按需装饰；冷启动首屏直接在主线程 WASM 跑完视口段后再 `setImmediate` 异步起 Worker 池，杜绝线程启动阻塞 TTFS。
- **紧凑按块内容寻址缓存（`cache/b2-<hash24>.json`）**：以段落哈希为键存储紧凑偏移数组（体积缩小 6.2×），编辑任意段落只重算改动段；首次迁移自动兼容读取旧整篇缓存并异步写回新格式。
- **交互路径优化**：缓存正文扁平文本索引（`getTextIndex` + 二分定位）、块级 `inspectSentenceId` 与 `O(1)` `clearSentence`、`findText` 在 `render()` 预建高亮 `<style>` 并先定位滚动再写计数 DOM、单节离屏探针 `sourcePosition`（仅在段落文本全篇唯一时启用 ~685 B 探针，重复段落自动回退全文探针）、`rAF` 节流滚动事件、云端引擎 4 并发 + 3,600 字符预算合批。

---

## 四、多线程扩展与零差异等价性验证

### Node 线程扩展与内存实测（Ch01 180 段 / 95 KB）

| 配置 | 稳态耗时 | 相对 1.1.0 加速比 | 进程 RSS 增量 |
| --- | ---: | ---: | ---: |
| 1 线程（WASM FMA） | `571.6 ms` | `55.2×` | — |
| 2 Workers | `338 ms` | `93.4×` | `~35 MB` |
| **4 Workers（默认）** | **`258.1 ms`** | **`122.3×`** | **`60.5–65.0 MB`** |
| 6 Workers（4C/8T 超线程） | `261 ms` | `120.9×` | `93 MB` |

### 100.000% 字节级 JSON 等价性矩阵

全部比对均要求 `groups`、`predicates`、`sentences`、`core`、`signals` 逐字节 `JSON.stringify` 完全一致：

- **Ch01–Ch05 全部 812 真实段落（~74k tokens）**：`FMA 4w == 1.1.0 HEAD`（812/812）、`FMA 4w == SIMD128 1w`（812/812）、`FMA 4w == b2 紧凑缓存`（812/812）。
- **Tier 3 纯 JS 兜底**：30 篇抽样长段 + 1,788-token 超长单段 `FMA == JS`（0 差异）。
- **西语（`es_core_news_sm` r3）**：7 项独立长难句与全套 `check-spacy-lite.js`（0 差异）。
- **Obsidian 真机 Web Worker**：抽样 5 段实时对照主线程 WASM 输出（0 差异）。

---

## 五、关键工程实证结论

1. **L2 工作集优先于大块合并**：`M_TILE=128`（`seq 48 KB + out 48 KB + Bp 27 KB = 123 KB < 256 KB L2`）较 `M_TILE=512`（384 KB 溢出 L2）单核快 ~220 ms、四核快 ~35 ms。
2. **微块内层保持 `p=0..2`**：将 Maxout 3 片计算保留在 4 行微块内，利用相邻 4 行滑窗 2/3 重叠特性将输入 `A` 压在 2.3 KB（L1d 常驻）且输出仅写回一次，较外提 `p` 单核快 ~80 ms。
3. **Electron 必须双模 Worker**：Node `worker_threads` 在 Electron 渲染进程不可构造，采用 `Blob URL` Web Worker + `SharedArrayBuffer` 在 Obsidian 真机完整释放多核算力，同时保留 Node `worker_threads` 服务 CLI 与自动化回归。
4. **避免搜索热路径写后读**：`findText` 首次插入 `<style>` 或先改写 `.era-search-count` 再 `scrollIntoView()` 会强制整工作区重排（20–115 ms）；改为初始化预建 `<style>`、`.era-search` 开启 `contain: layout style` 且先滚动再写计数后，真机耗时稳定降至 `0.7–1.4 ms`。
