// 計分頁：結算畫面（規格書第 10.8 節第三、四點、第 8.6 節，P3-5）。
// 房間轉為「反思中」或「已關閉」時顯示（D-184）。分數的計算在 game/score.js 的 settle()，這裡只負責畫。
// 文字一律以 textContent 寫入。成就獎賞的名稱取自說明頁的 G5-21（D-180），標題沿用 H-502 至 H-504（D-181）

import { appendBilingual } from '../i18n.js';
import { INN_NAME_IDS } from '../game/rules.js';
import { teamLabel } from './join.js';

// 成就獎賞的順序：與 G5-21 表格的列相同（美食專家、浴場達人、親善大使、收藏家）
export const AWARD_KEYS = ['gourmet', 'bath', 'ambassador', 'collector'];
// 分數明細的欄位：與 P-714 的順序相同
export const PART_KEYS = ['souvenir', 'pano', 'panoBonus', 'hotspring', 'shrine', 'samurai', 'meal', 'achievements', 'donationRank'];

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function bi(tag, text, vars, className) {
  const node = el(tag, className);
  appendBilingual(node, text, 'span', vars);
  return node;
}

/** 成就獎賞的名稱：說明頁內容稿 G5-21 表格各列的第一欄（D-180） */
export function awardNamesFrom(guide) {
  const names = {};
  const walk = (o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      if (o.id === 'G5-21' && Array.isArray(o.rows)) {
        o.rows.forEach((row, i) => { if (AWARD_KEYS[i]) names[AWARD_KEYS[i]] = row[0]; });
      } else Object.values(o).forEach(walk);
    }
  };
  walk(guide);
  return names;
}

/** 是否為提前結束：轉為反思中時，有組還沒對帳完成（第 8.6 節第一點） */
export function isEarly(game) {
  return [...game.teams.values()].some((t) => !t.reconciled);
}

/** 位置的名稱：旅館用旅館名稱（UI-80 至 UI-84），其他用編號與落腳地圖鑑的名稱 */
export function placeLabel(strings, data, game, at) {
  if (INN_NAME_IDS[at]) return strings[INN_NAME_IDS[at]];
  const place = game.route.places.get(at);
  const block = data.locations.find((b) => b.kind === place?.kind);
  const title = block ? block.title : { zh: '', ja: '' };
  return { zh: `${at} ${title.zh}`.trim(), ja: `${at} ${title.ja}`.trim() };
}

/**
 * 結算畫面。result：settle() 的結果。
 * opts：{ team（本組）, game, data, awardNames, unsent（未計入：{ records: [{ at }], draft: boolean }） }
 */
