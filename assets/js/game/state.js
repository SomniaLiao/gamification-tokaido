// 由紀錄重建各組狀態（規格書第 8.4、8.8 節）。
// 純函式：輸入快照（設定、出發順序、組別、紀錄）與路線、卡片資料，輸出各組的位置、錢幣、卡片。
// 分數的計算在 score.js，進入條件與行動卡的選項在 conditions.js
//
// 紀錄的處理原則：
//   一、位置與抵達先後：依序號重播 move、edit（改了位置時）、reposition。作廢不改變位置（第 8.8 節第四點）
//   二、內容（錢幣、卡片、分數）：同一次停留的登記與修改是不同版本，以最新一筆未作廢的版本為準（D-134 第一點）
//   三、作廢改了位置的修改：內容回到前一版，棋子不動（D-134 第二點）
//   四、作廢修正位置：棋子回到原位置。原位置已有其他組時不移動，該組顯示需要協助（第 8.8 節第四點）

import { makeRoute, whoseTurn } from './route.js';
import { DECK_SIZE, FARM_COINS, KUGE_COINS, PANO_KINDS, PANO_SIZE, SAMURAI_POINTS } from './rules.js';
import { applyModifiers } from './modifiers.js';

const CORRECTIONS = new Set(['edit', 'supplement', 'reposition', 'adjust']);

/** 一組的初始狀態 */
function newTeam(team, coins, arrival) {
  return {
    team,
    pos: { at: 'INN-0', slot: null, arrival },
    coins,
    souvenirs: [],            // 特產卡編號（村莊購買與職人）
    souvenirSpend: 0,
    pano: { rice: 0, mountain: 0, sea: 0 },
    panoPoints: 0,            // 全景照：每張得該張的數字
    hotsprings: [],           // 溫泉卡的分數
    encounters: [],           // 邂逅卡的種類（「沒有拿到卡」不列入）
    samurai: 0,
    donated: 0,               // 捐獻枚數（含巫女的 1 枚）
    donatedCoins: 0,          // 本組錢幣的捐獻（不含巫女，K05 使用）
    meals: [],                // 膳食卡編號
    festival: false,          // 吃了祭り膳
    mealSpend: 0,             // 膳食卡上的價格合計（美食專家，祭り膳計為設定的價格）
    tolls: 0,                 // 付過的通行費
    adjustments: new Map(),   // 旅館 → 錢幣調整的量（每間旅館一次）
    reconciled: false,
    stops: new Map(),         // 停過的位置 → { seg, version 的紀錄, supplements: [act] }
    lastStop: null,           // 本組最後一筆登記或補登的紀錄編號（修改的對象）
    corrections: new Map(),   // 段 → 修改、補登、修正位置、錢幣調整的筆數（第 8.8 節第七點）
    help: false,              // 作廢修正位置時原位置被占用（第 8.8 節第四點的表格）
    history: [],              // 位置的歷程 [{ at, seq }]（祭り膳的最先抵達）
  };
}

/**
 * 重建狀態。
 * snap：{ room: { settings, order }, teams: [{ team, joined }], records: [...] }
 * data：{ route, souvenirs, meals }
 */
