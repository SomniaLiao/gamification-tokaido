// 主控頁：結算（規格書第 11.5 節，P3-5）。
// 時間軸：0 秒旅程結束、2 秒成就獎賞卡逐張翻開（得獎組的圓章飛入）、8 秒捐獻排名（鈴聲）、
// 11 秒名次由後往前揭曉（第 1 名時櫻吹雪）、16 秒分數明細表。可按「跳過」（H-506）直接顯示明細表。
// 只在看到房間從遊戲中變成反思中的那一次播放，其他時候直接顯示明細表（D-183、D-184）。
// 減少動態效果時直接顯示明細表。計算在 game/score.js 的 settle()，這裡只負責畫。文字一律以 textContent 寫入

import { appendBilingual } from '../i18n.js';
import { teamLabel, teamSeal } from '../play/join.js';
import { AWARD_KEYS, PART_KEYS, placeLabel } from '../play/settle.js';
import { play } from '../sound.js';
import { reducedMotion, sakura } from '../motion.js';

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

function animate(node, keyframes, options) {
  if (!node || reducedMotion() || typeof node.animate !== 'function') return null;
  try {
    return node.animate(keyframes, options);
  } catch {
    return null;
  }
}

/** 標題：旅程結束（P-710），提前結束時加註 H-501 */
function titleOf(strings, result) {
  const h = el('h1', 'hs-title');
  appendBilingual(h, strings['P-710']);
  if (result.early) h.append(bi('span', strings['H-501'], null, 'hs-early'));
  return h;
}

/**
 * 分數明細表（H-507）：名次、組、各項分數（P-714）、合計。提前結束時加上結束時的位置（P-712）
 */
export function settleTable(strings, result, { game, data }) {
  const box = el('section', 'hs-table-box');
  box.setAttribute('aria-labelledby', 'hs-table-title');
  box.append(titleOf(strings, result));
  const h = bi('h2', strings['H-507'], null, 'hs-h');
  h.id = 'hs-table-title';
  box.append(h);
  const table = el('table', 'hs-table');
  const head = table.createTHead().insertRow();
  const labels = strings['P-714'];
  head.append(el('td'), el('td'));
  for (let i = 0; i <= PART_KEYS.length; i += 1) {
    const th = el('th');
    th.scope = 'col';
    appendBilingual(th, labels[i]);
    if (i === PART_KEYS.length) th.className = 'hs-total';
    head.append(th);
  }
  if (result.early) {
    const th = el('th');
    th.scope = 'col';
    appendBilingual(th, strings['P-712']);
    head.append(th);
  }
  const body = table.createTBody();
  const ranks = result.rows.map((r) => r.rank);
  for (const r of result.rows) {
    const tr = body.insertRow();
    const rank = el('td', 'hs-rank');
    appendBilingual(rank, strings['P-716'], 'span', { n: r.rank });
    if (ranks.filter((x) => x === r.rank).length > 1) rank.append(bi('span', strings['P-717'], null, 'hs-tie'));
    const name = el('th');
    name.scope = 'row';
    name.append(teamLabel(strings, r.team, 'team-label hs-team'));
    tr.append(rank, name);
    for (const k of PART_KEYS) {
      const td = el('td', 'hs-num');
      td.textContent = String(r.parts[k] ?? 0);
      tr.append(td);
    }
    const total = el('td', 'hs-num hs-total');
    total.textContent = String(r.total);
    tr.append(total);
    if (result.early) {
      const at = el('td', 'hs-at');
      appendBilingual(at, placeLabel(strings, data, game, r.at));
      tr.append(at);
    }
  }
  box.append(table);
  return box;
}

/**
 * 結算動畫。結束（或按跳過）時呼叫 onDone，由 main.js 換成明細表。
 * 回傳 { panel, skip }
 */
