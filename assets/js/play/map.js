// 計分頁遊戲中的上半部：錢幣、分數、段、提示列、路線圖（規格書第 4.3、10.6.1 節）。
// 只負責畫面。可以點的位置與原因由 game/conditions.js 決定

import { appendBilingual, attributeText } from '../i18n.js';
import { createRoute, routePositions, segmentPositions } from '../route-svg.js';
import { TEAM_KANJI, TEAM_NAME_IDS } from './join.js';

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

// 不能點的原因 → 內容稿的編號（P-230 至 P-241）
function reasonId(reason, place, toll) {
  switch (reason) {
    case 'occupied': return 'P-230';
    case 'branch-few-teams': return 'P-231';
    case 'gate-fee': return 'P-313';
    case 'no-coins':
      if (place.kind === 'shrine') return toll ? 'P-238' : 'P-237';
      return toll ? 'P-236' : 'P-235';
    case 'pano-full': return 'P-239';
    case 'time-up': return 'P-240';
    case 'beyond-inn': return 'P-233';
    case 'behind': return 'P-234';
    default: return null;
  }
}

/** 頁首第二列：錢幣、分數、段（P-204 至 P-206） */
export function statsRow(strings, { coins, score, seg }) {
  const row = el('div', 'play-stats');
  const stat = (icon, value, labelId, valueClass = 'stat-value') => {
    const s = el('span', 'stat');
    s.setAttribute('aria-label', attributeText(strings[labelId], { n: value }));
    const i = el('span');
    i.setAttribute('aria-hidden', 'true');
    i.textContent = icon;
    const v = el('span', valueClass);
    v.setAttribute('aria-hidden', 'true');
    v.textContent = String(value);
    s.append(i, v);
    return s;
  };
  const segment = el('span', 'stat stat-unit');
  segment.append(inline(strings['P-206'], { n: seg }));
  row.append(stat('🪙', coins, 'P-204'), stat('★', score, 'P-205'), segment);
  return row;
}

/**
 * 提示列（第 10.6.1 節第三點、第 10.11 節）：
 *   輪到本組：▶ 輪到你們了（深色）。在関所等過時加上「這次免費通過」
 *   本組在旅館等待其他組：在旅館等待其他組抵達
 *   其他：現在輪到〔組〕
 */
export function hintBar(strings, { myTurn, turnTeam, waitingInn, freeGate, countdown }) {
  const bar = el('div', myTurn ? 'hint-bar is-turn' : 'hint-bar');
  bar.setAttribute('role', 'status');
  if (myTurn) {
    const mark = el('span', 'hint-mark');
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = '▶';
    const text = el('span');
    appendBilingual(text, { zh: strings['P-207'].zh.replace(/^▶\s*/, ''), ja: strings['P-207'].ja.replace(/^▶\s*/, '') });
    bar.append(mark, text);
    if (freeGate) {
      const free = el('span', 'hint-sub');
      appendBilingual(free, strings['P-210']);
      bar.append(free);
    }
    if (countdown !== null && countdown !== undefined) {
      const c = el('span', 'hint-count');
      c.setAttribute('aria-label', attributeText(strings['P-211'], { seconds: countdown }));
      c.textContent = String(countdown);
      bar.append(c);
    }
  } else if (waitingInn) {
    appendBilingual(bar.appendChild(el('span')), strings['P-209']);
  } else if (turnTeam) {
    const name = strings[TEAM_NAME_IDS[turnTeam]];
    appendBilingual(bar.appendChild(el('span')), strings['P-208'], 'span', { team: { zh: name.zh, ja: name.ja } });
  }
  return bar;
}

/**
 * 路線圖：這一段或全程，可以點的位置以實線外框表示，不能點的降低透明度（第 10.6.1 節）。
 * targets：conditions.targetsFor 的結果（目前位置之後、下一間旅館之前）
 * onSelect(at)：點選可以點的位置。不能點時在下方顯示原因，不開啟行動卡（第 8.3 節第八點）
 */
