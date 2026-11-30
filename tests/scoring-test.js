// 計分測試頁 tests/scoring.html 的測試執行（規格書第 13.2 節）。
// 讀取 tests/fixtures/ 的案例，以 assets/js/game/ 計算，與手算的正確答案逐項比對。
// 核心的 runFixture 不碰畫面，開發時也在 Node 中執行同一份邏輯

import * as route from '../assets/js/game/route.js';
import * as stateMod from '../assets/js/game/state.js';
import * as cond from '../assets/js/game/conditions.js';
import * as score from '../assets/js/game/score.js';
import * as conceptMod from '../assets/js/game/concepts.js';
import { resolvePrompt, innPrompt, reflectPrompts } from '../assets/js/prompts.js';
import { DEFAULT_SETTINGS } from '../assets/js/game/rules.js';

// ---------- 由案例建立快照 ----------

/**
 * 案例的紀錄只寫 team、kind、at、body（與 id、target、void）。
 * 序號依紀錄在案例中的順序，從 1 起。voids 列出要作廢的紀錄編號（同一組紀錄可用於作廢前後的比較）
 */
function snapOf(input) {
  const order = input.order ?? ['ki', 'mizu', 'hai'];
  const voids = new Set(input.voids ?? []);
  const records = (input.records ?? []).map((r, i) => ({
    seq: i + 1,
    id: r.id ?? `r${String(i + 1).padStart(3, '0')}`,
    team: r.team,
    kind: r.kind ?? 'move',
    target: r.target ?? null,
    at: r.at,
    body: r.body ?? {},
    void: Boolean(r.void) || voids.has(r.id ?? `r${String(i + 1).padStart(3, '0')}`),
  }));
  return {
    room: { settings: { ...DEFAULT_SETTINGS, ...(input.settings ?? {}) }, order },
    teams: order.map((team, i) => ({ team, joined: i + 1 })),
    records,
  };
}

function stateOf(input, data) {
  const snap = snapOf(input);
  return { snap, state: stateMod.buildState(snap, data) };
}

function pick(obj, fields) {
  if (!fields) return obj;
  const out = {};
  for (const f of fields) out[f] = obj[f];
  return out;
}

// ---------- 輸出的格式 ----------

/** 可以移動的位置寫成短字串：可以點為「1-05:branch」「4-07 $1」，不能點為「×1-02 occupied」 */
function formatTargets(items) {
  return items.map((x) => {
    if (!x.ok) return `×${x.at} ${x.reason}`;
    let s = x.at;
    if (x.slot === 'branch') s += ':branch';
    if (x.toll) s += ` $${x.toll}`;
    return s;
  });
}

// ---------- 每一種檢查 ----------
// input 為案例中的資料，data 為 content/ 的 route.json 等

