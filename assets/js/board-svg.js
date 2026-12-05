// 桌面配置圖（說明頁第 1 章，規格書第 4.2.1 節、D-31）。
// 兩種模式（認識桌面、一起擺設）、熱點按鈕、說明、擺設步驟，以及圖板的原創示意圖。

import { appendBilingual, appendChapterTitle, attributeText, fillText, LANG_EVENT } from './i18n.js';
import { safeAnchor } from './paths.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
let boardCount = 0;

function element(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

// 熱點的編號以圓圈數字顯示（1 → ①）
const circled = (n) => String.fromCodePoint(0x2460 + n - 1);

// V2、V4 才需要的項目。說明頁沒有房間，讀不到設定，所以一律顯示並標 UI-57（第 4.2.1 節）
function optionalBadge(when, strings) {
  if (when !== 'v2' && when !== 'v4') return null;
  const badge = element('span', 'badge-optional');
  const inner = element('span', 'tl');
  appendBilingual(inner, strings['UI-57']);
  badge.append(inner);
  return badge;
}

// ---------- 配置圖的繪製（規格書第 4.2.1 節、D-05、D-06） ----------
// 依圖板照片的配置以簡單的圖形重新繪製，不描繪卡面與插圖。
// 圖的座標系為 1000×460。圖板占中央，獎賞卡、錢幣、各組的起始錢幣在圖板外。
// 熱點的座標（百分比）在 guide.json，與這裡的配置一致（D-109）。

export const BOARD_VIEW = { width: 1000, height: 460 };

// 圖板照片（寬 2000、圖板上緣 205）換算成配置圖的座標
const mapX = (x) => 20 + x * 0.48;
const mapY = (y) => 70 + (y - 205) * 0.46;

// 路線經過的點（照片座標），每段從旅館到旅館
const ROUTE_TRACE = [
  [[105, 620], [155, 622], [220, 605], [255, 606], [295, 625], [330, 640], [365, 660], [400, 688], [435, 688], [470, 665], [500, 635], [535, 590], [580, 540]],
  [[580, 540], [635, 572], [690, 600], [725, 628], [755, 655], [790, 690], [815, 712], [845, 750], [875, 762], [910, 760], [940, 758], [970, 748], [1020, 730]],
  [[1020, 730], [1065, 725], [1095, 722], [1125, 716], [1155, 710], [1185, 705], [1215, 690], [1250, 662], [1275, 645], [1305, 632], [1330, 605], [1380, 567], [1410, 560], [1455, 545]],
  [[1455, 545], [1500, 532], [1530, 527], [1560, 510], [1590, 495], [1625, 470], [1670, 446], [1700, 440], [1740, 436], [1770, 440], [1805, 438], [1845, 405], [1895, 350]],
].map((points) => points.map(([x, y]) => [mapX(x), mapY(y)]));

function svgNode(tag, attributes, className) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (className) node.setAttribute('class', className);
  return node;
}

// 折線上依弧長等距取 count 個點（不含兩端）
function pointsAlong(points, count) {
  const lengths = [0];
  for (let i = 1; i < points.length; i += 1) {
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    lengths.push(lengths[i - 1] + Math.hypot(x2 - x1, y2 - y1));
  }
  const total = lengths[lengths.length - 1];
  const result = [];
  for (let k = 1; k <= count; k += 1) {
    const target = (total * k) / (count + 1);
    let i = 1;
    while (lengths[i] < target) i += 1;
    const ratio = (target - lengths[i - 1]) / (lengths[i] - lengths[i - 1]);
    const [x1, y1] = points[i - 1];
    const [x2, y2] = points[i];
    result.push([x1 + (x2 - x1) * ratio, y1 + (y2 - y1) * ratio]);
  }
  return result;
}

// 旅館：朱色的小印章（與路線圖的宿場印章相同的意象）
function innMark(x, y) {
  return svgNode('rect', { x: x - 11, y: y - 11, width: 22, height: 22, rx: 2, transform: `rotate(-4 ${x} ${y})` }, 'board-inn');
}

