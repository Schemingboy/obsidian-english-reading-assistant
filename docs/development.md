# 开发说明

## 文件与依赖（1.1.0 免 Python 纯 JS 架构）

1.1.0 内置零依赖纯 JS spaCy v3.8 推理引擎（`plugin/spacy-lite.js`，由 `scripts/bundle-spacy-lite.js` 同步内联至 `plugin/main.js`），对外分发仅需 **3 个标准 Obsidian 插件文件**（`main.js`、`styles.css`、`manifest.json`，合计约 235 KB），零外部 npm 运行时依赖：

- `plugin/main.js`：Obsidian 插件主入口、`Reader`（`FileView`）、内联 `spacy-lite` 引擎、按需语言包管理、可选云端引擎与 `ReadingSettingTab`。
- `plugin/spacy-lite.js`：独立可测试的纯 JS spaCy v3.8 推理与英／西语阅读规则模块；修改后执行 `node scripts/bundle-spacy-lite.js` 同步进 `plugin/main.js`（CI 经 `--check` 强制校验一致）。
- `plugin/styles.css`：日间／夜间统一纸面布局、三透镜配色、按需语言包提示条、浮动选区栏、拆句托盘与动效系统。
- `plugin/manifest.json`：插件元信息（`id: "english-reading-assistant"`，`name: "精读"`，`version: "1.1.0"`）。
- `plugin/analyzer.py`：保留的旧版 Python spaCy 分析器（仅当用户在设置中选择「本地 Python（旧版）」时使用）。
- `scripts/export-spacy-lite.py`：从官方 `en_core_web_sm` / `es_core_news_sm` 导出紧凑 FP16 `.era.gz` 语言包（约 3.0 MB／语种）及 `packs-manifest.json`。

`scripts/sync.py` 同步运行文件至插件目录，自动忽略 `data.json`、`focus-questions.json` 和 `cache/`，并在写入前校验目标哈希与留存时间戳备份于 `.local/backups/`。下载的 `.era.gz` 语言包与可选云端 API 密钥均存放在库外本机缓存目录（`%LOCALAPPDATA%\obsidian-jingdu\` 或 `~/Library/Caches/obsidian-jingdu/`），不进入同步。

## 按功能定位源码与验证

| 要修改什么 | 源码入口与符号 | 验证入口与边界 |
|---|---|---|
| 纯 JS 推理引擎、意群、谓语、句骨、路标、UTF-16 | [spacy-lite.js](../plugin/spacy-lite.js)（内联至 `main.js`）及 [export-spacy-lite.py](../scripts/export-spacy-lite.py) | [check-spacy-lite.js](../plugin/check-spacy-lite.js)、`node scripts/bundle-spacy-lite.js --check` |
| 旧版 Python 对照基线 | [analyzer.py](../plugin/analyzer.py) | [check.py](../plugin/check.py)、[check-spanish.py](../plugin/check-spanish.py) |
| 语言包管理、云端对齐器、三透镜、拆句托盘、带给 AI | [main.js](../plugin/main.js) 的 `alignCloudBlock`、`downloadPack`、`importPackBuffer`、`ReadingSettingTab`、`detectLanguage`、`setLens`、`decorate`、`inspectSentenceId` | [check.js](../plugin/check.js)、[check-language.js](../plugin/check-language.js) |
| 选词、浮动栏、括号标词、撤销 | [main.js](../plugin/main.js) 的 `showSelectionPopover`、`readerKey`、`selectedWord`、`sourcePosition`、`linkSelection`、`undoLink` | [check.js](../plugin/check.js)、[check-language.js](../plugin/check-language.js) |
| 多段摘录、草稿、保存及原地编辑 | [main.js](../plugin/main.js) 的 `capture`、`saveNote`、`editSaved`、`noteEntries`、`updateNote` | [check.js](../plugin/check.js)、[check-language.js](../plugin/check-language.js) |
| 配色与对比度、统一纸面边栏 | [styles.css](../plugin/styles.css)、[配色设计](color-design.md) | [check-colors.py](../plugin/check-colors.py)、`impeccable detect`、`scan-copy.py` |
| 源码同步与冲突保护 | [sync.py](../scripts/sync.py) | [check-sync.py](../scripts/check-sync.py) |

## 分析器协议（EN r7 / ES r3）

`spacy-lite.js`（及兼容的 `analyzer.py`）接收 `{ "texts": [...], "language": "en" | "es" }`，返回：

```json
{
  "version": "spacy-en-sm-3.8.0-r7",
  "language": "en",
  "blocks": [
    {
      "groups": [{ "start": 0, "end": 12, "text": "..." }],
      "predicates": [{ "start": 4, "end": 7, "text": "...", "role": "main", "chain": "..." }],
      "sentences": [{ "start": 0, "end": 30, "text": "..." }],
      "core": [{ "start": 0, "end": 6, "text": "...", "role": "subject" }],
      "signals": [{ "start": 13, "end": 17, "text": "...", "kind": "time" }]
    }
  ]
}
```

- `core` 的 `role` 仅允许 `subject` / `predicate` / `complement`；`r7`/`r3` 采用零词典、英西对称的结构不变量（原子词核 + 中心词邻近连续扩张 + 贴边冠词容宽 + 原子 `of`/`de` 吸收或放手 + 全或无对称并列 + 括号深度栈），杜绝短语破洞与偏心截断。
- `signals` 的 `kind` 仅允许 `contrast` / `cause` / `condition` / `time` / `relative` / `addition`，支持多词连接短语（如 `sin embargo`、`even though`），不误标普通名词并列。
- 缓存路径由 `analysisKey(texts, language, engine)`（含语言、版本号与文本哈希）决定，`r7`/`r3` 自动使旧缓存失效。

## 可选本机题库

在插件安装目录放置 `focus-questions.json`（数组），每项含 `file`（库内相对路径）、`text`、`target`（正文块 ID）。无题库时自动提取正文问句或给出 3 条简洁导读题。

## 选区定位与拆句偏移隔离

- **拆句托盘（`.era-inspector`）** 挂载在 `.era-reading-col` 底部、`.era-article` 之外，保证 `.era-article.textContent` 始终与渲染正文逐字符一致，不破坏 `sourcePosition`、`selectedWord`、`locate` 与 `findText` 的偏移计算。
- 标词使用原生 `MarkdownRenderer` 离屏探测候选位置，写入前经 `vault.process` 二次核对全文 SHA-256 哈希；并发修改直接拒绝，撤销同样校验哈希。
- 原生大纲适配沿用对 `outline` 视图实例的受控包装，卸载时自动恢复原方法。
