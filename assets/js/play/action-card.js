// 行動卡（規格書第 10.6.2、10.6.3 節）。
// 依位置的種類顯示登記欄位，收集成紀錄的 body（第 9.2.3 節）。
// 欄位的值存在呼叫者的 draft 物件中，重新繪製時不會遺失（輪詢更新畫面時仍保留填寫中的內容）

import { appendBilingual } from '../i18n.js';
import { createIcon } from '../route-svg.js';
import { categoryLabel } from '../cat-icon.js';
import { encounterChoices, mealChoices, shrineMax, villageChoices, deckExhausted } from '../game/conditions.js';
import { souvenirCounts, souvenirGain, souvenirPoints } from '../game/score.js';
import { PANO_SIZE } from '../game/rules.js';

const ENC_IDS = { shokunin: 'UI-90', annaibito: 'UI-91', samurai: 'UI-92', kuge: 'UI-93', miko: 'UI-94' };

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function label(strings, id, vars) {
  const div = el('div', 'card-label');
  appendBilingual(div, strings[id], 'span', vars);
  return div;
}

function para(text, vars, className) {
  const p = el('p', className);
  appendBilingual(p, text, 'span', vars);
  return p;
}

function inline(text, vars) {
  const span = el('span', 'tl');
  appendBilingual(span, text, 'span', vars);
  return span;
}

/** 選項鈕（溫泉的分數、捐獻枚數、邂逅、関所等） */
function choices(name, items, value, onChange, extraClass = '') {
  const wrap = el('div', `choices ${extraClass}`.trim());
  wrap.setAttribute('role', 'radiogroup');
  for (const item of items) {
    const lab = el('label', 'choice');
    const input = el('input');
    input.type = 'radio';
    input.name = name;
    input.value = String(item.value);
    input.checked = value === item.value;
    input.disabled = Boolean(item.disabled);
    input.addEventListener('change', () => onChange(item.value));
    const span = el('span');
    if (item.node) span.append(item.node);
    else if (item.text) appendBilingual(span, item.text, 'span', item.vars);
    else span.textContent = item.plain;
    lab.append(input, span);
    wrap.append(lab);
  }
  return wrap;
}

/** 卡名：只顯示名稱。實體卡片沒有編號，id 只供程式使用（D-201） */
function cardText(card) {
  return { zh: card.zh, ja: card.ja };
}

/**
 * 類別 → 卡名的選擇（村莊與職人共用）。cards 為尚未售出、未被選的卡
 */
function cardPicker(strings, data, draft, cards, onPick, name) {
  const box = el('div', 'card-pick');
  const cats = data.souvenirs.categories.filter((c) => cards.some((x) => x.cat === c.id));
  box.append(label(strings, 'P-326'));
  box.append(choices(`${name}-cat`, cats.map((c) => ({ value: c.id, node: categoryLabel(c) })), draft[`${name}Cat`], (v) => {
    draft[`${name}Cat`] = v;
    draft.redraw();
  }));
  const cat = draft[`${name}Cat`];
  if (cat) {
    box.append(label(strings, 'P-327'));
    box.append(choices(`${name}-card`, cards.filter((c) => c.cat === cat).map((c) => ({ value: c.id, text: cardText(c) })), null, onPick));
  }
  return box;
}

// ---------- 各種類的欄位 ----------

