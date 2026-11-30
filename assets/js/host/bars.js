// 主控頁：各組欄位（規格書第 11.3 節第二點）。
// 依總分排列的長條、錢幣、✎ 登記中、⚑ 需要協助、最後更新、記錄員失聯。
// 畫面高度不足時，路線上方另有只列出有狀況的組的彙整列（D-157）。
// 分數與需要協助由 game 模組計算，這裡只負責畫。文字一律以 textContent 寫入

import { appendBilingual, attributeText } from '../i18n.js';
import { teamScore } from '../game/score.js';
import { TEAM_NAME_IDS, teamLabel, teamSeal } from '../play/join.js';
import { turnOf } from './board.js';

// 同一段中修改、補登、修正位置、錢幣調整達到這個筆數時顯示需要協助（第 8.8 節第七點、D-62）
const HELP_CORRECTIONS = 3;

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** 一行的小標示（雙語排成一行） */
function tag(strings, id, className, vars) {
  const span = el('span', className ? `tl ${className}` : 'tl');
  appendBilingual(span, strings[id], 'span', vars);
  return span;
}

/** 該組最後一筆紀錄的伺服器時間（毫秒）。沒有紀錄時為 null */
function lastRecordTime(records, team) {
  let last = null;
  for (const r of records) {
    if (r.team !== team) continue;
    const t = Date.parse(r.time ?? '');
    if (Number.isFinite(t) && (last === null || t > last)) last = t;
  }
  return last;
}

/** 這一組是否需要協助：作廢修正位置時原位置被占用，或目前這一段的修正達到 3 筆（第 8.8 節） */
function needsHelp(game, t) {
  if (t.help) return true;
  const seg = game.route.places.get(t.pos.at)?.seg ?? 0;
  return (t.corrections.get(seg) ?? 0) >= HELP_CORRECTIONS;
}

/**
 * 各組的狀態：各組欄位與上方的彙整列共用同一份結果，兩處一定一致。
 * game：buildState 的結果。snap：快照（records、room.started）。
 * live：{ editing: { 組: true }, idle: { 組: 秒數或 null } }（版本相同的回應也會更新）。
 * now：以伺服器時間換算的現在時刻（毫秒）。
 * offline：離線模式中（第 11.7 節）。收不到新的資料，最後更新（H-312、H-315）隱藏，不判斷登記中與記錄員失聯（D-165）。
 * 回傳 Map：組 → { editing, help, lost, last: { seconds, late } 或 null }
 */
function teamStatuses(game, { snap, live, now, offline = false }) {
  const settings = game.settings;
  // 房間還沒開始時 started 為空值，這時不顯示最後更新（D-155）
  const started = Date.parse(snap.room.started ?? '');
  // 只有輪到的組超過門檻時改為深緋色：等待中的組沒有新紀錄是正常的（D-156）
  const turn = turnOf(game);
  const result = new Map();
  for (const t of game.teams.values()) {
    // 最後更新：從該組最後一筆紀錄起算，還沒有紀錄時從遊戲的開始時間起算（D-150、D-155）
    const lastTime = lastRecordTime(snap.records ?? [], t.team) ?? (Number.isFinite(started) ? started : null);
    let last = null;
    // 離線時隱藏最後更新：收不到紀錄，秒數只會一直增加，沒有意義（D-165）
    if (lastTime !== null && !offline) {
      const seconds = Math.max(0, Math.floor((now - lastTime) / 1000));
      last = { seconds, late: t.team === turn && seconds >= (settings.bannerMinutes ?? 2) * 60 };
    }
    // 記錄員失聯：閒置秒數超過接手門檻，或目前沒有記錄員（第 10.5 節）
    const idle = Object.hasOwn(live.idle ?? {}, t.team) ? live.idle[t.team] : null;
    result.set(t.team, {
      editing: !offline && Boolean(live.editing?.[t.team]),
      help: needsHelp(game, t),
      lost: !offline && (idle === null || idle > (settings.takeoverSeconds ?? 60)),
      last,
    });
  }
  return result;
}

