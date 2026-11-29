// 計分測試頁 tests/scoring.html 的測試執行（規格書第 13.2 節）。
// 讀取 tests/fixtures/ 的案例，以 assets/js/game/ 計算，與手算的正確答案逐項比對。
// 核心的 runFixture 不碰畫面，開發時也在 Node 中執行同一份邏輯

import * as route from '../assets/js/game/route.js';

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