/** 村莊：類別預覽表、類別 → 卡名、已選的卡、合計（第 10.6.3 節、D-54、D-56） */
function villageFields(strings, data, state, team, draft, budget) {
  const nodes = [];
  const t = state.teams.get(team);
  const v = villageChoices(state, team, draft.at, data.souvenirs, budget);
  const cardById = new Map(data.souvenirs.cards.map((c) => [c.id, c]));
  const chosen = draft.buy.map((id) => cardById.get(id));
  const owned = [...t.souvenirs, ...draft.buy];
  const counts = souvenirCounts(owned, data.souvenirs);
  const unsold = v.cards.map((id) => cardById.get(id)).filter((c) => !draft.buy.includes(c.id));

  // 類別預覽表：不列卡名，學生依桌上卡片右下角的類別圖示對照。類別欄加上本站的圖示（D-201）
  nodes.push(label(strings, 'P-320'));
  const table = el('table', 'preview');
  const head = el('tr');
  for (const h of strings['P-321']) {
    const th = el('th');
    appendBilingual(th, h);
    head.append(th);
  }
  table.append(el('thead').appendChild(head).parentNode);
  const body = el('tbody');
  for (const cat of data.souvenirs.categories) {
    const left = unsold.filter((c) => c.cat === cat.id);
    const tr = el('tr');
    const name = el('td');
    name.append(categoryLabel(cat));
    const price = el('td', 'num');
    if (left.length) {
      const min = Math.min(...left.map((c) => c.price));
      const max = Math.max(...left.map((c) => c.price));
      price.append(min === max ? inline(strings['P-346'], { n: min }) : inline(strings['P-322'], { min, max }));
    } else {
      price.textContent = '—';
    }
    const gain = el('td', 'num gain');
    gain.append(inline(strings['P-308'], { n: souvenirGain(counts, cat.id) }));
    tr.append(name, price, gain);
    body.append(tr);
  }
  table.append(body);
  nodes.push(table);

  // 目前收藏與「再湊到第 n 類」的提示
  const catNames = new Map(data.souvenirs.categories.map((c) => [c.id, c.name]));
  const ownedCats = Object.entries(counts);
  if (ownedCats.length) {
    const text = {
      zh: ownedCats.map(([k, n]) => `${catNames.get(k).zh} ${n}`).join('、'),
      ja: ownedCats.map(([k, n]) => `${catNames.get(k).ja} ${n}`).join('、'),
    };
    const p = para(strings['P-323'], { text }, 'preview-note');
    const distinct = ownedCats.length;
    if (distinct < 4) {
      const missing = data.souvenirs.categories.find((c) => !counts[c.id]);
      p.append(' ', inline(strings['P-324'], { n: distinct + 1, score: souvenirGain(counts, missing.id) }));
    }
    nodes.push(p);
  }
  if (v.left < 3) nodes.push(para(strings['P-332'], { n: v.left }, 'preview-note'));

  // 選擇買下的卡
  nodes.push(label(strings, 'P-325'));
  if (draft.buy.length < v.maxBuy) {
    nodes.push(para(strings['P-333'], null, 'preview-note'));
    nodes.push(cardPicker(strings, data, draft, unsold, (id) => {
      draft.buy.push(id);
      draft.villageCat = null;
      draft.redraw();
    }, 'village'));
  } else {
    nodes.push(para(strings['P-330'], null, 'preview-note'));
  }
  if (chosen.length) {
    nodes.push(label(strings, 'P-328'));
    const list = el('ul', 'chosen-list');
    for (const c of chosen) {
      const li = el('li');
      li.append(inline(cardText(c)), ' ', inline(strings['P-346'], { n: c.price }));
      const remove = el('button', 'btn btn-small');
      remove.type = 'button';
      remove.append(inline(strings['P-329']));
      remove.addEventListener('click', () => {
        draft.buy = draft.buy.filter((x) => x !== c.id);
        draft.redraw();
      });
      li.append(remove);
      list.append(li);
    }
    nodes.push(list);
    const now = souvenirPoints(souvenirCounts(t.souvenirs, data.souvenirs));
    const after = souvenirPoints(counts);
    nodes.push(para(strings['P-308'], { n: after - now }, 'gain'));
  } else {
    nodes.push(para(strings['P-331'], null, 'preview-note'));
  }
  const spend = chosen.reduce((n, c) => n + c.price, 0);
  return { nodes, act: { buy: draft.buy.slice() }, missing: [], spend, over: spend > budget };
}

/** 溫泉：溫泉卡上的數字（2 或 3）。牌疊用完時只能登記「沒有拿到卡」 */
function hotspringFields(strings, state, draft) {
  if (deckExhausted(state, 'hotspring')) {
    return { nodes: [para(strings['P-306']), para(strings['P-307'])], act: { none: true }, missing: [] };
  }
  const nodes = [label(strings, 'P-340'), choices('hs', [{ value: 2, plain: '2' }, { value: 3, plain: '3' }], draft.value, (v) => { draft.value = v; draft.redraw(); })];
  if (draft.value) nodes.push(para(strings['P-308'], { n: draft.value }, 'gain'));
  return { nodes, act: draft.value ? { value: draft.value } : null, missing: draft.value ? [] : ['P-340'] };
}

