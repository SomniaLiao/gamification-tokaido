// 遊戲化概念的觸發（規格書第 8.9 節，D-48）。純函式。
// 遇到哪些概念由紀錄推算，不另外儲存。作廢、修改後重新推算（已經顯示過的標籤由畫面記住，不收回）

import { spotsBetween } from './route.js';

// 即時標籤的觸發，依優先序（1 最高）
//   1 関所：停下為 K07，付通過為 K04
//   2 祭り膳：K03
//   3 第一個完成一整組全景照：K03
//   4 錢幣歸零（登記前 > 0，登記後 0）：K01
//   5 第一次捐獻（巫女不算）：K05
//   6 一次跳過 4 個以上的落腳地（雙點算 1 個，旅館與関所不算）：K02
const SKIP_THRESHOLD = 4;

/**
 * 一筆登記觸發的概念（依優先序）。只看登記（move）的有效版本，修正類不觸發（第 8.9 節第四點）
 * from：這筆登記之前的位置
 */
function triggersOf(state, e, from, donatedBefore) {
  const list = [];
  if (e.gate === 'stop') list.push('K07');
  else if (e.gate === 'pay') list.push('K04');
  if (e.act && e.act.meal === 'festival') list.push('K03');
  if (e.pano && e.pano.first && !list.includes('K03')) list.push('K03');
  if (e.coinsBefore > 0 && e.coinsAfter === 0) list.push('K01');
  if (e.act && e.act.donate && !donatedBefore) list.push('K05');
  if (from && spotsBetween(state.route, from, e.at) >= SKIP_THRESHOLD) list.push('K02');
  return list;
}

/**
 * 推算全部的概念。
 * 回傳：
 *   events：[{ id, team, seg, concepts: [...], live: 'K07' | null }]，每一筆登記一列
 *   bySegment：組 → 段 → [{ concept, shown }]（旅館小整理：去除重複，未提示的 shown 為 false）
 *   classCounts：段 → 全班的觸發次數合計（含未提示，不含旅館集合）
 * mode：設定的「遊戲化概念提示」off、inn、live。off 時全部不顯示（回傳空的結果）
 */
export function concepts(state) {
  const mode = state.settings.concepts;
  const empty = { events: [], bySegment: new Map(), classCounts: new Map() };
  if (mode === 'off') return empty;

  const shownConcept = new Map();   // 組 → Set(已顯示的概念)：同一概念同一組整局只提示一次
  const shownSegment = new Map();   // 組 → Set(已顯示標籤的段)：每組每段最多 1 則
  const donated = new Map();        // 組 → 是否已捐獻過（K05）
  const result = { events: [], bySegment: new Map(), classCounts: new Map() };

  // 只有登記（move）的有效版本觸發。補登的 effect.kind 為 supplement
  for (const e of state.effects) {
    if (e.kind !== 'move') continue;
    const seg = state.route.places.get(e.at)?.seg ?? 0;
    const from = previousAt(state, e);
    const list = triggersOf(state, e, from, donated.get(e.team));
    if (e.act && e.act.donate) donated.set(e.team, true);
    if (!list.length) continue;

    // 即時標籤：每次最多 1 則（優先序最高者），每組每段最多 1 則，同一概念整局一次
    const sc = shownConcept.get(e.team) ?? new Set();
    const ss = shownSegment.get(e.team) ?? new Set();
    let live = null;
    if (mode === 'live' && !ss.has(seg)) {
      live = list.find((k) => !sc.has(k)) ?? null;
      if (live) {
        sc.add(live);
        ss.add(seg);
      }
    }
    shownConcept.set(e.team, sc);
    shownSegment.set(e.team, ss);
    result.events.push({ id: e.id, team: e.team, seg, concepts: list, live });

    // 旅館小整理：每段列出遇到的概念，沒有即時顯示的標「未提示」
    const segs = result.bySegment.get(e.team) ?? new Map();
    const items = segs.get(seg) ?? [];
    for (const k of list) {
      const found = items.find((x) => x.concept === k);
      if (found) found.shown = found.shown || k === live;
      else items.push({ concept: k, shown: k === live });
    }
    segs.set(seg, items);
    result.bySegment.set(e.team, segs);
    result.classCounts.set(seg, (result.classCounts.get(seg) ?? 0) + list.length);
  }
  return result;
}

