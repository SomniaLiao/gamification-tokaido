// 動畫（規格書第 5.5 節，D-18、D-30）。
// 使用 Web Animations API（element.animate），不使用動畫套件。不寫行內 style 屬性（第 12.1 節第二點）。
// 系統設定為減少動態效果時，所有移動、縮放都不做，元素直接以最後的樣子顯示（D-113）。
// CSS 的 @media (prefers-reduced-motion) 管不到 element.animate，所以這裡另外判斷

/** 系統設定是否為減少動態效果 */
export function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** 執行動畫。減少動態效果、元素不在頁面上、瀏覽器不支援時不做，回傳 null */
function run(el, keyframes, options) {
  if (!el || !el.isConnected || reducedMotion() || typeof el.animate !== 'function') return null;
  try {
    return el.animate(keyframes, { fill: 'none', ...options });
  } catch {
    return null;
  }
}

/** 得分的框彈出：由小放大、稍微超過再回到原來的大小 */
export function popIn(el) {
  return run(el, [
    { transform: 'scale(0.6)', opacity: 0 },
    { transform: 'scale(1.08)', opacity: 1, offset: 0.6 },
    { transform: 'scale(1)', opacity: 1 },
  ], { duration: 420, easing: 'ease-out' });
}

/** 數字跳動：往上跳一下再落回 */
export function bump(el, delay = 0) {
  return run(el, [
    { transform: 'translateY(0) scale(1)' },
    { transform: 'translateY(-0.35em) scale(1.18)', offset: 0.4 },
    { transform: 'translateY(0) scale(1)' },
  ], { duration: 520, delay, easing: 'ease-out' });
}

/** 小判飛入：從右下方旋轉著飛到原位 */
export function coinFly(el, delay = 0) {
  return run(el, [
    { transform: 'translate(3em, 2.5em) rotate(-200deg) scale(0.4)', opacity: 0 },
    { transform: 'translate(0, 0) rotate(0) scale(1)', opacity: 1 },
  ], { duration: 560, delay, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1.2)', fill: 'backwards' });
}

/** 宿場印章蓋下：從大而透明壓下來，落定時稍微回彈 */
export function stampDown(el, delay = 0) {
  return run(el, [
    { transform: 'scale(2.4) rotate(-18deg)', opacity: 0 },
    { transform: 'scale(0.92) rotate(-8deg)', opacity: 1, offset: 0.7 },
    { transform: 'scale(1) rotate(-8deg)', opacity: 1 },
  ], { duration: 480, delay, easing: 'ease-in', fill: 'backwards' });
}

/** 主控頁的分數跳動：投影時要看得到，跳兩下（約 1 秒，D-172） */
export function bumpTwice(el) {
  return run(el, [
    { transform: 'translateY(0) scale(1)' },
    { transform: 'translateY(-0.3em) scale(1.25)', offset: 0.2 },
    { transform: 'translateY(0) scale(1)', offset: 0.45 },
    { transform: 'translateY(-0.18em) scale(1.12)', offset: 0.65 },
    { transform: 'translateY(0) scale(1)' },
  ], { duration: 1000, easing: 'ease-out' });
}

/** 列的底色閃一下（主控頁得分的組，D-172）。顏色由 CSS 的 .bar-flash 決定，這裡只改透明度 */
export function glow(el) {
  return run(el, [
    { opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.55 }, { opacity: 0 },
  ], { duration: 1500, easing: 'ease-out' });
}

/** 主控頁的旅館印章：投影時要看得到，從 3.5 倍大壓下來（約 0.9 秒，D-172） */
export function stampDownBig(el) {
  return run(el, [
    { transform: 'scale(3.5) rotate(-20deg)', opacity: 0 },
    { transform: 'scale(3.5) rotate(-20deg)', opacity: 0.9, offset: 0.25 },
    { transform: 'scale(0.9) rotate(-4deg)', opacity: 1, offset: 0.75 },
    { transform: 'scale(1) rotate(0)', opacity: 1 },
  ], { duration: 900, easing: 'ease-in', fill: 'backwards' });
}

/** 朱色的外框閃一圈（主控頁抵達旅館時，路線上那間旅館的方形印章，D-172） */
export function ring(el) {
  return run(el, [
    { boxShadow: '0 0 0 0 rgb(235 97 1 / 0.9)' },
    { boxShadow: '0 0 0 0.6rem rgb(235 97 1 / 0)' },
  ], { duration: 900, iterations: 2, easing: 'ease-out' });
}

/** 浮出後淡出（主控頁的「+N 分」，D-172）。動畫結束後由呼叫端移除元素 */
export function floatOut(el, delay = 0) {
  return run(el, [
    { transform: 'translateY(0.4em)', opacity: 0 },
    { transform: 'translateY(0)', opacity: 1, offset: 0.2 },
    { transform: 'translateY(-0.2em)', opacity: 1, offset: 0.75 },
    { transform: 'translateY(-0.9em)', opacity: 0 },
  ], { duration: 2400, delay, easing: 'ease-out', fill: 'forwards' });
}

/** 外框閃動（主控頁輪到的組，第 11.3 節第四點）。減少動態效果時只留外框（CSS 負責） */
export function blink(el) {
  return run(el, [
    { opacity: 1 }, { opacity: 0.25 }, { opacity: 1 },
  ], { duration: 1100, iterations: Infinity, easing: 'ease-in-out' });
}
