// 交接與接手的畫面元件（規格書第 10.4 節）：交接碼、我來當記錄員、接手記錄。
// 只建立畫面，送出與角色的切換在 main.js

import { appendBilingual } from '../i18n.js';

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function inline(text, vars) {
  const span = el('span', 'tl');
  appendBilingual(span, text, 'span', vars);
  return span;
}

function para(text, vars, className) {
  const p = el('p', className);
  appendBilingual(p, text, 'span', vars);
  return p;
}

function button(text, onClick, className = 'btn', disabled = false) {
  const b = el('button', className);
  b.type = 'button';
  b.append(inline(text));
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function panel(strings, titleId) {
  const box = el('section', 'card corr-panel');
  const head = el('div', 'card-head');
  const h = el('h2', 'card-title');
  h.append(inline(strings[titleId]));
  head.append(h);
  box.append(head);
  return box;
}

/**
 * 交接碼：身分字串的 SHA-256 雜湊，取前 8 個十六進位字元轉為整數，除以 10,000 的餘數補足 4 位。
 * 與伺服器的 handoffCode 相同，離線也能算出（第 10.4 節第一點）。
 * crypto.subtle 只能在 https 或本機使用，GitHub Pages 與 127.0.0.1 都符合
 */
export async function handoverCode(token) {
  const bytes = new TextEncoder().encode(token);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = [...digest.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return String(parseInt(hex, 16) % 10000).padStart(4, '0');
}

/** 記錄員：顯示交接碼（P-501 至 P-503） */
export function handoverPanel(strings, { code, onClose }) {
  const box = panel(strings, 'P-501');
  const body = el('div', 'card-body');
  body.append(para(strings['P-502'], null, 'card-note'));
  const label = el('div', 'card-label');
  appendBilingual(label, strings['P-503']);
  const digits = el('p', 'hand-code');
  // 大字、字距加寬，口頭轉告時容易對照
  digits.textContent = code ?? '····';
  digits.setAttribute('aria-live', 'polite');
  body.append(label, digits);
  box.append(body);
  const foot = el('div', 'card-foot');
  foot.append(button(strings['P-329'], onClose));
  box.append(foot);
  return box;
}

/**
 * 同行者：輸入交接碼（P-504 至 P-506）。
 * error 為 { id, vars }（E-302、E-303 等），busy 時按鈕變灰
 */
export function claimPanel(strings, { value, error, busy, onInput, onSubmit, onCancel }) {
  const box = panel(strings, 'P-504');
  const body = el('div', 'card-body');
  const label = el('label', 'card-label');
  label.htmlFor = 'claim-code';
  appendBilingual(label, strings['P-505']);
  const input = el('input', 'room-input hand-input');
  input.id = 'claim-code';
  input.type = 'text';
  input.inputMode = 'numeric';
  input.autocomplete = 'off';
  input.maxLength = 4;
  input.pattern = '[0-9]{4}';
  input.value = value;
  input.addEventListener('input', () => {
    // 只留數字，最多 4 位
    const v = input.value.replace(/\D/g, '').slice(0, 4);
    if (v !== input.value) input.value = v;
    onInput(v);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && /^\d{4}$/.test(input.value) && !busy) onSubmit();
  });
  body.append(label, input);
  if (error) {
    const p = para(strings[error.id], error.vars, 'card-missing');
    p.setAttribute('role', 'alert');
    body.append(p);
  }
  box.append(body);
  const foot = el('div', 'card-foot');
  // 鎖定中也可以按：老師在試算表解除後直接重試，還沒解除時伺服器會再回 E-303
  foot.append(button(strings['P-329'], onCancel), button(strings['P-506'], onSubmit, 'btn btn-primary', busy || !/^\d{4}$/.test(value)));
  box.append(foot);
  return box;
}

/** 同行者：記錄員失聯時的「接手記錄」（P-510、P-511） */
export function takeoverBox(strings, { seconds, busy, error, onTakeover }) {
  const box = el('section', 'takeover');
  box.setAttribute('role', 'status');
  box.append(para(strings['P-511'], { takeoverSeconds: seconds }));
  if (error) box.append(para(strings[error.id], error.vars, 'card-missing'));
  box.append(button(strings['P-510'], onTakeover, 'btn btn-primary', busy));
  return box;
}

/**
 * 新記錄員：舊裝置上沒有送出的紀錄（第 10.4 節第三點、P-520 至 P-524）。
 * items：[{ id, kind, place: { zh, ja }, detail: [{ zh, ja }], dup, canSupplement, reason: { id, vars } }]
 * kind 為 P-531 的索引（登記、修改、補登、修正位置、錢幣調整、對帳完成）
 */
export function orphanPanel(strings, { items, onSupplement, onDiscard, busy }) {
  const box = panel(strings, 'P-520');
  box.classList.add('orphan-panel');
  const body = el('div', 'card-body');
  body.append(para(strings['P-521'], null, 'card-note'));
  const list = el('ul', 'orphan-list');
  for (const item of items) {
    const li = el('li', 'orphan-item');
    const head = el('p', 'orphan-head');
    head.append(inline(strings['P-531'][item.kind]), ' ', inline(item.place));
    if (item.dup) {
      const badge = el('strong', 'badge-last');
      badge.append(inline(strings['P-524']));
      head.append(' ', badge);
    }
    li.append(head);
    for (const d of item.detail) li.append(para(d, null, 'preview-note'));
    const row = el('div', 'choices');
    row.append(
      button(strings['P-523'], () => onDiscard(item.id), 'btn', busy),
      button(strings['P-522'], () => onSupplement(item.id), 'btn btn-primary', busy || !item.canSupplement),
    );
    li.append(row);
    // 不能補登的原因，寫法比照 P-241（按鈕旁的說明）
    if (item.reason) li.append(para(strings[item.reason.id], item.reason.vars, 'card-missing'));
    list.append(li);
  }
  body.append(list);
  box.append(body);
  return box;
}
