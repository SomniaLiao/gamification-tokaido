// localStorage 與 sessionStorage 的安全讀寫（規格書第 7.10 節）。
// 無痕模式、停用網站資料、App 內建瀏覽器時，存取 storage 可能直接丟出錯誤。
// 所以一律包在 try 與 catch 中，失敗時使用預設值，頁面照常運作。

function area(kind) {
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage;
  } catch {
    return null; // 連取得 storage 物件本身都可能失敗
  }
}

// 讀取字串。沒有值或讀取失敗時回傳 fallback
export function readText(kind, key, fallback = null) {
  try {
    const value = area(kind)?.getItem(key);
    return value === null || value === undefined ? fallback : value;
  } catch {
    return fallback;
  }
}

// 寫入字串。成功時回傳 true，呼叫的人可以依結果決定要不要提醒（例如 E-305）
export function writeText(kind, key, value) {
  try {
    const store = area(kind);
    if (!store) return false;
    store.setItem(key, String(value));
    return true;
  } catch {
    return false; // 容量已滿或不允許寫入
  }
}

export function remove(kind, key) {
  try {
    area(kind)?.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

// JSON 的讀寫。內容損壞時當作沒有值，不讓整頁停下
export function readJson(kind, key, fallback = null) {
  const text = readText(kind, key);
  if (text === null) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

export function writeJson(kind, key, value) {
  return writeText(kind, key, JSON.stringify(value));
}

// 列出某個開頭的全部鍵名（例如 tkd.journey.），用於清除過期的資料
export function keysWithPrefix(kind, prefix) {
  try {
    const store = area(kind);
    if (!store) return [];
    const keys = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key && key.startsWith(prefix)) keys.push(key);
    }
    return keys;
  } catch {
    return [];
  }
}