export function buildState(snap, data) {
  const settings = snap.room.settings;
  const route = makeRoute(data.route, settings);
  const order = snap.room.order.slice();
  // 出發順序中沒有、但已加入的組（準備中的房間）排在最後
  for (const t of [...snap.teams].sort((a, b) => a.joined - b.joined)) {
    if (!order.includes(t.team)) order.push(t.team);
  }
  const teams = new Map(order.map((team, i) => [team, newTeam(team, settings.coins, i)]));
  const cardPrice = new Map(data.souvenirs.cards.map((c) => [c.id, c.price]));
  const mealPrice = new Map(data.meals.cards.map((c) => [c.id, c.price]));
  const records = [...snap.records].sort((a, b) => a.seq - b.seq);
  const byId = new Map(records.map((r) => [r.id, r]));

  const state = {
    route, settings, order, teams,
    joined: snap.teams.length || order.length,
    souvenirSold: new Set(),
    decks: { hotspring: 0, encounter: 0, souvenir: 0 },   // 已登記的張數
    mealsEaten: new Map(),      // 膳食編號 → 已被吃掉的張數
    innMeals: new Map(),        // 旅館 → 已登記的一般膳食數（翻開的份數用）
    panoFirst: { rice: null, mountain: null, sea: null }, // 每種景色第一個集滿的組
    festival: { inn: settings.v4 ? settings.festivalInn : null, first: null, taken: null, declined: false },
    effects: [],                // 每一筆紀錄的結果（概念觸發、即時動態使用）
  };

  // ---------- 一、修改的版本鏈 ----------
  // root：登記（move）或補登（supplement）。修改的 target 可以是 root 或前一筆修改
  const rootOf = (rec) => {
    let r = rec;
    const seen = new Set();
    while (r && r.kind === 'edit' && !seen.has(r.id)) {
      seen.add(r.id);
      r = byId.get(r.target);
    }
    return r && (r.kind === 'move' || r.kind === 'supplement') ? r : null;
  };
  const chains = new Map(); // root id → [root, 修改...]（依序號）
  for (const r of records) {
    if (r.kind === 'move' || r.kind === 'supplement') chains.set(r.id, [r]);
  }
  for (const r of records) {
    if (r.kind !== 'edit') continue;
    const root = rootOf(r);
    if (root && root.team === r.team) chains.get(root.id).push(r);
  }
  // 有效的版本：鏈中最新一筆未作廢的（D-134 第一點）。全部作廢時沒有內容
  const effective = new Map();
  for (const [rootId, chain] of chains) {
    const alive = chain.filter((r) => !r.void);
    if (alive.length) effective.set(rootId, alive[alive.length - 1]);
  }

  // ---------- 二、位置與抵達先後 ----------
  const voidedRepositions = [];
  // key：歷程中這一筆的鍵。修改以 root 的編號取代同一次停留的位置，修正位置取代最後一筆
  const placeTeam = (t, at, seq, key, replace) => {
    const place = route.places.get(at);
    let slot = null;
    if (place && place.kind !== 'inn' && place.kind !== 'gate') {
      // 主圓點已有其他組時停分支圓點（第 8.3 節第三點）
      const mainTaken = [...teams.values()].some((o) => o !== t && o.pos.at === at && o.pos.slot === 'main');
      slot = mainTaken && place.double ? 'branch' : 'main';
    }
    t.pos = { at, slot, arrival: seq };
    // 位置的歷程（祭り膳的最先抵達）：被修改或修正位置取代的那一筆不再算抵達（D-134 第三點）
    if (replace === 'last') t.history.pop();
    else if (replace) t.history = t.history.filter((h) => h.key !== replace);
    t.history.push({ at, seq, key });
  };
  for (const r of records) {
    const t = teams.get(r.team);
    if (!t) continue;
    if (r.kind === 'move') {
      placeTeam(t, r.at, r.seq, r.id, null);
    } else if (r.kind === 'edit') {
      const root = rootOf(r);
      // 修改了位置：棋子移到新的位置，抵達先後以修改的序號為準。
      // 這筆修改之後被作廢也不移回（D-134 第二點）
      if (root && root.kind === 'move' && r.at !== t.pos.at && previousVersionAt(chains.get(root.id), r) === t.pos.at) {
        placeTeam(t, r.at, r.seq, root.id, root.id);
      }
    } else if (r.kind === 'reposition') {
      if (r.void) {
        voidedRepositions.push({ team: t, rec: r, from: t.pos });
      } else {
        placeTeam(t, r.at, r.seq, r.id, 'last');
      }
    }
  }
  // 作廢的修正位置：重播時已不移動。若原位置之後被其他組占用，改為停在修正後的位置並標示需要協助
  for (const v of voidedRepositions) {
    const t = v.team;
    if (t.pos.at !== v.from.at || t.pos.arrival !== v.from.arrival) continue; // 之後又移動過
    const conflict = [...teams.values()].some((o) => o !== t && o.pos.at === t.pos.at && o.pos.slot === t.pos.slot && t.pos.slot !== null);
    if (conflict) {
      placeTeam(t, v.rec.at, v.rec.seq, v.rec.id, 'last');
      t.help = true;
    }
  }

  // ---------- 三、內容：錢幣、卡片、捐獻、膳食 ----------
  // 有效的版本依序號套用（全景照的第幾張、第一個集滿、特產卡的先後都依紀錄順序）
  const versions = [...effective.entries()]
    .map(([rootId, rec]) => ({ root: byId.get(rootId), rec }))
    .sort((a, b) => a.rec.seq - b.rec.seq);
  const versionSeqs = new Map(versions.map((v) => [v.rec.seq, v]));

  for (const r of records) {
    const t = teams.get(r.team);
    if (!t) continue;
    if (CORRECTIONS.has(r.kind)) {
      const seg = route.places.get(r.at)?.seg ?? 0;
      t.corrections.set(seg, (t.corrections.get(seg) ?? 0) + 1);
    }
    if (r.kind === 'move' || r.kind === 'supplement') t.lastStop = r.id;
    if (r.kind === 'edit') {
      const root = rootOf(r);
      if (root) t.lastStop = root.id;
    }

    const v = versionSeqs.get(r.seq);
    if (v) applyVersion(state, t, v.root, v.rec, { cardPrice, mealPrice });

    if (r.kind === 'adjust' && !r.void) {
      t.coins += r.body.delta;
      t.adjustments.set(r.at, r.body.delta);
    }
    if (r.kind === 'reconcile' && !r.void) t.reconciled = true;
  }

  // ---------- 四、祭り膳（V4，第 8.7 節、D-134 第三點） ----------
  if (state.festival.inn) {
    let first = null;
    for (const t of teams.values()) {
      const arrived = t.history.find((h) => h.at === state.festival.inn);
      if (arrived && (!first || arrived.seq < first.seq)) first = { team: t.team, seq: arrived.seq };
    }
    state.festival.first = first ? first.team : null;
    const ft = first ? teams.get(first.team) : null;
    if (ft) {
      const stop = ft.stops.get(state.festival.inn);
      const meal = stop?.acts.find((a) => a.meal !== undefined);
      // 最先抵達的組登記了其他膳食或「這次不用膳」：祭り膳作廢，不讓給之後的組
      if (meal && meal.meal !== 'festival') state.festival.declined = true;
    }
  }

  return applyModifiers(state);
}

