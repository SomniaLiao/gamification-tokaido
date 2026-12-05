// 計分與結算（規格書第 8.5、8.6 節）。純函式

import {
  ACHIEVEMENT_POINTS, DONATION_RANK_POINTS, DONATION_REST_POINTS, MEAL_POINTS, PANO_BONUS, PANO_KINDS,
  SOUVENIR_LAYER_POINTS,
} from './rules.js';

// ---------- 特產（第 8.5 節） ----------

/** 各類別的張數 { 類別: 張數 } */
export function souvenirCounts(cardIds, souvenirData) {
  const cat = new Map(souvenirData.cards.map((c) => [c.id, c.cat]));
  const counts = {};
  for (const id of cardIds) {
    const k = cat.get(id);
    if (k) counts[k] = (counts[k] ?? 0) + 1;
  }
  return counts;
}

/**
 * 最佳分組的分數：張數由多到少為 c1 ≥ c2 ≥ c3 ≥ c4，
 * 第 j 層的類別數 nj 為張數 ≥ j 的類別個數，該層得分 f(nj)，總分為各層之和
 * （說明書第 4 頁的七個圖例，例如同類兩張與另一類一張為 4 ＋ 1 ＝ 5 分）
 */
export function souvenirPoints(counts) {
  const values = Object.values(counts).filter((n) => n > 0);
  const top = Math.max(0, ...values);
  let total = 0;
  for (let j = 1; j <= top; j += 1) {
    const n = values.filter((c) => c >= j).length;
    total += SOUVENIR_LAYER_POINTS[n];
  }
  return total;
}

/** 建議的特產分組：每一層為一組不同類別的卡（結算畫面，第 8.6 節第六點） */
export function souvenirGroups(cardIds, souvenirData) {
  const cat = new Map(souvenirData.cards.map((c) => [c.id, c.cat]));
  const byCat = new Map();
  for (const id of cardIds) {
    const k = cat.get(id);
    if (!byCat.has(k)) byCat.set(k, []);
    byCat.get(k).push(id);
  }
  const groups = [];
  for (;;) {
    const layer = [];
    for (const list of byCat.values()) if (list.length) layer.push(list.shift());
    if (!layer.length) break;
    groups.push(layer);
  }
  return groups;
}

/** 多買一張某類別後增加的分數（行動卡的提示，D-56） */
export function souvenirGain(counts, category) {
  const next = { ...counts, [category]: (counts[category] ?? 0) + 1 };
  return souvenirPoints(next) - souvenirPoints(counts);
}

// ---------- 分數明細 ----------

/**
 * 一組目前的分數（遊戲中）。成就獎賞與捐獻排名在結算時才計入。
 * 明細的歸類（D-96）：職人計入特產、案内人計入全景照、巫女計入神社、邂逅（侍）只含侍、祭り膳計入膳食
 */
export function teamScore(state, team, data) {
  const t = state.teams.get(team);
  const counts = souvenirCounts(t.souvenirs, data.souvenirs);
  const panoBonusKinds = PANO_KINDS.filter((k) => state.panoFirst[k] === team);
  const parts = {
    souvenir: souvenirPoints(counts),
    pano: t.panoPoints,
    panoBonus: panoBonusKinds.length * PANO_BONUS,
    hotspring: t.hotsprings.reduce((a, b) => a + b, 0),
    shrine: t.donated,
    samurai: t.samurai,
    meal: t.meals.length * MEAL_POINTS + (t.festival ? state.settings.festivalScore : 0),
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return { parts, total, panoBonusKinds };
}

// ---------- 結算（第 8.6 節） ----------

/**
 * 成就獎賞卡（各 3 分，平手的組都得分）。至少要有 1 張才頒發，美食專家為至少吃過 1 次
 *   美食專家：膳食卡上的價格合計最多（祭り膳計為設定的價格）
 *   浴場達人：溫泉卡張數最多
 *   親善大使：邂逅卡張數最多
 *   收藏家：特產卡張數最多（含職人）
 */
export function achievements(state) {
  const teams = [...state.teams.values()];
  const measures = {
    gourmet: (t) => (t.meals.length || t.festival ? t.mealSpend : 0),
    bath: (t) => t.hotsprings.length,
    ambassador: (t) => t.encounters.length,
    collector: (t) => t.souvenirs.length,
  };
  const result = {};
  for (const [name, measure] of Object.entries(measures)) {
    const best = Math.max(0, ...teams.map(measure));
    result[name] = best > 0 ? teams.filter((t) => measure(t) === best).map((t) => t.team) : [];
  }
  return result;
}

/**
 * 捐獻排名：只有捐獻 1 枚以上的組參加。依不同的捐獻總額由多到少排名，
 * 第 1 名 10 分、第 2 名 7 分、第 3 名 4 分，其餘 2 分。同額的組同名次，下一個金額取下一個名次
 * 例：A 6、B 6、C 4、D 1、E 0 → A、B 各 10，C 7，D 4，E 0
 */
export function donationRanking(state) {
  const teams = [...state.teams.values()].filter((t) => t.donated > 0);
  const amounts = [...new Set(teams.map((t) => t.donated))].sort((a, b) => b - a);
  const points = {};
  for (const t of state.teams.values()) points[t.team] = 0;
  for (const t of teams) {
    const place = amounts.indexOf(t.donated);
    points[t.team] = place < DONATION_RANK_POINTS.length ? DONATION_RANK_POINTS[place] : DONATION_REST_POINTS;
  }
  return points;
}

/**
 * 結算：分數明細、成就獎賞、捐獻排名、總分、名次。
 * 名次：總分高者勝。同分時，獎賞卡（成就獎賞與全景照獎賞）較多者勝。仍同分時並列
 * early 為提前結束（第 8.6 節第一、五點）：以當下的狀態結算，並列出結束當下的位置
 */
export function settle(state, data, { early = false } = {}) {
  const awards = achievements(state);
  const donation = donationRanking(state);
  const rows = [...state.teams.values()].map((t) => {
    const s = teamScore(state, t.team, data);
    const won = Object.entries(awards).filter(([, list]) => list.includes(t.team)).map(([name]) => name);
    const parts = { ...s.parts, achievements: won.length * ACHIEVEMENT_POINTS, donationRank: donation[t.team] };
    const total = Object.values(parts).reduce((a, b) => a + b, 0);
    return {
      team: t.team,
      parts,
      total,
      awards: won,
      awardCount: won.length + s.panoBonusKinds.length,
      at: t.pos.at,
      souvenirs: t.souvenirs.slice(), // 登記的先後，含職人給的卡（結算的特產區塊，D-201）
      groups: souvenirGroups(t.souvenirs, data.souvenirs),
    };
  });
  rows.sort((a, b) => b.total - a.total || b.awardCount - a.awardCount);
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.rank = prev && prev.total === r.total && prev.awardCount === r.awardCount ? prev.rank : i + 1;
  });
  return { early, awards, donation, rows };
}
