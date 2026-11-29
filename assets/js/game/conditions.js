// 進入條件與行動卡的選項（規格書第 8.3 至 8.4 節），以及修正類操作的範圍（第 8.8 節）。
// 純函式。原因以英文代碼回傳，畫面依代碼顯示內容稿的文字（P-nn）

import { listTargets } from './route.js';
import { deckLeft } from './state.js';
import { PANO_KINDS, PANO_SIZE, SHRINE_MAX_DONATE, VILLAGE_MAX_BUY } from './rules.js';

// ---------- 進入條件（第 8.4 節的表格） ----------

/**
 * 回傳 entryCheck(place, coinsAfterToll)：不符時回傳原因，符合時回傳 null。
 * 錢幣以付過通行費之後的數字判斷（第 8.3 節第六點）
 */
export function entryCheck(state, team) {
  const t = state.teams.get(team);
  return (place, coins) => {
    if ((place.kind === 'village' || place.kind === 'shrine') && coins < 1) return 'no-coins';
    if (PANO_KINDS.includes(place.kind) && t.pano[place.kind] >= PANO_SIZE[place.kind]) return 'pano-full';
    return null;
  };
}

/**
 * 這一組可以點選的位置（路線圖，第 8.3 節）。
 * offline：離線模式中看不到別組之後的移動，不檢查別組占用的位置，以桌上為準（D-139）
 */
export function targetsFor(state, team, options = {}) {
  const board = [...state.teams.values()]
    .filter((t) => !options.offline || t.team === team)
    .map((t) => ({ team: t.team, ...t.pos }));
  return listTargets(state.route, board, team, {
    joined: state.joined,
    coins: state.teams.get(team).coins,
    gateFee: state.settings.gateFee,
    entryCheck: entryCheck(state, team),
    expired: Boolean(options.expired),
  });
}

// ---------- 行動卡的選項 ----------

/** 這一次停留已經做過的行動（含補登） */
function stopActs(state, team, at) {
  return state.teams.get(team).stops.get(at)?.acts ?? [];
}

/**
 * 村莊：尚未售出的卡、這次還能買幾張（每次停留最多 3 張）、可用的錢幣。
 * 特產卡剩不到 3 張時只列出剩下的（第 8.4.3 節第二點）
 */
export function villageChoices(state, team, at, souvenirData, coins = state.teams.get(team).coins) {
  const bought = stopActs(state, team, at).reduce((n, a) => n + (a.buy?.length ?? 0), 0);
  const cards = souvenirData.cards.filter((c) => !state.souvenirSold.has(c.id));
  return { cards: cards.map((c) => c.id), maxBuy: Math.max(0, VILLAGE_MAX_BUY - bought), budget: coins, left: deckLeft(state, 'souvenir') };
}

/** 神社：這次最多可捐的枚數（每次停留最多 3 枚，且不超過持有錢幣） */
export function shrineMax(state, team, at, coins = state.teams.get(team).coins) {
  const given = stopActs(state, team, at).reduce((n, a) => n + (a.donate ?? 0), 0);
  return Math.max(0, Math.min(SHRINE_MAX_DONATE - given, coins));
}

/** 溫泉、邂逅：牌疊是否用完（用完時只能登記「沒有拿到卡」，第 8.4.3 節第一點） */
export function deckExhausted(state, kind) {
  return deckLeft(state, kind) === 0;
}

/**
 * 邂逅卡的選項：案内人可以拿的景色（尚未集滿的）、職人是否還有特產卡可翻
 */
export function encounterChoices(state, team) {
  const t = state.teams.get(team);
  return {
    exhausted: deckExhausted(state, 'encounter'),
    annaibito: PANO_KINDS.filter((k) => t.pano[k] < PANO_SIZE[k]),
    shokunin: deckLeft(state, 'souvenir') > 0,
  };
}

/**
 * 膳食（第 8.4.2 節）：
 *   翻開的張數：V1 開啟時為組數，關閉時為組數 ＋ 1
 *   這間旅館還能選的份數 ＝ 翻開的張數 − 這間旅館已登記的膳食數（「這次不用膳」與祭り膳不占份數）
 *   每一種膳食：本組沒有吃過、全部張數尚未被吃完、價格不超過持有錢幣
 *   祭り膳（V4）：這間旅館最先抵達的組、尚未被取得或作廢、錢幣足夠
 */
