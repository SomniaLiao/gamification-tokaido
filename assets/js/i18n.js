// 語言模式的切換與保存，以及雙語文字的共用工具（規格書第 6 節，沿用 S01）。
// S02 另加：佔位字串的帶入、章編號、計分頁與主控頁的〔文〕切換元件。

import { readText, writeText } from './storage.js';

const STORAGE_KEY = 'tkd.langMode';
const DEFAULT_MODE = 'both';
export const LANG_EVENT = 'tkd:langchange';

// 選項文字固定，不隨模式改變（UI-09）
const MODES = [
  { value: 'zh', label: '中文', lang: 'zh-Hant-TW' },
  { value: 'ja', label: '日本語', lang: 'ja' },
  { value: 'both', label: '中文＋日本語', lang: 'zh-Hant-TW' },
];

const root = document.documentElement;
let pageTitle = null;

// ---------- 佔位字串 ----------

// {coins} 這類佔位字串換成設定值。vars 的值可以是字串、數字，或依語言不同的 { zh, ja }。
// 找不到的佔位字串保留原樣，檢查頁會列出來
export function fillText(text, vars = {}) {
  const fill = (lang) => text[lang].replace(/\{([A-Za-z]+)\}/g, (whole, name) => {
    if (!Object.hasOwn(vars, name)) return whole;
    const value = vars[name];
    return typeof value === 'object' && value !== null ? String(value[lang]) : String(value);
  });
  return { zh: fill('zh'), ja: fill('ja') };
}

// ---------- 雙語文字的輸出 ----------

