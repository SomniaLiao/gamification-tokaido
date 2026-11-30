// 路線圖（說明頁、計分頁、主控頁共用，規格書第 5.3 節、D-53、D-105）。
// 位置以 DOM 的按鈕排列（可用鍵盤操作），圖示為 SVG。樣式在 base.css 的「路線圖」。

const SVG_NS = 'http://www.w3.org/2000/svg';

// 原創的簡單線條圖示（24×24），形狀彼此不同。旁邊一律附編號，不以圖示為唯一線索
const ICONS = {
  village: ['M4 11 L12 4 L20 11 V20 H4 Z', 'M10 20 V15 H14 V20'],                                   // 屋舍
  farm: ['M4 12 a8 6 0 1 0 16 0 a8 6 0 1 0 -16 0', 'M8.5 6.8 V17.2', 'M15.5 6.8 V17.2'],             // 米俵
  rice: ['M4 4 H20 V20 H4 Z', 'M12 4 V20', 'M4 12 H20'],                                             // 田
  mountain: ['M3 19 L10 7 L13.5 12.5 L16 9.5 L21 19 Z'],                                              // 山
  sea: ['M3 9 q3 -3 6 0 t6 0 t6 0', 'M3 14 q3 -3 6 0 t6 0 t6 0', 'M3 19 q3 -3 6 0 t6 0 t6 0'],       // 波
  hotspring: ['M3 18 a9 3.2 0 1 0 18 0 a9 3.2 0 1 0 -18 0', 'M7.5 14 c-2 -2 2 -3.5 0 -5.5 c-1.4 -1.4 0.4 -2.8 0 -4', 'M12 13 c-2 -2 2 -3.5 0 -5.5 c-1.4 -1.4 0.4 -2.8 0 -4', 'M16.5 14 c-2 -2 2 -3.5 0 -5.5 c-1.4 -1.4 0.4 -2.8 0 -4'], // 池面與三道熱氣
  shrine: ['M3 6 Q12 8 21 6', 'M5 10 H19', 'M7.5 7 V20', 'M16.5 7 V20'],                             // 鳥居
  encounter: ['M12 4.5 a3.5 3.5 0 1 0 0.01 0', 'M5 20 a7 6 0 0 1 14 0'],                             // 人
  inn: ['M8 4 H16', 'M8 20 H16', 'M12 4 V5.5', 'M6.5 8 a5.5 6.5 0 0 0 11 0 a5.5 6.5 0 0 0 -11 0 Z', 'M7 12 a5 6 0 0 0 10 0 Z'], // 提灯
  gate: ['M5 5 V20', 'M19 5 V20', 'M3 5 H21', 'M5 10 H19', 'M5 15 H19'],                             // 柵
};

export const LOCATION_KINDS = Object.freeze(Object.keys(ICONS));

// 宿場印章上的字（京、一、二、三、江）
// 旅館的印章字（路線上的旅館、得分動畫的宿場印章共用）
export const STAMP_TEXT = { 'INN-0': '京', 'INN-1': '一', 'INN-2': '二', 'INN-3': '三', 'INN-4': '江' };

// 裝飾用的圖示，螢幕報讀器略過（名稱由按鈕的 aria-label 提供）
export function createIcon(kind) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'loc-icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const d of ICONS[kind] ?? []) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

// ---------- 位置的順序 ----------

// 京都、各段的落腳地、旅館依 seq 排列。V2 開啟時，関所插在 gateAfter 之後（規格書第 7.4 節第三點）
export function routePositions(route, { v2 = false, gateAfter = null } = {}) {
  const items = [
    ...route.inns.map((inn) => ({ ...inn, kind: 'inn' })),
    ...route.spots,
  ].sort((a, b) => a.seq - b.seq);
  if (!v2) return items;
  const index = items.findIndex((item) => item.id === gateAfter);
  // 関所不能緊鄰旅館（D-53）。設定錯誤時不插入，由設定的檢查處理
  if (index < 0 || items[index + 1]?.kind === 'inn') return items;
  const anchor = items[index];
  items.splice(index + 1, 0, { id: 'GATE', kind: 'gate', seg: anchor.seg, after: anchor.id });
  return items;
}

