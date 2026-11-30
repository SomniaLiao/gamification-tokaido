// 主控頁：橫幅（規格書第 11.4 節）。
// 預定結束（P-214）、関所（H-401）、這一段全班遇到的概念（H-402、H-403）、尚未對帳（P-707）、這個房間的設定（H-410 至 H-417）。
// 條件的判斷都用 game 模組的結果，這裡只負責畫。文字一律以 textContent 寫入

import { appendBilingual } from '../i18n.js';
import { concepts } from '../game/concepts.js';
import { INN_NAME_IDS } from '../game/rules.js';
import { TEAM_NAME_IDS } from '../play/join.js';
import { resolvePrompt } from '../prompts.js';

const VARIANTS = ['v1', 'v2', 'v4', 'v5'];

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** 橫幅的外框。kind 為 info（藍）或 warn（黃） */
function banner(kind, icon) {
  const box = el('div', kind === 'warn' ? 'banner banner-warn' : 'banner');
  const mark = el('span', 'banner-icon');
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = icon;
  const body = el('div', 'banner-body');
  box.append(mark, body);
  return { box, body };
}

function para(parent, text, vars, className) {
  const p = el('p', className);
  appendBilingual(p, text, 'span', vars);
  parent.append(p);
  return p;
}

/** 以「、」連接的雙語清單 */
function joinList(items) {
  return { zh: items.map((x) => x.zh).join('、'), ja: items.map((x) => x.ja).join('、') };
}

// ---------- 一、預定結束 ----------

/** 距離預定結束還有幾分鐘（無條件進位），不在提醒範圍內時為 null（與計分頁相同，D-52） */
export function plannedLeft(room, settings, now) {
  const end = Date.parse(room?.plannedEnd ?? '');
  if (!Number.isFinite(end)) return null;
  const ms = end - now;
  const remind = (settings.remindMinutes ?? 5) * 60000;
  return ms > 0 && ms <= remind ? Math.ceil(ms / 60000) : null;
}

// ---------- 二、関所 ----------

/**
 * 関所的位置與規則（D-53）：V2 開啟、関所在第 4 段，全部的組抵達第 3 間旅館之後顯示，
 * 直到全部的組都越過関所為止（D-159）
 */
function gateBanner(strings, game) {
  const s = game.settings;
  if (!s.v2 || !String(s.gateAfter).startsWith('4-')) return null;
  const teams = [...game.teams.values()];
  if (!teams.length || !teams.every((t) => t.history.some((h) => h.at === 'INN-3'))) return null;
  const gateSeq = game.route.places.get(s.gateAfter)?.seq;
  // 越過関所：位置在関所之後（停在関所的組還沒越過）
  const passed = (t) => t.pos.at !== 'GATE' && (game.route.places.get(t.pos.at)?.seq ?? 0) > gateSeq;
  if (teams.every(passed)) return null;
  const { box, body } = banner('info', 'i');
  para(body, strings['H-401'], { gateAfter: s.gateAfter, gateFee: s.gateFee });
  return box;
}

// ---------- 三、這一段全班遇到的概念 ----------

/**
 * 設定不是「關」，且有組在旅館等待其他組時（D-48）：列出那一段全班觸發的概念與次數（含未提示）。
 * 有組在不同旅館等待時，以最前面的旅館（編號最大的）為準（D-159）
 */