export function settleAnimation(strings, result, { awardNames, onDone }) {
  const panel = el('section', 'hs-anim');
  panel.setAttribute('aria-live', 'polite');
  const stage = el('div', 'hs-stage');
  const skipBtn = el('button', 'btn hs-skip');
  skipBtn.type = 'button';
  skipBtn.append(bi('span', strings['H-506'], null, 'tl'));
  const canvas = el('canvas', 'hs-sakura');
  canvas.setAttribute('aria-hidden', 'true');
  panel.append(stage, skipBtn, canvas);

  const timers = [];
  let stopSakura = null;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    stopSakura?.();
    onDone();
  };
  skipBtn.addEventListener('click', finish);
  // sec：從現在起幾秒後（在其他時間點的處理中呼叫時，以那個時間點起算）
  const at = (sec, fn) => timers.push(setTimeout(() => { if (!done) fn(); }, sec * 1000));

  // 0 秒：旅程結束
  const title = titleOf(strings, result);
  stage.append(title);
  animate(title, [{ transform: 'scale(0.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 700, easing: 'ease-out' });

  // 2 秒：成就獎賞卡逐張翻開，得獎組的圓章飛入。之後標題縮小，讓 5 組的名次放得進 1280×720
  at(2, () => {
    title.classList.add('is-small');
    const sec = el('div', 'hs-sec');
    sec.append(bi('h2', strings['H-502'], null, 'hs-h'));
    const row = el('div', 'hs-cards');
    sec.append(row);
    stage.replaceChildren(title, sec);
    AWARD_KEYS.forEach((k, i) => {
      at(i * 1.3, () => {
        const card = el('div', 'hs-card');
        card.append(bi('div', awardNames[k] ?? { zh: k, ja: k }, null, 'hs-card-name'));
        const winners = el('div', 'hs-card-winners');
        const list = result.awards[k] ?? [];
        if (list.length) for (const w of list) winners.append(teamSeal(w));
        else winners.append(bi('span', strings['H-503'], null, 'hs-none'));
        card.append(winners);
        row.append(card);
        animate(card, [{ transform: 'rotateY(90deg)', opacity: 0 }, { transform: 'rotateY(0)', opacity: 1 }], { duration: 500, easing: 'ease-out' });
        for (const s of winners.querySelectorAll('.team-seal')) {
          animate(s, [{ transform: 'translateY(-3rem) scale(1.8)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1 }],
            { duration: 600, delay: 350, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1.2)', fill: 'backwards' });
        }
      });
    });
  });

  // 8 秒：捐獻排名（鈴聲）
  at(8, () => {
    play('suzu');
    const sec = el('div', 'hs-sec');
    sec.append(bi('h2', strings['H-504'], null, 'hs-h'));
    const entries = Object.entries(result.donation).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]);
    if (entries.length) {
      const ol = el('ol', 'hs-donation');
      for (const [team, p] of entries) {
        const li = el('li');
        li.append(teamLabel(strings, team, 'team-label hs-team'), bi('span', strings['P-308'], { n: p }, 'hs-gain tl'));
        ol.append(li);
      }
      sec.append(ol);
      animate(ol, [{ opacity: 0, transform: 'translateY(1rem)' }, { opacity: 1, transform: 'translateY(0)' }], { duration: 600 });
    } else {
      sec.append(bi('p', strings['H-503'], null, 'hs-none'));
    }
    stage.replaceChildren(title, sec);
  });

  // 11 秒：名次由後往前揭曉（H-505），第 1 名時櫻吹雪
  at(11, () => {
    const sec = el('div', 'hs-sec');
    sec.append(bi('h2', strings['H-505'], null, 'hs-h'));
    const ol = el('ol', 'hs-ranking');
    sec.append(ol);
    stage.replaceChildren(title, sec);
    const rows = [...result.rows].reverse(); // 由後往前
    const step = Math.min(1, 4 / Math.max(1, rows.length));
    rows.forEach((r, i) => {
      at(i * step, () => {
        const li = el('li', r.rank === 1 ? 'is-first' : '');
        li.append(bi('span', strings['P-716'], { n: r.rank }, 'hs-rank tl'), teamLabel(strings, r.team, 'team-label hs-team'));
        const total = el('span', 'hs-num');
        total.textContent = String(r.total);
        li.append(total);
        ol.prepend(li); // 後揭曉的名次較前，放在上面
        animate(li, [{ opacity: 0, transform: 'translateX(-2rem)' }, { opacity: 1, transform: 'translateX(0)' }], { duration: 500, easing: 'ease-out' });
        if (r.rank === 1 && !stopSakura) {
          play('taiko');
          stopSakura = sakura(canvas, 5000);
        }
      });
    });
  });

  // 16 秒：分數明細表
  at(16, finish);

  return { panel, skip: finish };
}