/** 神社：捐 1 至 3 枚，不超過持有錢幣 */
function shrineFields(strings, state, team, draft, budget) {
  const max = shrineMax(state, team, draft.at, budget);
  const items = [1, 2, 3].map((n) => ({ value: n, text: strings['P-346'], vars: { n }, disabled: n > max }));
  const nodes = [label(strings, 'P-345'), choices('donate', items, draft.donate, (v) => { draft.donate = v; draft.redraw(); })];
  if (draft.donate) nodes.push(para(strings['P-308'], { n: draft.donate }, 'gain'));
  return { nodes, act: draft.donate ? { donate: draft.donate } : null, missing: draft.donate ? [] : ['P-345'], spend: draft.donate ?? 0 };
}

/** 風景區：拿下一張全景照，得分為該張的數字 */
function panoFields(strings, state, team, kind) {
  const t = state.teams.get(team);
  const n = t.pano[kind] + 1;
  const nodes = [para(strings['P-360'], { n }, 'gain')];
  if (n === PANO_SIZE[kind] && !state.panoFirst[kind]) nodes.push(para(strings['P-361'], null, 'gain'));
  return { nodes, act: {}, missing: [] };
}

/** 邂逅：翻到的人物，職人與案内人另有欄位（第 8.4.1 節） */
function encounterFields(strings, data, state, team, draft) {
  const ec = encounterChoices(state, team);
  if (ec.exhausted) return { nodes: [para(strings['P-306']), para(strings['P-307'])], act: { none: true }, missing: [] };
  const items = Object.entries(ENC_IDS).map(([value, id]) => ({ value, text: strings[id] }));
  const nodes = [label(strings, 'P-350'), choices('enc', items, draft.enc, (v) => { draft.enc = v; draft.card = null; draft.pano = null; draft.redraw(); })];
  let act = null;
  const missing = [];
  if (!draft.enc) missing.push('P-350');
  if (draft.enc === 'shokunin') {
    if (!ec.shokunin) {
      // 特產卡已用完：只能登記「沒有拿到卡」（第 8.4.3 節第二點）
      nodes.push(para(strings['P-354']));
      act = { none: true };
    } else {
      nodes.push(label(strings, 'P-351'));
      const cards = data.souvenirs.cards.filter((c) => !state.souvenirSold.has(c.id));
      if (draft.card) {
        const c = data.souvenirs.cards.find((x) => x.id === draft.card);
        const chosen = el('p', 'chosen-one');
        chosen.append(inline(cardText(c)));
        const remove = el('button', 'btn btn-small');
        remove.type = 'button';
        remove.append(inline(strings['P-329']));
        remove.addEventListener('click', () => { draft.card = null; draft.redraw(); });
        chosen.append(' ', remove);
        nodes.push(chosen);
        const t = state.teams.get(team);
        const before = souvenirPoints(souvenirCounts(t.souvenirs, data.souvenirs));
        const after = souvenirPoints(souvenirCounts([...t.souvenirs, c.id], data.souvenirs));
        nodes.push(para(strings['P-308'], { n: after - before }, 'gain'));
        act = { enc: 'shokunin', card: draft.card };
      } else {
        nodes.push(cardPicker(strings, data, draft, cards, (id) => { draft.card = id; draft.shokuninCat = null; draft.redraw(); }, 'shokunin'));
        missing.push('P-351');
      }
    }
  }
  if (draft.enc === 'annaibito') {
    if (!ec.annaibito.length) {
      nodes.push(para(strings['P-353']));
      act = { enc: 'annaibito' };
    } else {
      const names = new Map(data.locations.map((b) => [b.kind, b.title]));
      nodes.push(label(strings, 'P-352'));
      nodes.push(choices('pano', ec.annaibito.map((k) => ({ value: k, text: names.get(k) })), draft.pano, (v) => { draft.pano = v; draft.redraw(); }));
      if (draft.pano) {
        nodes.push(para(strings['P-360'], { n: state.teams.get(team).pano[draft.pano] + 1 }, 'gain'));
        act = { enc: 'annaibito', pano: draft.pano };
      } else {
        missing.push('P-352');
      }
    }
  }
  if (draft.enc === 'samurai') {
    nodes.push(para(strings['P-308'], { n: 3 }, 'gain'));
    act = { enc: 'samurai' };
  }
  if (draft.enc === 'kuge') {
    nodes.push(para(strings['P-365'], null, 'gain'));
    act = { enc: 'kuge' };
  }
  if (draft.enc === 'miko') {
    nodes.push(para(strings['P-355'], null, 'gain'));
    act = { enc: 'miko' };
  }
  return { nodes, act, missing };
}

