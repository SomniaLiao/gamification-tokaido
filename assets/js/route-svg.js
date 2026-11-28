// 路線圖 SVG（說明頁、計分頁、主控頁共用，規格書第 5.3 節）。
// P1-3 先放落腳地的圖示，路線圖本身於 P1-5 加入。

const SVG_NS = 'http://www.w3.org/2000/svg';

// 原創的簡單線條圖示（24×24），形狀彼此不同。旁邊一律附編號，不以圖示為唯一線索
const ICONS = {
  village: ['M4 11 L12 4 L20 11 V20 H4 Z', 'M10 20 V15 H14 V20'],                                   // 屋舍
  farm: ['M4 12 a8 6 0 1 0 16 0 a8 6 0 1 0 -16 0', 'M8.5 6.8 V17.2', 'M15.5 6.8 V17.2'],             // 米俵
  rice: ['M4 4 H20 V20 H4 Z', 'M12 4 V20', 'M4 12 H20'],                                             // 田
  mountain: ['M3 19 L10 7 L13.5 12.5 L16 9.5 L21 19 Z'],                                              // 山
  sea: ['M3 9 q3 -3 6 0 t6 0 t6 0', 'M3 14 q3 -3 6 0 t6 0 t6 0', 'M3 19 q3 -3 6 0 t6 0 t6 0'],       // 波
  hotspring: ['M4 14 H20 a8 6 0 0 1 -16 0 Z', 'M8 10 q-1.5 -2 0 -4', 'M12 10 q-1.5 -2 0 -4', 'M16 10 q-1.5 -2 0 -4'], // 湯
  shrine: ['M3 6 Q12 8 21 6', 'M5 10 H19', 'M7.5 7 V20', 'M16.5 7 V20'],                             // 鳥居
  encounter: ['M12 4.5 a3.5 3.5 0 1 0 0.01 0', 'M5 20 a7 6 0 0 1 14 0'],                             // 人
  inn: ['M8 4 H16', 'M8 20 H16', 'M12 4 V5.5', 'M6.5 8 a5.5 6.5 0 0 0 11 0 a5.5 6.5 0 0 0 -11 0 Z', 'M7 12 a5 6 0 0 0 10 0 Z'], // 提灯
  gate: ['M5 5 V20', 'M19 5 V20', 'M3 5 H21', 'M5 10 H19', 'M5 15 H19'],                             // 柵
};

export const LOCATION_KINDS = Object.freeze(Object.keys(ICONS));

// 裝飾用的圖示，螢幕報讀器略過（名稱由旁邊的文字提供）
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
