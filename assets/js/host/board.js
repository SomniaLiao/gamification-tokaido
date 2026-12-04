// 主控頁：遊戲中的路線（規格書第 11.3 節第一、四、五點）。
// 四段全程分成兩列（第 1、2 段，第 3、4 段）。顯示各組棋子、停在関所的組、各旅館的抵達順序、
// V1 各旅館的剩餘份數與「最後一份」、V4 祭り膳。輪到的組加外框閃動（減少動態效果時只加外框）。
// 第一筆移動之前另外顯示出發順序。遊戲規則一律由 game 模組計算，這裡只負責畫。文字一律以 textContent 寫入

import { appendBilingual, attributeText } from '../i18n.js';
import { createRoute, routePositions } from '../route-svg.js';
import { currentTurn } from '../game/state.js';
import { INN_NAME_IDS } from '../game/rules.js';
import { TEAM_KANJI, TEAM_NAME_IDS, teamLabel } from '../play/join.js';

const INNS = ['INN-1', 'INN-2', 'INN-3', 'INN-4'];

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** 組別圓章。turn 為輪到的組時加外框 */
function seal(team, isTurn) {
  const node = el('span', 'team-seal');
  node.dataset.team = team;
  node.textContent = TEAM_KANJI[team];
  if (isTurn) node.classList.add('is-turn-seal');
  return node;
}

/** 現在輪到哪一組：與計分頁的提示列（P-208）同一個判斷（D-156）。全部抵達江戶時為 null */
export function turnOf(state) {
  return currentTurn(state);
}

/** 各旅館的抵達順序：依抵達的序號排列（歷程中被修改或修正位置取代的不算） */
function arrivals(state, innId) {
  const list = [];
  for (const t of state.teams.values()) {
    const h = t.history.find((x) => x.at === innId);
    if (h) list.push({ team: t.team, seq: h.seq, here: t.pos.at === innId });
  }
  return list.sort((a, b) => a.seq - b.seq);
}

/** 旅館下方的資訊：抵達順序（圓章）、V1 剩餘份數、V4 祭り膳 */
function innInfo(strings, state, innId, turn) {
  const box = el('div', 'inn-info');
  const order = arrivals(state, innId);
  if (order.length) {
    const row = el('span', 'inn-order');
    // 「抵達順序」只給報讀軟體，畫面上以圓章的排列表示
    const label = el('span', 'visually-hidden');
    appendBilingual(label, strings['H-301']);
    row.append(label);
    for (const a of order) {
      const node = seal(a.team, a.here && a.team === turn);
      // 已經離開這間旅館的組淡一些。圓章本身仍在，順序不受影響
      if (!a.here) node.classList.add('is-left');
      row.append(node);
    }
    box.append(row);
  }
  // V1：翻開的張數為組數，剩餘份數 ＝ 翻開的張數 − 已登記的膳食數（第 8.4.2 節第二點）。
  // 第一組抵達、膳食卡翻開之後才顯示（還沒有組抵達時都等於組數，顯示出來只是雜訊）
  if (state.settings.v1 && order.length) {
    const remaining = Math.max(0, state.joined - (state.innMeals.get(innId) ?? 0));
    const p = el('span', remaining === 1 ? 'inn-meals is-last' : 'inn-meals');
    appendBilingual(p, remaining === 1 ? strings['P-372'] : strings['H-302'], 'span', { n: remaining });
    box.append(p);
  }
  // V4：祭り旅館（第 8.7 節）
  const f = state.festival;
  if (f.inn === innId) {
    const p = el('span', 'inn-festival');
    if (f.taken) appendBilingual(p, strings['H-304'], 'span', { team: strings[TEAM_NAME_IDS[f.taken]] });
    else if (f.declined) appendBilingual(p, strings['H-305']);
    else appendBilingual(p, strings['H-303']);
    box.append(p);
  }
  return box;
}

/**
 * 路線（兩列）。回傳 section 元素。
 * data：{ route, locations }，state：buildState 的結果
 */
