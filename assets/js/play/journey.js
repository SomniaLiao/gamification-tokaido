// 本組的旅程紀錄 tkd.journey.房間碼（規格書第 7.10 節、第 10.6.4 節第四點、D-49）。
// 只有遊戲行為（位置與卡片編號、分數），沒有隱私資料。旅程結束畫面與日語學習的連結使用

import { keysWithPrefix, readJson, remove, writeJson } from '../storage.js';

// 房間關閉後保留的天數（第 7.10 節第二點、D-99）
const KEEP_MS = 30 * 24 * 3600000;

function journeyOf(team, game, total) {
  const t = game.teams.get(team);
  if (!t) return null;
  return {
    team,
    stops: [...t.stops.keys()],
    souvenirs: t.souvenirs.slice(),
    meals: t.meals.slice(),
    festival: t.festival,
    encounters: t.encounters.slice(),
    total,
  };
}

/** 依目前的狀態寫入本組的旅程。寫入失敗時不影響遊戲 */
export function saveJourney(room, team, game, total) {
  const j = journeyOf(team, game, total);
  if (!j) return;
  const old = readJson('local', `tkd.journey.${room}`, null);
  // 房間關閉後 30 天清除，從本機第一次看到「已關閉」起算（D-99）
  writeJson('local', `tkd.journey.${room}`, { ...j, closedSeenAt: old && old.closedSeenAt ? old.closedSeenAt : null });
}

/** 讀取本組的旅程。沒有、格式不符或不是這一組的時回傳 null */
export function loadJourney(room, team) {
  const j = readJson('local', `tkd.journey.${room}`, null);
  return j && typeof j === 'object' && j.team === team && Number.isFinite(j.total) ? j : null;
}

/**
 * 看到房間已關閉：記下第一次看到的時刻（D-99、D-192）。
 * 本機沒有旅程時（例如同行者），以快照算出的旅程補存一份，之後也照 30 天清除
 */
export function markClosedSeen(room, team, game, total) {
  const old = loadJourney(room, team);
  // 記錄員在遊戲中存的 total 是遊戲中的分數，關閉後換成結算的合計（total 由呼叫端以結算算出）
  if (old && old.closedSeenAt && old.total === total) return old;
  const base = old ?? journeyOf(team, game, total);
  if (!base) return null;
  const j = { ...base, total: Number.isFinite(total) ? total : base.total, closedSeenAt: old?.closedSeenAt ?? Date.now() };
  writeJson('local', `tkd.journey.${room}`, j);
  return j;
}

/**
 * 開啟計分頁時清除房間關閉超過 30 天的旅程與寫入佇列（第 7.10 節第二點、D-192）。
 * 還沒看到關閉的不清除
 */
export function cleanupJourneys(now = Date.now()) {
  for (const key of keysWithPrefix('local', 'tkd.journey.')) {
    const j = readJson('local', key, null);
    const seen = j && Number(j.closedSeenAt);
    if (seen && now - seen > KEEP_MS) {
      const room = key.slice('tkd.journey.'.length);
      remove('local', key);
      remove('local', `tkd.queue.${room}`);
    }
  }
}
