// 主控頁：反思牆（規格書第 11.6 節，P3-6）。
// 先只顯示則數，教師翻開後才顯示內容。翻開時的內容與最後修改時間存在這個分頁的 sessionStorage
// （tkd.revealed.房間碼），之後固定顯示這份內容，不寫回伺服器（D-17、D-39、D-69）。
// 伺服器上的最後修改時間比保存的新時標「有新版本」，教師按下才換成新內容。
// 教師在試算表隱藏的反思不在快照中，所以已翻開的也會從牆上消失。
// 反思的內容是學生輸入的文字，一律以 textContent 寫入

import { appendBilingual } from '../i18n.js';
import { readJson, writeJson } from '../storage.js';
import { teamLabel, teamSeal } from '../play/join.js';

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

function button(text, onClick, className = 'btn', vars) {
  const b = el('button', className);
  b.type = 'button';
  b.append(bi('span', text, vars, 'tl')); // 雙語排成一行，與其他按鈕相同
  b.addEventListener('click', onClick);
  return b;
}

// ---------- 翻開的保存（第 7.10 節第三點） ----------

/** 這個房間已翻開的反思：{ 反思編號: { team, text, last } }。只在 sessionStorage，關閉分頁即清除 */
export function loadRevealed(room) {
  const saved = readJson('session', `tkd.revealed.${room}`, {});
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
}

function saveRevealed(room, revealed) {
  writeJson('session', `tkd.revealed.${room}`, revealed);
}

/** 翻開：把當下的內容與最後修改時間存起來。已翻開的不覆蓋（覆蓋只由「顯示新版本」做） */
export function reveal(room, reflections) {
  const revealed = loadRevealed(room);
  for (const r of reflections) {
    if (!revealed[r.id]) revealed[r.id] = { team: r.team, text: r.text, last: r.last };
  }
  saveRevealed(room, revealed);
}

/** 顯示新版本：換成伺服器上目前的內容 */
export function showNewVersion(room, r) {
  const revealed = loadRevealed(room);
  revealed[r.id] = { team: r.team, text: r.text, last: r.last };
  saveRevealed(room, revealed);
}

/** 伺服器上的版本比翻開時的新 */
function isNewer(r, saved) {
  const a = Date.parse(r.last);
  const b = Date.parse(saved.last);
  return Number.isFinite(a) && (!Number.isFinite(b) || a > b);
}

// ---------- 畫面 ----------

/** 一則已翻開的反思：翻開時的內容。有新版本時標 H-606 並附〔顯示新版本〕（H-607） */
function revealedItem(strings, r, saved, onNewVersion) {
  const item = el('article', 'wall-item');
  item.dataset.team = r.team;
  const text = el('p', 'wall-text');
  text.textContent = saved.text;
  item.append(text);
  if (isNewer(r, saved)) {
    const row = el('div', 'wall-new');
    row.append(bi('span', strings['H-606'], null, 'tl wall-new-label'), button(strings['H-607'], () => onNewVersion(r), 'btn'));
    item.append(row);
  }
  return item;
}

/**
 * 反思牆。opts：
 *   room、mode（'group' 或 'individual'）、teams（依出發順序的組）
 *   reflections：快照的 reflections（未隱藏）
 *   onReveal(list)、onNewVersion(r)：按下後由 main.js 保存並重畫
 */
export function wallView(strings, { room, mode, teams, reflections, onReveal, onNewVersion }) {
  const box = el('section', 'wall');
  box.setAttribute('aria-labelledby', 'wall-title');
  const h = bi('h1', strings['H-601'], null, 'wall-title');
  h.id = 'wall-title';
  box.append(h);
  // 翻開之前可以先在試算表看過（H-608），翻開只在這台裝置生效（H-609）
  const notes = el('div', 'wall-notes');
  notes.append(bi('p', strings['H-608']), bi('p', strings['H-609']));
  box.append(notes);

  if (!reflections.length) {
    box.append(bi('p', strings['H-603'], null, 'wall-empty'));
    return box;
  }
  const revealed = loadRevealed(room);
  const byTeam = new Map(teams.map((t) => [t, reflections.filter((r) => r.team === t)]));
  // 出發順序之外的組（例如反思送出後才出現的資料）也列出，不漏掉
  for (const r of reflections) if (!byTeam.has(r.team)) byTeam.set(r.team, reflections.filter((x) => x.team === r.team));

  if (mode === 'individual') box.append(individualWall(strings, byTeam, revealed, reflections, onReveal, onNewVersion));
  else box.append(groupWall(strings, byTeam, revealed, onReveal, onNewVersion));
  return box;
}

