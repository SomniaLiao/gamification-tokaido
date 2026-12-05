// 與 Apps Script 的通訊，全部集中在這裡（規格書第 9.2、9.7 節，D-14）。
// 不碰畫面：結果以回呼（callback）交給呼叫的頁面處理。
//
// 安全上的約定（規格書第 12.2、12.3 節）：
//   記錄員的身分字串與裝置代碼只放在 POST 的內容中，不出現在網址、console、錯誤訊息
//
// 為了能在 Node 中測試，計時器、fetch、document 等都從 deps 取得。
// 頁面使用 createApi()，測試時傳入假的 deps

import { readText, writeText, readJson, writeJson, remove } from './storage.js';
import { safeAppsScriptUrl, isValidId } from './paths.js';

// 讀取的間隔（毫秒，第 9.7 節）
export const POLL_INTERVAL = Object.freeze({ host: 2000, recorder: 3000, companion: 5000 });
// 寫入失敗後的重試間隔（秒，第 9.7 節第三點），之後每 60 秒
export const RETRY_SECONDS = Object.freeze([2, 4, 8, 16, 32, 60]);
// 寫入的請求逾時（第 9.2 節第三點）：record、draft、reflect、orphan、orphanDone
const TIMEOUT_MS = 10000;
// 讀取的請求逾時：輪詢（host、poll、state）與 readState、readHost。
// 伺服器重讀試算表時偶爾超過 10 秒，放寬為 20 秒，慢一點的回應不會被當成失敗（D-203、D-128 補註）
export const READ_TIMEOUT_MS = 20000;
// 加入與交接是一次性的寫入，伺服器常需要 5 至 10 秒，逾時放寬為 30 秒（D-128）
export const LONG_TIMEOUT_MS = 30000;
const STALL_FACTOR = 4;     // 讀取停滯：超過「間隔 × 4」沒有成功（第 9.7 節第二點）
// 保險：距離上一次拿到完整快照超過這個時間，下一次讀取不帶版本號（D-144）。
// 萬一版本號沒有更新，最多約 1 分鐘也會讀到新的內容
export const FULL_EVERY_MS = 60000;

// 可以重試的錯誤：網路錯誤、逾時、回應不是 JSON、伺服器忙碌、伺服器未預期的錯誤
const DRAFT_RETRIES = 3;     // 草稿送出失敗時最多連續補送的次數（D-167）
const RETRYABLE = new Set(['network', 'timeout', 'not_json', 'busy', 'error']);