const CALLS = {
  /** 輪到誰（第 8.2 節） */
  turn(input, data) {
    const r = route.makeRoute(data.route, input.settings ?? {});
    return route.whoseTurn(r, input.board);
  },
  /** 由遠到近的順序 */
  behind(input, data) {
    const r = route.makeRoute(data.route, input.settings ?? {});
    return route.behindOrder(r, input.board);
  },
  /** 可以移動的位置（第 8.3 節） */
  targets(input, data) {
    const r = route.makeRoute(data.route, input.settings ?? {});
    const settings = input.settings ?? {};
    return formatTargets(route.listTargets(r, input.board, input.team, {
      joined: input.joined ?? input.board.length,
      coins: input.coins ?? 0,
      gateFee: settings.gateFee ?? 1,
      expired: Boolean(input.expired),
    }));
  },
  // ---------- 由紀錄重建的狀態（第 2 段） ----------
  /** 一組的摘要：位置、錢幣、卡片等，fields 指定要比對的欄位 */
  team(input, data) {
    const { state } = stateOf(input, data);
    return pick(stateMod.summarize(state, input.team), input.fields);
  },
  /** 全場的狀態：牌疊、全景照獎賞、祭り膳、旅館的膳食數 */
  global(input, data) {
    const { state } = stateOf(input, data);
    const all = {
      decks: { ...state.decks },
      panoFirst: { ...state.panoFirst },
      festival: { first: state.festival.first, taken: state.festival.taken, declined: state.festival.declined },
      innMeals: Object.fromEntries(state.innMeals),
      sold: state.souvenirSold.size,
    };
    return pick(all, input.fields);
  },
  /** 由紀錄重建後，這一組可以點選的位置（含進入條件） */
  moves(input, data) {
    const { state } = stateOf(input, data);
    return formatTargets(cond.targetsFor(state, input.team, { expired: Boolean(input.expired), offline: Boolean(input.offline) }));
  },
  deck(input, data) {
    const { state } = stateOf(input, data);
    return { left: stateMod.deckLeft(state, input.kind), exhausted: cond.deckExhausted(state, input.kind) };
  },
  village(input, data) {
    const { state } = stateOf(input, data);
    const v = cond.villageChoices(state, input.team, input.at, data.souvenirs);
    return pick({ cards: v.cards.length, maxBuy: v.maxBuy, budget: v.budget, left: v.left }, input.fields);
  },
  shrine(input, data) {
    const { state } = stateOf(input, data);
    return cond.shrineMax(state, input.team, input.at);
  },
  encounter(input, data) {
    const { state } = stateOf(input, data);
    return cond.encounterChoices(state, input.team);
  },
  /** 膳食：還能選的份數、最後一份、可以選的膳食、不能選的原因、祭り膳 */
  meal(input, data) {
    const { state } = stateOf(input, data);
    const m = cond.mealChoices(state, input.team, input.inn, data.meals);
    const out = { remaining: m.remaining, last: m.last, done: m.done, festival: m.festival, ok: m.options.filter((o) => o.ok).map((o) => o.id) };
    if (input.reasonOf) out.reason = m.options.find((o) => o.id === input.reasonOf).reason;
    return pick(out, input.fields);
  },
  edit(input, data) {
    const { snap, state } = stateOf(input, data);
    return cond.editInfo(state, snap.records, input.team);
  },
  supplement(input, data) {
    const { state } = stateOf(input, data);
    return cond.supplementPlaces(state, input.team);
  },
  stopFull(input, data) {
    const { state } = stateOf(input, data);
    return cond.stopFull(state, input.team, input.at);
  },
  adjust(input, data) {
    const { state } = stateOf(input, data);
    return cond.adjustCheck(state, input.team, input.inn, input.delta);
  },
  reposition(input, data) {
    const { state } = stateOf(input, data);
    return cond.repositionCheck(state, input.team, input.to);
  },

  // ---------- 計分與結算（第 3 段） ----------
  /** 特產的分數：input.counts 為各類別的張數 */
  souvenirPoints(input) {
    return score.souvenirPoints(input.counts);
  },
  /** 多買一張某類別後增加的分數（D-56） */
  souvenirGain(input) {
    return score.souvenirGain(input.counts, input.category);
  },
  /** 建議的特產分組 */
  groups(input, data) {
    return score.souvenirGroups(input.cards, data.souvenirs);
  },
  /** 一組目前的分數明細與總分 */
  score(input, data) {
    const { state } = stateOf(input, data);
    const s = score.teamScore(state, input.team, data);
    return pick({ ...s.parts, total: s.total }, input.fields);
  },
  /** 結算：view 為 ranks（組、總分、名次）、awards、donation、positions、parts（input.team 的明細） */
  settle(input, data) {
    const { state } = stateOf(input, data);
    const r = score.settle(state, data, { early: Boolean(input.early) });
    if (input.view === 'ranks') return r.rows.map((x) => [x.team, x.total, x.rank]);
    if (input.view === 'awards') return r.awards;
    if (input.view === 'donation') return r.donation;
    // 位置依出發順序列出（結果的 rows 依名次排列）
    if (input.view === 'positions') return { early: r.early, at: Object.fromEntries([...state.teams.keys()].map((tm) => [tm, r.rows.find((x) => x.team === tm).at])) };
    if (input.view === 'parts') return r.rows.find((x) => x.team === input.team).parts;
    return r;
  },

  // ---------- 概念與問句（第 4 段） ----------
  /** 概念：view 為 events（[組, 觸發的概念, 即時標籤]）、inn（input.team 各段的小整理）、class（各段全班次數） */
  concepts(input, data) {
    const { state } = stateOf(input, data);
    const c = conceptMod.concepts(state);
    if (input.view === 'inn') {
      const segs = c.bySegment.get(input.team) ?? new Map();
      return Object.fromEntries([...segs].map(([seg, items]) => [seg, items.map((x) => (x.shown ? x.concept : x.concept + ' 未提示'))]));
    }
    if (input.view === 'class') return Object.fromEntries(c.classCounts);
    return c.events.map((e) => [e.team, e.concepts, e.live]);
  },
  /** 旅館小整理另列的兩項（K06、最後一份 K01） */
  innItems(input, data) {
    const { snap, state } = stateOf(input, data);
    return conceptMod.innItems(state, snap.records, input.team, input.inn);
  },
  /** 反思畫面的概念彙總：每列寫成「K02 ×2 段1,3」，未提示的加「 未提示」 */
  reflectConcepts(input, data) {
    const { snap, state } = stateOf(input, data);
    return conceptMod.reflectConcepts(state, snap.records, input.team, { early: Boolean(input.early) })
      .map((x) => `${x.concept} ×${x.count} 段${x.segs.join(',')}${x.shown ? '' : ' 未提示'}`);
  },
  /** 問句：input.room 為房間的問句設定 */
  prompt(input, data) {
    const r = resolvePrompt(input.id, input.room, data.prompts.prompts);
    return r ? { source: r.source, zh: r.text.zh, ja: r.text.ja } : null;
  },
  innPrompt(input, data) {
    const r = innPrompt(input.inn, input.room, data.prompts.prompts);
    return r ? r.id : null;
  },
  reflectPrompts(input, data) {
    return reflectPrompts(input.room, data.prompts.prompts).map((r) => `${r.id} ${r.source}`);
  },

  /** 由紀錄重建後輪到誰 */
  turnFromRecords(input, data) {
    const { state } = stateOf(input, data);
    return route.whoseTurn(state.route, stateMod.boardOf(state));
  },

  /** 兩個位置之間的落腳地數（K02） */
  between(input, data) {
    const r = route.makeRoute(data.route, input.settings ?? {});
    return route.spotsBetween(r, input.from, input.to);
  },
};