export function settleView(strings, result, { team, game, data, awardNames, unsent }) {
  const box = el('section', 'settle');
  box.setAttribute('aria-labelledby', 'settle-title');
  const title = bi('h1', strings['P-710'], null, 'settle-title');
  title.id = 'settle-title';
  box.append(title);
  if (result.early) box.append(bi('p', strings['P-711'], null, 'settle-early'));

  const mine = result.rows.find((r) => r.team === team);

  // 本組的分數明細（P-713、P-714）
  if (mine) {
    const sec = el('section', 'settle-sec');
    sec.append(bi('h2', strings['P-713'], null, 'settle-h'));
    const table = el('table', 'settle-table');
    const body = table.createTBody();
    const labels = strings['P-714'];
    PART_KEYS.forEach((k, i) => {
      const tr = body.insertRow();
      const th = el('th');
      th.scope = 'row';
      appendBilingual(th, labels[i]);
      const td = el('td');
      td.textContent = String(mine.parts[k] ?? 0);
      tr.append(th, td);
    });
    const tr = body.insertRow();
    tr.className = 'settle-total';
    const th = el('th');
    th.scope = 'row';
    appendBilingual(th, labels[PART_KEYS.length]);
    const td = el('td');
    td.textContent = String(mine.total);
    tr.append(th, td);
    sec.append(table);
    box.append(sec);
  }

  // 成就獎賞卡（H-502）：各獎賞與得獎的組，沒有組得到時 H-503
  const aw = el('section', 'settle-sec');
  aw.append(bi('h2', strings['H-502'], null, 'settle-h'));
  const awList = el('ul', 'settle-awards');
  for (const k of AWARD_KEYS) {
    const li = el('li');
    li.append(bi('span', awardNames[k] ?? { zh: k, ja: k }, null, 'settle-award-name tl'));
    const winners = result.awards[k] ?? [];
    if (winners.length) for (const w of winners) li.append(teamLabel(strings, w, 'team-label settle-team'));
    else li.append(bi('span', strings['H-503'], null, 'settle-none tl'));
    awList.append(li);
  }
  aw.append(awList);
  box.append(aw);

  // 捐獻排名（H-504）：捐獻 1 枚以上的組，依排名的分數排列
  const dn = el('section', 'settle-sec');
  dn.append(bi('h2', strings['H-504'], null, 'settle-h'));
  const donors = [...game.teams.values()].filter((t) => t.donated > 0)
    .sort((a, b) => b.donated - a.donated);
  if (donors.length) {
    const ol = el('ol', 'settle-donation');
    for (const t of donors) {
      const li = el('li');
      li.append(teamLabel(strings, t.team, 'team-label settle-team'));
      // 捐獻的枚數與排名的分數（P-308「＋N 分」）
      const v = el('span', 'settle-num');
      v.textContent = `🪙 ${t.donated}`;
      li.append(v, bi('span', strings['P-308'], { n: result.donation[t.team] }, 'settle-gain tl'));
      ol.append(li);
    }
    dn.append(ol);
  } else {
    dn.append(bi('p', strings['H-503'], null, 'settle-none'));
  }
  box.append(dn);

  // 全班名次（P-715）：名次、組、總分。同名次標「並列」（P-717）。提前結束時加上結束時的位置（P-712）
  const rk = el('section', 'settle-sec');
  rk.append(bi('h2', strings['P-715'], null, 'settle-h'));
  const table = el('table', 'settle-table settle-ranking');
  if (result.early) {
    const head = table.createTHead().insertRow();
    head.append(el('td'), el('td'), el('td'));
    const th = el('th');
    th.scope = 'col';
    appendBilingual(th, strings['P-712']);
    head.append(th);
  }
  const tb = table.createTBody();
  const ranks = result.rows.map((r) => r.rank);
  for (const r of result.rows) {
    const tr = tb.insertRow();
    if (r.team === team) tr.className = 'is-mine';
    const rank = el('td', 'settle-rank');
    appendBilingual(rank, strings['P-716'], 'span', { n: r.rank });
    if (ranks.filter((x) => x === r.rank).length > 1) rank.append(bi('span', strings['P-717'], null, 'settle-tie'));
    const name = el('th');
    name.scope = 'row';
    name.append(teamLabel(strings, r.team, 'team-label settle-team'));
    const total = el('td', 'settle-num');
    total.textContent = String(r.total);
    tr.append(rank, name, total);
    if (result.early) {
      const at = el('td');
      appendBilingual(at, placeLabel(strings, data, game, r.at));
      tr.append(at);
    }
  }
  rk.append(table);
  box.append(rk);

  // 建議的特產分組（P-718）：本組的特產卡，每組各類別一張（第 8.5 節）
  if (mine && mine.groups.length) {
    const gp = el('section', 'settle-sec');
    gp.append(bi('h2', strings['P-718'], null, 'settle-h'));
    const names = new Map(data.souvenirs.cards.map((c) => [c.id, c]));
    const ol = el('ol', 'settle-groups');
    for (const g of mine.groups) {
      const li = el('li');
      appendBilingual(li, {
        zh: g.map((id) => names.get(id)?.zh ?? id).join('、'),
        ja: g.map((id) => names.get(id)?.ja ?? id).join('、'),
      });
      ol.append(li);
    }
    gp.append(ol);
    box.append(gp);
  }

  // 未計入（提前結束時，第 10.8 節第四點、E-501 至 E-504）
  if (result.early && unsent && (unsent.records.length || unsent.draft)) {
    const un = el('section', 'settle-sec settle-unsent');
    un.append(bi('h2', strings['E-501'], null, 'settle-h'));
    if (unsent.records.length) {
      un.append(bi('p', strings['E-502']));
      const ul = el('ul');
      for (const r of unsent.records) {
        const li = el('li');
        appendBilingual(li, placeLabel(strings, data, game, r.at));
        ul.append(li);
      }
      un.append(ul);
    }
    if (unsent.draft) un.append(bi('p', strings['E-503']));
    un.append(bi('p', strings['E-504'], null, 'card-note'));
    box.append(un);
  }
  return box;
}
