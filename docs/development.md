# 开发说明

## 文件与依赖（1.0.0 精简架构）

1.0.0 移除内置重型 Agent 模块（原 `agent.js`、`agent-ui.js`、`agent-reading.js`），运行端仅包含 **4 个核心文件**，零外部 npm 运行时依赖、无需打包器：

- `plugin/main.js`：Obsidian 插件主入口与 `Reader`（`FileView`）实现。
- `plugin/styles.css`：日间／夜间统一纸面布局、三透镜配色、浮动选区栏、拆句托盘与动效系统。
- `plugin/manifest.json`：插件元信息（`id: "english-reading-assistant"`，`name: "精读"`，`version: "1.0.0"`）。
- `plugin/analyzer.py`：本地 spaCy 英／西语句法分析器，stdin/stdout JSON 协议，UTF-16 字符偏移。

`scripts/sync.py` 仅同步这 4 个代码文件（及由本机 `sync.local.json` 生成的 `runtime.json`），自动忽略 `data.json`、`focus-questions.json` 和 `cache/`，并在写入前校验目标哈希与留存时间戳备份于 `.local/backups/`。

## 按功能定位源码与验证

| 要修改什么 | 源码入口与符号 | 验证入口与边界 |
|---|---|---|
| 意群、谓语、句骨、路标、UTF-16 | [analyzer.py](../plugin/analyzer.py) 的 `analyze`、`analyze_spanish`、`reading_cuts`、`extract_core`、`extract_signals` | [check.py](../plugin/check.py)、[check-spanish.py](../plugin/check-spanish.py) |
| 语言自动判别、三透镜、拆句托盘、带给 AI | [main.js](../plugin/main.js) 的 `detectLanguage`、`setLens`、`decorate`、`inspectSentenceId`、`renderInspector`、`copyForAi`、`buildAiBundle` | [check.js](../plugin/check.js)、[check-language.js](../plugin/check-language.js)、`.local/v1-verification/verify-v1.js` |
| 选词、浮动栏、括号标词、撤销 | [main.js](../plugin/main.js) 的 `showSelectionPopover`、`readerKey`、`selectedWord`、`sourcePosition`、`linkSelection`、`undoLink` | [check.js](../plugin/check.js)、[check-language.js](../plugin/check-language.js) |
| 多段摘录、草稿、保存及原地编辑 | [main.js](../plugin/main.js) 的 `capture`、`saveNote`、`editSaved`、`noteEntries`、`updateNote` | [check.js](../plugin/check.js)、[check-language.js](../plugin/check-language.js) |
| 配色与对比度、统一纸面边栏 | [styles.css](../plugin/styles.css)、[配色设计](color-design.md) | [check-colors.py](../plugin/check-colors.py)、`impeccable detect`、`scan-copy.py` |
| 源码同步与冲突保护 | [sync.py](../scripts/sync.py) | [check-sync.py](../scripts/check-sync.py) |

## 分析器协议（EN r6 / ES r2）

`analyzer.py` 接收 `{ "texts": [...], "language": "en" | "es" }`，返回：

```json
{
  "version": "spacy-en-sm-3.8.0-r6",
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

- `core` 的 `role` 仅允许 `subject` / `predicate` / `complement`；主干名词短语通过 `_tight_phrase` 收紧，自动排除长从句（`relcl`/`acl`/`advcl`）与符号／emoji 节点，西语支持系词表语与 pro-drop 无显式主语。
- `signals` 的 `kind` 仅允许 `contrast` / `cause` / `condition` / `time` / `relative` / `addition`，支持多词连接短语（如 `sin embargo`、`even though`），不误标普通名词并列。
- 缓存路径由 `analysisKey(texts, language)`（含语言、版本号与文本哈希）决定，`r6`/`r2` 自动使旧缓存失效。

## 可选本机题库

在插件安装目录放置 `focus-questions.json`（数组），每项含 `file`（库内相对路径）、`text`、`target`（正文块 ID）。无题库时自动提取正文问句或给出 3 条简洁导读题。

## 选区定位与拆句偏移隔离

- **拆句托盘（`.era-inspector`）** 挂载在 `.era-reading-col` 底部、`.era-article` 之外，保证 `.era-article.textContent` 始终与渲染正文逐字符一致，不破坏 `sourcePosition`、`selectedWord`、`locate` 与 `findText` 的偏移计算。
- 标词使用原生 `MarkdownRenderer` 离屏探测候选位置，写入前经 `vault.process` 二次核对全文 SHA-256 哈希；并发修改直接拒绝，撤销同样校验哈希。
- 原生大纲适配沿用对 `outline` 视图实例的受控包装，卸载时自动恢复原方法。
