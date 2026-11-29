// 本組的旅程紀錄 tkd.journey.房間碼（規格書第 7.10 節、第 10.6.4 節第四點、D-49）。
// 只有遊戲行為（位置與卡片編號、分數），沒有隱私資料。旅程結束畫面與日語學習的連結使用

import { readJson, writeJson } from '../storage.js';

/** 依目前的狀態寫入本組的旅程。寫入失敗時不影響遊戲 */
export function saveJourney(room, team, game, total) {
  const t = game.teams.get(team);
  if (!t) return;
  const old = readJson('local', `tkd.journey.${room}`, null);
  writeJson('local', `tkd.journey.${room}`, {
    team,
    stops: [...t.stops.keys()],
    souvenirs: t.souvenirs.slice(),
    meals: t.meals.slice(),
    festival: t.festival,
    encounters: t.encounters.slice(),
    total,
    // 房間關閉後 30 天清除，從本機第一次看到「已關閉」起算（D-99）
    closedSeenAt: old && old.closedSeenAt ? old.closedSeenAt : null,
  });
}
