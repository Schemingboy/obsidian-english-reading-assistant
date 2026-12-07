const { Plugin, FileView, MarkdownRenderer, Component, Notice, TFile, Scope, Keymap, setIcon } = require('obsidian');
const { spawn } = require('child_process');
const path = require('path');
const { createHash, randomUUID } = require('crypto');
const { setImmediate } = require('timers');

const TYPE = 'english-reading-assistant';
const VERSION = 'spacy-en-sm-3.8.0-r6';
const VERSIONS = { en: VERSION, es: 'spacy-es-sm-3.8.0-r2' };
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

function analysisKey(texts, language = 'en') {
  if (!Object.hasOwn(VERSIONS, language)) throw Error('仅支持英语或西语。');
  return hash(language + VERSIONS[language] + JSON.stringify(texts));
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

function valid(result, texts, language = 'en') {
  if (!Object.hasOwn(VERSIONS, language) || result?.version !== VERSIONS[language] || (result.language || 'en') !== language || !Array.isArray(result.blocks) || result.blocks.length !== texts.length) return false;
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

  async analyzeCurrent() {
    if (this.stale) throw Error('源文件已变化，请先刷新。');
    if (this.analysisReady) { this.syncLensUI(true); return; }
    if (this.article.hasAttribute('aria-busy')) throw Error('文章正在加载。');
    const generation = this.generation, language = this.language || 'en';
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
      const key = analysisKey(texts, language);
      const cache = `${this.plugin.manifest.dir}/cache/${key}.json`;
      let result;
      if (await this.app.vault.adapter.exists(cache)) {
        try { result = JSON.parse(await this.app.vault.adapter.read(cache)); } catch { /* Rebuild corrupt cache. */ }
      }
      if (generation !== this.generation || this.stale) return;
      const cached = valid(result, texts, language);
      if (!cached) {
        try { result = await this.plugin.runAnalyzer(texts, child => this.worker = child, language); }
        finally { if (generation === this.generation) this.worker = null; }
        if (!valid(result, texts, language)) throw Error('分析结果与正文区间不一致，已跳过标色。');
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

class ReadingPlugin extends Plugin {
  async onload() {
    this.data = { drafts: {}, notes: {} };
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

  runAnalyzer(texts, onChild = () => {}, language = 'en') {
    if (!Object.hasOwn(VERSIONS, language)) return Promise.reject(Error('仅支持英语或西语。'));
    const base = this.app.vault.adapter.getBasePath();
    return new Promise((resolve, reject) => {
      const child = spawn(this.pythonPath, [path.join(base, this.manifest.dir, 'analyzer.py')], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
      onChild(child); let output = '', errors = '';
      const timer = setTimeout(() => { child.kill(); reject(Error('本地分析超时，原文与手札仍可使用。')); }, 120000);
      child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
      child.stdout.on('data', data => { output += data; if (output.length > 50_000_000) child.kill(); });
      child.stderr.on('data', data => errors = (errors + data).slice(-3000));
      child.on('error', error => { clearTimeout(timer); reject(Error(`本地分析器不可用：${error.message}`)); });
      child.stdin.on('error', () => {});
      child.on('close', code => { clearTimeout(timer); if (code !== 0) return reject(Error(`本地分析失败：${errors || code}`)); try { resolve(JSON.parse(output)); } catch { reject(Error('分析器返回了无效数据。')); } });
      child.stdin.end(JSON.stringify({ texts, language }), 'utf8');
    });
  }

  onunload() {
    for (const restore of this.outlineAdapters?.values() || []) restore();
    this.outlineAdapters?.clear();
    this.app.workspace.detachLeavesOfType(TYPE);
    this.flush().catch(e => console.error('精读草稿保存失败', e));
  }
}

module.exports = ReadingPlugin;
module.exports.checks = {
  Reader, detectLanguage, analysisKey, wordPart, valid, locate, hash,
  vocabTarget, linkCandidates, applyLinkPatch, noteEntries, updatedEntry, replaceEntry, buildAiBundle
};
