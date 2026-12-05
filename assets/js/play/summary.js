// 旅館小整理與江戶的對帳（規格書第 10.7、10.8 節）。
// 「這一段遇到的概念」在 P3-4 加入。只建立畫面，送出在 main.js

import { appendBilingual } from '../i18n.js';
import { souvenirCounts } from '../game/score.js';
import { categoryIcon } from '../cat-icon.js';
import { PANO_KINDS } from '../game/rules.js';
import { innPrompt } from '../prompts.js';
import { concepts, innItems } from '../game/concepts.js';
import { TEAM_NAME_IDS } from './join.js';

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function inline(text, vars) {
  const span = el('span', 'tl');
  appendBilingual(span, text, 'span', vars);
  return span;
}

function para(text, vars, className) {
  const p = el('p', className);
  appendBilingual(p, text, 'span', vars);
  return p;
}

function button(text, onClick, className = 'btn', disabled = false, vars) {
  const b = el('button', className);
  b.type = 'button';
  b.append(inline(text, vars));
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
}

/**
 * 旅館小整理（第 10.7 節）：想一想、錢幣對帳、錢幣調整、交接提示、関所的預告。
 * opts：{ inn, collapsed, onToggle, coinOk, onSame, onSupplement, onEdit, adjust: { open, value, onOpen, onPick, onConfirm }, roomPrompts, prompts,
 *         conceptData（concepts.json 的清單）, records（快照的紀錄，K01 最後一份的判斷） }
 */
export function innSummary(strings, state, team, opts) {
  const t = state.teams.get(team);
  const n = Number(opts.inn.slice(4));
  const box = el('section', 'inn-sum');
  box.setAttribute('aria-labelledby', 'inn-sum-title');
  const stamp = el('span', 'stamp');
  stamp.setAttribute('aria-hidden', 'true');
  stamp.textContent = ['京', '一', '二', '三', '江'][n];
  const title = el('h2', 'inn-sum-title');
  title.id = 'inn-sum-title';
  title.append(inline(n === 4 ? strings['P-602'] : strings['P-601'], { n }));
  const toggle = button(opts.collapsed ? strings['P-612'] : strings['P-611'], opts.onToggle, 'btn btn-small inn-sum-toggle');
  toggle.setAttribute('aria-expanded', String(!opts.collapsed));
  box.append(stamp, title, toggle);
  if (opts.collapsed) return box;

  // 這一段遇到的概念（設定不是「關」時，第 10.7 節、第 8.9 節）
  const conceptRow = conceptList(strings, state, team, opts.inn, opts.conceptData, opts.records);
  if (conceptRow) box.append(conceptRow);

  // 想一想：每間旅館一題（R-01 至 R-04），「不顯示」時省略（第 10.7 節第二點）
  const prompt = innPrompt(opts.inn, opts.roomPrompts, opts.prompts);
  if (prompt) {
    const row = el('div', 'inn-sum-row');
    row.append(para(strings['P-605'], null, 'card-label'));
    const p = el('p');
    appendBilingual(p, prompt.text); // 自訂的問句也以 textContent 寫入
    row.append(p);
    box.append(row);
  }

  // 錢幣對帳（第 10.7 節第三、四點）
  const coin = el('div', 'inn-sum-row');
  coin.append(para(strings['P-606'], { n: t.coins }));
  if (!opts.coinOk) {
    const row = el('div', 'choices');
    row.append(
      button(strings['P-607'], opts.onSame),
      button(strings['P-222'], opts.onSupplement),
      button(strings['P-221'], opts.onEdit),
    );
    coin.append(row, para(strings['P-608'], null, 'preview-note'));
  }
  // 錢幣調整：每間旅館一次，用過後變灰並顯示調整的數值（第 8.8 節第三點）
  const used = t.adjustments.get(opts.inn);
  if (used !== undefined) {
    coin.append(para(strings['P-444'], { delta: used > 0 ? `+${used}` : String(used) }, 'card-note'));
  } else if (!opts.coinOk || opts.adjust.open) {
    if (!opts.adjust.open) {
      coin.append(button(strings['P-440'], opts.adjust.onOpen));
    } else {
      coin.append(para(strings['P-441'], null, 'card-note'));
      const wrap = el('div', 'choices');
      wrap.setAttribute('role', 'radiogroup');
      for (const d of [-3, -2, -1, 1, 2, 3]) {
        const lab = el('label', 'choice');
        const input = el('input');
        input.type = 'radio';
        input.name = 'adjust';
        input.value = String(d);
        input.checked = opts.adjust.value === d;
        input.disabled = t.coins + d < 0;
        input.addEventListener('change', () => opts.adjust.onPick(d));
        const span = el('span');
        appendBilingual(span, strings['P-442'], 'span', { delta: d > 0 ? `+${d}` : String(d) });
        lab.append(input, span);
        wrap.append(lab);
      }
      coin.append(wrap);
      if (t.coins < 3) coin.append(para(strings['P-443'], null, 'preview-note'));
      coin.append(button(strings['UI-16'], opts.adjust.onConfirm, 'btn btn-primary', opts.adjust.value === null));
    }
  }
  box.append(coin);

  // 交接提示（D-23）與第 3 間旅館的関所預告（D-53）
  if (n < 4) box.append(el('div', 'inn-sum-row').appendChild(para(strings['P-609'])).parentNode);
  // 関所可以設在任何一段，只有設在第 4 段時「下一段有関所」才成立（D-136）
  if (n === 3 && state.settings.v2 && String(state.settings.gateAfter).startsWith('4-')) {
    box.append(el('div', 'inn-sum-row').appendChild(para(strings['P-610'], { gateAfter: state.settings.gateAfter })).parentNode);
  }
  return box;
}

