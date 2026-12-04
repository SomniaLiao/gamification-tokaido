// 計分頁的加入流程：房間碼、選組別、角色、等待開始、出發順序（規格書第 10.1、10.2 節）。
// 這裡只建立畫面的元件，流程與通訊在 main.js。文字一律以 textContent 寫入

import { appendBilingual } from '../i18n.js';
import { TEAM_CODES } from '../paths.js';

// 組別圓章的漢字。中文模式與日語模式都使用同一組字（規格書第 5.2 節第二點、D-77）
export const TEAM_KANJI = Object.freeze({ mizu: '水', hai: '灰', midori: '緑', ki: '黄', murasaki: '紫' });
// 組名的編號（P-111 至 P-115）
export const TEAM_NAME_IDS = Object.freeze({ mizu: 'P-111', hai: 'P-112', midori: 'P-113', ki: 'P-114', murasaki: 'P-115' });

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** 組別圓章：顏色加漢字，顏色不是唯一的辨識線索 */
export function teamSeal(team) {
  const seal = el('span', 'team-seal');
  seal.dataset.team = team;
  seal.setAttribute('aria-hidden', 'true');
  seal.textContent = TEAM_KANJI[team];
  return seal;
}

/** 圓章與組名 */
export function teamLabel(strings, team, className = 'team-label') {
  const wrap = el('span', className);
  const name = el('span', 'team-label-name');
  appendBilingual(name, strings[TEAM_NAME_IDS[team]]);
  wrap.append(teamSeal(team), name);
  return wrap;
}

/** 按鈕的文字：雙語排成一行（.tl），顏色跟著按鈕 */
function buttonText(text) {
  const span = el('span', 'tl');
  appendBilingual(span, text);
  return span;
}

/** 面板的標題 */
function panelTitle(strings, id) {
  const h = el('h1', 'join-title');
  appendBilingual(h, strings[id]);
  return h;
}

/**
 * 房間碼的輸入（P-101 至 P-103）。error 為錯誤訊息的編號（E-201、E-202）
 */
export function roomForm(strings, { value = '', error = null, onSubmit }) {
  const panel = el('section', 'join-panel');
  panel.append(panelTitle(strings, 'P-101'));

  const form = el('form', 'room-form');
  form.noValidate = true; // 格式由程式檢查，錯誤訊息用內容稿的文字

  const label = el('label', 'room-label');
  label.htmlFor = 'room-input';
  appendBilingual(label, strings['P-102']);
  const input = el('input', 'room-input');
  input.id = 'room-input';
  input.type = 'text';
  input.value = value;
  input.maxLength = 5;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('autocapitalize', 'characters');
  input.setAttribute('inputmode', 'text');
  // 小寫自動轉為大寫，房間碼只有大寫英文與數字
  input.addEventListener('input', () => { input.value = input.value.toUpperCase(); });

  const message = el('p', 'form-error');
  message.id = 'room-error';
  if (error) {
    appendBilingual(message, strings[error]);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', 'room-error');
  } else {
    message.hidden = true;
  }

  const submit = el('button', 'btn btn-primary');
  submit.type = 'submit';
  submit.append(buttonText(strings['P-103']));

  form.append(label, input, message, submit);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    onSubmit(input.value.trim().toUpperCase());
  });
  panel.append(form);
  return { panel, focus: () => input.focus() };
}

/**
 * 選組別（P-104 至 P-106）：五色圓章。已有記錄員的組另外說明「加入成為同行者」。
 * teams 為快照的 teams（recorderIdle 不是 null 表示已有記錄員）
 */
export function teamPicker(strings, { teams, disabled = false, onlyJoined = false, onPick }) {
  const panel = el('section', 'join-panel');
  const list = el('ul', 'team-pick');
  for (const team of TEAM_CODES) {
    const info = teams.find((t) => t.team === team);
    // 反思中、已關閉時不能加入，沒參加的組選了也沒有資料，只列已加入的組（D-195）
    if (onlyJoined && !info) continue;
    const taken = Boolean(info && info.recorderIdle !== null && info.recorderIdle !== undefined);
    const li = el('li');
    const button = el('button');
    button.type = 'button';
    button.dataset.team = team;
    button.disabled = disabled;
    const text = el('span');
    const name = el('span', 'team-pick-name');
    appendBilingual(name, strings[TEAM_NAME_IDS[team]]);
    text.append(name);
    if (taken) {
      const note = el('small');
      appendBilingual(note, strings['P-106']);
      text.append(note);
    }
    button.append(teamSeal(team), text);
    button.addEventListener('click', () => onPick(team));
    li.append(button);
    list.append(li);
  }
  if (!list.children.length) {
    // 只列已加入的組而一組都沒有：只說明沒有可以查看的內容，不顯示「選擇顏色」的標題與說明（P-124、D-195 補充）
    const empty = el('p', 'join-lead');
    appendBilingual(empty, strings['P-124']);
    panel.append(empty);
    return panel;
  }
  panel.append(panelTitle(strings, 'P-104'));
  const lead = el('p', 'join-lead');
  appendBilingual(lead, strings['P-105']);
  panel.append(lead, list);
  return panel;
}

