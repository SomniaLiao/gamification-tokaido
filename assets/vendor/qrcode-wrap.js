// qrcode-generator 的包裝模組（規格書第 2 節第二點、第 11.2 節、D-38）
//
// 套件原檔 qrcode-generator-2.0.4.js 不是 ES Module。host.html 先以一般的 <script> 載入原檔，
// 原檔在全域定義 qrcode 函式，這個模組再把它包成 ES Module 的函式匯出。
//
// 只使用套件「產生矩陣」的功能（addData、make、getModuleCount、isDark），
// 不使用它產生 HTML 字串、SVG、圖片標籤、data URL 的功能，也不使用它的 Canvas 繪製函式。
// 畫面上的 QR Code 一律由本模組以 Canvas 逐格繪製。

// QR Code 四周的留白至少 4 格，掃描器才能找到邊界（規格書第 11.2 節）
const MIN_QUIET_ZONE = 4;
// 投影時的最小邊長（CSS 像素，規格書第 11.2 節）。版面的實際大小由 host.css 決定
const MIN_CSS_SIZE = 360;
// 錯誤修正等級。M 約可容忍 15% 的損毀，投影的反光、摩爾紋也能讀，圖案又不會太密
const DEFAULT_LEVEL = 'M';
const LEVELS = ['L', 'M', 'Q', 'H'];

// 取得原檔定義的全域函式。呼叫時才讀取，載入順序不同也不會出錯
function getLibrary() {
  const lib = globalThis.qrcode;
  return typeof lib === 'function' ? lib : null;
}

// 套件是否已載入。host.html 用來判斷要不要顯示 QR Code
export function isQrAvailable() {
  return getLibrary() !== null;
}

// 由文字產生 QR Code 的矩陣。
// 成功時回傳 { size, isDark(row, col) }，失敗時回傳 null（套件未載入、文字不合格、內容太長）。
export function makeQrMatrix(text, level = DEFAULT_LEVEL) {
  const lib = getLibrary();
  if (!lib) return null;
  // 只接受可見的 ASCII 字元。套件預設的轉換只取每個字元的低 8 位元，
  // 中文等字元會被截斷成錯的內容。網址的參數都先經過 encodeURIComponent，所以只會有 ASCII
  if (typeof text !== 'string' || text.length === 0 || !/^[\x21-\x7e]+$/.test(text)) return null;
  if (!LEVELS.includes(level)) return null;

  let qr;
  try {
    // 型號 0 代表由套件依內容長度自動選擇最小的尺寸
    qr = lib(0, level);
    qr.addData(text, 'Byte');
    qr.make();
  } catch {
    // 內容超過 QR Code 的容量時，套件會丟出錯誤
    return null;
  }

  const size = qr.getModuleCount();
  // 複製成自己的陣列，之後不再呼叫套件，避免外部改到套件內部的狀態
  const cells = new Uint8Array(size * size);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      cells[row * size + col] = qr.isDark(row, col) ? 1 : 0;
    }
  }
  return Object.freeze({
    size,
    isDark(row, col) {
      if (row < 0 || col < 0 || row >= size || col >= size) return false;
      return cells[row * size + col] === 1;
    },
  });
}

// 在 Canvas 上畫出 QR Code。
// 顯示的大小（CSS 像素）由樣式決定，這裡依顯示大小與螢幕的像素密度設定 Canvas 的實際像素，
// 每一格都是整數像素，投影放大時格子邊緣也保持清楚。
// 每格的像素取整數後剩下的空間全部加在留白，所以留白一定大於等於 4 格。
// 成功時回傳 { size, cellPx, quietZonePx, cssSize }，失敗時回傳 null，Canvas 保持空白。
export function drawQrCode(canvas, text, options = {}) {
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const level = options.level || DEFAULT_LEVEL;
  // 留白可以加大，不能小於 4 格
  const quietZone = Math.max(MIN_QUIET_ZONE, Number(options.quietZone) || 0);
  // 深色與淺色固定為黑白：深色模式下也維持白底黑格，掃描最穩定
  const dark = options.dark || '#000000';
  const light = options.light || '#ffffff';

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const matrix = makeQrMatrix(text, level);
  if (!matrix) {
    clearCanvas(canvas, ctx);
    return null;
  }

  // 顯示大小：樣式尚未套用（寬度為 0）時以最小邊長代替
  const cssSize = canvas.clientWidth > 0 ? canvas.clientWidth : MIN_CSS_SIZE;
  const ratio = globalThis.devicePixelRatio > 0 ? globalThis.devicePixelRatio : 1;
  const devicePx = Math.round(cssSize * ratio);
  const modules = matrix.size + quietZone * 2;
  const cellPx = Math.floor(devicePx / modules);
  if (cellPx < 1) {
    // 畫面太小，每格不到 1 像素，畫出來也無法掃描
    clearCanvas(canvas, ctx);
    return null;
  }
  // 圖案置中，左右上下的留白相同
  const offset = Math.floor((devicePx - cellPx * matrix.size) / 2);

  canvas.width = devicePx;
  canvas.height = devicePx;
  // 重設寬高會清空 Canvas，接著先鋪滿淺色（含留白），再畫深色格
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, devicePx, devicePx);
  ctx.fillStyle = dark;
  for (let row = 0; row < matrix.size; row += 1) {
    // 同一列連續的深色格合併成一個長方形，減少繪製次數，也不會在格子之間留下細縫
    let col = 0;
    while (col < matrix.size) {
      if (!matrix.isDark(row, col)) {
        col += 1;
        continue;
      }
      const start = col;
      while (col < matrix.size && matrix.isDark(row, col)) col += 1;
      ctx.fillRect(offset + start * cellPx, offset + row * cellPx, (col - start) * cellPx, cellPx);
    }
  }
  return { size: matrix.size, cellPx, quietZonePx: offset, cssSize };
}

// 清空 Canvas（失敗時使用，不留下舊的 QR Code，避免學生掃到過時的網址）
function clearCanvas(canvas, ctx) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}