// 牌疊：圓角的長方形，背面朝上
function pile(cx, cy, w, h) {
  const group = svgNode('g', {}, 'board-pile');
  group.append(svgNode('rect', { x: cx - w / 2 + 3, y: cy - h / 2 + 3, width: w, height: h, rx: 4 }, 'board-pile-under'));
  group.append(svgNode('rect', { x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: 4 }));
  return group;
}

function coin(cx, cy, r = 9) {
  return svgNode('circle', { cx, cy, r }, 'board-coin');
}

// route：route.json。gateAfter：関所插在哪一格之後（說明頁為預設值）
export function drawBoard(route, { gateAfter = '4-06' } = {}) {
  const svg = svgNode('svg', { viewBox: `0 0 ${BOARD_VIEW.width} ${BOARD_VIEW.height}`, 'aria-hidden': 'true', focusable: 'false' });

  // 圖板外：獎賞卡 7 張（正面朝上）
  for (let i = 0; i < 7; i += 1) svg.append(svgNode('rect', { x: 655 + i * 46, y: 12, width: 38, height: 48, rx: 4 }, 'board-bonus'));
  // 圖板
  svg.append(svgNode('rect', { x: 20, y: 70, width: 960, height: 308, rx: 10 }, 'board-plate'));
  // 神社的捐獻區：大圓與五個格子
  svg.append(svgNode('circle', { cx: 135, cy: 122, r: 24 }, 'board-shrine'));
  for (let i = 0; i < 5; i += 1) svg.append(svgNode('circle', { cx: 68 + i * 33, cy: 170, r: 12 }, 'board-slot'));
  // 特產、溫泉、邂逅、膳食的牌疊（圖板上的位置）
  // 間距 120：手機寬度時相鄰的編號不重疊，每個編號都點得到（D-116）
  for (const x of [335, 455, 575, 695]) svg.append(pile(x, 155, 46, 62));
  // 全景照：稻田、山、海三疊
  for (const x of [800, 867, 934]) svg.append(pile(x, 302, 52, 66));

  // 路線：各段依落腳地的數量等距放圓點
  const spotPoints = {};
  ROUTE_TRACE.forEach((points, index) => {
    const seg = index + 1;
    svg.append(svgNode('polyline', { points: points.map((p) => p.join(',')).join(' ') }, 'board-route'));
    const spots = route.spots.filter((spot) => spot.seg === seg).sort((a, b) => a.seq - b.seq);
    pointsAlong(points, spots.length).forEach(([x, y], i) => {
      spotPoints[spots[i].id] = [x, y];
      svg.append(svgNode('circle', { cx: x, cy: y, r: 5 }, spots[i].double ? 'board-spot is-double' : 'board-spot'));
    });
  });
  // 旅館與京都、江戶
  ROUTE_TRACE.forEach((points, index) => {
    if (index === 0) svg.append(svgNode('circle', { cx: points[0][0], cy: points[0][1], r: 12 }, 'board-end'));
    const [x, y] = points[points.length - 1];
    svg.append(index === 3 ? svgNode('circle', { cx: x, cy: y, r: 12 }, 'board-end') : innMark(x, y));
  });
  // 関所（V2）：插在 gateAfter 與下一格之間
  const after = route.spots.find((spot) => spot.id === gateAfter);
  const next = after && route.spots.find((spot) => spot.seq === after.seq + 1);
  if (after && next) {
    const [x1, y1] = spotPoints[after.id];
    const [x2, y2] = spotPoints[next.id];
    const gx = (x1 + x2) / 2;
    const gy = (y1 + y2) / 2;
    svg.append(svgNode('rect', { x: gx - 7, y: gy - 7, width: 14, height: 14 }, 'board-gate'));
  }
  // 祭り膳的代用物（V4）：第 2 間旅館旁的小菱形
  const [fx, fy] = ROUTE_TRACE[1][ROUTE_TRACE[1].length - 1];
  svg.append(svgNode('rect', { x: fx + 24, y: fy - 22, width: 14, height: 14, transform: `rotate(45 ${fx + 31} ${fy - 15})` }, 'board-festival'));

  // 圖板外：錢幣備用庫、各組的起始錢幣
  for (const [x, y] of [[90, 412], [108, 405], [126, 414], [100, 428], [118, 430]]) svg.append(coin(x, y));
  for (let i = 0; i < 5; i += 1) {
    svg.append(coin(290 + i * 30, 418, 8));
    svg.append(coin(290 + i * 30, 412, 8));
  }
  return svg;
}

