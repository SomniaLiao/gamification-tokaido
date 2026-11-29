// Service Worker：斷網時重新整理計分頁也能打開（D-142）。
// 網路優先：連得上時一律從網路下載最新版，並更新存下的檔案。連不上時才改用存下的檔案。
// 只處理同一個網站的 GET 請求。Apps Script（script.google.com）的請求不經過這裡，也不存下來

// 改版時不必改這個名稱：網路優先，連得上時存下的檔案會被新版覆蓋
const CACHE = 'tkd-play-v1';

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

/** 同一個網站的檔案才處理 */
function sameOrigin(url) {
  try {
    return new URL(url, self.location.href).origin === self.location.origin;
  } catch {
    return false;
  }
}

/**
 * 頁面第一次載入時，Service Worker 還沒啟用，那些檔案不會經過這裡。
 * 所以頁面註冊完成後，把自己用到的檔案清單送過來，這裡逐一下載存下
 */
self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.type !== 'cache' || !Array.isArray(data.urls)) return;
  const urls = data.urls.filter((u) => typeof u === 'string' && sameOrigin(u)).slice(0, 200);
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const u of urls) {
      try {
        const res = await fetch(u, { cache: 'no-cache' });
        if (res.ok) await cache.put(u, res);
      } catch {
        // 單一檔案失敗不影響其他檔案
      }
    }
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !sameOrigin(req.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      // 成功的回應存一份，下次斷網時使用
      if (res.ok) await cache.put(req, res.clone());
      return res;
    } catch (err) {
      // 連不上：改用存下的檔案。網址的參數（?room=）不同也視為同一個頁面
      const hit = await cache.match(req) ?? await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