function conceptBanner(strings, game, conceptData) {
  if (game.settings.concepts === 'off') return null;
  const teams = [...game.teams.values()];
  let seg = 0;
  for (let n = 4; n >= 1 && !seg; n -= 1) {
    const here = teams.filter((t) => t.pos.at === `INN-${n}`);
    if (here.length && here.length < teams.length) seg = n;
  }
  if (!seg) return null;
  const counts = new Map();
  for (const ev of concepts(game).events) {
    if (ev.seg !== seg) continue;
    for (const k of ev.concepts) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  if (!counts.size) return null;
  const names = new Map((conceptData ?? []).map((c) => [c.id, c.name]));
  const { box, body } = banner('info', '💡');
  para(body, strings['H-402'], { n: seg }, 'banner-title');
  const list = el('ul', 'banner-concepts');
  for (const [k, n] of [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const li = el('li');
    const name = el('span', 'tl');
    appendBilingual(name, names.get(k) ?? { zh: k, ja: k });
    const times = el('span', 'tl banner-times');
    appendBilingual(times, strings['H-403'], 'span', { n });
    li.append(name, times);
    list.append(li);
  }
  body.append(list);
  return box;
}

// ---------- 四、尚未對帳 ----------

/** 有組在江戶按了對帳完成，其他組尚未完成時（D-63） */
function reconcileBanner(strings, game) {
  const teams = [...game.teams.values()];
  const done = teams.filter((t) => t.reconciled);
  if (!done.length || done.length === teams.length) return null;
  const rest = teams.filter((t) => !t.reconciled).map((t) => strings[TEAM_NAME_IDS[t.team]]);
  const { box, body } = banner('warn', '!');
  para(body, strings['P-707'], { text: joinList(rest) });
  return box;
}

// ---------- 五、這個房間的設定 ----------

/**
 * 開啟的變體與數值、問句的則數（D-04、D-76）。
 * 遊戲中的問句由 room.prompts 計算。準備中的房間使用伺服器的 room.promptCounts（D-160），沒有時不列這一行
 */
export function settingsBanner(strings, { settings, room, variantNames, promptDefaults }) {
  const { box, body } = banner('info', 'i');
  box.classList.add('banner-settings');
  para(body, strings['H-410'], null, 'banner-title');
  const list = el('ul', 'banner-lines');
  const line = (id, vars) => {
    const li = el('li');
    appendBilingual(li, strings[id], 'span', vars);
    list.append(li);
  };
  line('H-411', { coins: settings.coins });
  const on = VARIANTS.filter((v) => settings[v]).map((v) => variantNames.get(v)).filter(Boolean);
  if (on.length) line('H-412', { text: joinList(on) });
  else line('H-413');
  if (settings.v2) line('H-414', { gateAfter: settings.gateAfter, gateFee: settings.gateFee });
  if (settings.v4) line('H-415', { festivalInn: strings[INN_NAME_IDS[settings.festivalInn]] ?? settings.festivalInn, festivalPrice: settings.festivalPrice, festivalScore: settings.festivalScore });
  if (settings.v5) line('H-416', { countdown: settings.countdown });
  const counts = promptCounts(room, promptDefaults);
  if (counts) line('H-417', counts);
  body.append(list);
  return box;
}

/** 問句中自訂與網站預設的則數（不顯示的不算） */
function promptCounts(room, defaults) {
  if (room.promptCounts) return { custom: room.promptCounts.custom, default: room.promptCounts.default };
  if (room.status === 'ready' || !defaults) return null;
  let custom = 0;
  let def = 0;
  for (const d of defaults) {
    const r = resolvePrompt(d.id, room.prompts ?? {}, defaults);
    if (!r) continue;
    if (r.source === 'custom') custom += 1;
    else def += 1;
  }
  return { custom, default: def };
}

/**
 * 遊戲中的橫幅。firstMoveDone：已有第一筆移動（之後不顯示房間設定，D-154）
 * 由上往下依優先序排列（D-162）：連線異常、預定結束、尚未對帳、関所、概念、房間設定。
 * 前三則影響現在要做的事，関所影響下一次移動，概念可以等到全部到齊再討論。超過上限時由 main.js 從最後一則拿掉
 */
export function bannersView(strings, { game, room, now, conceptData, variantNames, promptDefaults, firstMoveDone, offline }) {
  const list = [];
  // 連線異常：離線模式中（第 11.7 節）。標題「離線模式」在取代路線的表格上方，這裡只放說明（H-701）
  if (offline) {
    const { box, body } = banner('warn', '!');
    para(body, strings['H-701']);
    list.push(box);
  }
  const left = plannedLeft(room, game.settings, now);
  if (left !== null) {
    const { box, body } = banner('warn', '!');
    para(body, strings['P-214'], { minutes: left });
    list.push(box);
  }
  const rec = reconcileBanner(strings, game);
  if (rec) list.push(rec);
  const gate = gateBanner(strings, game);
  if (gate) list.push(gate);
  const concept = conceptBanner(strings, game, conceptData);
  if (concept) list.push(concept);
  if (!firstMoveDone) list.push(settingsBanner(strings, { settings: game.settings, room, variantNames, promptDefaults }));
  return list;
}

/** 變體的名稱：說明頁第 4 章的小標題（G4-10 至 G4-40） */
export function variantNamesFrom(guide) {
  const names = new Map();
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      if (o.type === 'subheading' && o.variant) names.set(o.variant, o.text);
      Object.values(o).forEach(walk);
    }
  };
  walk(guide);
  return names;
}