// 熱點的連結：落腳地圖鑑用 UI-61，章用章的標題
function hotspotLink(spot, context) {
  const anchor = safeAnchor(spot.link);
  if (!anchor) return null;
  const link = element('a', 'board-link');
  link.href = anchor;
  const id = anchor.slice(1);
  if (context.locationTitles[id]) {
    appendBilingual(link, context.strings['UI-61'], 'span', { name: context.locationTitles[id] });
  } else if (context.chapterTitles[id]) {
    const chapter = context.chapterTitles[id];
    appendChapterTitle(link, chapter.number, chapter.title);
  } else {
    return null;
  }
  return element('p').appendChild(link).parentNode;
}

export function renderBoard(block, context) {
  const { strings, vars } = context;
  const hotspots = Array.isArray(block.hotspots) ? block.hotspots : [];
  const steps = Array.isArray(block.steps) ? block.steps : [];
  boardCount += 1;
  const name = `board-mode-${boardCount}`;

  const root = element('div', 'board');

  // ---------- 模式 ----------
  const modes = element('div', 'board-modes');
  modes.append(appendBilingual(element('span', 'tl board-modes-label'), strings['UI-50']));
  const seg = element('div', 'seg');
  seg.setAttribute('role', 'radiogroup');
  for (const [value, textId] of [['explore', 'UI-51'], ['setup', 'UI-52']]) {
    const label = element('label', 'seg-option');
    const radio = element('input');
    radio.type = 'radio';
    radio.name = name;
    radio.value = value;
    radio.checked = value === 'explore';
    const text = element('span');
    text.append(appendBilingual(element('span', 'tl'), strings[textId]));
    label.append(radio, text);
    seg.append(label);
  }
  modes.append(seg);

  // ---------- 圖與熱點 ----------
  const figure = element('figure', 'board-figure');
  // 圖與熱點放在同一個容器，熱點的百分比座標才會對齊圖上的位置
  const canvas = element('div', 'board-canvas');
  canvas.append(drawBoard(context.data.route ?? { spots: [] }, { gateAfter: vars.gateAfter }));
  figure.append(canvas);
  const buttons = new Map();
  for (const spot of hotspots) {
    const button = element('button', 'hotspot');
    button.type = 'button';
    button.dataset.id = spot.id;
    button.setAttribute('aria-expanded', 'false');
    // 座標為百分比。以 CSSOM 設定，不使用行內 style 屬性（CSP）
    button.style.left = `${Number(spot.x)}%`;
    button.style.top = `${Number(spot.y)}%`;
    const num = element('span');
    num.textContent = circled(spot.n);
    button.append(num);
    canvas.append(button);
    buttons.set(spot.id, button);
  }

  const help = appendBilingual(element('p', 'board-help'), strings['UI-56']);
  const detail = element('div', 'board-detail');
  detail.setAttribute('aria-live', 'polite');
  const nav = element('div', 'board-nav');

  function labelButtons() {
    for (const spot of hotspots) {
      buttons.get(spot.id).setAttribute('aria-label', `${circled(spot.n)} ${attributeText(spot.title, vars)}`);
    }
  }

  // 熱點的狀態只有兩種（D-111）：
  //   反白（is-current）：認識桌面中點選的編號，或一起擺設中這一步的焦點
  //   半透明（is-dim）：一起擺設中不是這一步焦點的編號
  function markSpots(current, dimOthers) {
    for (const [id, button] of buttons) {
      const on = current.has(id);
      button.classList.toggle('is-current', on);
      button.classList.toggle('is-dim', dimOthers && !on);
      button.setAttribute('aria-expanded', String(on));
    }
  }

  function spotDetail(spot) {
    const title = element('h3', 'board-detail-title');
    const filled = fillText(spot.title, vars);
    // 編號接在兩種語言的名稱前面，雙語時兩行都有編號
    appendBilingual(title, { zh: `${circled(spot.n)} ${filled.zh}`, ja: `${circled(spot.n)} ${filled.ja}` });
    const badge = optionalBadge(spot.when, strings);
    if (badge) title.append(badge);
    const text = appendBilingual(element('div'), fillText(spot.text, vars), 'p');
    const nodes = [title, text];
    const link = hotspotLink(spot, context);
    if (link) nodes.push(link);
    return nodes;
  }

  // ---------- 認識桌面 ----------
  function showSpot(spot) {
    markSpots(new Set([spot.id]), false);
    detail.replaceChildren(...spotDetail(spot));
  }

  // ---------- 一起擺設 ----------
  let stepIndex = 0;

  const prev = element('button', 'btn');
  prev.type = 'button';
  prev.append(appendBilingual(element('span', 'tl'), strings['UI-53']));
  prev.addEventListener('click', () => { stepIndex -= 1; showStep(); });
  const count = element('span', 'board-count tl');
  const next = element('button', 'btn btn-primary');
  next.type = 'button';
  next.append(appendBilingual(element('span', 'tl'), strings['UI-54']));
  next.addEventListener('click', () => { stepIndex += 1; showStep(); });
  nav.append(prev, count, next);

  function showStep() {
    const step = steps[stepIndex];
    if (!step) return;
    markSpots(new Set(step.focus ?? []), true);
    const text = appendBilingual(element('div'), fillText(step.text, vars), 'p');
    detail.replaceChildren(text);
    const badge = optionalBadge(step.when, strings);
    if (badge) detail.prepend(element('p').appendChild(badge).parentNode);
    prev.disabled = stepIndex === 0;
    next.disabled = stepIndex === steps.length - 1;
    count.replaceChildren();
    appendBilingual(count, strings['UI-55'], 'span', { n: stepIndex + 1, total: steps.length });
  }

  function setMode(mode) {
    root.dataset.mode = mode;
    const setup = mode === 'setup';
    help.hidden = setup;
    nav.hidden = !setup;
    if (setup) {
      stepIndex = 0;
      showStep();
    } else {
      markSpots(new Set(), false); // 換模式時清除反白與半透明
      detail.replaceChildren();
    }
  }

  seg.addEventListener('change', (event) => setMode(event.target.value));
  for (const spot of hotspots) {
    buttons.get(spot.id).addEventListener('click', () => {
      if (root.dataset.mode !== 'setup') {
        showSpot(spot);
        return;
      }
      // 一起擺設時點編號：跳到以它為焦點的步驟。沒有對應的步驟時（神社的捐獻區、旅館）只顯示說明
      const index = steps.findIndex((step) => (step.focus ?? []).includes(spot.id));
      if (index >= 0) {
        stepIndex = index;
        showStep();
      } else {
        markSpots(new Set([spot.id]), true);
        detail.replaceChildren(...spotDetail(spot));
      }
    });
  }
  labelButtons();
  document.addEventListener(LANG_EVENT, labelButtons);

  // 上一步、下一步固定在圖的正下方，不隨說明文字的長短移動（D-111）
  root.append(modes, figure, nav, help, detail);
  setMode('explore');
  return root;
}