/** 旅館與江戶：膳食、這次不用膳、最後一份、祭り膳（第 8.4.2 節、第 8.7 節 V4） */
function innFields(strings, data, state, team, draft, budget) {
  const m = mealChoices(state, team, draft.at, data.meals, budget);
  const nodes = [];
  if (draft.at === 'INN-4') nodes.push(para(strings['P-380'], null, 'card-note'));
  nodes.push(label(strings, 'P-370'));
  if (m.remaining === 0) nodes.push(para(strings['P-374'], null, 'card-note'));
  else {
    const p = para(strings['P-373'], { n: m.remaining }, 'card-note');
    if (m.last) {
      const badge = el('strong', 'badge-last');
      badge.append(inline(strings['P-372']));
      p.append(' ', badge);
    }
    nodes.push(p);
  }
  const byId = new Map(data.meals.cards.map((c) => [c.id, c]));
  const items = m.options.filter((o) => o.ok).map((o) => {
    const c = byId.get(o.id);
    return { value: o.id, text: { zh: `${c.zh}（${c.price}）`, ja: `${c.ja}（${c.price}）` } };
  });
  const f = state.festival;
  if (m.festival) {
    items.unshift({ value: 'festival', text: strings['P-376'], vars: { festivalPrice: state.settings.festivalPrice, festivalScore: state.settings.festivalScore } });
  }
  items.push({ value: 'skip', text: strings['P-371'] });
  nodes.push(choices('meal', items, draft.meal, (v) => { draft.meal = v; draft.redraw(); }, 'choices-meal'));
  if (m.festival) nodes.push(para(strings['P-377'], null, 'card-note'));
  else if (f.inn === draft.at && (f.taken || f.declined || (f.first && f.first !== team))) nodes.push(para(strings['P-378'], null, 'card-note'));
  nodes.push(para(strings['P-375'], null, 'preview-note'));
  let spend = 0;
  if (draft.meal === 'festival') {
    spend = state.settings.festivalPrice;
    nodes.push(para(strings['P-308'], { n: state.settings.festivalScore }, 'gain'));
  } else if (draft.meal && draft.meal !== 'skip') {
    spend = byId.get(draft.meal).price;
    nodes.push(para(strings['P-308'], { n: 6 }, 'gain'));
  }
  return { nodes, act: draft.meal ? { meal: draft.meal } : null, missing: draft.meal ? [] : ['P-370'], spend };
}

// ---------- 行動卡 ----------

/** 落腳地圖鑑的文字中的佔位字串（{gateFee} 等），以房間的設定帶入 */
function settingVars(settings) {
  return {
    coins: settings.coins, gateAfter: settings.gateAfter, gateFee: settings.gateFee,
    festivalScore: settings.festivalScore, festivalPrice: settings.festivalPrice, countdown: settings.countdown,
  };
}

/**
 * 建立行動卡。mode：move（登記）、edit（修改，第 8.8 節第一點）、supplement（補登，第 8.8 節第二點）。
 * 可以登記時呼叫 onRegister({ at, gate, act })
 * target：conditions.targetsFor 中這個位置的項目（toll 為越過関所要付的錢幣）
 * draft：{ at, gate, buy, value, donate, enc, card, pano, meal, ..., redraw() }
 */