/**
 * 角色的說明（P-107、P-108）。記錄員另有「在這台裝置保留記錄員身分」（P-109、P-110）。
 * 已關閉時不能再提交反思，保留身分沒有作用，不顯示 P-109、P-110（closed，D-195 補充）
 */
export function roleNote(strings, { role, persist, closed = false, onPersist, onChangeTeam }) {
  const box = el('div', 'role-note');
  const p = el('p');
  appendBilingual(p, strings[role === 'recorder' ? 'P-107' : 'P-108']);
  box.append(p);

  if (role === 'recorder' && !closed) {
    const row = el('div', 'check-row');
    const input = el('input');
    input.type = 'checkbox';
    input.id = 'persist-token';
    input.checked = persist;
    input.setAttribute('aria-describedby', 'persist-help');
    const label = el('label');
    label.htmlFor = 'persist-token';
    appendBilingual(label, strings['P-109']);
    input.addEventListener('change', () => onPersist(input.checked));
    row.append(input, label);
    const help = el('p', 'check-help');
    help.id = 'persist-help';
    appendBilingual(help, strings['P-110']);
    box.append(row, help);
  } else if (role !== 'recorder') {
    // 同行者可以改選組別（第 10.1 節第三點）。已關閉時的記錄員兩者都不顯示
    const button = el('button', 'btn');
    button.type = 'button';
    button.append(buttonText(strings['P-123']));
    button.addEventListener('click', onChangeTeam);
    box.append(button);
  }
  return box;
}

/** 準備中：等待教師開始，列出已加入的組（P-116、P-117） */
export function waitingView(strings, { teams, myTeam }) {
  const panel = el('section', 'join-panel');
  panel.append(panelTitle(strings, 'P-116'));
  const h = el('h2', 'join-sub');
  appendBilingual(h, strings['P-117']);
  const list = el('ul', 'joined-list');
  for (const t of [...teams].sort((a, b) => a.joined - b.joined)) {
    const li = el('li');
    if (t.team === myTeam) li.setAttribute('aria-current', 'true');
    li.append(teamLabel(strings, t.team));
    list.append(li);
  }
  panel.append(h, list);
  return panel;
}

/**
 * 遊戲中：出發順序與排列方式（P-118 至 P-122、D-57）。
 * order 的最後一組最先出發。lateJoin 為開始之後才加入的組
 */
export function orderView(strings, { order, myTeam, lateJoin }) {
  const panel = el('section', 'join-panel');
  panel.append(panelTitle(strings, 'P-118'));
  const lead = el('p', 'join-lead');
  appendBilingual(lead, strings['P-119']);
  // 第二句「排在最後的組最先出發」加粗醒目，與主控頁相同（D-173、丙-1）。
  // 文字不改，中日文各自在第一個句號之後切開，以 textContent 寫入。找不到句號時照常顯示
  for (const span of lead.querySelectorAll('.t, .t-ja')) {
    const text = span.textContent;
    const cut = text.indexOf('。') + 1;
    if (cut <= 0 || cut >= text.length) continue;
    const strong = el('strong', 'order-key');
    strong.textContent = text.slice(cut);
    span.replaceChildren(document.createTextNode(text.slice(0, cut)), strong);
  }
  panel.append(lead);

  const list = el('ol', 'order-list');
  order.forEach((team, i) => {
    // 最先出發的組（順序的最後一組）以醒目的顏色標示，與主控頁相同（D-173、丙-1）
    const li = el('li', i === order.length - 1 ? 'is-first-mover' : '');
    if (team === myTeam) li.setAttribute('aria-current', 'true');
    const pos = el('span', 'order-pos');
    appendBilingual(pos, strings['P-120'], 'span', { n: i + 1 });
    li.append(pos, teamLabel(strings, team));
    list.append(li);
  });
  panel.append(list);

  const mine = order.indexOf(myTeam);
  if (mine >= 0) {
    const p = el('p', 'order-mine');
    if (lateJoin && mine === order.length - 1) appendBilingual(p, strings['P-122']);
    else appendBilingual(p, strings['P-121'], 'span', { n: mine + 1 });
    panel.append(p);
  }
  return panel;
}

/** 提示（橫幅）。kind 為 info、warn、error */
export function notice(strings, ids, kind = 'info', vars) {
  const box = el('div', `banner notice-${kind}${kind === 'warn' ? ' banner-warn' : ''}`);
  const icon = el('span', 'banner-icon');
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = kind === 'info' ? 'i' : '!';
  const body = el('div');
  for (const id of ids) appendBilingual(body.appendChild(el('p')), strings[id], 'span', vars);
  box.append(icon, body);
  return box;
}
