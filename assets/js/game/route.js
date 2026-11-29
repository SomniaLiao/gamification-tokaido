// 位置、前後、輪到誰、可以移動的位置（規格書第 8.1 至 8.3 節）。
// 純函式：不碰畫面、不連伺服器。輸入相同時輸出一定相同
//
// 名詞：
//   位置 at：落腳地（1-05）、旅館（INN-0 至 INN-4）、関所（GATE）
//   slot：落腳地的主圓點 main 或分支圓點 branch。旅館與関所為 null
//   arrival：抵達的先後，數字愈大愈晚到。京都（INN-0）為出發順序中的位置

// ---------- 路線 ----------

/**
 * 由 route.json 與房間的設定建立路線。V2 開啟時，関所插在 gateAfter 這個落腳地之後
 * 回傳 { places: Map(id → 位置), list: 依前後排列的位置, inns, gate }
 */
export function makeRoute(routeData, settings) {
  const places = new Map();
  for (const inn of routeData.inns) {
    places.set(inn.id, { id: inn.id, kind: 'inn', seq: inn.seq, seg: innSegment(inn.id), double: false });
  }
  for (const s of routeData.spots) {
    places.set(s.id, { id: s.id, kind: s.kind, seq: s.seq, seg: s.seg, double: Boolean(s.double) });
  }
  let gate = null;
  if (settings && settings.v2) {
    const after = places.get(settings.gateAfter);
    if (after && after.kind !== 'inn') {
      // 関所的 seq 取兩格之間的 0.5，讓排序與範圍判斷都自然成立
      gate = { id: 'GATE', kind: 'gate', seq: after.seq + 0.5, seg: after.seg, double: false, after: after.id };
      places.set('GATE', gate);
    }
  }
  const list = [...places.values()].sort((a, b) => a.seq - b.seq);
  const inns = list.filter((p) => p.kind === 'inn');
  return { places, list, inns, gate };
}

/** 旅館 INN-k 是第 k 段的終點（京都 INN-0 為第 0 段，只有出發） */
function innSegment(id) {
  return Number(id.slice(4));
}

// ---------- 前後值（第 8.1 節） ----------

/**
 * 位置換算成前後值，值愈小離終點愈遠。
 * 主圓點 seq×10＋6、分支圓點 seq×10＋4、関所為前一格 seq×10＋8、旅館 seq×10＋6
 */
export function frontValue(route, pos) {
  const place = route.places.get(pos.at);
  if (!place) throw new Error('unknown place ' + pos.at);
  if (place.kind === 'gate') return route.places.get(place.after).seq * 10 + 8;
  if (place.kind === 'inn') return place.seq * 10 + 6;
  return place.seq * 10 + (pos.slot === 'branch' ? 4 : 6);
}

/**
 * 比較兩組的前後：回傳負數表示 a 離終點較遠。
 * 前後值相同（同一間旅館、同在関所）時，後抵達的離終點較遠（第 8.1 節第二點）
 */
export function compareBehind(route, a, b) {
  const fa = frontValue(route, a);
  const fb = frontValue(route, b);
  if (fa !== fb) return fa - fb;
  return b.arrival - a.arrival;
}

// ---------- 輪到誰（第 8.2 節） ----------

/**
 * board：[{ team, at, slot, arrival }]。
 * 尚未抵達江戶的組中，離終點最遠的組行動。全部抵達江戶時回傳 null（進入結算）
 */
export function whoseTurn(route, board) {
  const active = board.filter((p) => p.at !== 'INN-4');
  if (!active.length) return null;
  return active.reduce((best, p) => (compareBehind(route, p, best) < 0 ? p : best)).team;
}

/** 各組由離終點最遠到最近的順序（主控頁、旅館的抵達順序） */
export function behindOrder(route, board) {
  return [...board].sort((a, b) => compareBehind(route, a, b)).map((p) => p.team);
}

// ---------- 可以移動的位置（第 8.3 節） ----------