export function actionCard(strings, data, state, team, { target, draft, myTurn, onRegister, mode = 'move', canMove = true, onCancel, readonly = false }) {
  const place = state.route.places.get(draft.at);
  const t = state.teams.get(team);
  const block = data.locations.find((b) => b.kind === (place.kind === 'inn' ? 'inn' : place.kind));
  const card = el('section', 'card');
  card.setAttribute('aria-labelledby', 'card-title');

  // 標題：圖示、名稱、編號
  const head = el('div', 'card-head');
  const dot = el('span', 'stop-dot');
  dot.append(createIcon(place.kind));
  const title = el('h2', 'card-title');
  title.id = 'card-title';
  title.append(inline(block.title));
  const small = el('small');
  small.textContent = draft.at;
  title.append(small);
  head.append(dot, title);
  card.append(head);
  // 同行者看到的是記錄員的草稿（第 10.3 節第二點）
  if (readonly) {
    card.classList.add('card-readonly');
    card.append(para(strings['P-219'], null, 'card-sync'));
  }

  const body = el('div', 'card-body');
  // 修改：原本的內容已經帶入（P-402）。別組已經登記時不能改位置（P-403）
  if (mode === 'edit') {
    body.append(label(strings, 'P-401'), para(strings['P-402'], null, 'card-note'));
    if (!canMove) body.append(para(strings['P-403'], null, 'card-note'));
  }
  if (mode === 'supplement') body.append(label(strings, 'P-410'));
  // 越過関所：先選「付 N 枚通過」或「停在関所」（第 8.3 節第五點、醒目並列）
  // 補登不移動棋子，沒有関所的選項
  const crosses = mode !== 'supplement' && Boolean(target && target.toll);
  const atGateBefore = t.pos.at === 'GATE';
  if (crosses) {
    body.append(label(strings, 'P-310'));
    const canPay = t.coins >= state.settings.gateFee;
    body.append(choices('gate', [
      { value: 'pay', text: strings['P-311'], vars: { gateFee: state.settings.gateFee }, disabled: !canPay },
      { value: 'stop', text: strings['P-312'] },
    ], draft.gate, (v) => { draft.gate = v; draft.redraw(); }, 'choices-gate'));
    if (!canPay) body.append(para(strings['P-313'], null, 'card-missing'));
  }
  const stopAtGate = place.kind === 'gate' || (crosses && draft.gate === 'stop');
  const toll = crosses && draft.gate === 'pay' ? state.settings.gateFee : 0;
  const budget = t.coins - toll;

  let result = { nodes: [], act: {}, missing: [], spend: 0 };
  if (!stopAtGate) {
    // 要做的事、這次可以這樣說（UI-62、UI-65，與說明頁的落腳地圖鑑共用）
    body.append(label(strings, 'UI-62'), para(block.todo, settingVars(state.settings)));
    const phrases = (block.phrases ?? []).map((id) => data.learn.phrases.find((p) => p.id === id)).filter(Boolean);
    if (phrases.length) {
      // 會話句只在日語模式與雙語模式顯示，中文模式由 CSS 隱藏（規格書第 6.3 節）
      const box = el('div', 'card-phrases');
      box.append(label(strings, 'UI-65'));
      for (const ph of phrases) {
        const p = el('p', 'card-phrase');
        p.lang = 'ja';
        p.textContent = ph.ja;
        box.append(p);
      }
      body.append(box);
    }
    switch (place.kind) {
      case 'village': result = villageFields(strings, data, state, team, draft, budget); break;
      case 'hotspring': result = hotspringFields(strings, state, draft); break;
      case 'shrine': result = shrineFields(strings, state, team, draft, budget); break;
      case 'rice': case 'mountain': case 'sea': result = panoFields(strings, state, team, place.kind); break;
      case 'encounter': result = encounterFields(strings, data, state, team, draft); break;
      case 'inn': result = innFields(strings, data, state, team, draft, budget); break;
      case 'farm': result = { nodes: [para(strings['P-309'], { n: 3 }, 'gain')], act: {}, missing: [] }; break;
      default: break;
    }
    for (const n of result.nodes) body.append(n);
  } else {
    body.append(para(block.todo, settingVars(state.settings)));
  }
  card.append(body);

  // 必填欄位與錢幣
  const missing = [...result.missing];
  // 関所還沒選：直接顯示「請先選擇要通過関所，還是停在関所」（P-314），不放進 P-303 的清單
  const gateMissing = crosses && !draft.gate;
  const spend = (result.spend ?? 0) + toll;
  const foot = el('div', 'card-foot');
  if (spend > 0) foot.append(para(strings['P-304'], { n: spend, left: t.coins - spend }, 'card-total'));
  if (result.over || t.coins - spend < 0) foot.append(para(strings['P-305'], null, 'card-missing'));
  if (gateMissing) foot.append(para(strings['P-314'], null, 'card-missing'));
  if (missing.length && !gateMissing) {
    const names = missing.map((id) => strings[id]);
    const text = { zh: names.map((n) => n.zh).join('、'), ja: names.map((n) => n.ja).join('、') };
    foot.append(para(strings['P-303'], { text }, 'card-missing'));
  }
  // 修正類不需要輪到本組（步調保護只提示，第 8.8 節第七點）
  const needTurn = mode === 'move';
  if (needTurn && !myTurn && !readonly) foot.append(para(strings['P-241'], null, 'card-missing'));

  // 完整規則：說明頁的落腳地圖鑑，新分頁開啟（第 10.6.2 節第一點）
  const rules = el('a', 'btn');
  rules.href = `index.html${block.anchor}`;
  rules.target = '_blank';
  rules.rel = 'noopener';
  rules.append(inline(strings['P-302']));
  const submit = el('button', 'btn btn-primary');
  submit.type = 'button';
  submit.append(inline(strings['P-301']));

  let record = null;
  const complete = !gateMissing && !missing.length && !result.over && t.coins - spend >= 0;
  if (complete) {
    if (stopAtGate) record = { at: 'GATE', gate: 'stop', act: null };
    else {
      const gate = mode === 'supplement' ? null : crosses ? 'pay' : (atGateBefore && place.seq > state.route.gate?.seq ? 'free' : null);
      record = { at: draft.at, gate, act: result.act };
    }
  }
  const allowed = needTurn ? myTurn : true;
  submit.disabled = !record || !allowed;
  submit.addEventListener('click', () => { if (record && allowed) onRegister(record); });
  if (onCancel && !readonly) {
    const cancel = el('button', 'btn');
    cancel.type = 'button';
    cancel.append(inline(strings['P-329']));
    cancel.addEventListener('click', onCancel);
    foot.append(cancel);
  }
  foot.append(rules);
  if (!readonly) foot.append(submit);
  card.append(foot);
  // 唯讀：選項與按鈕都不能操作，只留「完整規則」的連結
  if (readonly) for (const x of card.querySelectorAll('input, button')) x.disabled = true;
  return card;
}

