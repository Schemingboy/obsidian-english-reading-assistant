# 精读 · Obsidian

为任意英语或西班牙语 Markdown 打开沉浸式精读视图：**原文 / 意群 / 句骨**三透镜切换、原地**拆句**、一步**标词**双链、**摘录**手札、**问题**追踪与一键**带给 AI**。分析全程离线，不修改原文；只有主动标词才写入双链，手札保存为独立 Markdown。

当前版本 **1.0.0**（桌面插件，Windows 验证通过，暂未发布至 Obsidian 社区插件目录）。

## 核心体验

![日间句骨与拆句](docs/reading-light.png)
![夜间意群与问题](docs/reading-dark.png)

### 三透镜分段单选

顶栏居中仅保留一个分段控制器，按当下阅读状态一键切换：

- **原文**：纯净书版排版，无任何标色干扰，检验裸读心流。
- **意群**：交替青绿／暖沙底色与 `0.10em` 呼吸间隙组织意象，搭配主干谓语实线与从句谓语双线；非谓语可在右侧选项中按需开启。
- **句骨**：图形—背景分层直击「谁干了什么」。主干（**主语**、**谓语**、**宾／表**）保持全对比度与清晰锚定，从句与逻辑**路标**（`Although` / `because` / `that` / `cuando` / `aunque` / `sin embargo` 等）以柔和暖陶色标出结构转折，其余修饰柔和退后（仍满足 WCAG AA ≥ 4.5:1）。

### 原地拆句

在任意句子上按 `Alt + 点击`，或选中文字后在浮动栏点**拆句**，正文底部即展开该句结构托盘——清晰列出**主干**、**路标**与完整**动词链**，同时在原文高亮该句全部谓语与非谓语。按 `Esc` 立即收起，不打断滚动位置，也不改动原文偏移。

### 选区浮动栏与无摩擦标词

- **自动语言识别与后台分析**：首次打开文章自动判别英语（`EN`）或西语（`ES`）并加载本地缓存／句法分析；点击顶栏 `EN | ES` 可手动切换并按篇记忆。
- **就地浮动栏**：选中英文或西语单词／短语（最多 3 词），选区上方浮出**标词**、**摘录**、**拆句**；选中长句则提供**摘录**、**拆句**、**带给 AI**。
- **键盘捷径**：选词后 1.5 秒内连按两次 `[`、`]`、`{` 或 `}` 立即写入 `[[word]]` 双链；支持西语重音字母、`ñ` 与 NFD 组合重音；顶栏**撤销**按钮仅在有撤销记录时出现，逐次无损复原。
- **原生联动**：支持 Obsidian 原生页面预览（默认 `Ctrl/Command + 悬停`）、原生核心大纲定位与滚动高亮、`Ctrl/Command + F` 页内查找。

### 手札、问题与带给 AI

- **统一纸面边栏**：浅色与深色主题均与正文共用纸面底色，仅以 1px 细线分隔，收起后进入居中专注阅读。
- **手札**：支持多段摘录、Markdown 实时预览、`Ctrl/Command + B / I` 格式化、`Ctrl/Command + Enter` 保存，以及已保存记录原地编辑与引文跳回。正式手札保存在 `Notes/reading-notes/`，卸载插件仍完全可读。
- **问题**：优先加载本机题库 `focus-questions.json`，否则自动提取正文问句或提供简洁导读题；顶部以图形分格条和圆点标示作答进度，支持自定**目标**固定于阅读栏上方。
- **带给 AI**：移除重型内置 Agent 对话与密钥管理，改以顶栏与选区一键**带给 AI**——复制含 `[P1]` 段号的正文、当前目标、关注选段、手札草稿与本文已标词的结构化 Markdown，直接粘贴到 Claudian、Claude、Codex 或 ChatGPT。

## 统一功能命名

| 功能名 | 作用 |
| --- | --- |
| **原文 / 意群 / 句骨** | 三种互斥阅读透镜（纯净排版 / 水平分组 / 垂直主干与路标） |
| **拆句** | 展开当前句的主干、路标与动词链 |
| **路标** | 从句与逻辑连接词提示（转折、因果、条件、时间、从句、并列） |
| **标词 / 撤销** | 就地写入或撤回生词双链 |
| **摘录** | 将选中原文加入当前手札 |
| **手札 / 问题 / 目标** | 边栏记录、问题追踪与当前阅读目标 |
| **带给 AI** | 一键复制结构化阅读上下文给外部 AI |
| **查找 / 源文件 / 刷新 / 边栏** | 顶栏图标工具，悬停显示简短名称 |

## 深浅配色与对比度

所有颜色经 `python plugin/check-colors.py` 校验，满足 WCAG AA（≥ 4.5:1），设计依据见 [配色设计说明](docs/color-design.md)。

| 指标 | 日间 | 夜间 |
| --- | --- | --- |
| 意群交替底色（青绿／暖沙） | `#e4f2ed` / `#f7edcf` | `#223c39` / `#423a29` |
| 意群正文与三类动词最低对比度 | 5.89:1 | 6.44:1 |
| 句骨修饰层对比度 | 5.31:1 | 5.61:1 |
| 句骨路标对比度 | 7.06:1 | 9.03:1 |

## 架构瘦身与本地安装

1.0.0 将运行文件从 7 个精简为 **4 个核心文件**（`main.js`、`styles.css`、`manifest.json`、`analyzer.py`），零外部 JS 运行时依赖。

1. 准备本地 Python 3.13 环境与 spaCy 模型（英语必选，西语可选）：

   ```powershell
   python -m venv .runtime
   .runtime/Scripts/python.exe -m pip install -r plugin/requirements.txt
   .runtime/Scripts/python.exe -m pip install -r plugin/requirements-spanish.txt
   ```

2. 新建 `sync.local.json`（已被 Git 忽略）：

   ```json
   {
     "vault": "C:/path/to/your-vault",
     "python": "C:/path/to/this-project/.runtime/Scripts/python.exe"
   }
   ```

3. 预览并同步安装：

   ```powershell
   python scripts/sync.py --check
   python scripts/sync.py
   ```

## 开发与校验

```powershell
node plugin/check.js
node plugin/check-language.js
python plugin/check-colors.py
python scripts/check-sync.py
python -m py_compile plugin/analyzer.py scripts/sync.py
.runtime/Scripts/python.exe plugin/check.py
.runtime/Scripts/python.exe plugin/check-spanish.py --allow-known-model-errors
```

更多实现细节见 [开发说明](docs/development.md) 与 [更新记录](CHANGELOG.md)。

## 已知边界

- 本地分析采用 spaCy `en_core_web_sm`（r6）与 `es_core_news_sm`（r2）加分语言规则，是离线阅读脚手架，不能作为语法考试判分依据。
- `es_core_news_sm` 3.8.0 在 `check-spanish.py` 的 30 句独立样本中仍保留 4 处已知小模型漏标（`cantas`、`llamé`、`Cultivan`、`Vienes`），默认严格测试会报告，显式 `--allow-known-model-errors` 仅放行此 4 处。
- 标记 `sensitive: true` 或 `scope: skip/meta` 的笔记禁止读取正文；数学公式、代码块和嵌入内容不参与分析与标词。