/**
 * 這一段遇到的概念（P-603）。第 n 間旅館的小整理是第 n 段。
 * 一、登記觸發的概念：依第一次出現的順序，同一段 2 次以上加「×N」（H-403，D-176），
 *     沒有以即時標籤顯示過的標「（未提示）」（P-604）。設定為「旅館整理」時本來就沒有即時標籤，不標未提示。
 * 二、另列的兩項（不出即時標籤，所以不標未提示）：K06 旅館集合、K01 最後一份（game/concepts.js 的 innItems）。
 *     K01 已因錢幣歸零出現過時，次數加一
 * 設定為「關」時回傳 null
 */
function conceptList(strings, state, team, inn, conceptData, records) {
  if (state.settings.concepts === 'off' || !conceptData) return null;
  const seg = Number(inn.slice(4));
  const result = concepts(state);
  const live = state.settings.concepts === 'live';
  const items = (result.bySegment.get(team)?.get(seg) ?? []).map((x) => ({ ...x, shown: x.shown || !live, count: 0 }));
  for (const ev of result.events) {
    if (ev.team !== team || ev.seg !== seg) continue;
    for (const k of ev.concepts) {
      const it = items.find((x) => x.concept === k);
      if (it) it.count += 1;
    }
  }
  for (const k of innItems(state, records ?? [], team, inn)) {
    const it = items.find((x) => x.concept === k);
    if (it) it.count += 1;
    else items.push({ concept: k, shown: true, count: 1 });
  }
  if (!items.length) return null;
  const names = new Map(conceptData.map((c) => [c.id, c.name]));
  const row = el('div', 'inn-sum-row inn-sum-concepts');
  row.append(para(strings['P-603'], null, 'card-label'));
  const list = el('ul', 'inn-concepts');
  for (const it of items) {
    const li = el('li');
    const name = el('span', 'tl');
    appendBilingual(name, strings['H-345'], 'span', { name: names.get(it.concept) ?? { zh: it.concept, ja: it.concept } });
    li.append(name);
    if (it.count >= 2) {
      const n = el('span', 'tl inn-concept-count');
      appendBilingual(n, strings['H-403'], 'span', { n: it.count });
      li.append(n);
    }
    if (!it.shown) {
      const note = el('span', 'tl inn-concept-note');
      appendBilingual(note, strings['P-604']);
      li.append(note);
    }
    list.append(li);
  }
  row.append(list);
  return row;
}

