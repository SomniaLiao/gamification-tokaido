// 朗讀（規格書第 6.5 節、D-51）。使用瀏覽器內建的語音合成，不使用音檔。

const root = document.documentElement;
let japaneseVoice = null;

// 瀏覽器的語音合成有多處發音錯誤，本版先隱藏全部朗讀按鈕（D-112）。
// 完工後的第一次改版改為播放預錄的音檔，屆時改寫本模組
const SPEECH_ENABLED = false;

function findJapaneseVoice() {
  const voices = window.speechSynthesis.getVoices();
  return voices.find((voice) => voice.lang.toLowerCase().startsWith('ja')) ?? null;
}

// 沒有日語語音時，html 的 data-speech 為 off，CSS 隱藏全部朗讀按鈕
function update() {
  japaneseVoice = findJapaneseVoice();
  root.dataset.speech = japaneseVoice ? 'on' : 'off';
}

export function initSpeech() {
  if (!SPEECH_ENABLED) {
    root.dataset.speech = 'off';
    return;
  }
  if (!('speechSynthesis' in window)) {
    root.dataset.speech = 'off';
    return;
  }
  update();
  // 部分瀏覽器的語音清單是之後才載入的
  window.speechSynthesis.addEventListener('voiceschanged', update);
}

// 朗讀不含讀音的日語原文。先 cancel，避免連續按時聲音重疊
export function speak(text) {
  if (!japaneseVoice) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ja-JP';
  utterance.voice = japaneseVoice;
  synth.speak(utterance);
}
