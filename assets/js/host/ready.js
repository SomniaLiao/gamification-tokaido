// 主控頁：準備中的畫面（規格書第 11.2 節）。
// 大的 QR Code（Canvas 逐格繪製，邊長至少 360px，四周留白至少 4 格）、房間碼大字、已加入的組。
// 文字一律以 textContent 寫入

import { appendBilingual, attributeText, LANG_EVENT } from '../i18n.js';
import { drawQrCode } from '../../vendor/qrcode-wrap.js';
import { teamLabel } from '../play/join.js';

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/**
 * 學生掃描後開啟的網址：play.html 的完整網址加 ?room=房間碼。
 * 使用其他教師的網址時另加 &api= 與編碼後的網址（D-36、D-44）
 */
export function joinUrl(room, customApi) {
  const url = new URL('play.html', location.origin + location.pathname);
  let text = `${url.href}?room=${encodeURIComponent(room)}`;
  if (customApi) text += `&api=${encodeURIComponent(customApi)}`;
  return text;
}

/**
 * 〔複製加入網址〕（P4-2）：無法掃描 QR Code 的電腦，由教師把加入網址貼到課程平台或班級群組。
 * 網址很長，投影出來無法照著輸入，所以用複製的方式。按鈕 H-209，成功 H-210，失敗 H-211，文字框的屬性 H-212。
 * getUrl 在按下時才取網址，房間碼與伺服器改變時不必重建
 */
function copyJoinBox(strings, getUrl) {
  const box = el('div', 'ready-copy');
  const button = el('button', 'btn');
  button.type = 'button';
  appendBilingual(button.appendChild(el('span', 'tl')), strings['H-209']);
  const status = el('p', 'ready-copy-status');
  status.setAttribute('role', 'status');
  box.append(button, status);

  const say = (id, isError) => {
    status.className = isError ? 'ready-copy-status is-error' : 'ready-copy-status';
    status.replaceChildren();
    appendBilingual(status, strings[id]);
  };

  button.addEventListener('click', async () => {
    const url = getUrl();
    try {
      await navigator.clipboard.writeText(url);
      say('H-210', false);
      box.querySelector('input')?.remove(); // 先前失敗時展開的文字框，成功後收起
    } catch {
      // 剪貼簿不可用或被拒：顯示唯讀的文字框並選取，讓教師自己複製
      say('H-211', true);
      let field = box.querySelector('input');
      if (!field) {
        field = el('input', 'ready-copy-field');
        field.type = 'text';
        field.readOnly = true;
        field.lang = 'en';
        field.spellcheck = false;
        const updateLabel = () => field.setAttribute('aria-label', attributeText(strings['H-212']));
        updateLabel();
        document.addEventListener(LANG_EVENT, updateLabel);
        box.append(field);
      }
      field.value = url; // value 不會被解讀為 HTML
      field.focus();
      field.select();
    }
  });
  return box;
}

/**
 * 準備中的畫面。回傳 { panel, redraw }：redraw 在視窗大小或顯示比例改變時重畫 QR Code
 * teams 為快照的 teams（依加入的先後排列）
 */
