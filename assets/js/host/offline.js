// 主控頁：離線模式的手動輸入總分（規格書第 11.7 節）。
// 伺服器連續 60 秒連不上時，取代路線的區域（D-163）。各組一列，老師依各組計分頁上的總分代為輸入。
// 輸入的值只放在記憶體中，不寫回伺服器、不存進瀏覽器，重新整理後清除（D-25）。文字一律以 textContent 寫入

import { appendBilingual } from '../i18n.js';
import { teamLabel } from '../play/join.js';

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** 只留數字，最多 3 位（0 至 999）。中日文輸入法打出的全形數字（０至９）先轉成半形 */
function cleanTotal(text) {
  return String(text)
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\D/g, '')
    .slice(0, 3);
}

/**
 * 手動輸入總分的表格。
 * order：各組的出發順序。values：Map（組 → 輸入的文字），由呼叫端保存，
 * 恢復連線後再次離線時帶回原本輸入的值（D-164）
 */
export function offlineView(strings, { order, values }) {
  const panel = el('section', 'host-offline');
  panel.setAttribute('aria-labelledby', 'host-offline-title');
  const title = el('h2', 'host-section-title');
  title.id = 'host-offline-title';
  appendBilingual(title, strings['E-105']);

  const table = el('table', 'offline-table');
  const head = table.createTHead().insertRow();
  // 組名欄沒有標題文字：表頭只放總分（H-702），組名欄的表頭留空給報讀軟體略過
  head.append(el('td'));
  const totalHead = el('th');
  totalHead.scope = 'col';
  totalHead.id = 'offline-total-head';
  appendBilingual(totalHead, strings['H-702']);
  head.append(totalHead);

  const body = table.createTBody();
  for (const team of order) {
    const row = body.insertRow();
    const name = el('th');
    name.scope = 'row';
    name.id = `offline-team-${team}`;
    name.append(teamLabel(strings, team));
    const cell = el('td');
    const input = el('input', 'offline-input');
    input.type = 'text';
    // 手機與平板跳出數字鍵盤。不用 type="number"：避免捲動滑鼠滾輪時數字被改掉
    input.inputMode = 'numeric';
    input.autocomplete = 'off';
    // 不設 maxLength：貼上「1a2-34」時瀏覽器會先截成 3 個字元再去掉非數字，只剩 12。改由 cleanTotal 去掉非數字後再取 3 位
    // 報讀軟體讀「組名 總分」
    input.setAttribute('aria-labelledby', `${name.id} offline-total-head`);
    input.value = values.get(team) ?? '';
    const apply = () => {
      const text = cleanTotal(input.value);
      if (text !== input.value) input.value = text;
      if (text) values.set(team, text);
      else values.delete(team);
    };
    // 中日文輸入法組字中（全形數字還沒確定）不改寫欄位：組字中改掉的話，
    // 輸入法確定時會再送一次同樣的字，按「７」變成「77」。確定之後（compositionend）再整理
    input.addEventListener('input', (event) => {
      if (event.isComposing) return;
      apply();
    });
    input.addEventListener('compositionend', apply);
    cell.append(input);
    row.append(name, cell);
  }
  panel.append(title, table);
  return panel;
}
