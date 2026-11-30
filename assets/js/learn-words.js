// 日語學習的「這一局遇到的詞」（規格書第 4.2.2 節第四點、第 10.10 節、D-86）。
// 說明頁的 hl 解析與計分頁的旅程結束畫面共用同一份對照，兩邊不會不一致

// 落腳地的種類 → 詞彙（words 的 A 類與 D 類）
export const LOC_WORDS = Object.freeze({
  village: 'W-A01', hotspring: 'W-A03', shrine: 'W-A04', encounter: 'W-A05',
  inn: 'W-A06', farm: 'W-A07', rice: 'W-D01', mountain: 'W-D02', sea: 'W-D03',
});
// 邂逅的人物 → 詞彙（F 類）
export const ENC_WORDS = Object.freeze({ shokunin: 'W-F01', annaibito: 'W-F02', samurai: 'W-F03', kuge: 'W-F04', miko: 'W-F05' });

// hl 參數最多 60 個（說明頁也只讀前 60 個）
const HL_MAX = 60;

/**
 * 旅程（tkd.journey 的內容）→ hl 參數與詞彙的編號。
 * 順序：停過的落腳地種類（依路線順序，不重複）、特產卡、膳食、邂逅。
 * 編號格式不符的略過（本機的資料也可能被改過）。route 為 game/route.js 的 makeRoute 結果
 */
export function journeyWords(journey, route) {
  const tokens = [];
  const ids = [];
  const add = (token, id) => {
    if (ids.includes(id) || tokens.length >= HL_MAX) return;
    tokens.push(token);
    ids.push(id);
  };
  const stops = (Array.isArray(journey.stops) ? journey.stops : [])
    .map((at) => route.places.get(at))
    .filter(Boolean)
    .sort((a, b) => a.seq - b.seq);
  for (const p of stops) if (Object.hasOwn(LOC_WORDS, p.kind)) add(`loc:${p.kind}`, LOC_WORDS[p.kind]);
  for (const id of Array.isArray(journey.souvenirs) ? journey.souvenirs : []) if (/^V\d{2}$/.test(id)) add(`souvenir:${id}`, `W-${id}`);
  for (const id of Array.isArray(journey.meals) ? journey.meals : []) if (/^M\d{2}$/.test(id)) add(`meal:${id}`, `W-${id}`);
  for (const enc of Array.isArray(journey.encounters) ? journey.encounters : []) if (Object.hasOwn(ENC_WORDS, enc)) add(`enc:${enc}`, ENC_WORDS[enc]);
  return { hl: tokens.join(','), ids };
}