/** 小組模式：各組一張卡，點圓章（〔翻開〕）逐組翻開（第 11.6 節第二點） */
function groupWall(strings, byTeam, revealed, onReveal, onNewVersion) {
  const grid = el('div', 'wall-grid');
  for (const [team, list] of byTeam) {
    const card = el('section', 'wall-card');
    card.dataset.team = team;
    const head = el('div', 'wall-card-head');
    head.append(teamLabel(strings, team, 'team-label wall-team'));
    const hidden = list.filter((r) => !revealed[r.id]);
    if (!list.length) {
      head.append(bi('span', strings['H-603'], null, 'tl wall-count is-none'));
      card.append(head);
      grid.append(card);
      continue;
    }
    head.append(bi('span', strings['H-602'], { n: list.length }, 'tl wall-count'));
    card.append(head);
    for (const r of list) if (revealed[r.id]) card.append(revealedItem(strings, r, revealed[r.id], onNewVersion));
    if (hidden.length) {
      // 圓章本身就是〔翻開〕的按鈕（H-604）
      const b = el('button', 'wall-reveal');
      b.type = 'button';
      b.append(teamSeal(team), bi('span', strings['H-604'], null, 'tl'));
      b.addEventListener('click', () => onReveal(hidden));
      card.append(b);
    }
    grid.append(card);
  }
  return grid;
}

/**
 * 個人模式：先列各組的則數，〔全部翻開〕一次翻開（第 11.6 節第二點）。
 * 翻開後依組的顏色匿名排列。之後才送出的反思以「還有 N 則未翻開」（H-610）提示，可以再按〔全部翻開〕（D-190）
 */
function individualWall(strings, byTeam, revealed, reflections, onReveal, onNewVersion) {
  const wrap = el('div', 'wall-individual');
  const counts = el('ul', 'wall-counts');
  for (const [team, list] of byTeam) {
    const li = el('li');
    li.append(teamSeal(team), bi('span', strings['H-602'], { n: list.length }, 'tl wall-count'));
    counts.append(li);
  }
  wrap.append(counts);
  const hidden = reflections.filter((r) => !revealed[r.id]);
  const shown = reflections.filter((r) => revealed[r.id]);
  if (hidden.length) {
    const row = el('div', 'wall-reveal-all');
    if (shown.length) row.append(bi('span', strings['H-610'], { n: hidden.length }, 'tl wall-more'));
    row.append(button(strings['H-605'], () => onReveal(hidden), 'btn btn-primary'));
    wrap.append(row);
  }
  if (shown.length) {
    const grid = el('div', 'wall-grid');
    for (const [, list] of byTeam) {
      for (const r of list) if (revealed[r.id]) grid.append(revealedItem(strings, r, revealed[r.id], onNewVersion));
    }
    wrap.append(grid);
  }
  return wrap;
}

/** 分數明細表與反思牆的切換（D-186）。active 為 'table' 或 'wall' */
export function settleTabs(strings, { active, onPick }) {
  const bar = el('div', 'hs-tabs');
  bar.setAttribute('role', 'group');
  for (const [key, id] of [['table', 'H-507'], ['wall', 'H-601']]) {
    const b = button(strings[id], () => onPick(key), 'btn hs-tab');
    b.setAttribute('aria-pressed', String(active === key));
    bar.append(b);
  }
  return bar;
}