export function routeMap(strings, data, state, team, { full, selected, reason, targets, onSelect, onReason, onToggle }) {
  const t = state.teams.get(team);
  const positions = routePositions(data.route, { v2: state.settings.v2, gateAfter: state.settings.gateAfter });
  const here = state.route.places.get(t.pos.at);
  // 目前的段：在旅館時看下一段，京都為第 1 段
  const seg = here.kind === 'inn' ? Math.min(4, here.seg + 1) : here.seg;
  const shown = full ? positions : segmentPositions(positions, seg);

  // 占用：主圓點與分支圓點（含本組）
  const occupied = {};
  const branchOccupied = {};
  for (const o of state.teams.values()) {
    if (o.pos.at.startsWith('INN') || o.pos.at === 'GATE') continue;
    const seal = { team: o.team, kanji: TEAM_KANJI[o.team] };
    if (o.pos.slot === 'branch') branchOccupied[o.pos.at] = seal;
    else occupied[o.pos.at] = seal;
  }
  const targetMap = new Map(targets.map((x) => [x.at, x]));
  const disabled = new Set();
  for (const p of shown) {
    const x = targetMap.get(p.id);
    if (!x || !x.ok) disabled.add(p.id);
  }

  // 各位置的名稱（aria-label）：落腳地圖鑑的名稱與編號
  const titles = new Map();
  for (const block of data.locations) titles.set(block.kind, block.title);
  const label = (item) => {
    const title = titles.get(item.kind === 'inn' ? 'inn' : item.kind);
    return `${item.id} ${title ? attributeText(title) : ''}`;
  };

  const wrap = el('div', 'route-wrap');
  const tools = el('div', 'route-tools');
  const segLabel = el('span', 'route-seg');
  segLabel.append(inline(full ? strings['P-215'] : strings['P-206'], { n: seg }));
  const toggle = el('button', 'btn');
  toggle.type = 'button';
  toggle.append(inline(strings[full ? 'P-216' : 'P-215']));
  toggle.addEventListener('click', onToggle);
  tools.append(segLabel, toggle);

  const scroll = el('div', 'route-scroll');
  const row = el('div');
  scroll.append(row);
  // 橫向捲動的位置：教師或學生捲過之後記下，重畫時恢復
  // 重畫時舊的路線元素被移除，瀏覽器會把它的位置歸零並觸發捲動事件，所以只記錄還在頁面上的元素
  scroll.addEventListener('scroll', () => { if (scroll.isConnected) routeScroll.left = scroll.scrollLeft; }, { passive: true });
  createRoute(row, {
    positions: shown,
    label,
    // 分支圓點與主圓點的名稱要能區分，螢幕閱讀器才聽得出是哪一個（P-228，D-199）
    branchLabel: (item) => attributeText(strings['P-228'], { name: label(item) }),
    occupied,
    branchOccupied,
    branchUsable: state.joined >= 4,
    disabled,
    selected,
    gateFee: attributeText(strings['P-217'], { gateFee: state.settings.gateFee }),
    onSelect: (id) => {
      const x = targetMap.get(id);
      if (x && x.ok) {
        onSelect(id);
        return;
      }
      // 不能點的原因：範圍外（目前位置之前，或越過下一間旅館）也說明
      const place = state.route.places.get(id);
      let code = x ? x.reason : null;
      if (!x) code = place.seq <= here.seq ? 'behind' : 'beyond-inn';
      onReason(reasonId(code, place, x ? x.toll : 0));
    },
  });
  wrap.append(tools, scroll);
  if (reason) {
    const p = el('p', 'route-reason');
    p.setAttribute('role', 'status');
    appendBilingual(p, strings[reason]);
    wrap.append(p);
  }
  // 第一次顯示、本組移動、切換全程時，把路線捲到本組的位置。其他的重畫（例如點選行動卡的選項）保留原本的位置。
  // 只捲路線本身（scrollLeft），不用 scrollIntoView，以免整個頁面被捲回路線圖。直接設定位置，不使用平滑捲動（D-145）
  const key = `${t.pos.at}|${full ? 'full' : seg}`;
  // 路線圖放進頁面之後、繪製之前恢復（queueMicrotask 在同一輪執行，不必等下一個畫面）
  queueMicrotask(() => {
    if (!scroll.isConnected) return;
    if (routeScroll.key === key && routeScroll.left !== null) {
      scroll.scrollLeft = routeScroll.left;
      return;
    }
    const mine = row.querySelector(`[data-id="${t.pos.at}"]`);
    if (mine) {
      // 兩者在畫面上的位置相減，得到棋子在捲動區內的位置，再置中
      const box = scroll.getBoundingClientRect();
      const at = mine.getBoundingClientRect();
      scroll.scrollLeft = Math.max(0, scroll.scrollLeft + at.left - box.left - (box.width - at.width) / 2);
    }
    routeScroll.key = key;
    routeScroll.left = scroll.scrollLeft;
  });
  return wrap;
}

// 路線圖橫向捲動的位置（整個頁面共用一份，路線圖每次重畫都是新的元素）
const routeScroll = { key: null, left: null };