/**
 * 這筆登記之前棋子的位置：取位置歷程中這次停留的前一筆（作廢的登記不移動棋子，所以以歷程為準）
 */
function previousAt(state, e) {
  const h = state.teams.get(e.team).history;
  const i = h.findIndex((x) => x.key === e.rootId);
  if (i < 0) return null;
  return i === 0 ? 'INN-0' : h[i - 1].at;
}

/**
 * 旅館小整理另列的兩項（不出即時標籤，第 8.9 節）：
 *   K06 旅館集合：每一段結束時一律列出
 *   K01 最後一份：本組抵達時這間旅館的份數為 1 或 0
 * records 為快照的紀錄（依序號），revealed 為翻開的張數
 */
export function innItems(state, records, team, innId) {
  if (state.settings.concepts === 'off') return [];
  const items = ['K06'];
  const t = state.teams.get(team);
  const arrival = t.history.find((h) => h.at === innId);
  if (arrival) {
    const revealed = state.settings.v1 ? state.joined : state.joined + 1;
    const before = records.filter((r) => r.seq < arrival.seq && !r.void && r.at === innId && r.team !== team
      && r.body && r.body.act && r.body.act.meal && r.body.act.meal !== 'skip' && r.body.act.meal !== 'festival').length;
    if (revealed - before <= 1) items.push('K01');
  }
  return items;
}

/**
 * 反思畫面的「這一局遇到的概念」（規格書第 10.9 節第二點第 3 列、第 8.9 節、D-188）。
 * 把全部的段加總：依概念彙總次數，並列出在哪幾段遇到。
 *   一、登記觸發的概念：每次觸發算 1 次。提前結束時，尚未到旅館的那一段也在 events 裡，直接併入
 *   二、旅館小整理另列的 K06、K01：本組到過的每一間旅館各算一次（與小整理相同）
 *   三、K08 演進性使用者介面：只在正常結束時列出，算在第 4 段
 * shown：整局曾以即時標籤顯示過。設定為「旅館整理」時本來就沒有即時標籤，一律視為 true（D-179）。
 *   K06、K01（旅館另列）與 K08 不出即時標籤，也一律為 true
 * 回傳依概念編號排列的 [{ concept, count, segs: [段], shown }]。設定為「關」時回傳空陣列
 */
export function reflectConcepts(state, records, team, { early } = {}) {
  if (state.settings.concepts === 'off') return [];
  const live = state.settings.concepts === 'live';
  const map = new Map();
  const add = (k, seg, shown) => {
    const it = map.get(k) ?? { concept: k, count: 0, segs: new Set(), shown: false };
    it.count += 1;
    it.segs.add(seg);
    it.shown = it.shown || shown;
    map.set(k, it);
  };
  const result = concepts(state);
  for (const ev of result.events) {
    if (ev.team !== team) continue;
    for (const k of ev.concepts) add(k, ev.seg, !live || ev.live === k);
  }
  // 本組到過的旅館（第 1 至 4 間）：小整理另列的兩項
  const t = state.teams.get(team);
  const inns = new Set((t ? t.history : []).map((h) => h.at).filter((at) => /^INN-[1-4]$/.test(at)));
  for (const inn of [...inns].sort()) {
    const seg = Number(inn.slice(4));
    for (const k of innItems(state, records, team, inn)) add(k, seg, true);
  }
  if (!early) add('K08', 4, true);
  return [...map.values()]
    .sort((a, b) => a.concept.localeCompare(b.concept))
    .map((x) => ({ concept: x.concept, count: x.count, segs: [...x.segs].sort((a, b) => a - b), shown: x.shown }));
}