export function mealChoices(state, team, innId, mealData, coins = state.teams.get(team).coins) {
  const t = state.teams.get(team);
  const revealed = state.settings.v1 ? state.joined : state.joined + 1;
  const remaining = Math.max(0, revealed - (state.innMeals.get(innId) ?? 0));
  const done = stopActs(state, team, innId).some((a) => a.meal !== undefined);
  const options = mealData.cards.map((c) => {
    let reason = null;
    if (t.meals.includes(c.id)) reason = 'eaten-before';
    else if ((state.mealsEaten.get(c.id) ?? 0) >= c.count) reason = 'sold-out';
    else if (c.price > coins) reason = 'no-coins';
    else if (remaining === 0) reason = 'no-slot';
    return { id: c.id, price: c.price, ok: !reason && !done, reason: done ? 'done' : reason };
  });
  const f = state.festival;
  // 還沒有任何組抵達這間旅館時，正要抵達（行動卡的預覽）的這一組就是最先抵達者
  const first = f.first ?? (t.pos.at !== innId ? team : null);
  const festival = Boolean(f.inn) && f.inn === innId && first === team && !f.taken && !f.declined
    && !done && coins >= state.settings.festivalPrice;
  return { revealed, remaining, last: remaining === 1, done, options, festival };
}

// ---------- 修正類（第 8.8 節） ----------

/** 這一組是否已對帳完成（之後拒絕修改、補登、修正位置、錢幣調整，D-85） */
export function correctionsLocked(state, team) {
  return state.teams.get(team).reconciled;
}

/**
 * 修改：對象為本組最後一筆登記或補登。別組在那之後登記過時不能改位置（第 8.8 節）。
 * records 為快照的紀錄
 */
export function editInfo(state, records, team) {
  const t = state.teams.get(team);
  if (t.reconciled) return { allowed: false, reason: 'reconciled' };
  if (!t.lastStop) return { allowed: false, reason: 'nothing' };
  const target = records.find((r) => r.id === t.lastStop);
  const othersMoved = records.some((r) => r.team !== team && r.seq > target.seq && (r.kind === 'move' || r.kind === 'reposition'));
  return { allowed: true, target: target.id, at: target.at, canMove: target.kind === 'move' && !othersMoved };
}

/**
 * 補登可以選的位置（第 8.8 節第二點）：
 *   停過的位置：這一段中停過的位置（含目前位置）
 *   補登的停留：這一段中、目前位置之前、本組沒有停過的落腳地
 * 「這一段」為上一間旅館到目前位置之間。在旅館時為剛結束的段
 */
export function supplementPlaces(state, team) {
  const t = state.teams.get(team);
  if (t.reconciled) return { visited: [], newVisit: [] };
  const route = state.route;
  const here = route.places.get(t.pos.at);
  const prevInn = [...route.inns].reverse().find((inn) => inn.seq < here.seq) ?? route.inns[0];
  const inRange = route.list.filter((p) => p.seq > prevInn.seq && p.seq <= here.seq && p.kind !== 'gate');
  const visited = inRange.filter((p) => t.stops.has(p.id) || p.id === t.pos.at).map((p) => p.id);
  const newVisit = inRange.filter((p) => p.kind !== 'inn' && p.seq < here.seq && !t.stops.has(p.id)).map((p) => p.id);
  return { visited, newVisit };
}

/**
 * 這次停留是否已登記到上限（補登，第 8.8 節第二點第三項）：
 * 村莊 3 張、神社 3 枚、溫泉與邂逅各 1 張、旅館 1 份膳食、風景區與農家各 1 次
 */
export function stopFull(state, team, at) {
  const place = state.route.places.get(at);
  if (!place || place.kind === 'gate') return true;
  const acts = stopActs(state, team, at);
  switch (place.kind) {
    case 'village': return acts.reduce((n, a) => n + (a.buy?.length ?? 0), 0) >= VILLAGE_MAX_BUY;
    case 'shrine': return acts.reduce((n, a) => n + (a.donate ?? 0), 0) >= SHRINE_MAX_DONATE;
    case 'hotspring': return acts.some((a) => a.value || a.none);
    case 'encounter': return acts.some((a) => a.enc || a.none);
    case 'inn': return acts.some((a) => a.meal !== undefined);
    default: return acts.length > 0; // 風景區、農家
  }
}

/**
 * 錢幣調整（第 8.8 節第三點）：只在旅館與江戶、每間旅館一次、−3 至 ＋3 不含 0、調整後不得為負
 */
export function adjustCheck(state, team, innId, delta) {
  const t = state.teams.get(team);
  if (t.reconciled) return 'reconciled';
  if (!/^INN-[1-4]$/.test(innId) || t.pos.at !== innId) return 'not-at-inn';
  if (t.adjustments.has(innId)) return 'used';
  if (!Number.isInteger(delta) || delta === 0 || delta < -3 || delta > 3) return 'range';
  if (t.coins + delta < 0) return 'negative';
  return null;
}

/** 修正位置：新位置必須空著（第 8.8 節的表格） */
export function repositionCheck(state, team, at) {
  const t = state.teams.get(team);
  if (t.reconciled) return 'reconciled';
  const place = state.route.places.get(at);
  if (!place) return 'unknown';
  if (place.kind === 'inn' || place.kind === 'gate') return null;
  const others = [...state.teams.values()].filter((o) => o !== t && o.pos.at === at);
  if (!others.length) return null;
  if (place.double && others.length === 1 && state.joined >= 4) return null;
  return 'occupied';
}