/**
 * 列出這一組可以點選的位置與不能點的原因。
 * options：
 *   joined：本房間已加入的組數（分支圓點只在 4 或 5 組時開放）
 *   coins：目前的錢幣
 *   gateFee：関所通行費
 *   entryCheck(place, coinsAfterToll)：進入條件（conditions.js），不符時回傳原因，符合時回傳 null
 *   expired：V5 時間到，只留下一個可以停的位置（第 8.3 節第七點）
 * 回傳 [{ at, slot, ok, reason, toll }]。toll 為越過関所要付的錢幣（0 表示不越過或免費）
 */
export function listTargets(route, board, team, options = {}) {
  const me = board.find((p) => p.team === team);
  if (!me || me.at === 'INN-4') return [];
  const here = route.places.get(me.at);
  const nextInn = route.inns.find((inn) => inn.seq > here.seq);
  if (!nextInn) return [];

  // 其他組在各落腳地的占用情形
  const taken = new Map();
  for (const p of board) {
    if (p.team === team) continue;
    const slots = taken.get(p.at) ?? { main: false, branch: false };
    if (p.slot === 'branch') slots.branch = true;
    else slots.main = true;
    taken.set(p.at, slots);
  }

  const gate = route.gate;
  const atGate = me.at === 'GATE';
  const fee = options.gateFee ?? 0;
  const coins = options.coins ?? 0;
  const joined = options.joined ?? board.length;
  const result = [];

  for (const place of route.list) {
    if (place.seq <= here.seq || place.seq > nextInn.seq) continue;
    // 越過関所：目的地在関所之後，而且這一組還沒停在関所（停過的組下一次免費通過）
    const crosses = Boolean(gate) && !atGate && here.seq < gate.seq && place.seq > gate.seq;
    const toll = crosses ? fee : 0;
    const item = { at: place.id, slot: null, ok: true, reason: null, toll };

    if (place.kind === 'gate') {
      // 停在関所：一律可以（第 8.3 節第五點）
    } else if (place.kind === 'inn') {
      // 旅館一律可以停，容量為 5（第 8.3 節第四點）
    } else {
      const slots = taken.get(place.id);
      if (!slots) {
        item.slot = 'main';
      } else if (place.double && slots.main && !slots.branch && joined >= 4) {
        item.slot = 'branch';
      } else {
        item.ok = false;
        // 2 或 3 組時分支圓點一律不能停（第 8.3 節第三點）
        item.reason = place.double && slots.main && !slots.branch ? 'branch-few-teams' : 'occupied';
      }
    }

    // 錢幣不足以付通行費時，関所之後的位置只能「停在関所」（第 8.3 節第五點）
    if (item.ok && crosses && coins < fee) {
      item.ok = false;
      item.reason = 'gate-fee';
    }
    // 進入條件以付過通行費之後的錢幣判斷（第 8.3 節第六點）
    if (item.ok && options.entryCheck) {
      const reason = options.entryCheck(place, coins - toll);
      if (reason) {
        item.ok = false;
        item.reason = reason;
      }
    }
    result.push(item);
  }

  if (options.expired) return keepFirstStop(result);
  return result;
}

/**
 * V5 時間到：只留下「下一個可以停的位置」，其他改為不能點（第 8.3 節第七點）。
 * 関所在它之前時就是関所（停在関所一律可以，所以第一個可以停的位置自然是関所）
 */
function keepFirstStop(items) {
  const first = items.find((x) => x.ok);
  return items.map((x) => (x === first ? x : { ...x, ok: false, reason: x.ok ? 'time-up' : x.reason }));
}

/** 這一組目前所在的段：在旅館時為剛結束的段，京都為 0 */
export function segmentOf(route, at) {
  const place = route.places.get(at);
  return place ? place.seg : 0;
}

/**
 * 兩個位置之間（不含兩端）的落腳地數。雙點的落腳地算 1 個，旅館與関所不算（K02 的判定，第 8.9 節）
 */
export function spotsBetween(route, from, to) {
  const a = route.places.get(from).seq;
  const b = route.places.get(to).seq;
  return route.list.filter((p) => p.seq > a && p.seq < b && p.kind !== 'inn' && p.kind !== 'gate').length;
}
