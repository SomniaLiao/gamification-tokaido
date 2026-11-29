// Service Worker：斷網時重新整理計分頁也能打開（D-142）。
// 網路優先：連得上時一律從網路下載最新版，並更新存下的檔案。連不上時才改用存下的檔案。
// 只處理 repo 路徑內的 GET 請求。Apps Script（script.google.com）的請求不經過這裡，也不存下。
// 存檔以路徑為準，拿掉網址參數（房間碼、自訂的 Apps Script 網址），每個檔案只存一份

// 一般改版時不必改這個名稱：網路優先，連得上時存下的檔案會被新版覆蓋。
// 存檔的方式改變時才改名，啟用時刪除舊的（v1 的鍵含網址參數，v2 改以路徑為準）
const CACHE = 'tkd-play-v2';

self.addEventListener('install', () => {
  // 新版的 Service Worker 不等舊分頁關閉，直接啟用
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // 清除以前版本的快取（名稱改過時）
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('tkd-play-') && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// 作用範圍：sw.js 所在的資料夾，也就是 repo 的路徑（GitHub Pages 上為 /gamification-tokaido/）
const BASE = new URL('./', self.location.href);
// 不存下的路徑：測試頁、暫存檔、檢查頁（只存正式頁面與它們用到的檔案）
const SKIP = ['tests/', 'tmp/', 'check.html'];

/**
 * 存檔用的鍵：同網站、在 repo 路徑內、不是測試頁時，回傳拿掉參數與 # 的網址。其他回傳 null
 */
function cacheKey(url) {
  try {
    const u = new URL(url, self.location.href);
    if (u.origin !== BASE.origin || !u.pathname.startsWith(BASE.pathname)) return null;
    const rel = u.pathname.slice(BASE.pathname.length);
    if (SKIP.some((p) => rel.startsWith(p))) return null;
    return u.origin + u.pathname;
  } catch {
    return null;
  }
}

/**
 * 頁面第一次載入時，Service Worker 還沒啟用，那些檔案不會經過這裡。
 * 所以頁面註冊完成後，把自己用到的檔案清單送過來，這裡逐一下載存下
 */
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'cache' || !Array.isArray(data.urls)) return;
  const keys = [...new Set(data.urls.filter((u) => typeof u === 'string').map(cacheKey).filter(Boolean))].slice(0, 200);
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const key of keys) {
      try {
        // 以拿掉參數的網址下載，存下的內容與網址參數無關
        const res = await fetch(key, { cache: 'no-cache' });
        if (res.ok) await cache.put(key, res);
      } catch {
        // 單一檔案失敗不影響其他檔案
      }
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const key = req.method === 'GET' ? cacheKey(req.url) : null;
  if (!key) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      // 成功的回應存一份（以路徑為準），下次斷網時使用
      if (res.ok) await cache.put(key, res.clone());
      return res;
    } catch (err) {
      // 連不上：改用存下的檔案。網址的參數（?room=）不同也是同一份
      const hit = await cache.match(key);
      if (hit) return hit;
      throw err;
    }
  })());
});
