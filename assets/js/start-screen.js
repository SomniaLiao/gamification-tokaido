// 「開始」畫面（規格書第 5.6 節第四點、第 10.1 節第五點，D-130）。
// iPhone 只允許在使用者點擊的當下發出聲音，所以每次載入頁面都先顯示這個畫面（D-170）。
// 按下〔開始〕時解鎖音效（sound.js 的 unlock），之後的畫面照常顯示。Esc 只關閉畫面（D-170 補註）。
// 計分頁與主控頁共用。文字：標題 UI-24、說明 UI-23、按鈕 UI-22。一律以 textContent 寫入

import { appendBilingual } from './i18n.js';
import { unlock } from './sound.js';

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/**
 * 顯示「開始」畫面。回傳 Promise，按下〔開始〕或按 Esc 關閉後完成。
 * 畫面以 <dialog> 的 showModal 顯示：後面的頁面照常載入與讀取伺服器，但點不到，
 * 焦點留在對話框內，報讀軟體也只讀對話框
 */
export function showStartScreen(strings) {
  const dialog = el('dialog', 'start-screen');
  dialog.setAttribute('aria-labelledby', 'start-screen-title');
  const inner = el('div', 'start-screen-inner');
  const title = el('h1', 'start-screen-title');
  title.id = 'start-screen-title';
  appendBilingual(title, strings['UI-24']);
  const text = el('p', 'start-screen-text');
  appendBilingual(text, strings['UI-23']);
  const button = el('button', 'btn btn-primary start-screen-btn');
  button.type = 'button';
  const label = el('span', 'tl');
  appendBilingual(label, strings['UI-22']);
  button.append(label);
  inner.append(title, text, button);
  dialog.append(inner);
  document.body.append(dialog);

  return new Promise((resolve) => {
    const close = () => {
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve();
    };
    // 〔開始〕的點擊（滑鼠、觸控，或 Tab 移到按鈕後按 Enter、空白鍵）是使用者的操作，當下解鎖音效
    button.addEventListener('click', () => {
      unlock();
      close();
    });
    // Esc：依 HTML 標準不算使用者操作，瀏覽器不允許在這時解鎖音效（D-170 補註）。
    // 只關閉畫面，之後在頁面上第一次點擊或按鍵時再解鎖
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      close();
      const later = (e) => {
        // Esc 再按一次也不算使用者的操作：繼續等下一次點擊或按鍵
        if (e.type === 'keydown' && e.key === 'Escape') return;
        unlock();
        document.removeEventListener('pointerdown', later, true);
        document.removeEventListener('keydown', later, true);
      };
      document.addEventListener('pointerdown', later, true);
      document.addEventListener('keydown', later, true);
    });
    dialog.showModal();
    button.focus();
  });
}