export function createApi(deps = {}) {
  const env = {
    fetch: deps.fetch ?? ((...args) => globalThis.fetch(...args)),
    setTimeout: deps.setTimeout ?? ((fn, ms) => globalThis.setTimeout(fn, ms)),
    clearTimeout: deps.clearTimeout ?? ((id) => globalThis.clearTimeout(id)),
    now: deps.now ?? (() => Date.now()),
    document: deps.document ?? globalThis.document,
    window: deps.window ?? (typeof window === 'undefined' ? undefined : window),
    crypto: deps.crypto ?? globalThis.crypto,
    location: deps.location ?? globalThis.location,
    navigator: deps.navigator ?? globalThis.navigator, // 離開頁面時的 sendBeacon
  };

  // ---------- 伺服器網址 ----------

  /**
   * 決定這一頁使用的 Apps Script 網址（規格書第 10.1 節第二點、第 12.4 節、D-44）。
   * 網址的 api 參數合格時存入 tkd.api 並優先使用，否則使用 config.json 的網址。
   * 回傳 { url, custom }。url 為 null 表示尚未設定伺服器（UI-31）
   */
  async function resolveApiUrl(configPath = 'content/config.json') {
    const param = new URLSearchParams(env.location?.search ?? '').get('api');
    const fromParam = param ? safeAppsScriptUrl(param) : null;
    if (fromParam) {
      writeText('session', 'tkd.api', fromParam);
      return { url: fromParam, custom: true };
    }
    const saved = safeAppsScriptUrl(readText('session', 'tkd.api'));
    let configUrl = null;
    try {
      const res = await env.fetch(configPath, { cache: 'no-cache' });
      configUrl = safeAppsScriptUrl(JSON.parse(await res.text()).apiUrl);
    } catch {
      configUrl = null;
    }
    if (saved && saved !== configUrl) return { url: saved, custom: true };
    return { url: configUrl, custom: false };
  }

  // ---------- 裝置代碼與身分字串 ----------

  /** 16 位元組的隨機值轉為 22 字元的 base64url（紀錄編號、裝置代碼，第 7.9 節） */
  function randomId() {
    const bytes = new Uint8Array(16);
    env.crypto.getRandomValues(bytes);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  /** 本裝置的代碼（tkd.device，第 12.3 節）。沒有或格式不符時重新產生 */
  function deviceId() {
    const saved = readText('local', 'tkd.device');
    if (isValidId('device', saved)) return saved;
    const id = randomId();
    writeText('local', 'tkd.device', id);
    return id;
  }

  /** 記錄員的身分字串：先找 sessionStorage，再找 localStorage（第 10.1 節第四點） */
  function getToken(room) {
    const key = `tkd.rec.${room}`;
    const token = readText('session', key) ?? readText('local', key);
    return typeof token === 'string' && /^[0-9a-f]{64}$/.test(token) ? token : null;
  }

  /**
   * 保存身分字串。persist 為 true 時存 localStorage（勾選 P-109），否則存 sessionStorage。
   * 回傳是否保存成功，失敗時由頁面顯示 E-305
   */
  function saveToken(room, token, persist) {
    const key = `tkd.rec.${room}`;
    remove('session', key);
    remove('local', key);
    return writeText(persist ? 'local' : 'session', key, token);
  }

  function clearToken(room) {
    remove('session', `tkd.rec.${room}`);
    remove('local', `tkd.rec.${room}`);
  }

  // ---------- 單次請求 ----------

  /**
   * 送出一次請求。回傳 { ok: true, data } 或 { ok: false, code, retryable, extra }。
   * 讀取（不含憑證）用 GET。含身分字串或裝置代碼時用 POST，內容為 text/plain（不觸發預檢）
   */
  async function request(base, payload, method = 'POST', timeoutMs = TIMEOUT_MS) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timedOut = false;
    const timer = env.setTimeout(() => {
      timedOut = true;
      controller?.abort();
    }, timeoutMs);
    try {
      let res;
      if (method === 'GET') {
        const url = new URL(base);
        for (const [k, v] of Object.entries(payload)) {
          if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
        }
        res = await env.fetch(url.href, { method: 'GET', signal: controller?.signal, redirect: 'follow' });
      } else {
        res = await env.fetch(base, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
          signal: controller?.signal,
          redirect: 'follow',
        });
      }
      const text = await res.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        // Google 的錯誤頁等 HTML 回應，一律視為可以重試的錯誤（第 9.2 節第二點）
        return { ok: false, code: 'not_json', retryable: true };
      }
      if (json && json.ok === true) return { ok: true, data: json.data };
      const code = json && typeof json.code === 'string' ? json.code : 'error';
      return { ok: false, code, retryable: RETRYABLE.has(code), extra: json?.extra ?? null };
    } catch {
      return { ok: false, code: timedOut ? 'timeout' : 'network', retryable: true };
    } finally {
      env.clearTimeout(timer);
    }
  }

  // ---------- 輪詢（第 9.7 節） ----------

  /**
   * 定時讀取。role 為 host、recorder、companion。
   * options：
   *   base、room、team（同行者與記錄員）、getToken()（記錄員）
   *   onData(data)：成功時呼叫。版本相同時 data.same 為 true，只含草稿、閒置秒數等
   *   onError(result)：失敗時呼叫
   *   isReflecting()：同行者在反思中改以 POST 帶裝置代碼讀取（D-84）
   *   readByDevice()：記錄員也改以 POST state 帶裝置代碼讀取。個人模式的反思以裝置代碼比對，
   *     poll 不帶裝置代碼，讀不到本裝置的反思（D-193）
   */
  function createPoller(options) {
    let role = options.role;
    let currentRev = null;
    let timer = null;
    let watchdog = null;
    let inFlight = false;
    let running = false;
    let lastSuccess = env.now();
    let lastStart = 0;
    let lastFull = env.now(); // 上一次拿到完整快照的時刻
    const interval = () => POLL_INTERVAL[role];

    function payload() {
      const { room, team } = options;
      // 超過 FULL_EVERY_MS 沒有拿到完整快照時，不帶版本號，伺服器回傳完整的快照（D-144）
      const rev = env.now() - lastFull >= FULL_EVERY_MS ? null : currentRev;
      if (role === 'host') return { method: 'GET', body: { a: 'host', room, rev } };
      if (role === 'recorder' && !options.readByDevice?.()) return { method: 'POST', body: { a: 'poll', room, token: options.getToken(), rev } };
      if (options.isReflecting?.()) {
        return { method: 'POST', body: { a: 'state', room, team, rev, device: deviceId() } };
      }
      return { method: 'GET', body: { a: 'state', room, team, rev } };
    }

    async function tick() {
      timer = null;
      if (!running || inFlight) return;
      if (env.document?.hidden) return; // 背景時暫停，回到前景時由 visibilitychange 重新開始
      inFlight = true;
      lastStart = env.now();
      const { method, body } = payload();
      const result = await request(options.base, body, method, READ_TIMEOUT_MS);
      inFlight = false;
      if (!running) return;
      try {
        if (result.ok) {
          lastSuccess = env.now();
          if (result.data && result.data.rev !== undefined) currentRev = result.data.rev;
          if (result.data && !result.data.same) lastFull = env.now();
          options.onData?.(result.data);
        } else {
          options.onError?.(result);
        }
      } catch (err) {
        // 處理回應時出錯：記在主控台，輪詢照常繼續（不讓一次錯誤停掉之後的讀取）
        console.error(err);
      } finally {
        schedule();
      }
    }

    // 以「開始到開始」計算間隔：請求花了 1 秒，下一次就在 2 秒後（記錄員 3 秒）
    function schedule() {
      if (!running || timer !== null) return;
      const wait = Math.max(0, interval() - (env.now() - lastStart));
      timer = env.setTimeout(tick, wait);
    }

    // 讀取停滯：超過「間隔 × 4」沒有成功、也沒有進行中的請求時，重新開始（D-33）
    function checkStall() {
      watchdog = env.setTimeout(checkStall, interval());
      if (!running || inFlight || env.document?.hidden) return;
      if (env.now() - lastSuccess > interval() * STALL_FACTOR) {
        restart();
      }
    }

    function restart() {
      if (timer !== null) env.clearTimeout(timer);
      timer = null;
      lastSuccess = env.now();
      tick();
    }

    function onVisibility() {
      if (!running) return;
      if (!env.document.hidden) restart(); // 回到前景時立即讀一次
    }

    /**
     * 從上一頁快取恢復（pageshow）、網路恢復（online）、回到這個視窗（focus）：
     * 計時器可能曾被瀏覽器凍結，超過一個間隔沒有讀取時立即讀一次
     */
    function onWake() {
      if (!running || inFlight || env.document?.hidden) return;
      if (env.now() - lastStart > interval()) restart();
    }
    const WAKE_EVENTS = ['pageshow', 'online', 'focus'];

    return {
      start() {
        if (running) return;
        running = true;
        lastSuccess = env.now();
        env.document?.addEventListener?.('visibilitychange', onVisibility);
        for (const t of WAKE_EVENTS) env.window?.addEventListener?.(t, onWake);
        watchdog = env.setTimeout(checkStall, interval());
        tick();
      },
      stop() {
        running = false;
        if (timer !== null) env.clearTimeout(timer);
        if (watchdog !== null) env.clearTimeout(watchdog);
        timer = null;
        watchdog = null;
        env.document?.removeEventListener?.('visibilitychange', onVisibility);
        for (const t of WAKE_EVENTS) env.window?.removeEventListener?.(t, onWake);
      },
      /** 角色改變時（例如同行者接手成為記錄員）換成新的間隔，並立即讀一次 */
      setRole(next) {
        role = next;
        currentRev = null;
        if (running) restart();
      },
      /** 讓下一次讀取拿完整的快照（例如寫入之後） */
      refresh() {
        currentRev = null;
        if (running && !inFlight) restart();
      },
      get role() { return role; },
    };
  }

  // ---------- 寫入的佇列（第 9.7 節第三點、D-25） ----------

  /**
   * 記錄員的紀錄先存入 tkd.queue.房間碼，再依序送出。失敗時依 2、4、8、16、32、60 秒重試，
   * 之後每 60 秒。伺服器以紀錄編號判斷重複，所以重送不會重複寫入。
   * options：
   *   base、room、getToken()
   *   onStatus({ state: 'idle'|'sending'|'retry'|'busy', seconds, pending, oldest })：頁首的 E-101 至 E-103
   *   onSent(rec, data)：寫入成功
   *   onRejected(rec, result)：伺服器拒絕（格式錯誤、對帳完成等），這一筆從佇列移除
   *   onTokenInvalid(result)：身分已失效（E-301）。佇列保留，交給交接的處理（P2-6）
   */
  function createQueue(options) {
    const key = `tkd.queue.${options.room}`;
    let attempt = 0;
    let timer = null;
    let sending = false;
    let paused = false;

    const load = () => {
      const list = readJson('local', key, []);
      return Array.isArray(list) ? list : [];
    };
    const save = (list) => writeJson('local', key, list);

    function status(state, seconds = 0) {
      const list = load();
      options.onStatus?.({ state, seconds, pending: list.length, oldest: list[0]?.queuedAt ?? null });
    }

    async function flush() {
      timer = null;
      if (sending || paused) return;
      const list = load();
      if (!list.length) {
        attempt = 0;
        status('idle');
        return;
      }
      sending = true;
      status('sending');
      const item = list[0];
      const result = await request(options.base, { a: 'record', room: options.room, token: options.getToken(), rec: item.rec });
      sending = false;

      if (result.ok) {
        attempt = 0;
        save(load().filter((x) => x.rec.id !== item.rec.id));
        options.onSent?.(item.rec, result.data);
        flush();
        return;
      }
      if (result.code === 'token_invalid') {
        paused = true;
        status('idle');
        options.onTokenInvalid?.(result);
        return;
      }
      if (!result.retryable) {
        save(load().filter((x) => x.rec.id !== item.rec.id));
        options.onRejected?.(item.rec, result);
        flush();
        return;
      }
      const seconds = RETRY_SECONDS[Math.min(attempt, RETRY_SECONDS.length - 1)];
      attempt += 1;
      status(result.code === 'busy' ? 'busy' : 'retry', seconds);
      timer = env.setTimeout(flush, seconds * 1000);
    }

    return {
      /** 新增一筆紀錄並開始送出。同一個紀錄編號不重複加入 */
      add(rec) {
        const list = load();
        if (!list.some((x) => x.rec.id === rec.id)) {
          list.push({ rec, queuedAt: env.now() });
          if (!save(list)) options.onStorageError?.();
        }
        if (timer !== null) {
          env.clearTimeout(timer);
          timer = null;
          attempt = 0;
        }
        flush();
      },
      /** 連線恢復（輪詢成功）時，不等重試的計時，立即補送（P2-7） */
      retryNow() {
        if (paused || timer === null) return;
        env.clearTimeout(timer);
        timer = null;
        attempt = 0;
        flush();
      },
      /** 頁面開啟時，補送上次沒送完的紀錄 */
      resume() {
        paused = false;
        if (timer === null) flush();
      },
      pending: () => load(),
      /** 交接後舊手機的未送出紀錄改以 orphan 送出，這裡清空 */
      clear() {
        save([]);
        status('idle');
      },
    };
  }

  // ---------- 其他寫入 ----------

  /**
   * 草稿：最多每 2 秒送出一次，只送最新的內容（第 10.3 節）。
   * 間隔內的變動先保留，時間到時送出最後一次
   */
  function createDraftSender(options) {
    let failures = 0; // 連續送出失敗的次數
    let last = 0;
    let timer = null;
    let latest;
    let has = false;

    async function send() {
      timer = null;
      if (!has) return;
      has = false;
      last = env.now();
      const res = await request(options.base, { a: 'draft', room: options.room, token: options.getToken(), draft: latest });
      // 網路延遲讓兩次草稿在伺服器端相隔不到 2 秒時會被忽略，1 秒後補送最新的內容，避免同行者停在舊的畫面
      if (res.ok && res.data && res.data.ignored) {
        has = true;
        if (timer === null) timer = env.setTimeout(send, 1000);
        return;
      }
      if (res.ok) {
        failures = 0;
        return;
      }
      // 送出失敗（逾時、網路）：草稿只在內容改變時送出，失敗後不補送的話，
      // 行動卡開著卻一直不算登記中（D-167）。2 秒後補送最新的內容，最多連續 3 次，斷線時不一直重送
      if (res.retryable && failures < DRAFT_RETRIES) {
        failures += 1;
        has = true;
        if (timer === null) timer = env.setTimeout(send, 2000);
      }
    }

    return {
      update(draft) {
        latest = draft;
        has = true;
        const wait = 2000 - (env.now() - last);
        if (wait <= 0 && timer === null) send();
        else if (timer === null) timer = env.setTimeout(send, Math.max(wait, 0));
      },
      cancel() {
        if (timer !== null) env.clearTimeout(timer);
        timer = null;
        has = false;
      },
      /**
       * 離開頁面時（上一頁、連到說明頁）送出草稿 null（D-167 補註）。
       * 頁面關掉後一般的請求會被中斷：優先用 sendBeacon（瀏覽器專為離開頁面時送出資料設計，
       * 頁面關掉後由瀏覽器在背景送完），不支援或排不進去時改用 keepalive 的 fetch。
       * 內容為 text/plain，不觸發預檢。不等回應，失敗時由伺服器的 10 秒心跳收尾
       */
      closeOnLeave() {
        if (timer !== null) env.clearTimeout(timer);
        timer = null;
        has = false;
        last = env.now();
        const body = JSON.stringify({ a: 'draft', room: options.room, token: options.getToken(), draft: null });
        try {
          const beacon = env.navigator?.sendBeacon;
          if (beacon && beacon.call(env.navigator, options.base, new Blob([body], { type: 'text/plain;charset=utf-8' }))) return;
        } catch {
          // sendBeacon 失敗時改用下面的 fetch
        }
        try {
          env.fetch(options.base, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body,
            keepalive: true,
          }).catch(() => {});
        } catch {
          // 不支援 keepalive 等情況：不處理，交給伺服器的心跳
        }
      },
    };
  }

  /** 加入：沒有記錄員時成為記錄員並取得身分字串（第 9.2.1 節） */
  // 回應遺失後重送時，伺服器以裝置代碼認出同一台裝置，重新發給身分字串（D-127）
  const join = (base, room, team) => request(base, { a: 'join', room, team, device: deviceId() }, 'POST', LONG_TIMEOUT_MS);
  /** 以交接碼成為記錄員 */
  const claim = (base, room, team, code) => request(base, { a: 'claim', room, team, device: deviceId(), code }, 'POST', LONG_TIMEOUT_MS);
  /** 接手記錄 */
  const takeover = (base, room, team) => request(base, { a: 'takeover', room, team, device: deviceId() }, 'POST', LONG_TIMEOUT_MS);
  /** 舊手機的未送出紀錄 */
  const orphan = (base, room, team, oldToken, recs) => request(base, { a: 'orphan', room, team, oldToken, recs });
  /** 新記錄員處理完舊手機的紀錄（補登或捨棄）後，從伺服器移除（D-137） */
  const orphanDone = (base, room, token, ids) => request(base, { a: 'orphanDone', room, token, ids });
  /** 反思：小組模式帶身分字串，個人模式帶裝置代碼 */
  const reflect = (base, room, team, text, token) =>
    request(base, token ? { a: 'reflect', room, team, token, text } : { a: 'reflect', room, team, device: deviceId(), text });
  /** 讀取一次（不輪詢） */
  const readState = (base, room, team) => request(base, { a: 'state', room, team }, 'GET', READ_TIMEOUT_MS);
  /** 主控頁讀取一次（不輪詢）：確認房間碼存在（第 11.1 節） */
  const readHost = (base, room) => request(base, { a: 'host', room }, 'GET', READ_TIMEOUT_MS);

  return {
    resolveApiUrl, randomId, deviceId, getToken, saveToken, clearToken,
    request, createPoller, createQueue, createDraftSender,
    join, claim, takeover, orphan, orphanDone, reflect, readState, readHost,
  };
}
