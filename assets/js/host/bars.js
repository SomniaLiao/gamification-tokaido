// 主控頁：各組欄位（規格書第 11.3 節第二點）。
// 依總分排列的長條、錢幣、✎ 登記中、⚑ 需要協助、最後更新、記錄員失聯。
// 分數與需要協助由 game 模組計算，這裡只負責畫。文字一律以 textContent 寫入

import { appendBilingual, attributeText } from '../i18n.js';
import { teamScore } from '../game/score.js';
import { teamLabel } from '../play/join.js';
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
 * 各組欄位。
 * game：buildState 的結果，data：{ souvenirs, meals }
 * snap：快照（records、room.started、room.settings）
 * live：{ editing: { 組: true }, idle: { 組: 秒數或 null } }（版本相同的回應也會更新）
 * now：以伺服器時間換算的現在時刻（毫秒）
 */
export function barsView(strings, { game, data, snap, live, now }) {
  const settings = game.settings;
  const rows = [...game.teams.values()].map((t, index) => ({ t, index, total: teamScore(game, t.team, data).total }));
  // 依總分排列，同分時依出發順序
  rows.sort((a, b) => b.total - a.total || a.index - b.index);
  const max = Math.max(1, ...rows.map((r) => r.total));
  // 房間還沒開始時 started 為空值，這時不顯示最後更新（D-155）
  const started = Date.parse(snap.room.started ?? '');
  // 只有輪到的組超過門檻時改為深緋色：等待中的組沒有新紀錄是正常的（D-156）
  const turn = turnOf(game);

  const list = el('ul', 'bars');
  for (const { t, total } of rows) {
    const li = el('li', 'bar-row');
    li.dataset.team = t.team;

    const name = teamLabel(strings, t.team, 'bar-name team-label');
    const track = el('span', 'bar-track');
    track.setAttribute('aria-hidden', 'true');
    const fill = el('span', 'bar-fill');
    fill.dataset.team = t.team;
    // 長條的長度以 CSS 的 scaleX 表示，不寫行內樣式（CSP 與規格書第 12.1 節第二點）：
    // 以 0 至 20 的級距對應 CSS 類別，每級 5%
    fill.dataset.w = String(Math.round((total / max) * 20));
    track.append(fill);
    const score = el('span', 'bar-score');
    score.textContent = String(total);

    const meta = el('span', 'bar-meta');
    // 錢幣：畫面上為「🪙 3」，報讀軟體讀 H-314。0 枚時深緋色（D-62、D-100）
    const coins = el('span', t.coins === 0 ? 'coins-zero' : 'coins');
    coins.textContent = `🪙 ${t.coins}`;
    coins.setAttribute('aria-label', attributeText(strings['H-314'], { n: t.coins }));
    meta.append(coins);
    if (live.editing?.[t.team]) meta.append(tag(strings, 'H-310', 'flag-editing'));
    if (needsHelp(game, t)) meta.append(tag(strings, 'H-311', 'flag-help'));

    // 最後更新：從該組最後一筆紀錄起算，還沒有紀錄時從遊戲的開始時間起算（D-150、D-155）
    const last = lastRecordTime(snap.records ?? [], t.team) ?? (Number.isFinite(started) ? started : null);
    if (last !== null) {
      const seconds = Math.max(0, Math.floor((now - last) / 1000));
      const late = t.team === turn && seconds >= (settings.bannerMinutes ?? 2) * 60;
      // 60 秒以內顯示秒數（H-312），超過時顯示分鐘數（H-315，無條件捨去）
      const text = seconds <= 60
        ? tag(strings, 'H-312', late ? 'is-late' : '', { seconds })
        : tag(strings, 'H-315', late ? 'is-late' : '', { minutes: Math.floor(seconds / 60) });
      meta.append(text);
    }
    // 記錄員失聯：閒置秒數超過接手門檻，或目前沒有記錄員（第 10.5 節）
    const idle = Object.hasOwn(live.idle ?? {}, t.team) ? live.idle[t.team] : null;
    if (idle === null || idle > (settings.takeoverSeconds ?? 60)) meta.append(tag(strings, 'H-313', 'flag-lost'));

    li.append(name, track, score, meta);
    list.append(li);
  }
  return list;
}
