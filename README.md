# English Reading Assistant

**English** · [简体中文](README.zh-CN.md)

Read long English and Spanish articles closely inside your vault. Long sentences are broken down on your own machine in milliseconds, and your notes are never rewritten unless you choose to link a word.

`Desktop only` · `Offline, no Python needed` · `English / Spanish`

![Light theme: sentence skeleton and breakdown](docs/reading-light.png)
![Dark theme: sense groups and reading questions](docs/reading-dark.png)

> The interface is currently in Simplified Chinese (the view is labelled 精读, "close reading"). The analysis itself works on English and Spanish text.

## What it does

### Three lenses, switched from the top bar

- **Original**: clean book-style typesetting with no colour marks.
- **Sense groups**: soft warm and cool tints split long sentences into natural pause units and mark the main clause and subordinate verbs. Tints sit on the words only, not on spaces or punctuation. Non-finite verbs can be shown on demand.
- **Skeleton**: modifiers fade back so the core of each sentence (subject, verb, object or complement) and its signposts (contrast, cause, clause markers) stand out.

### Break down a hard sentence in place

`Alt + click` any sentence (or select it and choose **拆句** ("break down") in the floating bar). The main clause, signposts and full verb chain open right below it. `Esc` closes it; your scroll position stays where it was.

### Mark words, keep notes, hand it to an AI

- **Word links**: select a word or phrase and use the floating bar, or press `[` or `]` twice, to write a `[[link]]` into the note. Accents and combining characters in Spanish are handled, and each mark can be undone. This is the only time the source note is changed.
- **Notes and questions**: the side panel collects quoted sentences and your notes, saved as plain Markdown under `Notes/reading-notes/`, so they stay readable without the plugin. You can also track reading questions and pin a reading goal.
- **Copy for AI** (带给 AI): one click assembles the text, your goal, selected passages, drafts and marked words into structured Markdown for Claude, ChatGPT or Codex.
- **Works with the core features**: page preview (`Ctrl/Cmd + hover`), the core Outline view with scroll sync, and in-article search (`Ctrl/Cmd + F`).

## Fast and offline

- **Nothing to install**: the plugin is three files (about 360 KB). The first time you analyse a language, it downloads a compact language pack (about 3 MB, SHA-256 verified) into a cache folder outside your vault. You can also import a pack file or point to a mirror.
- **Millisecond-level analysis**: a built-in WASM engine with multi-core workers. On a 95 KB English textbook chapter, the first screen is coloured in about 5 ms and the whole chapter in about 0.3 s. Editing a paragraph re-analyses only that paragraph. Measurements: [performance notes](docs/performance-optimization.md) (Chinese).
- **Choose the engine**: local offline by default (free, works without a network). In the plugin settings you can instead connect any OpenAI-compatible API, or use a local Python install.

## Install

1. **Install the plugin**
   - **Community plugins**: search for "English Reading Assistant" in Settings → Community plugins (once the listing is approved).
   - **BRAT**: add the repository `Schemingboy/obsidian-english-reading-assistant`.
   - **Manual**: download `main.js`, `styles.css` and `manifest.json` from the [latest release](https://github.com/Schemingboy/obsidian-english-reading-assistant/releases/latest) into `<Vault>/.obsidian/plugins/english-reading-assistant/`, then enable "English Reading Assistant".
2. **Open a note**: open any English or Spanish Markdown note and click the book icon in the left ribbon, or run the command 打开当前文章精读 ("open close reading for the current note").
3. **Language detection**: each note is detected as `EN` or `ES` the first time and remembered; you can switch it in the top bar.

| Shortcut | Action |
| --- | --- |
| `Alt + click` | Break down the sentence in place |
| Select, then `[` or `]` twice | Write a `[[word]]` link |
| `Ctrl/Cmd + F` | Search in the article |
| `Ctrl/Cmd + Enter` | Save the current note (side panel editor) |
| `Esc` | Close the breakdown, search bar or popover |

No default hotkeys are registered; all shortcuts above work inside the reading view only.

## Privacy, network and files

- **Network use**: the plugin goes online in two cases only. (1) The first time you enable a language, it downloads that language pack from this repository's GitHub release `models-v1` and checks its SHA-256 hash; you can import a local pack or set a mirror instead. (2) If you choose the cloud engine in settings, the paragraphs you are reading are sent to the OpenAI-compatible endpoint and key that you enter. The default offline engine makes no network requests.
- **Files outside the vault**: language packs, their pre-packed cache and, when the app's secret storage is not available, the cloud API key are kept in a local cache folder so they are not synced with your vault: `%LOCALAPPDATA%\obsidian-jingdu` on Windows, `~/Library/Caches/obsidian-jingdu` on macOS, `$XDG_CACHE_HOME/obsidian-jingdu` on Linux. The optional local Python engine runs the Python interpreter you configure.
- **Clipboard**: written only when you click 带给 AI (Copy for AI).
- No account, payment, ads or telemetry.
- Notes with `sensitive: true` or `scope: skip/meta` in their frontmatter are skipped, as are code blocks, math and embeds.
- The offline analysis uses small statistical models (spaCy `en_core_web_sm` / `es_core_news_sm`). It is meant to make long texts easier to read, not to grade grammar.

### How it differs from similar plugins

Plugins such as English Reading Companion turn highlighted passages into study notes. This plugin works on the whole article as you read: it colours sense groups and sentence skeletons across the text, breaks down any sentence in place, and keeps the source note unchanged.

## More

- [Performance notes](docs/performance-optimization.md), [colour and contrast design](docs/color-design.md), [development and testing](docs/development.md) (Chinese)
- [Changelog](CHANGELOG.md) (Chinese)

Released under the [MIT License](LICENSE).
