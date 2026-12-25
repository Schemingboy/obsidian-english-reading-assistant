# 精读 · Obsidian

[English](README.md) · **简体中文**

在 Obsidian 里直接精读英／西语长文——本地秒拆长难句，读完不改动原文。

`桌面端插件` · `零 Python 完全离线` · `英语 / 西语`

![日间句骨与拆句](docs/reading-light.png)
![夜间意群与问题](docs/reading-dark.png)

## 它能帮你做什么

### 三种视角，随阅读状态切换

顶栏一键切换，不打断心流：

- **原文**：干净的书版排版，无任何标色干扰。
- **意群**：用冷暖淡色块把长句切成自然停顿的语块，标出主干与从句谓语（色块紧贴文字本身，不涂空格与标点）；非谓语按需开启。
- **句骨**：柔和压暗修饰成分，只把「谁干了什么」（主语、谓语、宾／表）和转折／因果／从句路标拎到前面，长难句一眼见主干。

### 卡壳的长句，原地拆开

`Alt + 点击` 任意句子（或选中后在浮动栏点**拆句**），底部原地展开该句的主干、路标与完整动词链，按 `Esc` 收起——不跳页、不丢滚动位置。

### 顺手标词、记手札、带给 AI

- **无摩擦标词**：选中单词或短语，点浮动栏或连按两次 `[` / `]` 即刻写入 `[[双链]]`（支持西语重音与组合字符，可逐次撤销）。正文绝不被自动改动，只有主动标词才写源文件。
- **手札与问题**：右侧边栏随手摘录原句、写手札（保存为 `Notes/reading-notes/` 普通 Markdown，卸载插件照样可读），并可追踪阅读问题或置顶当前阅读目标。
- **带给 AI**：一键整理正文、目标、选段、草稿与已标词为结构化 Markdown，直接粘贴到 Claude、ChatGPT 或 Codex。
- **原生联动**：支持原生页面预览（`Ctrl/⌘ + 悬停`）、核心大纲定位与滚动同步，以及页内查找（`Ctrl/⌘ + F`）。

## 离线且极速

- **零 Python，装完即用**：插件本体仅 3 个文件（约 353 KB）。首次开启分析时按需下载对应语种离线包（约 3 MB，SHA-256 校验，存在库外本机缓存目录，不污染库同步）；网络受限时支持导入本地包或配置镜像。
- **毫秒级离线体验**：内置 WASM + 多核并发引擎。以 95 KB 真实英文教材章节为例，首屏着彩约 **5 ms**、整章分析约 **0.3 秒**，视图切换与查找全程 60fps；改动段落后只重算修改过的段落。完整数据见 [性能优化与实测报告](docs/performance-optimization.md)。
- **引擎自由选**：默认本地离线（免费、断网可用）；也可在 **Obsidian 设置 → 精读** 接入任意 OpenAI 兼容云端模型，或切回旧版 Python。

## 安装与上手

1. **安装插件**
   - **BRAT**：添加仓库 `Schemingboy/obsidian-english-reading-assistant`。
   - **手动安装**：从 [Releases](https://github.com/Schemingboy/obsidian-english-reading-assistant/releases/latest) 下载 `main.js`、`styles.css`、`manifest.json`，放入 `<Vault>/.obsidian/plugins/english-reading-assistant/`，在 Obsidian 设置中启用「English Reading Assistant」（界面中显示为「精读」）。
2. **打开精读**：打开任意英／西语 Markdown 笔记，点左侧书本图标，或从命令面板运行「打开当前文章精读」。
3. **自动识别语言**：首次打开自动判别 `EN` / `ES` 并按篇记忆，也可在顶栏手动切换。

| 快捷键 | 作用 |
| --- | --- |
| `Alt + 点击` | 原地拆开当前句 |
| 选词后连按两次 `[` / `]` | 写入生词双链 `[[word]]` |
| `Ctrl/⌘ + F` | 页内查找 |
| `Ctrl/⌘ + Enter` | 保存当前手札（边栏编辑区） |
| `Esc` | 收起拆句、查找栏或浮层 |

## 隐私与边界

- 离线模式全程本地计算，不上传任何内容；语言包与可选云端密钥均存放在库外本机目录，不写入库内 `data.json`。
- **联网**：只在两种情况下联网——首次启用某个语种时，从本仓库 GitHub Releases（`models-v1`）下载约 3 MB 的语言包并做 SHA-256 校验（也可导入本地包或改用镜像地址）；以及你在设置里主动选择「云端接口」引擎时，把正在阅读的段落发给你自己填写的 OpenAI 兼容接口。默认的本地离线引擎不联网。
- **库外文件**：语言包、预打包缓存和（Obsidian 不提供 SecretStorage 时的）云端密钥保存在本机缓存目录：Windows `%LOCALAPPDATA%\obsidian-jingdu`、macOS `~/Library/Caches/obsidian-jingdu`、Linux `$XDG_CACHE_HOME/obsidian-jingdu`，以免进入库同步；选择「本地 Python」引擎时会运行你指定的本机 Python。
- **剪贴板**：只有点击「带给 AI」时写入剪贴板。无账号、无付费、无广告、无遥测。
- 自动跳过带 `sensitive: true` 或 `scope: skip/meta` 的笔记，以及代码块、数学公式与嵌入内容。
- 离线分析基于轻量统计模型（spaCy `en_core_web_sm` / `es_core_news_sm`），用于降低长文阅读阻力，不作为语法考试判分依据。

## 延伸文档

- [性能优化与实测数据](docs/performance-optimization.md) — 100× 提速架构与各环境基准数据
- [配色与对比度设计](docs/color-design.md) — 日／夜间 WCAG AA 配色依据
- [开发与测试指南](docs/development.md) — 目录结构、分析器协议、同步与回归校验
- [更新记录](CHANGELOG.md) — 完整版本迭代历史

采用 [MIT 许可证](LICENSE)。