/** 對帳的張數（第 10.8 節第一點）：送出 reconcile 時也一併記錄（第 9.2.3 節） */
export function reconcileCounts(state, team, data) {
  const t = state.teams.get(team);
  const cat = souvenirCounts(t.souvenirs, data.souvenirs);
  const counts = {};
  for (const c of data.souvenirs.categories) counts[c.id] = cat[c.id] ?? 0;
  for (const k of PANO_KINDS) counts[k] = t.pano[k];
  counts.hotspring = t.hotsprings.length;
  counts.encounter = t.encounters.length;
  counts.meal = t.meals.length + (t.festival ? 1 : 0);
  return counts;
}

/**
 * 江戶的對帳（第 10.8 節）：各類卡片的張數與錢幣，對帳完成。完成後顯示等待其他組
 * waiting：尚未對帳的組
 */
export function edoReconcile(strings, state, team, data, { reconciled, waiting, onDone, onEdit, onSupplement }) {
  const t = state.teams.get(team);
  const box = el('section', 'card edo');
  const head = el('div', 'card-head');
  const h = el('h2', 'card-title');
  h.append(inline(strings['P-701']));
  head.append(h);
  box.append(head);
  const body = el('div', 'card-body');
  if (!reconciled) body.append(para(strings['P-702'], null, 'card-note'));

  const counts = reconcileCounts(state, team, data);
  const labels = strings['P-703'];
  const table = el('table', 'preview');
  const row = (labelText, valueText) => {
    const tr = el('tr');
    const th = el('th');
    th.scope = 'row';
    appendBilingual(th, labelText);
    const td = el('td', 'num');
    // 數字只寫一次，類別與景色的名稱依語言顯示
    if (typeof valueText === 'string') td.textContent = valueText;
    else if (valueText instanceof Node) td.append(valueText);
    else appendBilingual(td, valueText);
    tr.append(th, td);
    table.append(tr);
  };
  const catNames = new Map(data.souvenirs.categories.map((c) => [c.id, c.name]));
  const both = (items) => ({ zh: items.map(([name, n]) => `${name.zh} ${n}`).join('、'), ja: items.map(([name, n]) => `${name.ja} ${n}`).join('、') });
  // 特產卡：類別名稱前加圖示（D-201 補充），學生對照桌上的卡時比較好找
  const cats = el('span', 'recon-cats');
  for (const c of data.souvenirs.categories) {
    const item = el('span', 'recon-cat');
    const icon = categoryIcon(c.id);
    if (icon) item.append(icon);
    const num = el('b', 'recon-cat-num');
    num.textContent = String(counts[c.id]);
    item.append(inline(catNames.get(c.id)), num);
    cats.append(item);
  }
  row(labels[0], cats);
  const panoNames = new Map(data.locations.map((b) => [b.kind, b.title]));
  row(labels[1], both(PANO_KINDS.map((k) => [panoNames.get(k), counts[k]])));
  row(labels[2], String(counts.hotspring));
  row(labels[3], String(counts.encounter));
  row(labels[4], String(counts.meal));
  row(labels[5], String(t.coins));
  body.append(table);
  box.append(body);

  const foot = el('div', 'card-foot');
  if (reconciled) {
    foot.append(para(strings['P-706'], null, 'card-total'));
    if (waiting.length) {
      const names = waiting.map((tm) => strings[TEAM_NAME_IDS[tm]]);
      foot.append(para(strings['P-707'], { text: { zh: names.map((x) => x.zh).join('、'), ja: names.map((x) => x.ja).join('、') } }));
    }
  } else {
    foot.append(para(strings['P-705'], null, 'card-missing'));
    foot.append(button(strings['P-222'], onSupplement), button(strings['P-221'], onEdit), button(strings['P-704'], onDone, 'btn btn-primary'));
  }
  box.append(foot);
  return box;
}
