// 計分頁：概念的即時標籤（規格書第 10.6.4 節第三點、第 8.9 節，D-48）。
// 設定為「即時＋旅館整理」時，得分動畫之後從畫面右側滑入「💡 概念名稱」（H-345，D-175），
// 停留 5 秒後淡出。點一下展開兩句說明（concepts.json 的 short），再點一下收合。沒有音效。
// 展開時不計時，收合後 5 秒淡出（D-177）。位置固定在畫面右下、〔☰ 選單〕的上方（D-178）。
// 減少動態效果時以淡入代替滑入（D-113）。文字一律以 textContent 寫入

import { appendBilingual, attributeText, LANG_EVENT } from '../i18n.js';
import { reducedMotion } from '../motion.js';

const STAY_MS = 5000;

let current = null; // 目前顯示中的標籤：{ box, timer }

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

/** 收起目前的標籤（淡出後移除） */
function dismiss(entry, fade = true) {
  if (!entry) return;
  // 還在等得分動畫（尚未放進頁面）時也要取消，否則稍後仍會出現
  clearTimeout(entry.timer);
  if (current === entry) current = null;
  if (!entry.box.isConnected) return;
  const remove = () => entry.box.remove();
  if (!fade || reducedMotion() || typeof entry.box.animate !== 'function') {
    remove();
    return;
  }
  const a = entry.box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: 'ease-in', fill: 'forwards' });
  a.onfinish = remove;
  a.oncancel = remove;
  // 分頁在背景時瀏覽器會暫停動畫，onfinish 不會觸發：時間到了就直接移除
  setTimeout(remove, 450);
}

/**
 * 顯示即時標籤。concept：concepts.json 的一則 { id, name, short }。
 * delay：等得分動畫播完再滑入（毫秒）
 */
export function showConceptLabel(strings, concept, delay = 0) {
  if (!concept) return;
  // 同時只有一則：新的取代舊的
  dismiss(current, false);

  const box = el('div', 'concept-label');
  box.setAttribute('role', 'status'); // 報讀軟體讀出出現的概念，不搶焦點
  const button = el('button', 'concept-label-btn');
  button.type = 'button';
  button.setAttribute('aria-expanded', 'false');
  const name = el('span', 'tl');
  appendBilingual(name, strings['H-345'], 'span', { name: concept.name });
  button.append(name);
  // 「點一下看說明」（P-391）：給報讀軟體與滑鼠停留時的提示
  const hint = () => {
    const text = attributeText(strings['P-391']);
    button.title = text;
    button.setAttribute('aria-description', text);
  };
  hint();
  const detail = el('p', 'concept-label-short');
  appendBilingual(detail, concept.short);
  detail.hidden = true;
  box.append(button, detail);

  const entry = { box, timer: null };
  const schedule = () => {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => dismiss(entry), STAY_MS);
  };
  button.addEventListener('click', () => {
    const open = detail.hidden;
    detail.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    // 展開時不計時，學生讀說明時不會突然消失。收合後 5 秒淡出（D-177）
    if (open) clearTimeout(entry.timer);
    else schedule();
  });
  const onLang = () => {
    if (!box.isConnected) document.removeEventListener(LANG_EVENT, onLang);
    else hint();
  };
  document.addEventListener(LANG_EVENT, onLang);

  current = entry;
  const show = () => {
    if (current !== entry) return;
    document.body.append(box);
    if (!reducedMotion() && typeof box.animate === 'function') {
      // 從畫面右側滑入
      box.animate([
        { transform: 'translateX(110%)', opacity: 0 },
        { transform: 'translateX(0)', opacity: 1 },
      ], { duration: 450, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' });
    } else if (typeof box.animate === 'function') {
      // 減少動態效果：不移動，只淡入（第 10.6.4 節第三點）
      box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    }
    schedule();
  };
  if (delay > 0) entry.timer = setTimeout(show, delay);
  else show();
}

/** 換房間、離開遊戲畫面時收起 */
export function hideConceptLabel() {
  dismiss(current, false);
}