// ---------- 執行 ----------

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * 執行一個案例檔，回傳表格的列：{ case, item, expected, actual, pass }。
 * 案例檔：{ id, title, checks: [{ label, call, input, expect }] }。
 * 共用的輸入寫在 base，每一項的 input 會覆蓋 base 的同名欄位
 */
export function runFixture(fixture, data) {
  const rows = [];
  for (const check of fixture.checks) {
    const input = { ...(fixture.base ?? {}), ...(check.input ?? {}) };
    let actual;
    try {
      const fn = CALLS[check.call];
      if (!fn) throw new Error('未知的檢查 ' + check.call);
      actual = fn(input, data);
    } catch (err) {
      actual = '例外：' + err.message;
    }
    rows.push({ case: fixture.id, item: check.label, expected: check.expect, actual, pass: same(actual, check.expect) });
  }
  return rows;
}

// ---------- 瀏覽器中的測試頁 ----------

async function loadJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path} 回應 ${res.status}`);
  return res.json();
}

function cell(tr, text, className) {
  const td = document.createElement('td');
  td.textContent = typeof text === 'string' ? text : JSON.stringify(text);
  if (className) td.className = className;
  tr.append(td);
}

async function main() {
  const summary = document.getElementById('summary');
  const body = document.getElementById('results');
  try {
    const data = {
      route: await loadJson('../content/route.json'),
      souvenirs: await loadJson('../content/souvenirs.json'),
      meals: await loadJson('../content/meals.json'),
      prompts: await loadJson('../content/prompts.json'),
    };
    const index = await loadJson('fixtures/index.json');
    const rows = [];
    for (const file of index.files) {
      if (!/^F\d{2}\.json$/.test(file)) continue; // 只讀 F01.json 這種名稱
      rows.push(...runFixture(await loadJson('fixtures/' + file), data));
    }
    for (const row of rows) {
      const tr = document.createElement('tr');
      cell(tr, row.case);
      cell(tr, row.item);
      cell(tr, row.expected);
      cell(tr, row.actual);
      cell(tr, row.pass ? '通過' : '失敗', row.pass ? 'pass' : 'fail');
      body.append(tr);
    }
    const failed = rows.filter((r) => !r.pass).length;
    summary.textContent = `共 ${rows.length} 項，通過 ${rows.length - failed} 項，失敗 ${failed} 項。`;
    summary.className = failed ? 'fail' : 'pass';
  } catch (err) {
    summary.textContent = '測試無法執行：' + err.message;
    summary.className = 'fail';
  }
}

if (typeof document !== 'undefined') main();