export function readyView(strings, { room, url, teams }) {
  const panel = el('section', 'ready');
  panel.setAttribute('aria-labelledby', 'ready-room');

  // ---------- QR Code ----------
  const figure = el('figure', 'ready-qr');
  const canvas = el('canvas', 'ready-qr-canvas');
  // Canvas 的內容是圖，以 role="img" 與替代文字（H-202）讓報讀軟體知道這是什麼
  canvas.setAttribute('role', 'img');
  const updateAlt = () => canvas.setAttribute('aria-label', attributeText(strings['H-202']));
  updateAlt();
  figure.append(canvas);

  // ---------- 房間碼與說明 ----------
  const side = el('div', 'ready-side');
  const code = el('p', 'ready-room');
  code.id = 'ready-room';
  code.textContent = room;
  const lead = el('p', 'ready-lead');
  appendBilingual(lead, strings['H-201']);

  // ---------- 已加入的組（P-117，計分頁的等待畫面也使用） ----------
  const joinedTitle = el('h2', 'ready-joined-title');
  appendBilingual(joinedTitle, strings['P-117']);
  const list = el('ul', 'ready-joined');
  for (const t of [...teams].sort((a, b) => a.joined - b.joined)) {
    const li = el('li');
    li.append(teamLabel(strings, t.team));
    list.append(li);
  }
  side.append(code, lead, copyJoinBox(strings, () => url), joinedTitle, list);
  panel.append(figure, side);

  function redraw() {
    // 畫不出來（套件未載入、網址太長）時不顯示 QR Code，只留房間碼，學生仍可手動輸入
    const info = drawQrCode(canvas, url);
    figure.hidden = info === null;
  }

  // 語言改變時更新替代文字。畫面換掉之後（panel 不在頁面上）就移除監聽
  const onLang = () => {
    if (!panel.isConnected) document.removeEventListener(LANG_EVENT, onLang);
    else updateAlt();
  };
  document.addEventListener(LANG_EVENT, onLang);

  return { panel, redraw };
}

/**
 * 頁首的〔QR〕（D-151）：遊戲中按下時放大顯示 QR Code 與房間碼，讓晚到的組加入。
 * 回傳 { button, dialog, open(room, url) }。按鈕的屬性為 H-111，標題 H-208，說明 H-201，替代文字 H-202，關閉 UI-18
 */
export function createQrDialog(strings) {
  const button = el('button', 'tool-btn');
  button.type = 'button';
  button.textContent = 'QR';
  button.setAttribute('aria-haspopup', 'dialog');
  const updateLabel = () => button.setAttribute('aria-label', attributeText(strings['H-111']));
  updateLabel();
  document.addEventListener(LANG_EVENT, updateLabel);

  const dialog = el('dialog', 'host-qr-dialog');
  dialog.setAttribute('aria-labelledby', 'host-qr-title');
  const inner = el('div', 'host-qr-inner');
  const title = el('h2', 'host-qr-title');
  title.id = 'host-qr-title';
  appendBilingual(title, strings['H-208']);
  const canvas = el('canvas', 'ready-qr-canvas');
  canvas.setAttribute('role', 'img');
  const updateAlt = () => canvas.setAttribute('aria-label', attributeText(strings['H-202']));
  updateAlt();
  document.addEventListener(LANG_EVENT, updateAlt);
  const figure = el('figure', 'ready-qr');
  figure.append(canvas);
  const side = el('div', 'ready-side');
  const code = el('p', 'ready-room');
  const lead = el('p', 'ready-lead');
  appendBilingual(lead, strings['H-201']);
  const close = el('button', 'btn host-settings-close');
  close.type = 'button';
  appendBilingual(close.appendChild(el('span', 'tl')), strings['UI-18']);
  // 遊戲中晚到、無法掃描的電腦也能用複製的網址加入
  side.append(code, lead, copyJoinBox(strings, () => current?.url ?? ''), close);
  inner.append(title, figure, side);
  dialog.append(inner);

  let current = null;
  const redraw = () => {
    if (!dialog.open || !current) return;
    figure.hidden = drawQrCode(canvas, current.url) === null;
  };
  close.addEventListener('click', () => dialog.close());
  // 點對話框外側（背景）時關閉。內容放在內層，點到對話框本身就是背景
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => button.focus());
  window.addEventListener('resize', () => requestAnimationFrame(redraw));

  return {
    button,
    dialog,
    /** 以目前的房間碼與加入網址開啟 */
    open(room, url) {
      current = { room, url };
      code.textContent = room;
      dialog.showModal();
      // 開啟之後才量得到 Canvas 的顯示大小
      redraw();
      close.focus();
    },
  };
}
