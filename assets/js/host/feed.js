// 主控頁：即時動態（規格書第 11.3 節第三點、D-149）。
// 最新在上，最多 30 行。一筆紀錄寫一行，寫做了什麼（H-322 至 H-334），沒有動作的移動寫抵達（H-321）。
// 例外：第一個集滿全景照（H-333）另起一行。付通行費（H-331）也另起一行，否則概念提示關閉時看不到付了通行費。
// 有得分時行尾加 P-308。修改、補登、修正位置、錢幣調整、對帳完成以小字顯示（H-340 至 H-344）。
// 設定不是「關」時，觸發概念的那一行後面加上概念名稱（H-345）。文字一律以 textContent 寫入

import { appendBilingual, fillText } from '../i18n.js';
import { buildState } from '../game/state.js';
import { teamScore } from '../game/score.js';
import { concepts } from '../game/concepts.js';
import { INN_NAME_IDS } from '../game/rules.js';
import { TEAM_NAME_IDS } from '../play/join.js';

const MAX_LINES = 30;
const ENC_IDS = { shokunin: 'UI-90', annaibito: 'UI-91', samurai: 'UI-92', kuge: 'UI-93', miko: 'UI-94' };
const SMALL_IDS = { edit: 'H-340', supplement: 'H-341', reposition: 'H-342', adjust: 'H-343', reconcile: 'H-344' };

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** 位置的名稱：旅館用旅館名稱，其他用落腳地圖鑑的種類名稱 */
function placeName(strings, data, game, at) {
  if (INN_NAME_IDS[at]) return strings[INN_NAME_IDS[at]];
  const place = game.route.places.get(at);
  const block = data.locations.find((b) => b.kind === (place ? place.kind : at.toLowerCase()));
  return block ? block.title : { zh: at, ja: at };
}

/** 一筆登記（move）的主要文字：{ id, vars } */
function moveText(strings, data, game, rec) {
  const team = strings[TEAM_NAME_IDS[rec.team]];
  const act = rec.body?.act ?? null;
  const place = game.route.places.get(rec.at);
  const kind = rec.at === 'GATE' ? 'gate' : place ? place.kind : null;
  const titles = new Map(data.locations.map((b) => [b.kind, b.title]));
  const arrive = { id: 'H-321', vars: { team, place: placeName(strings, data, game, rec.at) } };
  if (kind === 'gate') return { id: 'H-332', vars: { team } };
  if (!act) return arrive;
  switch (kind) {
    case 'village':
      return act.buy?.length ? { id: 'H-322', vars: { team, n: act.buy.length } } : arrive;
    case 'farm':
      return { id: 'H-323', vars: { team, n: 3 } };
    case 'rice':
    case 'mountain':
    case 'sea':
      return { id: 'H-324', vars: { team, name: titles.get(kind) } };
    case 'hotspring':
      return act.value ? { id: 'H-325', vars: { team } } : { id: 'H-334', vars: { team } };
    case 'shrine':
      return act.donate ? { id: 'H-326', vars: { team, n: act.donate } } : arrive;
    case 'encounter':
      return act.enc ? { id: 'H-327', vars: { team, name: strings[ENC_IDS[act.enc]] } } : { id: 'H-334', vars: { team } };
    case 'inn': {
      if (act.meal === 'skip') return { id: 'H-329', vars: { team } };
      if (act.meal === 'festival') return { id: 'H-330', vars: { team } };
      const meal = data.meals.cards.find((m) => m.id === act.meal);
      return meal ? { id: 'H-328', vars: { team, name: { zh: meal.zh, ja: meal.ja } } } : arrive;
    }
    default:
      return arrive;
  }
}

/**
 * 每一筆紀錄之後該組的總分：只計算要顯示的紀錄（最新 30 行以內），每筆以之前的紀錄重建一次。
 * 紀錄最多約一百多筆，重建很快。只在快照內容改變時執行
 */
function scoreGain(snap, data, rec) {
  const before = snap.records.filter((r) => r.seq < rec.seq);
  const after = snap.records.filter((r) => r.seq <= rec.seq);
  const total = (records) => teamScore(buildState({ room: snap.room, teams: snap.teams, records }, data), rec.team, data).total;
  return total(after) - total(before);
}