/** 版本鏈中，r 之前最新一筆未作廢版本的位置（修改是否從目前的位置改到別處） */
function previousVersionAt(chain, r) {
  const before = chain.filter((x) => x.seq < r.seq && !x.void);
  return before.length ? before[before.length - 1].at : chain[0].at;
}

/**
 * 套用一筆有效的版本：move 的 act、通行費，或 supplement 的 act。
 * 停留以位置為鍵：路線只能往前，同一個位置一局只會停一次
 */
function applyVersion(state, t, root, rec, prices) {
  const body = rec.body ?? {};
  const at = rec.at;
  // 登記前的錢幣（含通行費之前），K01「錢幣歸零」的判定使用
  const coinsBefore = t.coins;
  if ((root.kind === 'move') && body.gate === 'pay') {
    t.coins -= state.settings.gateFee;
    t.tolls += state.settings.gateFee;
  }
  const act = body.act;
  const place = state.route.places.get(at);
  const stop = t.stops.get(at) ?? { seg: place ? place.seg : 0, acts: [], newVisit: false };
  if (root.kind === 'supplement' && body.newVisit) stop.newVisit = true;
  t.stops.set(at, stop);
  const effect = { team: t.team, seq: rec.seq, id: rec.id, rootId: root.id, kind: root.kind, gate: body.gate ?? null, act: act ?? null, at, coinsBefore };
  if (act && place) {
    stop.acts.push(act);
    applyAct(state, t, place, act, prices, effect);
  }
  effect.coinsAfter = t.coins;
  state.effects.push(effect);
}

