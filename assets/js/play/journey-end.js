// 計分頁：旅程結束畫面（規格書第 10.10 節，P3-6）。房間已關閉時顯示。
// 本組的最終分數與「你們這一局遇到的詞」，按下前往說明頁的日語學習並標出這些詞（D-49、D-86）。
// 詞彙的文字取自 learn.json，一律以 textContent 寫入

import { appendBilingual } from '../i18n.js';

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/**
 * opts：{ total（最終分數）, words（learn.json 的詞彙，依顯示順序）, hl（hl 參數） }
 */
export function journeyEndView(strings, { total, words, hl }) {
  const box = el('section', 'journey-end');
  box.setAttribute('aria-labelledby', 'journey-title');
  const title = el('h1', 'journey-title');
  title.id = 'journey-title';
  appendBilingual(title, strings['P-901']);
  box.append(title);

  // 最終分數（P-902）
  const score = el('p', 'journey-score');
  const label = el('span', 'journey-score-label');
  appendBilingual(label, strings['P-902']);
  const value = el('span', 'journey-score-value');
  value.textContent = String(total);
  score.append(label, value);
  box.append(score);

  // 你們這一局遇到的詞（UI-49、P-903、P-904）
  if (words.length) {
    const sec = el('section', 'journey-words');
    const h = el('h2', 'journey-h');
    appendBilingual(h, strings['UI-49']);
    const note = el('p', 'card-note');
    appendBilingual(note, strings['P-903']);
    const list = el('ul', 'journey-word-list');
    for (const w of words) {
      const li = el('li');
      const ja = el('span', 'journey-word-ja');
      ja.lang = 'ja';
      ja.textContent = w.ja;
      const zh = el('span', 'journey-word-zh');
      zh.lang = 'zh-Hant-TW';
      zh.textContent = w.zh;
      li.append(ja, zh);
      list.append(li);
    }
    const a = el('a', 'btn btn-primary journey-link');
    // hl 只含固定格式的代碼（learn-words.js 產生），仍以 encodeURIComponent 處理
    a.href = `index.html#g6?hl=${encodeURIComponent(hl)}`;
    const label = el('span', 'tl'); // 雙語排成一行，與其他按鈕相同
    appendBilingual(label, strings['P-904']);
    a.append(label);
    sec.append(h, note, list, a);
    box.append(sec);
  }
  return box;
}
