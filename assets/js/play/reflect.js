// 計分頁：反思畫面（規格書第 10.9 節，P3-6）。
// 只建立畫面，送出、草稿同步與角色的切換在 main.js。文字一律以 textContent 寫入，
// 教師自訂的問句、同行者看到的記錄員草稿、伺服器回傳的反思內容也一樣

import { appendBilingual, fillText } from '../i18n.js';

// 反思的字數上限（第 9.4 節第四點）。以字元（code point）計算，與伺服器的 Array.from 相同
export const REFLECT_MAX = 1000;

const HOUR = 3600000;
const DAY = 24 * HOUR;

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function bi(tag, text, vars, className) {
  const node = el(tag, className);
  appendBilingual(node, text, 'span', vars);
  return node;
}

function button(text, onClick, className = 'btn', disabled = false) {
  const b = el('button', className);
  b.type = 'button';
  // 按鈕的雙語排成一行（.tl），與其他按鈕相同
  b.append(bi('span', text, null, 'tl'));
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

/** 字數：以字元計算（表情符號等算 1 個），與伺服器相同 */
export function charCount(text) {
  return Array.from(text ?? '').length;
}

/**
 * 日期與時刻（P-824）：以這台裝置的當地時間顯示（第 10.9 節第六點）。星期取自 P-825（D-189）
 * 回傳 { zh, ja }
 */
export function dateText(strings, iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { zh: '', ja: '' };
  const pad = (n) => String(n).padStart(2, '0');
  const week = strings['P-825'][d.getDay()] ?? { zh: '', ja: '' };
  return fillText(strings['P-824'], {
    month: d.getMonth() + 1,
    day: d.getDate(),
    weekday: week,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  });
}

/**
 * 剩餘時間（P-821 至 P-823，D-189）：48 小時以上以天、1 小時以上以小時、未滿 1 小時以分鐘，都無條件進位。
 * ms 為以伺服器時間計算的剩餘毫秒數
 */
export function remainingText(strings, ms) {
  if (ms >= 48 * HOUR) return fillText(strings['P-821'], { n: Math.ceil(ms / DAY) });
  if (ms >= HOUR) return fillText(strings['P-822'], { n: Math.ceil(ms / HOUR) });
  return fillText(strings['P-823'], { n: Math.max(1, Math.ceil(ms / 60000)) });
}

/**
 * 提交時限的一行（第 10.9 節第六點）。deadline 為 null 時表示沒有自動截止（P-806）。
 * 超過時限時顯示 E-601。serverNow 為換算後的伺服器時間（毫秒）
 */
export function deadlineLine(strings, deadline, serverNow) {
  const p = el('p', 'reflect-deadline');
  p.id = 'reflect-deadline';
  if (!deadline) {
    appendBilingual(p, strings['P-806']);
    return p;
  }
  const ms = Date.parse(deadline) - serverNow;
  if (!(ms > 0)) {
    p.classList.add('is-over');
    appendBilingual(p, strings['E-601']);
    return p;
  }
  appendBilingual(p, strings['P-805'], 'span', { date: dateText(strings, deadline), remaining: remainingText(strings, ms) });
  return p;
}

/**
 * 這一局遇到的概念（P-807）：game/concepts.js 的 reflectConcepts 的結果。
 * 每列為概念名稱（H-345）、2 次以上的次數（H-403）、在哪幾段遇到（P-808）、未提示（P-604）。
 * 最後附「前往設計筆記」（P-809）
 */
function conceptSection(strings, items, conceptData) {
  const sec = el('section', 'reflect-sec');
  sec.append(bi('h2', strings['P-807'], null, 'reflect-h'));
  const names = new Map(conceptData.map((c) => [c.id, c.name]));
  const list = el('ul', 'reflect-concepts');
  for (const it of items) {
    const li = el('li');
    li.append(bi('span', strings['H-345'], { name: names.get(it.concept) ?? { zh: it.concept, ja: it.concept } }, 'tl'));
    if (it.count >= 2) li.append(bi('span', strings['H-403'], { n: it.count }, 'tl inn-concept-count'));
    li.append(bi('span', strings['P-808'], { text: { zh: it.segs.join('、'), ja: it.segs.join('・') } }, 'tl reflect-segs'));
    if (!it.shown) li.append(bi('span', strings['P-604'], null, 'tl inn-concept-note'));
    list.append(li);
  }
  sec.append(list);
  const a = el('a', 'reflect-link');
  a.href = 'index.html#g8';
  appendBilingual(a, strings['P-809']);
  sec.append(a);
  return sec;
}

/** 引導問句（P-810、R-11 至 R-13）。「不顯示」的已在 reflectPrompts 略過，全部不顯示時不放這一區 */
function promptSection(strings, prompts) {
  const sec = el('section', 'reflect-sec');
  sec.append(bi('h2', strings['P-810'], null, 'reflect-h'));
  const ol = el('ol', 'reflect-prompts');
  for (const p of prompts) {
    const li = el('li');
    appendBilingual(li, p.text); // 自訂的問句也以 textContent 寫入
    ol.append(li);
  }
  sec.append(ol);
  return sec;
}

/** 送出的狀態：已送出（P-817，首次送出時刻）或已更新（P-818，最後修改時刻） */
function savedLine(strings, reflection) {
  if (!reflection) return null;
  const updated = Number(reflection.edits) > 0;
  const p = el('p', 'reflect-saved');
  p.setAttribute('role', 'status');
  appendBilingual(p, strings[updated ? 'P-818' : 'P-817'], 'span', {
    time: dateText(strings, updated ? reflection.last : reflection.first),
  });
  return p;
}

/**
 * 輸入框（只建立一次，由 main.js 保留同一個元素）。
 * 小組模式的記錄員與個人模式的每台裝置使用。onInput 在每次輸入後呼叫
 */
export function createReflectInput({ onInput, onComposition }) {
  const area = el('textarea', 'reflect-input');
  area.id = 'reflect-text';
  area.rows = 8;
  area.addEventListener('input', () => onInput(area.value));
  // 輸入法組字中不重畫（組字中換掉輸入框會打斷組字）
  area.addEventListener('compositionstart', () => onComposition(true));
  area.addEventListener('compositionend', () => onComposition(false));
  return area;
}

/** 字數（P-813）。超過上限時加上 is-over */
export function countLine(strings, n) {
  const p = el('p', 'reflect-count');
  p.id = 'reflect-count';
  if (n > REFLECT_MAX) p.classList.add('is-over');
  appendBilingual(p, strings['P-813'], 'span', { n, max: REFLECT_MAX });
  return p;
}

/**
 * 反思畫面。opts：
 *   mode：'group' 或 'individual'
 *   writer：這台裝置可以輸入（小組模式的記錄員、個人模式的每台裝置）
 *   deadline、serverNow：提交時限
 *   concepts：reflectConcepts 的結果，設定為「關」時為 null（不顯示這一區）
 *   conceptData：concepts.json 的概念（名稱）
 *   prompts：reflectPrompts 的結果
 *   input：輸入框（writer 時）
 *   reflection：伺服器上本組（小組）或本裝置（個人）的反思 { text, first, last, edits }，沒有時為 null
 *   companionText：小組模式的同行者，記錄員正在輸入的草稿（沒有時為 null）
 *   busy：送出中
 *   error：送出失敗的訊息編號（E-601 至 E-603 等）
 *   cleared：教師清除了反思，輸入框保留了編輯中的文字（P-826，D-196）
 *   over：已超過時限
 *   onSubmit
 */
export function reflectView(strings, opts) {
  const box = el('section', 'reflect');
  box.setAttribute('aria-labelledby', 'reflect-title');
  const title = el('h1', 'reflect-title');
  title.id = 'reflect-title';
  appendBilingual(title, strings['P-801']);
  // 模式（P-802、P-803）
  title.append(bi('span', strings[opts.mode === 'individual' ? 'P-803' : 'P-802'], null, 'reflect-mode tl'));
  box.append(title);

  // 1 提醒、2 提交時限
  box.append(bi('p', strings['P-804'], null, 'reflect-warn'));
  box.append(deadlineLine(strings, opts.deadline, opts.serverNow));

  // 3 這一局遇到的概念（設定不是「關」，且有遇到的概念）
  if (opts.concepts && opts.concepts.length) box.append(conceptSection(strings, opts.concepts, opts.conceptData));

  // 4 引導問句
  if (opts.prompts.length) box.append(promptSection(strings, opts.prompts));

  // 5 輸入框
  const sec = el('section', 'reflect-sec reflect-write');
  if (opts.writer) {
    const label = el('label', 'reflect-label');
    label.htmlFor = 'reflect-text';
    appendBilingual(label, strings[opts.mode === 'individual' ? 'P-812' : 'P-811']);
    sec.append(label);
    // 輸入框上方：保留的文字是清除前寫的，送出前請確認（D-196）
    if (opts.cleared) {
      const note = bi('p', strings['P-826'], null, 'reflect-cleared');
      note.setAttribute('role', 'status');
      sec.append(note);
    }
    sec.append(opts.input, countLine(strings, charCount(opts.input.value)));
    if (opts.error) sec.append(bi('p', strings[opts.error], null, 'reflect-error'));
    const row = el('div', 'reflect-actions');
    row.append(button(strings[opts.reflection ? 'P-815' : 'P-814'], opts.onSubmit, 'btn btn-primary', opts.busy || opts.over));
    sec.append(row);
    const saved = savedLine(strings, opts.reflection);
    if (saved) sec.append(saved);
    sec.append(bi('p', strings['P-816'], null, 'card-note'));
    if (opts.mode === 'group') sec.append(bi('p', strings['P-820'], null, 'card-note'));
  } else {
    // 小組模式的同行者：記錄員正在輸入時顯示草稿（唯讀），沒有草稿時顯示已送出的內容
    if (opts.companionText !== null && opts.companionText !== undefined) {
      sec.append(bi('p', strings['P-819'], null, 'reflect-label'));
      const view = el('div', 'reflect-mirror');
      view.textContent = opts.companionText;
      sec.append(view);
    } else if (opts.reflection) {
      const view = el('div', 'reflect-mirror');
      view.textContent = opts.reflection.text;
      sec.append(view);
    }
    const saved = savedLine(strings, opts.reflection);
    if (saved) sec.append(saved);
    sec.append(bi('p', strings['P-820'], null, 'card-note'));
  }
  box.append(sec);
  return box;
}

/**
 * 結算收合在最上方（P-720，第 10.9 節第一點）：課後開啟或按下〔開始反思〕之後。
 * open 由 main.js 保存，輪詢重畫後維持展開或收合
 */
export function settleFold(strings, settleNode, { open, onToggle }) {
  const d = el('details', 'settle-fold');
  d.open = open;
  const sum = el('summary', 'settle-fold-sum');
  sum.append(bi('span', strings['P-720'], null, 'tl'));
  d.append(sum, settleNode);
  d.addEventListener('toggle', () => onToggle(d.open));
  return d;
}

/** 結算畫面最下方的〔開始反思〕（P-719，D-182）。房間已關閉時不放（D-184） */
export function startReflectButton(strings, onClick) {
  const row = el('div', 'settle-start');
  row.append(button(strings['P-719'], onClick, 'btn btn-primary'));
  return row;
}
