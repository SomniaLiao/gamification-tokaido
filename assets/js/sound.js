// 音效（規格書第 5.6 節，D-18、D-30）。
// Web Audio API 即時合成，不使用音效檔。音色方向為「可愛的電子音」：
// 拍子木、鈴、小判沿用實機測試一的試聽頁參數，太鼓為 D-30 定案的 B 版「加強一聲」。
// 靜音設定記在 localStorage 的 tkd.sound（計分頁與主控頁共用）。文字一律以 textContent 寫入

import { appendBilingual, attributeText, LANG_EVENT } from './i18n.js';
import { readText, writeText } from './storage.js';

const SOUND_KEY = 'tkd.sound'; // 'off' 為靜音，其他（含沒有值）為開啟：預設開啟（D-18）
const MASTER_GAIN = 0.8;

let ctx = null;
let master = null;
const buttons = new Set(); // 頁首的切換按鈕（同一頁可能有一個以上）

/** 目前是否靜音 */
export function isMuted() {
  return readText('local', SOUND_KEY) === 'off';
}

/** 切換靜音，並更新頁上所有的按鈕 */
export function setMuted(muted) {
  writeText('local', SOUND_KEY, muted ? 'off' : 'on');
  buttons.forEach(updateButton);
}

/**
 * 建立並恢復 AudioContext。iPhone 只允許在使用者點擊的當下解鎖，
 * 所以由「開始」畫面的按鈕呼叫（第 5.6 節第四點）。不支援 Web Audio 時回傳 false，頁面照常使用
 */
export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = MASTER_GAIN;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  } catch {
    return false;
  }
}

// ---------- 合成的零件 ----------

/** 一個音：波形、起始與結束頻率（滑音）、長度、音量、延遲（秒） */
function tone(type, f0, f1, dur, gain, at = 0) {
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  // 很短的起音與指數衰減：避免喀一聲的雜音
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.03);
}

/** 帶通濾波的短促雜訊：太鼓的「敲擊」 */
function noise(freq, dur, gain, at = 0) {
  const t = ctx.currentTime + at;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t);
  src.stop(t + dur + 0.02);
}

// ---------- 四種音色 ----------

const SOUNDS = {
  // 拍子木（輪到你們）：兩聲短促的高音
  hyoshigi: () => {
    tone('square', 1568, 1568, 0.07, 0.12, 0);
    tone('triangle', 3136, 3136, 0.04, 0.05, 0);
    tone('square', 1760, 1760, 0.07, 0.12, 0.14);
    tone('triangle', 3520, 3520, 0.04, 0.05, 0.14);
  },
  // 鈴（捐獻）：兩組明亮的鈴聲，長尾音
  suzu: () => {
    tone('sine', 1760, 1760, 0.8, 0.12, 0);
    tone('sine', 2637, 2637, 0.5, 0.05, 0);
    tone('sine', 1976, 1976, 0.8, 0.10, 0.12);
    tone('sine', 2960, 2960, 0.5, 0.04, 0.12);
  },
  // 太鼓（蓋章、抵達旅館）：D-30 的 B 版。帶通 1400 赫茲的短促雜訊（0.04 秒），
  // 主體為 180 赫茲降到 90 赫茲的正弦波（0.7 秒），疊上兩倍與三倍的泛音
  taiko: () => {
    noise(1400, 0.04, 0.35, 0);
    tone('sine', 180, 90, 0.7, 0.5, 0);
    tone('sine', 360, 180, 0.5, 0.18, 0);
    tone('sine', 540, 270, 0.35, 0.08, 0);
  },
  // 小判（得分）：像遊戲中拿到金幣的兩音
  koban: () => {
    tone('square', 988, 988, 0.08, 0.1, 0);
    tone('square', 1319, 1319, 0.35, 0.1, 0.08);
  },
};

/**
 * 播放音效。靜音、還沒解鎖（沒有按「開始」）、瀏覽器不支援時不發聲。
 * delay：延遲幾秒（主控頁的事件音之後接拍子木，D-171）
 */
export function play(name, delay = 0) {
  if (isMuted() || !ctx || ctx.state !== 'running' || !SOUNDS[name]) return;
  try {
    if (delay > 0) setTimeout(() => SOUNDS[name](), delay * 1000);
    else SOUNDS[name]();
  } catch {
    // 合成失敗（極少見）時不影響畫面
  }
}

/** 震動（輪到你們的輔助，第 5.6 節第五點）。靜音時不震動，不支援時略過 */
export function vibrate(pattern) {
  if (isMuted()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // iPhone 與部分瀏覽器不支援
  }
}

// ---------- 頁首的切換按鈕 ----------

function updateButton({ button, strings }) {
  const muted = isMuted();
  // 同時顯示圖示與文字（UI-20「🔊 音效」、UI-21「🔇 靜音」）。按鈕的名稱固定為 UI-25「切換音效」，
  // 開或關以 aria-pressed 表示：報讀軟體讀「切換音效，已按下」
  // 中日並列時上下兩行（不用 .tl 排成一行）：計分頁 375px 寬時，頁首的組名、記錄員、按鈕才放得進同一列
  const label = document.createElement('span');
  label.className = 'sound-btn-label';
  appendBilingual(label, strings[muted ? 'UI-21' : 'UI-20']);
  button.replaceChildren(label);
  button.setAttribute('aria-pressed', String(!muted));
  button.setAttribute('aria-label', attributeText(strings['UI-25']));
}

/** 頁首的「🔊 音效／🔇 靜音」按鈕（第 5.6 節第二點）。計分頁與主控頁共用 */
export function createSoundButton(strings, className = 'tool-btn sound-btn') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  const entry = { button, strings };
  buttons.add(entry);
  updateButton(entry);
  button.addEventListener('click', () => {
    const next = !isMuted();
    setMuted(next);
    // 從靜音切回音效時順便解鎖（按鈕的點擊本身也算使用者的操作），並發一聲小判讓人知道已開啟
    if (!next && unlock()) play('koban');
  });
  // 語言改變時更新文字
  document.addEventListener(LANG_EVENT, () => updateButton(entry));
  return button;
}

// 另一個分頁（例如同一台電腦開著計分頁與主控頁）切換時，這一頁的按鈕跟著更新
window.addEventListener('storage', (event) => {
  if (event.key === SOUND_KEY) buttons.forEach(updateButton);
});