// 某一段的範圍（含兩端的旅館）。段 1 為京都到第 1 間旅館（規格書開頭的名詞）
export function segmentPositions(positions, seg) {
  const start = positions.findIndex((item) => item.id === `INN-${seg - 1}`);
  const end = positions.findIndex((item) => item.id === `INN-${seg}`);
  return positions.slice(start, end + 1);
}

// ---------- 建立路線圖 ----------

function element(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function seal(team, kanji) {
  const node = element('span', 'team-seal');
  node.dataset.team = team;
  node.textContent = kanji;
  return node;
}

// options：
//   positions：routePositions 的結果（或其中一段）
//   label(item)：回傳按鈕的 aria-label（落腳地的名稱與編號），由呼叫的頁面依語言產生
//   branchLabel(item)：分支圓點的 aria-label
//   occupied：{ 位置: { team, kanji } } 主圓點的占用
//   branchOccupied：{ 落腳地: { team, kanji } } 分支圓點的占用
//   branchUsable：分支圓點能不能停（已加入的組數為 4 或 5，第 8.3 節第三點）
//   disabled：不能點的位置（Set），selected：目前選取的位置
//   gateFee：関所下方顯示的通行費文字，innInfo：{ 旅館: 文字 }
//   onSelect(id, { branch })：點選時呼叫
export function createRoute(container, options) {
  const {
    positions, label = (item) => item.id, branchLabel = label, occupied = {}, branchOccupied = {},
    branchUsable = false, disabled = new Set(), selected = null, gateFee = '', innInfo = {}, onSelect,
  } = options;
  container.replaceChildren();
  container.classList.add('route');

  for (const item of positions) {
    const stop = element('div', 'stop');
    stop.dataset.id = item.id;
    const button = element('button', 'stop-btn');
    button.type = 'button';
    button.setAttribute('aria-label', label(item));
    const dot = element('span', 'stop-dot');
    const caption = element('span', 'stop-id');

    if (item.kind === 'inn') {
      stop.classList.add('stop-inn');
      const stamp = element('span', 'stamp');
      stamp.setAttribute('aria-hidden', 'true');
      stamp.textContent = STAMP_TEXT[item.id];
      dot.append(stamp);
      caption.textContent = item.id;
    } else if (item.kind === 'gate') {
      stop.classList.add('stop-gate');
      dot.append(createIcon('gate'));
      caption.className = 'stop-fee';
      caption.textContent = gateFee;
    } else {
      dot.append(createIcon(item.kind));
      caption.textContent = item.id;
    }
    button.append(dot, caption);
    if (disabled.has(item.id)) button.setAttribute('aria-disabled', 'true');
    if (selected === item.id) button.setAttribute('aria-pressed', 'true');

    const owner = occupied[item.id];
    if (owner) {
      const node = seal(owner.team, owner.kanji);
      node.classList.add('stop-seal');
      // 分支在上方時，圓章放在下方，避免被分支圓點蓋住（D-105）
      if (item.double && item.side === 'up') node.classList.add('is-below');
      dot.append(node);
    }
    if (onSelect) button.addEventListener('click', () => onSelect(item.id, { branch: false }));
    stop.append(button);

    // 雙點的分支圓點：較小，畫在主圓點的上方或下方（route.json 的 side）
    if (item.double) {
      const branch = element('button', `stop-branch is-${item.side}`);
      branch.type = 'button';
      branch.dataset.id = item.id;
      branch.setAttribute('aria-label', branchLabel(item));
      const branchOwner = branchOccupied[item.id];
      if (branchOwner) {
        branch.classList.add('is-occupied');
        branch.append(seal(branchOwner.team, branchOwner.kanji));
      }
      // 2 或 3 組時分支圓點一律不能停（淡色加斜線）
      if (!branchUsable || disabled.has(`${item.id}:branch`)) branch.setAttribute('aria-disabled', 'true');
      if (onSelect) branch.addEventListener('click', () => onSelect(item.id, { branch: true }));
      stop.append(branch);
    }
    if (innInfo[item.id]) {
      const info = element('span', 'inn-info');
      info.textContent = innInfo[item.id];
      stop.append(info);
    }
    container.append(stop);
  }
  return container;
}