export function boardView(strings, data, state) {
  const turn = turnOf(state);
  const positions = routePositions(data.route, { v2: state.settings.v2, gateAfter: state.settings.gateAfter });
  // 第 1、2 段為京都到第 2 間旅館，第 3、4 段接在第 2 間旅館之後（旅館只畫一次）
  const split = positions.findIndex((p) => p.id === 'INN-2') + 1;
  const rows = [positions.slice(0, split), positions.slice(split)];

  // 主圓點與分支圓點的占用（旅館與関所另外處理）
  const occupied = {};
  const branchOccupied = {};
  for (const t of state.teams.values()) {
    if (t.pos.at.startsWith('INN') || t.pos.at === 'GATE') continue;
    const mark = { team: t.team, kanji: TEAM_KANJI[t.team] };
    if (t.pos.slot === 'branch') branchOccupied[t.pos.at] = mark;
    else occupied[t.pos.at] = mark;
  }

  // 各位置的名稱（aria-label）：旅館用旅館名稱，其他用落腳地圖鑑的名稱與編號
  const titles = new Map();
  for (const block of data.locations) titles.set(block.kind, block.title);
  const label = (item) => {
    if (item.kind === 'inn') return attributeText(strings[INN_NAME_IDS[item.id]]);
    const title = titles.get(item.kind);
    return `${item.id} ${title ? attributeText(title) : ''}`.trim();
  };

  const section = el('section', 'host-route');
  for (const positionsOfRow of rows) {
    const row = el('div');
    createRoute(row, {
      positions: positionsOfRow,
      label,
      // 分支圓點與主圓點的名稱要能區分（P-228，D-199）
      branchLabel: (item) => attributeText(strings['P-228'], { name: label(item) }),
      occupied,
      branchOccupied,
      branchUsable: state.joined >= 4,
      gateFee: '',
    });
    // 主控頁只負責顯示：路線的位置不是可以操作的按鈕，不放進 Tab 的順序
    for (const b of row.querySelectorAll('button')) {
      b.tabIndex = -1;
      b.removeAttribute('aria-disabled');
    }
    // 輪到的組：在它所在的圓點上加外框
    if (turn) {
      const t = state.teams.get(turn);
      if (t.pos.at !== 'GATE' && !t.pos.at.startsWith('INN')) {
        const stop = row.querySelector(`.stop[data-id="${t.pos.at}"]`);
        const target = t.pos.slot === 'branch' ? stop?.querySelector('.stop-branch .team-seal') : stop?.querySelector('.stop-seal');
        target?.classList.add('is-turn-seal');
      }
    }
    // 旅館下方的資訊
    for (const innId of INNS) {
      const stop = row.querySelector(`.stop[data-id="${innId}"]`);
      const info = stop ? innInfo(strings, state, innId, turn) : null;
      // 還沒有任何資訊（沒有組抵達、V1 與 V4 都沒有開）時不放空的方框
      if (info && info.childElementCount) stop.append(info);
    }
    // 京都：還在京都的組（出發前）
    const kyoto = row.querySelector('.stop[data-id="INN-0"]');
    if (kyoto) {
      const waiting = [...state.teams.values()].filter((t) => t.pos.at === 'INN-0');
      if (waiting.length) {
        const box = el('div', 'inn-info');
        const r = el('span', 'inn-order');
        for (const t of waiting) r.append(seal(t.team, t.team === turn));
        box.append(r);
        kyoto.append(box);
      }
    }
    // 関所：停在関所的組放在圖示旁（第 11.3 節第一點）
    const gate = row.querySelector('.stop[data-id="GATE"]');
    if (gate) {
      const stopped = [...state.teams.values()].filter((t) => t.pos.at === 'GATE');
      if (stopped.length) {
        const box = el('span', 'gate-seals');
        for (const t of stopped) box.append(seal(t.team, t.team === turn));
        gate.append(box);
      }
    }
    section.append(row);
  }
  return section;
}

/** 第一筆移動之前：出發順序（P-118、H-207，第 11.3 節第五點、D-57）。order 的最後一組最先出發 */
export function orderView(strings, order) {
  const box = el('section', 'host-order');
  const h = el('h2', 'host-section-title');
  appendBilingual(h, strings['P-118']);
  const lead = el('p', 'host-order-lead');
  appendBilingual(lead, strings['H-207']);
  // 「排在最後的組最先出發」（H-207 的第二句）以醒目的顏色加粗（D-173）。
  // 文字不改，只在第一個句號之後切開，後半放進 <strong>。中日文各自切，以 textContent 寫入
  for (const span of lead.querySelectorAll('.t, .t-ja')) {
    const text = span.textContent;
    const cut = text.indexOf('。') + 1;
    if (cut <= 0 || cut >= text.length) continue;
    const strong = el('strong', 'host-order-key');
    strong.textContent = text.slice(cut);
    span.replaceChildren(document.createTextNode(text.slice(0, cut)), strong);
  }
  const list = el('ol', 'host-order-list');
  order.forEach((team, i) => {
    // 最先出發的組（順序的最後一組）以醒目的顏色標示（D-173）
    const li = el('li', i === order.length - 1 ? 'is-first-mover' : '');
    li.append(teamLabel(strings, team));
    list.append(li);
  });
  box.append(h, lead, list);
  return box;
}

/** 是否還沒有任何移動（出發順序的顯示條件） */
export function beforeFirstMove(records) {
  return !records.some((r) => r.kind === 'move');
}
