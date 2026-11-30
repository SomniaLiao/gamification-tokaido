// 主控頁：新紀錄的音效與動畫（規格書第 5.5、5.6 節、第 11.3 節第四、六、七點，D-171、D-172）。
// 只對「和上一份快照相比新增的紀錄」觸發：載入後的第一份快照、內容沒變的完整快照都不觸發（D-171 補註）。
// 動畫一律用 Web Animations API，位置以關鍵影格的 transform 指定，不寫行內 style 屬性（第 12.1 節第二點）。
// 減少動態效果時 motion.js 不做動畫：棋子直接在新位置、分數直接換成新值、印章直接顯示（D-172 補註）

import { appendBilingual } from '../i18n.js';
import { teamScore } from '../game/score.js';
import { currentTurn } from '../game/state.js';
import { play } from '../sound.js';
import { blink, bumpTwice, glow, reducedMotion, ring, stampDownBig } from '../motion.js';

const INN_RE = /^INN-[1-4]$/;

function center(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/**
 * 比較前後兩個遊戲狀態，找出新增的紀錄帶來的事件。
 * prev、next：buildState 的結果。prevSnap、nextSnap：快照（找新增的紀錄）
 */
export function diffEvents(prev, next, prevSnap, nextSnap, data) {
  const known = new Set((prevSnap.records ?? []).map((r) => r.id));
  const fresh = (nextSnap.records ?? []).filter((r) => !known.has(r.id) && !r.void);
  if (!fresh.length) return null;
  const moves = fresh.filter((r) => r.kind === 'move');
  const gains = [];
  for (const t of next.teams.values()) {
    const before = prev.teams.has(t.team) ? teamScore(prev, t.team, data).total : 0;
    const n = teamScore(next, t.team, data).total - before;
    if (n > 0) gains.push({ team: t.team, n });
  }
  // 最後得分的組（D-174）：一次讀到好幾筆時，以序號最後、而且有得分的那一組為準
  const gainTeams = new Set(gains.map((g) => g.team));
  const lastScorer = [...fresh].sort((a, b) => a.seq - b.seq).reverse().find((r) => gainTeams.has(r.team))?.team ?? gains[0]?.team ?? null;
  const arrivals = moves.filter((r) => INN_RE.test(r.at)).map((r) => ({ team: r.team, inn: r.at }));
  const donated = moves.some((r) => r.body?.act?.donate);
  // 棋子移動：位置改變的組（作廢、修正位置也算）
  const moved = [];
  for (const t of next.teams.values()) {
    const p = prev.teams.get(t.team);
    if (p && p.pos.at !== t.pos.at) moved.push({ team: t.team, from: p.pos.at, to: t.pos.at });
  }
  const turnBefore = currentTurn(prev);
  const turnAfter = currentTurn(next);
  return { gains, lastScorer, arrivals, donated, moved, turnChanged: Boolean(turnAfter) && turnAfter !== turnBefore };
}

/**
 * 音效（D-171）：一次讀取最多一個事件音，優先序為太鼓（抵達旅館）、鈴（捐獻）、小判（得分）。
 * 輪到的組改變時，隔 0.4 秒再發拍子木（沒有事件音時立即發）
 */
export function playSounds(ev) {
  let event = null;
  if (ev.arrivals.length) event = 'taiko';
  else if (ev.donated) event = 'suzu';
  else if (ev.gains.length) event = 'koban';
  if (event) play(event);
  if (ev.turnChanged) play('hyoshigi', event ? 0.4 : 0);
}

// ---------- 棋子 ----------

/** 路線上各組的棋子（目前位置的圓章，已離開的旅館抵達順序不算） */
function pieceOf(route, team) {
  return route?.querySelector(`.team-seal[data-team="${team}"]:not(.is-left)`) ?? null;
}

/** 重畫之前記下各組棋子的位置（重畫後舊的元素就不在了） */
export function capturePieces(route, teams) {
  const out = new Map();
  if (!route) return out;
  for (const team of teams) {
    const el = pieceOf(route, team);
    if (el) out.set(team, center(el.getBoundingClientRect()));
  }
  return out;
}

/** 路線上的圓點中心：棋子沿途經過的位置 */
function stopCenters(route) {
  const list = [];
  for (const stop of route.querySelectorAll('.stop[data-id]')) {
    const dot = stop.querySelector('.stop-dot, .stamp') ?? stop;
    list.push({ id: stop.dataset.id, c: center(dot.getBoundingClientRect()) });
  }
  return list;
}

/**
 * 棋子沿路線移動（第 5.5 節）。棋子已畫在新位置，動畫從舊位置出發，
 * 依序經過中間的圓點（以圓點之間的相對位置推算棋子的位置），最後回到 0。每一格約 0.18 秒，最長 2 秒
 */
function movePiece(route, stops, m, oldCenter) {
  const el = pieceOf(route, m.team);
  if (!el || !oldCenter || reducedMotion()) return;
  const now = center(el.getBoundingClientRect());
  const iFrom = stops.findIndex((s) => s.id === m.from);
  const iTo = stops.findIndex((s) => s.id === m.to);
  const frames = [{ transform: `translate(${oldCenter.x - now.x}px, ${oldCenter.y - now.y}px)` }];
  if (iFrom >= 0 && iTo > iFrom + 1) {
    const end = stops[iTo].c;
    for (let i = iFrom + 1; i < iTo; i += 1) {
      const c = stops[i].c;
      frames.push({ transform: `translate(${c.x - end.x}px, ${c.y - end.y}px)` });
    }
  }
  frames.push({ transform: 'translate(0, 0)' });
  const duration = Math.min(2000, 180 * (frames.length - 1) + 200);
  try {
    el.animate(frames, { duration, easing: 'ease-in-out' });
  } catch {
    // 不支援時棋子直接在新位置
  }
}

// ---------- 得分與印章 ----------

/**
 * 各組欄位的分數跳動，正上方浮出「+N 分」後淡出（D-172、D-174）。
 * 「+N 分」放在分數的正上方（不跨到右欄的即時動態），朱色。
 * 各組欄位每秒重畫，所以「+N 分」放在不會重畫的外層（layer），位置以動畫的 transform 指定
 */
function scoreFx(strings, barsBox, layer, gains) {
  if (!layer || reducedMotion()) return;
  const base = layer.getBoundingClientRect();
  for (const g of gains) {
    const score = barsBox.querySelector(`.bar-row[data-team="${g.team}"] .bar-score`);
    if (!score) continue;
    bumpTwice(score);
    // 整列的底色閃一下：視線在路線上時也注意得到
    const row = score.closest('.bar-row');
    if (row) {
      const flash = document.createElement('span');
      flash.className = 'bar-flash';
      flash.setAttribute('aria-hidden', 'true');
      row.append(flash);
      const a = glow(flash);
      if (a) a.onfinish = () => flash.remove();
      else flash.remove();
    }
    const r = score.getBoundingClientRect();
    const tag = document.createElement('span');
    tag.className = 'score-float';
    tag.setAttribute('aria-hidden', 'true'); // 分數本身已更新，報讀軟體不重複讀
    appendBilingual(tag, strings['P-308'], 'span', { n: g.n });
    layer.append(tag);
    // 分數的正上方：以分數的右緣對齊，往上移自己的高度（translate 的 -100%）
    const x = r.right - base.left;
    const y = r.top - base.top - 4;
    const at = (dy) => `translate(${x}px, ${y + dy}px) translate(-100%, -100%)`;
    const anim = tag.animate([
      { transform: at(10), opacity: 0 },
      { transform: at(0), opacity: 1, offset: 0.12 },
      { transform: at(-6), opacity: 1, offset: 0.8 },
      { transform: at(-20), opacity: 0 },
    ], { duration: 3000, easing: 'ease-out', fill: 'forwards' });
    anim.onfinish = () => tag.remove();
    anim.oncancel = () => tag.remove();
  }
}

/**
 * 抵達旅館：路線上那間旅館的抵達順序中，該組的圓章從大壓下來，
 * 旅館的方形印章同時閃一圈朱色的外框（D-172）
 */
function stampFx(route, arrivals) {
  for (const a of arrivals) {
    const stop = route?.querySelector(`.stop[data-id="${a.inn}"]`);
    stampDownBig(stop?.querySelector(`.inn-order .team-seal[data-team="${a.team}"]`));
    ring(stop?.querySelector('.stamp'));
  }
}

/** 輪到的組的棋子外框閃動（第 11.3 節第四點）。減少動態效果時只有外框（CSS） */
export function blinkTurn(route) {
  for (const el of route?.querySelectorAll('.is-turn-seal') ?? []) blink(el);
}

/**
 * 重畫之後套用動畫。ev：diffEvents 的結果，oldPieces：capturePieces 的結果
 */
export function applyVisuals(strings, { route, barsBox, layer }, ev, oldPieces) {
  if (route) {
    const stops = stopCenters(route);
    for (const m of ev.moved) movePiece(route, stops, m, oldPieces.get(m.team));
    stampFx(route, ev.arrivals);
  }
  scoreFx(strings, barsBox, layer, ev.gains);
}

