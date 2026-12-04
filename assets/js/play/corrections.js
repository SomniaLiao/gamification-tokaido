// 修正類的畫面元件：選單、修改的確認、補登的位置、修正位置的確認（規格書第 8.8 節、第 10.6.4、10.6.5 節）。
// 只建立畫面，流程在 main.js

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

function button(text, onClick, className = 'btn', disabled = false) {
  const b = el('button', className);
  b.type = 'button';
  b.append(inline(text));
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

function para(text, vars, className) {
  const p = el('p', className);
  appendBilingual(p, text, 'span', vars);
  return p;
}

/**
 * 最下方的選單列（P-220）與展開的項目：修改、補登、修正位置。
 * disabled 為 true 時（V5 倒數中、對帳完成後）項目變灰，reason 為說明（P-450 等）。always 的項目（交接）不受影響
 */
export function menuBar(strings, { open, onToggle, items, disabled, reasonText }) {
  const wrap = el('div', 'menu-wrap');
  if (open) {
    const panel = el('div', 'menu-panel');
    panel.id = 'play-menu';
    if (reasonText) panel.append(para(reasonText, null, 'card-missing'));
    for (const item of items) {
      if (item.href) {
        // 遊戲說明（UI-19）：比照 P-302 在新分頁開啟，不離開計分頁
        const a = el('a', 'btn menu-item');
        a.href = item.href;
        a.target = '_blank';
        a.rel = 'noopener';
        a.append(inline(strings[item.id]));
        panel.append(a);
      } else {
        panel.append(button(strings[item.id], item.onClick, 'btn menu-item', (disabled && !item.always) || item.disabled));
      }
    }
    wrap.append(panel);
  }
  const bar = el('nav', 'menu-bar');
  const toggle = button(strings['P-220'], onToggle);
  toggle.setAttribute('aria-expanded', String(open));
  toggle.setAttribute('aria-controls', 'play-menu');
  bar.append(toggle);
  wrap.append(bar);
  return wrap;
}

/** 登記後 30 秒：「剛才的內容正確嗎？〔修改〕」（第 8.8 節第一點、D-62） */
export function confirmBox(strings, onEdit) {
  const box = el('div', 'confirm-box');
  const line = para(strings['P-390']);
  // 登記後焦點移到這一行（main.js），下一個 Tab 就是〔修改〕。只讓程式移入焦點（P4-1）
  line.id = 'confirm-line';
  line.tabIndex = -1;
  box.append(line, button(strings['P-221'], onEdit));
  return box;
}

/** 在旅館以外按「補登」：先詢問「現在補登」或「到旅館再做」（第 8.8 節第七點） */
export function supplementAsk(strings, onNow, onLater) {
  const box = el('section', 'card corr-panel');
  box.append(para(strings['P-415'], null, 'card-body'));
  const foot = el('div', 'card-foot');
  foot.append(button(strings['P-417'], onLater), button(strings['P-416'], onNow, 'btn btn-primary'));
  box.append(foot);
  return box;
}

/**
 * 補登的位置：停過的位置、補登的停留（第 8.8 節第二點、第 10.6.5 節）。
 * names(at) 回傳位置的名稱 { zh, ja }
 */
export function supplementPicker(strings, { visited, newVisit, names, onPick, onCancel }) {
  const box = el('section', 'card corr-panel');
  const head = el('div', 'card-head');
  const h = el('h2', 'card-title');
  h.append(inline(strings['P-411']));
  head.append(h);
  box.append(head);
  const body = el('div', 'card-body');
  if (!visited.length && !newVisit.length) {
    body.append(para(strings['P-420']));
  } else {
    body.append(para(strings['P-414'], null, 'card-note'));
    const group = (titleId, list, isNew) => {
      if (!list.length) return;
      const label = el('div', 'card-label');
      appendBilingual(label, strings[titleId]);
      body.append(label);
      const wrap = el('div', 'choices');
      for (const at of list) {
        const b = el('button', 'btn place-btn');
        b.type = 'button';
        const name = names(at);
        b.append(inline({ zh: `${at} ${name.zh}`, ja: `${at} ${name.ja}` }));
        b.addEventListener('click', () => onPick(at, isNew));
        wrap.append(b);
      }
      body.append(wrap);
    };
    group('P-412', visited, false);
    group('P-413', newVisit, true);
  }
  box.append(body);
  const foot = el('div', 'card-foot');
  foot.append(button(strings['P-329'], onCancel));
  box.append(foot);
  return box;
}

/** 修正位置：說明與確認（第 8.8 節的表格、P-430 至 P-432） */
export function repositionPanel(strings, { at, name, onConfirm, onCancel }) {
  const box = el('section', 'card corr-panel');
  const head = el('div', 'card-head');
  const h = el('h2', 'card-title');
  h.append(inline(strings['P-430']));
  head.append(h);
  box.append(head);
  const body = el('div', 'card-body');
  body.append(para(strings['P-431'], null, 'card-note'));
  if (at) body.append(para({ zh: `${at} ${name.zh}`, ja: `${at} ${name.ja}` }, null, 'chosen-one'));
  box.append(body);
  const foot = el('div', 'card-foot');
  foot.append(button(strings['P-329'], onCancel), button(strings['UI-16'], onConfirm, 'btn btn-primary', !at));
  box.append(foot);
  return box;
}

/**
 * 本組紀錄（P-226、P-530 至 P-532、D-138）：依序號列出種類、位置、內容，作廢的紀錄加註。
 * rows：[{ seq, kind, place: { zh, ja }, detail: [{ zh, ja }], void }]，kind 為 P-531 的索引
 */
export function recordsPanel(strings, { rows, onClose }) {
  const box = el('section', 'card corr-panel');
  const head = el('div', 'card-head');
  const h = el('h2', 'card-title');
  h.append(inline(strings['P-530']));
  head.append(h);
  box.append(head);
  const body = el('div', 'card-body');
  const list = el('ol', 'record-list');
  for (const r of rows) {
    const li = el('li', r.void ? 'record-item is-void' : 'record-item');
    const no = el('span', 'record-seq');
    no.textContent = String(r.seq);
    const main = el('div');
    const line = el('p', 'record-head');
    line.append(inline(strings['P-531'][r.kind]), ' ', inline(r.place));
    if (r.void) {
      const badge = el('strong', 'badge-last');
      badge.append(inline(strings['P-532']));
      line.append(' ', badge);
    }
    main.append(line);
    for (const d of r.detail) main.append(para(d, null, 'preview-note'));
    li.append(no, main);
    list.append(li);
  }
  body.append(list);
  box.append(body);
  const foot = el('div', 'card-foot');
  foot.append(button(strings['UI-18'], onClose));
  box.append(foot);
  return box;
}