// 反引號包住的部分拆成 code 元素，其餘為文字節點。全部以 textContent 寫入
export function appendInline(parent, text) {
  for (const part of String(text).split(/(`[^`]+`)/)) {
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      const code = document.createElement('code');
      code.textContent = part.slice(1, -1);
      parent.append(code);
    } else if (part) {
      parent.append(part); // append 字串等同建立文字節點
    }
  }
}

// 中日文字相同，或日語只是以「」標註的中文（概念名稱，D-75），雙語模式只顯示一次
export function isSameText(text) {
  return text.ja === text.zh || text.ja === `「${text.zh}」`;
}

// 把雙語文字輸出成兩個元素，由 CSS 決定顯示哪一個
export function appendBilingual(parent, text, tag = 'span', vars) {
  const filled = vars ? fillText(text, vars) : text;
  for (const [key, lang] of [['zh', 'zh-Hant-TW'], ['ja', 'ja']]) {
    const node = document.createElement(tag);
    node.className = `t t-${key}`;
    node.lang = lang;
    if (key === 'ja' && isSameText(filled)) node.classList.add('t-same');
    appendInline(node, filled[key]);
    parent.append(node);
  }
  return parent;
}

// 屬性（aria-label、title、alt）只能放一種語言：ja 模式用日語，其他模式用中文
export function attributeText(text, vars) {
  const filled = vars ? fillText(text, vars) : text;
  return root.dataset.langMode === 'ja' ? filled.ja : filled.zh;
}

// ---------- 章編號（規格書第 4.2 節第六點、D-83） ----------

// 中文「第 3 章　」、日語「第3章　」。雙語模式中編號只顯示一次（加在中文行），
// 日語行的編號由 CSS 在雙語模式隱藏，所以切換語言時不需要重建
export function appendChapterTitle(parent, number, title) {
  for (const [key, lang] of [['zh', 'zh-Hant-TW'], ['ja', 'ja']]) {
    const node = document.createElement('span');
    node.className = `t t-${key}`;
    node.lang = lang;
    if (number > 0) {
      const num = document.createElement('span');
      num.className = key === 'zh' ? 'chapter-num' : 'chapter-num chapter-num-ja';
      num.textContent = key === 'zh' ? `第 ${number} 章　` : `第${number}章　`;
      node.append(num);
    }
    appendInline(node, title[key]);
    parent.append(node);
  }
  return parent;
}

// ---------- 保存與套用 ----------

function readMode() {
  const saved = readText('local', STORAGE_KEY);
  return MODES.some((mode) => mode.value === saved) ? saved : DEFAULT_MODE;
}

function updateTitle() {
  if (!pageTitle) return;
  const mode = root.dataset.langMode;
  document.title = mode === 'both' ? `${pageTitle.zh} / ${pageTitle.ja}` : pageTitle[mode];
}

// 只改 html 的屬性，顯示與隱藏交給 CSS，不重新載入頁面
function applyMode(value) {
  root.dataset.langMode = value;
  root.lang = MODES.find((mode) => mode.value === value).lang;
  for (const radio of document.querySelectorAll('input[name="langMode"]')) {
    radio.checked = radio.value === value;
  }
  updateTitle();
  document.dispatchEvent(new CustomEvent(LANG_EVENT));
}

// ---------- 切換時保持閱讀位置（沿用 S01） ----------

// 畫面最上方正在讀的區塊。隱藏中的元素沒有方框，跳過
const ANCHOR_SELECTOR = 'main .block[id], main .section-title[id], main .chapter-title[id]';

function findReadingAnchor() {
  for (const node of document.querySelectorAll(ANCHOR_SELECTOR)) {
    if (node.getClientRects().length === 0) continue;
    if (node.getBoundingClientRect().bottom > 0) return node;
  }
  return null;
}

// 切換語言後頁面高度改變，捲動位置卻不變，閱讀位置就會跑掉。
// 所以先記住區塊在畫面上的位置，切換後捲回同樣的位置
function keepReadingPosition(change) {
  const anchor = findReadingAnchor();
  const before = anchor ? anchor.getBoundingClientRect() : null;
  change();
  if (!anchor) return;
  const after = anchor.getBoundingClientRect();
  let target = before.top;
  if (before.top < 0 && before.height > 0) {
    // 區塊上半部已捲出畫面時，改為保持「讀到區塊的幾成」
    target = (before.top / before.height) * after.height;
  }
  window.scrollTo({ top: window.scrollY + (after.top - target), behavior: 'instant' });
}

function chooseMode(value) {
  keepReadingPosition(() => applyMode(value));
  writeText('local', STORAGE_KEY, value); // 存不了就不記住，不影響切換
}

// 在內容顯示之前呼叫，避免先閃過預設的語言
export function initLangMode() {
  applyMode(readMode());
  // 按上一頁時，瀏覽器可能直接還原舊畫面；另一個分頁改了設定時也同步
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) applyMode(readMode());
  });
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) applyMode(readMode());
  });
}

// title 的格式：{ zh, ja }
export function setPageTitle(title) {
  pageTitle = title;
  updateTitle();
}

// ---------- 切換元件 ----------

function modeOption(mode, className) {
  const radio = document.createElement('input');
  radio.type = 'radio';
  radio.name = 'langMode';
  radio.value = mode.value;
  radio.checked = mode.value === root.dataset.langMode;
  radio.addEventListener('change', () => chooseMode(mode.value));

  const label = document.createElement('label');
  label.className = className;
  label.lang = mode.lang;
  const text = document.createElement('span');
  text.textContent = mode.label;
  label.append(radio, text);
  return label;
}

// 說明頁左側欄：三個選項並排（legendText 為 UI-08）
export function createLangSwitch(legendText) {
  const fieldset = document.createElement('fieldset');
  fieldset.className = 'lang-switch';
  fieldset.append(appendBilingual(document.createElement('legend'), legendText));
  const options = document.createElement('div');
  options.className = 'seg';
  for (const mode of MODES) options.append(modeOption(mode, 'seg-option'));
  fieldset.append(options);
  return fieldset;
}

// 計分頁與主控頁的頁首：〔文〕按鈕，點選後展開三個選項（規格書第 6.1 節）。
// 按鈕固定顯示「文」，屬性為 UI-08
export function createLangButton(labelText) {
  const wrap = document.createElement('div');
  wrap.className = 'lang-pop';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'tool-btn lang-pop-btn';
  button.textContent = '語';
  button.setAttribute('aria-expanded', 'false');

  const menu = document.createElement('fieldset');
  menu.className = 'lang-pop-menu';
  menu.hidden = true;
  const legend = appendBilingual(document.createElement('legend'), labelText);
  legend.className = 'visually-hidden';
  menu.append(legend);
  for (const mode of MODES) menu.append(modeOption(mode, 'lang-pop-option'));

  const menuId = `lang-pop-${Math.random().toString(36).slice(2, 8)}`;
  menu.id = menuId;
  button.setAttribute('aria-controls', menuId);

  const updateLabel = () => button.setAttribute('aria-label', attributeText(labelText));
  updateLabel();
  document.addEventListener(LANG_EVENT, updateLabel);

  const setOpen = (open) => {
    // 選單預設對齊按鈕的右緣往左展開。按鈕在畫面左半部時（手機的計分頁），
    // 往左展開會超出螢幕，改為對齊左緣往右展開（P4-2）
    if (open) {
      const box = button.getBoundingClientRect();
      menu.classList.toggle('is-start', box.left + box.width / 2 < window.innerWidth / 2);
    }
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) menu.querySelector('input:checked')?.focus();
  };
  button.addEventListener('click', () => setOpen(menu.hidden));
  // 選好之後收合，焦點回到按鈕
  menu.addEventListener('change', () => { setOpen(false); button.focus(); });
  // Esc 或點選單以外的地方時收合
  wrap.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) { setOpen(false); button.focus(); }
  });
  document.addEventListener('click', (event) => {
    if (!menu.hidden && !wrap.contains(event.target)) setOpen(false);
  });

  wrap.append(button, menu);
  return wrap;
}