// 草稿中會送出的欄位（redraw 是函式，不送出）
const DRAFT_FIELDS = ['gate', 'buy', 'villageCat', 'shokuninCat', 'value', 'donate', 'enc', 'card', 'pano', 'meal'];

/** 草稿 → 送給伺服器的純資料（第 10.3 節）。mode、root、isNew 讓同行者以相同的方式顯示 */
export function draftPayload(draft, mode = 'move', extra = {}) {
  const out = { mode, at: draft.at, ...extra };
  for (const k of DRAFT_FIELDS) out[k] = Array.isArray(draft[k]) ? draft[k].slice() : draft[k];
  return out;
}

/**
 * 伺服器傳來的草稿 → 同行者的填寫狀態。來自網路的資料逐欄檢查，
 * 不認得的值改為 null，避免畫面因為不完整的草稿出錯
 */
export function draftFromPayload(body, data, route) {
  if (!body || typeof body !== 'object' || !route.places.has(body.at)) return null;
  const mode = ['move', 'edit', 'supplement'].includes(body.mode) ? body.mode : null;
  if (!mode) return null;
  const cards = new Set(data.souvenirs.cards.map((c) => c.id));
  const cats = new Set(data.souvenirs.categories.map((c) => c.id));
  const meals = new Set([...data.meals.cards.map((c) => c.id), 'festival', 'skip']);
  const pick = (v, ok) => (ok ? v : null);
  const d = newDraft(body.at, () => {});
  d.gate = pick(body.gate, body.gate === 'pay' || body.gate === 'stop');
  d.buy = Array.isArray(body.buy) ? body.buy.filter((id) => cards.has(id)).slice(0, 3) : [];
  d.villageCat = pick(body.villageCat, cats.has(body.villageCat));
  d.shokuninCat = pick(body.shokuninCat, cats.has(body.shokuninCat));
  d.value = pick(body.value, body.value === 2 || body.value === 3);
  d.donate = pick(body.donate, [1, 2, 3].includes(body.donate));
  d.enc = pick(body.enc, Object.hasOwn(ENC_IDS, body.enc));
  d.card = pick(body.card, cards.has(body.card));
  d.pano = pick(body.pano, typeof body.pano === 'string' && Object.hasOwn(PANO_SIZE, body.pano));
  d.meal = pick(body.meal, meals.has(body.meal));
  return { mode, root: typeof body.root === 'string' ? body.root : null, draft: d };
}

/** 新的填寫狀態 */
export function newDraft(at, redraw) {
  return { at, gate: null, buy: [], villageCat: null, shokuninCat: null, value: null, donate: null, enc: null, card: null, pano: null, meal: null, redraw };
}

/** 修改：由原本的內容建立填寫狀態（P-402「原本的內容已經帶入」） */
export function draftFrom(at, gate, act, redraw) {
  const d = newDraft(at, redraw);
  d.gate = gate === 'pay' || gate === 'stop' ? gate : null;
  if (!act) return d;
  if (act.buy) d.buy = act.buy.slice();
  if (act.value) d.value = act.value;
  if (act.donate) d.donate = act.donate;
  if (act.enc) d.enc = act.enc;
  if (act.card) d.card = act.card;
  if (act.pano) d.pano = act.pano;
  if (act.meal) d.meal = act.meal;
  return d;
}