/** 最後更新的文字：60 秒以內顯示秒數（H-312），超過時顯示分鐘數（H-315，無條件捨去） */
function lastTag(strings, last) {
  const cls = last.late ? 'is-late' : '';
  return last.seconds <= 60
    ? tag(strings, 'H-312', cls, { seconds: last.seconds })
    : tag(strings, 'H-315', cls, { minutes: Math.floor(last.seconds / 60) });
}

/**
 * 各組欄位。
 * data：{ souvenirs, meals }，其餘參數見 teamStatuses
 */
export function barsView(strings, { game, data, snap, live, now, offline, lastScorer = null }) {
  const statuses = teamStatuses(game, { snap, live, now, offline });
  const rows = [...game.teams.values()].map((t, index) => ({ t, index, total: teamScore(game, t.team, data).total }));
  // 依總分排列，同分時依出發順序
  rows.sort((a, b) => b.total - a.total || a.index - b.index);
  const max = Math.max(1, ...rows.map((r) => r.total));

  const list = el('ul', 'bars');
  for (const { t, total } of rows) {
    const st = statuses.get(t.team);
    const li = el('li', 'bar-row');
    li.dataset.team = t.team;

    const name = teamLabel(strings, t.team, 'bar-name team-label');
    const track = el('span', 'bar-track');
    track.setAttribute('aria-hidden', 'true');
    const fill = el('span', 'bar-fill');
    fill.dataset.team = t.team;
    // 長條的長度：以 0 至 20 的級距寫在 data-w，由 CSS 對應寬度（每級 5%）。
    // 不寫行內樣式（CSP 與規格書第 12.1 節第二點）
    fill.dataset.w = String(Math.round((total / max) * 20));
    track.append(fill);
    // 最後得分的組：分數以朱色顯示，保持到下一組得分（D-174）
    const score = el('span', t.team === lastScorer ? 'bar-score is-last-scorer' : 'bar-score');
    score.textContent = String(total);

    const meta = el('span', 'bar-meta');
    // 錢幣：畫面上為「🪙 3」，報讀軟體讀 H-314。0 枚時深緋色（D-62、D-100）
    const coins = el('span', t.coins === 0 ? 'coins-zero' : 'coins');
    coins.textContent = `🪙 ${t.coins}`;
    coins.setAttribute('aria-label', attributeText(strings['H-314'], { n: t.coins }));
    meta.append(coins);
    if (st.editing) meta.append(tag(strings, 'H-310', 'flag-editing'));
    if (st.help) meta.append(tag(strings, 'H-311', 'flag-help'));
    if (st.last) meta.append(lastTag(strings, st.last));
    if (st.lost) meta.append(tag(strings, 'H-313', 'flag-lost'));

    li.append(name, track, score, meta);
    list.append(li);
  }
  return list;
}

/**
 * 畫面高度不足時（110%、130%）路線上方的彙整列（D-157）：
 * 只列出有狀況的組（需要協助、記錄員失聯、最後更新變成深緋色），各組欄位捲動到畫面外也看得到。
 * 是否顯示由 CSS 依畫面高度決定。沒有狀況時回傳 null。離線模式中不顯示（D-165）
 */
export function alertsView(strings, { game, snap, live, now, offline }) {
  if (offline) return null;
  const statuses = teamStatuses(game, { snap, live, now });
  const box = el('div', 'host-alerts');
  for (const team of game.order) {
    const st = statuses.get(team);
    if (!st || !(st.help || st.lost || st.last?.late)) continue;
    const item = el('span', 'host-alert');
    // 圓章對報讀軟體隱藏，另外放組名（畫面上不顯示）
    const name = el('span', 'visually-hidden');
    appendBilingual(name, strings[TEAM_NAME_IDS[team]]);
    item.append(teamSeal(team), name);
    if (st.help) item.append(tag(strings, 'H-311', 'flag-help'));
    if (st.last?.late) item.append(lastTag(strings, st.last));
    if (st.lost) item.append(tag(strings, 'H-313', 'flag-lost'));
    box.append(item);
  }
  return box.childElementCount ? box : null;
}
