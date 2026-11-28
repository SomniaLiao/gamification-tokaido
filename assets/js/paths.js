// 網址、內部路徑與編號格式的驗證（規格書第 7.8、7.9、12.4 節）。
// 說明頁、計分頁、主控頁、檢查頁共用這份規則。

// ---------- 外部網址 ----------

// 只接受 https 開頭。合格時回傳網址，不合格時回傳 null
export function safeExternalUrl(value) {
  if (typeof value !== 'string' || !value.startsWith('https://')) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

// ---------- Apps Script 網址（第 12.4 節） ----------

const APPS_SCRIPT_PATH = /^\/macros\/s\/[A-Za-z0-9_-]{20,120}\/exec$/;

// 合格時回傳正規化後的網址，不合格時回傳 null。
// 不接受 /macros/u/數字/s/ 的多帳號轉址形式（D-33），也不接受 search 與 hash
export function safeAppsScriptUrl(value) {
  if (typeof value !== 'string') return null;
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.host !== 'script.google.com') return null;
  if (url.username || url.password || url.search || url.hash) return null;
  if (!APPS_SCRIPT_PATH.test(url.pathname)) return null;
  return url.origin + url.pathname;
}

// ---------- 內部路徑（第 7.8 節） ----------

// 內部路徑只接受 content/ 與 assets/。〔複製程式〕讀取的程式檔、教師頁連到的主控畫面另外列出（D-90、D-115）
const ALLOWED_PREFIXES = ['content/', 'assets/'];
const ALLOWED_FILES = ['gas/tokaido.gs', 'index.html', 'host.html'];

// 合格時回傳原字串，不合格時回傳 null
export function safeInternalPath(value) {
  if (typeof value !== 'string') return null;
  // 只允許這些字元，同時排除冒號、反斜線、百分號編碼與換行。
  // 瀏覽器會把 %2e%2e 視為 ..，也會略過網址中的換行，只檢查 .. 擋不住
  if (!/^[A-Za-z0-9._/-]+$/.test(value)) return null;
  if (value.includes('..') || value.includes('//')) return null;
  if (ALLOWED_FILES.includes(value)) return value;
  const prefix = ALLOWED_PREFIXES.find((item) => value.startsWith(item));
  return prefix && value.length > prefix.length ? value : null;
}

// 頁內錨點：章（#g0 至 #g8）、落腳地圖鑑（#loc-…）、區塊編號
export function safeAnchor(value) {
  if (typeof value !== 'string') return null;
  return /^#[A-Za-z0-9-]{1,40}$/.test(value) ? value : null;
}

// ---------- 編號格式（第 7.9 節） ----------

const TEAMS = ['mizu', 'hai', 'midori', 'ki', 'murasaki'];
const ID_PATTERNS = {
  room: /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/,
  spot: /^[1-4]-[0-9]{2}$/,
  inn: /^INN-[0-4]$/,
  gate: /^GATE$/,
  souvenir: /^V[0-9]{2}$/,
  meal: /^M[0-9]{2}$/,
  concept: /^K0[1-8]$/,
  prompt: /^R-(0[1-4]|1[1-3])$/,
  record: /^[A-Za-z0-9_-]{22}$/,  // 22 字元的 base64url
  device: /^[A-Za-z0-9_-]{22}$/,
};

// 所有來自網址參數與伺服器回應的編號，使用前以這裡檢查，不符合時忽略
export function isValidId(kind, value) {
  if (typeof value !== 'string') return false;
  if (kind === 'team') return TEAMS.includes(value);
  const pattern = ID_PATTERNS[kind];
  return Boolean(pattern) && pattern.test(value);
}

export const TEAM_CODES = Object.freeze([...TEAMS]);