/**
 * 一行：文字（雙語），可加行尾的得分與概念名稱。
 * key：這一行的識別（紀錄編號加上行的種類）。重畫後以它找回老師正在看的那一行（D-168）
 */
function line(strings, text, { small = false, gain = 0, concept = null, key = '' } = {}) {
  const li = el('li', small ? 'feed-small' : '');
  li.dataset.key = key;
  const main = el('span', 'feed-text');
  appendBilingual(main, text);
  li.append(main);
  if (gain > 0) {
    const g = el('span', 'feed-gain tl');
    appendBilingual(g, strings['P-308'], 'span', { n: gain });
    li.append(g);
  }
  if (concept) {
    const c = el('span', 'feed-concept tl');
    appendBilingual(c, strings['H-345'], 'span', { name: concept });
    li.append(c);
  }
  return li;
}

/**
 * 即時動態。game：buildState 的結果，data：{ meals, locations, concepts（concepts.json 的清單） }
 */
export function feedView(strings, { game, data, snap }) {
  const records = [...(snap.records ?? [])].filter((r) => !r.void).sort((a, b) => b.seq - a.seq);
  // 概念：設定為「關」時 concepts() 回傳空的結果。登記的版本以 rootId 對到原本的登記
  const effectRoot = new Map(game.effects.map((e) => [e.id, e.rootId]));
  const conceptOf = new Map();
  for (const ev of concepts(game).events) {
    const k = ev.live ?? ev.concepts[0];
    conceptOf.set(effectRoot.get(ev.id) ?? ev.id, k);
  }
  const conceptName = new Map((data.concepts ?? []).map((c) => [c.id, c.name]));
  const firstPano = new Map(game.effects.filter((e) => e.pano?.first).map((e) => [e.rootId, e.pano.kind ?? null]));
  const titles = new Map(data.locations.map((b) => [b.kind, b.title]));

  const list = el('ul', 'feed');
  for (const rec of records) {
    if (list.childElementCount >= MAX_LINES) break;
    const teamName = strings[TEAM_NAME_IDS[rec.team]];
    if (!teamName) continue;
    if (SMALL_IDS[rec.kind]) {
      // 小字：組名加上修正的種類（H-340 至 H-344）
      const vars = rec.kind === 'supplement' ? { n: 1 }
        : rec.kind === 'adjust' ? { delta: rec.body?.delta > 0 ? `+${rec.body.delta}` : String(rec.body?.delta ?? '') } : {};
      const text = fillText(strings[SMALL_IDS[rec.kind]], vars);
      list.append(line(strings, { zh: `${teamName.zh} ${text.zh}`, ja: `${teamName.ja} ${text.ja}` }, { small: true, key: rec.id }));
      continue;
    }
    if (rec.kind !== 'move') continue;
    // 新的在上：同一筆紀錄的附加行先放（畫面上在主要的那一行之上）
    const kind = firstPano.get(rec.id);
    if (kind !== undefined) {
      const panoKind = kind ?? rec.body?.act?.pano ?? game.route.places.get(rec.at)?.kind;
      list.append(line(strings, fillText(strings['H-333'], { team: teamName, name: titles.get(panoKind) ?? { zh: '', ja: '' } }), { key: `${rec.id}:pano` }));
    }
    const main = moveText(strings, data, game, rec);
    const k = conceptOf.get(rec.id);
    list.append(line(strings, fillText(strings[main.id], main.vars), {
      gain: scoreGain(snap, data, rec),
      concept: k ? conceptName.get(k) : null,
      key: rec.id,
    }));
    if (rec.body?.gate === 'pay' && rec.at !== 'GATE') list.append(line(strings, fillText(strings['H-331'], { team: teamName }), { key: `${rec.id}:gate` }));
  }
  // 附加行可能讓總數超過 30 行，多的刪掉
  while (list.childElementCount > MAX_LINES) list.lastElementChild.remove();
  return list;
}