/** 行動的效果（第 8.4 節的表格） */
function applyAct(state, t, place, act, prices, effect) {
  switch (place.kind) {
    case 'village':
      for (const id of act.buy ?? []) addSouvenir(state, t, id, prices.cardPrice.get(id) ?? 0);
      break;
    case 'farm':
      t.coins += FARM_COINS;
      break;
    case 'rice':
    case 'mountain':
    case 'sea':
      effect.pano = addPano(state, t, place.kind);
      break;
    case 'hotspring':
      if (act.value === 2 || act.value === 3) {
        t.hotsprings.push(act.value);
        state.decks.hotspring += 1;
      }
      break;
    case 'shrine':
      if (act.donate) {
        t.coins -= act.donate;
        t.donated += act.donate;
        t.donatedCoins += act.donate;
        effect.donate = act.donate;
      }
      break;
    case 'encounter':
      if (!act.enc) break; // 沒有拿到卡（牌疊用完）
      state.decks.encounter += 1;
      t.encounters.push(act.enc);
      if (act.enc === 'shokunin' && act.card) addSouvenir(state, t, act.card, 0);
      if (act.enc === 'annaibito' && act.pano) effect.pano = addPano(state, t, act.pano);
      if (act.enc === 'samurai') t.samurai += SAMURAI_POINTS;
      if (act.enc === 'kuge') t.coins += KUGE_COINS;
      if (act.enc === 'miko') t.donated += 1;
      break;
    case 'inn':
      if (act.meal === 'festival') {
        t.coins -= state.settings.festivalPrice;
        t.mealSpend += state.settings.festivalPrice;
        t.festival = true;
        state.festival.taken = t.team;
      } else if (act.meal && act.meal !== 'skip') {
        const price = prices.mealPrice.get(act.meal) ?? 0;
        t.coins -= price;
        t.mealSpend += price;
        t.meals.push(act.meal);
        state.mealsEaten.set(act.meal, (state.mealsEaten.get(act.meal) ?? 0) + 1);
        state.innMeals.set(place.id, (state.innMeals.get(place.id) ?? 0) + 1);
      }
      break;
    default:
      break;
  }
}

/** 特產卡：價格 0 為職人翻到的（計入特產分與收藏家） */
function addSouvenir(state, t, id, price) {
  t.souvenirs.push(id);
  t.coins -= price;
  t.souvenirSpend += price;
  state.souvenirSold.add(id);
  state.decks.souvenir += 1;
}

/** 全景照：拿下一張，得分為該張的數字。該種已集滿時沒有效果。第一個集滿的組記下來（全景照獎賞） */
function addPano(state, t, kind) {
  if (!PANO_KINDS.includes(kind) || t.pano[kind] >= PANO_SIZE[kind]) return null;
  t.pano[kind] += 1;
  t.panoPoints += t.pano[kind];
  const completed = t.pano[kind] === PANO_SIZE[kind];
  let first = false;
  if (completed && !state.panoFirst[kind]) {
    state.panoFirst[kind] = t.team;
    first = true;
  }
  return { kind, n: t.pano[kind], completed, first };
}

// ---------- 方便其他模組使用的查詢 ----------

/** 路線圖與輪序用的 board：[{ team, at, slot, arrival }] */
export function boardOf(state) {
  return [...state.teams.values()].map((t) => ({ team: t.team, ...t.pos }));
}

/**
 * 現在輪到哪一組（第 8.2 節）。全部抵達江戶時為 null。
 * 計分頁的提示列（P-208）與主控頁（輪到的組的外框、最後更新的變色）都用這一個判斷（D-156）
 */
export function currentTurn(state) {
  return whoseTurn(state.route, boardOf(state));
}

/** 牌疊剩餘的張數（第 8.4.3 節） */
export function deckLeft(state, kind) {
  return Math.max(0, DECK_SIZE[kind] - state.decks[kind]);
}

/** 測試與畫面用的摘要 */
export function summarize(state, team) {
  const t = state.teams.get(team);
  return {
    at: t.pos.at,
    slot: t.pos.slot,
    arrival: t.pos.arrival,
    coins: t.coins,
    souvenirs: t.souvenirs.slice(),
    pano: { ...t.pano },
    panoPoints: t.panoPoints,
    hotsprings: t.hotsprings.slice(),
    encounters: t.encounters.slice(),
    samurai: t.samurai,
    donated: t.donated,
    meals: t.meals.slice(),
    festival: t.festival,
    mealSpend: t.mealSpend,
    tolls: t.tolls,
    reconciled: t.reconciled,
    help: t.help,
    corrections: Object.fromEntries(t.corrections),
  };
}
