// 桌面配置圖（說明頁第 1 章，規格書第 4.2.1 節、D-31）。
// P1-3：兩種模式、熱點按鈕、說明、擺設步驟的切換。圖板的線條與熱點座標於 P1-5 完成。

import { appendBilingual, appendChapterTitle, attributeText, fillText, LANG_EVENT } from './i18n.js';
import { safeAnchor } from './paths.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
let boardCount = 0;

function element(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

// 熱點的編號以圓圈數字顯示（1 → ①）
const circled = (n) => String.fromCodePoint(0x2460 + n - 1);

// V2、V4 才需要的項目。說明頁沒有房間，讀不到設定，所以一律顯示並標 UI-57（第 4.2.1 節）
function optionalBadge(when, strings) {
  if (when !== 'v2' && when !== 'v4') return null;
  const badge = element('span', 'badge-optional');
  const inner = element('span', 'tl');
  appendBilingual(inner, strings['UI-57']);
  badge.append(inner);
  return badge;
}

// 圖板的外框。P1-5 改為 board-svg 的完整繪製
function drawBoard() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 640 260');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const frame = document.createElementNS(SVG_NS, 'rect');
  for (const [key, value] of Object.entries({ x: 70, y: 80, width: 500, height: 110, rx: 8, class: 'board-frame' })) {
    frame.setAttribute(key, String(value));
  }
  svg.append(frame);
  return svg;
}

// 熱點的連結：落腳地圖鑑用 UI-61，章用章的標題
function hotspotLink(spot, context) {
  const anchor = safeAnchor(spot.link);
  if (!anchor) return null;
  const link = element('a', 'board-link');
  link.href = anchor;
  const id = anchor.slice(1);
  if (context.locationTitles[id]) {
    appendBilingual(link, context.strings['UI-61'], 'span', { name: context.locationTitles[id] });
  } else if (context.chapterTitles[id]) {
    const chapter = context.chapterTitles[id];
    appendChapterTitle(link, chapter.number, chapter.title);
  } else {
    return null;
  }
  return element('p').appendChild(link).parentNode;
}

export function renderBoard(block, context) {
  const { strings, vars } = context;
  const hotspots = Array.isArray(block.hotspots) ? block.hotspots : [];
  const steps = Array.isArray(block.steps) ? block.steps : [];
  boardCount += 1;
  const name = `board-mode-${boardCount}`;

  const root = element('div', 'board');

  // ---------- 模式 ----------
  const modes = element('div', 'board-modes');
  modes.append(appendBilingual(element('span', 'tl board-modes-label'), strings['UI-50']));
  const seg = element('div', 'seg');
  seg.setAttribute('role', 'radiogroup');
  for (const [value, textId] of [['explore', 'UI-51'], ['setup', 'UI-52']]) {
    const label = element('label', 'seg-option');
    const radio = element('input');
    radio.type = 'radio';
    radio.name = name;
    radio.value = value;
    radio.checked = value === 'explore';
    const text = element('span');
    text.append(appendBilingual(element('span', 'tl'), strings[textId]));
    label.append(radio, text);
    seg.append(label);
  }
  modes.append(seg);

  // ---------- 圖與熱點 ----------
  const figure = element('figure', 'board-figure');
  figure.append(drawBoard());
  const buttons = new Map();
  for (const spot of hotspots) {
    const button = element('button', 'hotspot');
    button.type = 'button';
    button.dataset.id = spot.id;
    button.setAttribute('aria-expanded', 'false');
    // 座標為百分比。以 CSSOM 設定，不使用行內 style 屬性（CSP）
    button.style.left = `${Number(spot.x)}%`;
    button.style.top = `${Number(spot.y)}%`;
    const num = element('span');
    num.textContent = circled(spot.n);
    button.append(num);
    figure.append(button);
    buttons.set(spot.id, button);
  }

  const help = appendBilingual(element('p', 'board-help'), strings['UI-56']);
  const detail = element('div', 'board-detail');
  detail.setAttribute('aria-live', 'polite');
  const nav = element('div', 'board-nav');

  function labelButtons() {
    for (const spot of hotspots) {
      buttons.get(spot.id).setAttribute('aria-label', `${circled(spot.n)} ${attributeText(spot.title, vars)}`);
    }
  }

  // ---------- 認識桌面 ----------
  function showSpot(spot) {
    for (const [id, button] of buttons) button.setAttribute('aria-expanded', String(id === spot.id));
    const title = element('h3', 'board-detail-title');
    const filled = fillText(spot.title, vars);
    // 編號接在兩種語言的名稱前面，雙語時兩行都有編號
    appendBilingual(title, { zh: `${circled(spot.n)} ${filled.zh}`, ja: `${circled(spot.n)} ${filled.ja}` });
    const badge = optionalBadge(spot.when, strings);
    if (badge) title.append(badge);
    const text = appendBilingual(element('div'), fillText(spot.text, vars), 'p');
    detail.replaceChildren(title, text);
    const link = hotspotLink(spot, context);
    if (link) detail.append(link);
  }

  // ---------- 一起擺設 ----------
  let stepIndex = 0;
  function showStep() {
    const step = steps[stepIndex];
    if (!step) return;
    const focus = new Set(step.focus ?? []);
    for (const [id, button] of buttons) {
      button.classList.toggle('is-dim', !focus.has(id));
      button.setAttribute('aria-expanded', 'false');
    }
    const text = appendBilingual(element('div'), fillText(step.text, vars), 'p');
    detail.replaceChildren(text);
    const badge = optionalBadge(step.when, strings);
    if (badge) detail.prepend(element('p').appendChild(badge).parentNode);

    const prev = element('button', 'btn');
    prev.type = 'button';
    prev.append(appendBilingual(element('span', 'tl'), strings['UI-53']));
    prev.disabled = stepIndex === 0;
    prev.addEventListener('click', () => { stepIndex -= 1; showStep(); });
    const count = appendBilingual(element('span', 'board-count tl'), strings['UI-55'], 'span',
      { n: stepIndex + 1, total: steps.length });
    const next = element('button', 'btn btn-primary');
    next.type = 'button';
    next.append(appendBilingual(element('span', 'tl'), strings['UI-54']));
    next.disabled = stepIndex === steps.length - 1;
    next.addEventListener('click', () => { stepIndex += 1; showStep(); });
    nav.replaceChildren(prev, count, next);
  }

  function setMode(mode) {
    root.dataset.mode = mode;
    if (mode === 'setup') {
      help.hidden = true;
      nav.hidden = false;
      stepIndex = 0;
      showStep();
    } else {
      help.hidden = false;
      nav.hidden = true;
      for (const button of buttons.values()) button.classList.remove('is-dim');
      detail.replaceChildren();
    }
  }

  seg.addEventListener('change', (event) => setMode(event.target.value));
  for (const spot of hotspots) {
    // 一起擺設時，點熱點也顯示該項說明，不改變步驟
    buttons.get(spot.id).addEventListener('click', () => showSpot(spot));
  }
  labelButtons();
  document.addEventListener(LANG_EVENT, labelButtons);

  root.append(modes, figure, help, detail, nav);
  setMode('explore');
  return root;
}
