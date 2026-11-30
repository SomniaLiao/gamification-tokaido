// 主控頁 host.html 的進入點（規格書第 4.4、11 節）。
// P3-1：輸入房間碼、〔⚙〕設定、準備中畫面（QR Code 與已加入的組）、頁首的房間狀態。
// P3-2：遊戲中的路線、各組欄位、即時動態、橫幅。P3-5：反思中、已關閉的結算（動畫與分數明細表）。
// P3-6：反思牆（分數明細表與反思牆以分頁鈕切換，D-186）。
// 主控頁只負責顯示，不送出任何改變房間狀態的請求（D-39）

import { createApi } from '../api.js';
import { appendBilingual, createLangButton, initLangMode, setPageTitle } from '../i18n.js';
import { isValidId, safeAppsScriptUrl } from '../paths.js';
import { readText, writeText, remove } from '../storage.js';
import { notice, roomForm } from '../play/join.js';
import { createSettings, savedHostApi } from './settings.js';
import { createQrDialog, joinUrl, readyView } from './ready.js';
import { beforeFirstMove, boardView, orderView } from './board.js';
import { alertsView, barsView } from './bars.js';
import { feedView } from './feed.js';
import { bannersView, settingsBanner, variantNamesFrom } from './banners.js';
import { offlineView } from './offline.js';
import { createSoundButton } from '../sound.js';
import { showStartScreen } from '../start-screen.js';
import { applyVisuals, blinkTurn, capturePieces, diffEvents, playSounds } from './effects.js';
import { settleAnimation, settleTable } from './settle.js';
import { reveal, settleTabs, showNewVersion, wallView } from './wall.js';
import { awardNamesFrom, isEarly } from '../play/settle.js';
import { settle } from '../game/score.js';
import { reducedMotion } from '../motion.js';
import { buildState } from '../game/state.js';

// 介面文字本身讀不到時也要能顯示，所以這一句另外寫在程式裡（與 UI-14 相同，規格書第 4.1 節第四點）
const LOAD_ERROR = {
  zh: '內容載入失敗，請重新整理頁面。',
  ja: '内容を読み込めませんでした。ページを再読み込みしてください。',
};

// App 內建瀏覽器的判斷（UI-30、UI-33，規格書第 4.1 節第五點、D-35）
const IN_APP = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|KAKAOTALK/i;

// 房間狀態的文字（H-203 至 H-206）
const STATUS_IDS = Object.freeze({ ready: 'H-203', playing: 'H-204', reflecting: 'H-205', closed: 'H-206' });

const ROOM_KEY = 'tkd.host.room';

const api = createApi();
const head = document.getElementById('host-head');
const notes = document.getElementById('host-notes');
const main = document.getElementById('main');

const state = {
  strings: null,
  configUrl: null,   // config.json 的 Apps Script 網址
  customApi: null,   // 〔⚙〕貼上的其他教師網址（tkd.host.api）
  room: null,
  snap: null,        // 最新的快照（host 動作）
  roomError: null,   // E-201、E-202
  roomInput: '',     // 顯示錯誤後保留輸入的內容，不必重打
  data: null,        // 遊戲資料：route、souvenirs、meals、locations（落腳地圖鑑的名稱）
  live: { editing: {}, idle: {} }, // 登記中與記錄員的閒置秒數：版本相同的回應也會更新
  clockOffset: 0,    // 伺服器時間 − 這台裝置的時間（毫秒），「最後更新」以伺服器時間計算
  offline: false,    // 離線模式：遊戲中連續 60 秒連不上伺服器（第 11.7 節）
  lastOk: Date.now(), // 最後一次成功讀取的時刻
};
// 離線模式手動輸入的總分（組 → 文字）。只放在記憶體中，恢復連線後保留，重新整理或換房間時清除（D-25、D-164）
const offlineTotals = new Map();
// 連續失敗多久進入離線模式（與計分頁相同，第 10.5 節）
const OFFLINE_MS = 60000;
let poller = null;
let langButton = null;
let settings = null;
let viewKey = '';    // 畫面用到的資料沒有改變時不重畫（QR Code 不閃爍、焦點不跑掉）
let redrawQr = null; // 準備中畫面的 QR Code 重畫函式
let game = null;     // 遊戲中：buildState 的結果（重畫各組欄位時沿用）
let barsBox = null;  // 遊戲中：各組欄位的容器（每秒更新最後更新的秒數）
let alertsBox = null; // 遊戲中：畫面高度不足時路線上方的彙整列（D-157）
let bannersBox = null; // 遊戲中：橫幅（第 11.4 節），放在即時動態的上方
let qrDialog = null;  // 頁首的〔QR〕與放大畫面（D-151）
let soundButton = null; // 頁首的「🔊 音效／🔇 靜音」（第 5.6 節第二點，D-169）
let fxLayer = null;    // 遊戲中：浮出「+N 分」的外層（各組欄位每秒重畫，動畫放在這裡才不會被打斷，D-172）
let barsHold = 0;     // 分數跳動中：這個時刻之前不重畫各組欄位
let lastScorer = null; // 最後得分的組：分數以朱色顯示，保持到下一組得分（D-174）
let settleNext = false;  // 下一次畫結算時播動畫：只在看到遊戲中變成反思中的那一次（D-183）
let settleAnimating = false; // 結算動畫播放中：輪詢重畫時不換掉動畫
let settleTab = 'table'; // 反思中、已關閉：顯示分數明細表（table）或反思牆（wall），動畫結束後為明細表（D-186）
let feedClip = null;  // 遊戲中：即時動態的捲動區（D-168）
let feedTop = 0;      // 即時動態的捲動位置（0 為最上面）
let feedAnchor = null; // 已往下捲時，正在看的那一行 { key, offset }：重畫後讓它留在原處（D-168）

/** 目前使用的 Apps Script 網址：其他教師的網址優先，否則用 config.json 的網址 */
const baseUrl = () => state.customApi ?? state.configUrl;

// ---------- 讀取 ----------

async function loadJson(path) {
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path} 回應 ${response.status}`);
  return response.json();
}

function showLoadError() {
  const box = document.createElement('div');
  box.className = 'load-error';
  box.setAttribute('role', 'alert');
  main.replaceChildren(appendBilingual(box, LOAD_ERROR, 'p'));
}

// ---------- 頁首 ----------

function renderHead() {
  const s = state.strings;
  const items = [];

  const name = document.createElement('span');
  name.className = 'host-name';
  appendBilingual(name, s['UI-01']);
  items.push(name);

  if (state.room) {
    const room = document.createElement('span');
    room.className = 'host-room tl';
    appendBilingual(room, s['P-203'], 'span', { room: state.room });
    items.push(room);
  }
  const status = state.snap?.room?.status;
  if (STATUS_IDS[status]) {
    const chip = document.createElement('span');
    chip.className = 'host-status tl';
    chip.dataset.status = status;
    appendBilingual(chip, s[STATUS_IDS[status]]);
    items.push(chip);
  }

  const tools = document.createElement('div');
  tools.className = 'host-tools';
  // 〔QR〕只在遊戲中顯示：讓晚到的組加入（D-151）
  if (status === 'playing') tools.append(qrDialog.button);
  tools.append(soundButton, langButton, settings.button);
  items.push(tools);
  head.replaceChildren(...items);
}

// ---------- 頁首下方的說明 ----------

function renderNotes() {
  const s = state.strings;
  const list = [];
  if (IN_APP.test(navigator.userAgent)) list.push(notice(s, ['UI-30', 'UI-33'], 'warn'));
  // 寬度不足（H-109）：只用 CSS 判斷，低於 960px 時才顯示（D-104）
  const narrow = notice(s, ['H-109'], 'info');
  narrow.classList.add('host-narrow');
  list.push(narrow);
  // 沒有可用的伺服器網址（config.json 沒有網址，也沒有貼上其他網址）：請教師按〔⚙〕貼上網址（H-110，D-148）。
  // 頁首的〔⚙〕不受影響，照常可以操作
  if (!baseUrl()) list.push(notice(s, ['H-110'], 'warn'));
  // 主控頁只負責顯示（H-108，D-39）：常駐在頁首下方
  const role = document.createElement('p');
  role.className = 'host-role';
  appendBilingual(role, s['H-108']);
  list.push(role);
  notes.replaceChildren(...list);
}

// ---------- 畫面 ----------

/** 畫面用到的資料：房間、狀態、伺服器網址、已加入的組、紀錄的內容 */
function currentKey() {
  const snap = state.snap;
  const teams = snap?.teams ? snap.teams.map((t) => `${t.team}:${t.joined}`).join(',') : '';
  // 反思牆：各則的編號與最後修改時間（隱藏的不在快照中），以及反思模式
  const walls = (snap?.reflections ?? []).map((r) => `${r.id}:${r.last}`).join(',') + `|${snap?.room?.reflectMode ?? ''}`;
  return [state.room ?? '', state.roomError ?? '', snap?.room?.status ?? '', baseUrl() ?? '', teams, recordsSig(snap), state.offline, walls].join('|');
}

/**
 * 紀錄與設定的雜湊：內容改變時才重畫（D-144 的做法）。
 * 以內容判斷，不以版本號判斷，版本號沒有更新時內容改變也會重畫
 */
function recordsSig(snap) {
  if (!snap || !snap.room) return '';
  const text = JSON.stringify([snap.room.order, snap.room.settings, snap.records ?? []]);
  // FNV-1a：簡單的字串雜湊，只用來比對是否相同
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${text.length}:${h.toString(16)}`;
}

function render() {
  viewKey = currentKey();
  renderHead();
  renderBody();
}

function renderBody() {
  const s = state.strings;
  redrawQr = null;
  game = null;
  barsBox = null;
  alertsBox = null;
  bannersBox = null;
  feedClip = null;
  fxLayer = null;
  if (!state.room) {
    const form = roomForm(s, { value: state.roomInput, error: state.roomError, onSubmit: enterRoom });
    form.panel.classList.add('host-join');
    main.replaceChildren(form.panel);
    form.focus();
    return;
  }
  if (!state.snap) {
    // 第一次讀取還沒回來（或連不上，輪詢會自動再試）
    const p = document.createElement('p');
    p.className = 'host-loading';
    p.setAttribute('role', 'status');
    appendBilingual(p, s['UI-10']);
    main.replaceChildren(p);
    return;
  }
  if (state.snap.room.status === 'ready') {
    const view = readyView(s, {
      room: state.room,
      url: joinUrl(state.room, state.customApi),
      teams: state.snap.teams ?? [],
    });
    // 這個房間的設定（第 11.4 節）：準備中一直顯示，放在已加入的組下方（D-154）
    view.panel.querySelector('.ready-side').append(settingsBanner(s, {
      settings: state.snap.room.settings ?? {},
      room: state.snap.room,
      variantNames: state.data.variantNames,
      promptDefaults: state.data.prompts,
    }));
    main.replaceChildren(view.panel);
    // 加到頁面之後才量得到顯示大小，所以在這裡才畫
    redrawQr = view.redraw;
    redrawQr();
    return;
  }
  if (state.snap.room.status === 'playing') {
    main.replaceChildren(...playingView());
    // 放進頁面之後才能設定捲動位置
    if (feedClip) restoreFeed(feedClip);
    // 輪到的組的棋子外框閃動（第 11.3 節第四點）
    blinkTurn(main.querySelector('.host-route'));
    return;
  }
  if (state.snap.room.status === 'reflecting' || state.snap.room.status === 'closed') {
    renderSettle();
    return;
  }
  main.replaceChildren();
}

/**
 * 結算（第 11.5 節）：看到遊戲中變成反思中的那一次播放動畫，其他時候直接顯示分數明細表（D-183、D-184）。
 * 減少動態效果時直接顯示明細表。只以伺服器上的紀錄計算
 */
function renderSettle() {
  if (settleAnimating) return; // 動畫播放中，讀取到新的快照也不換掉
  const s = state.strings;
  const snap = state.snap;
  const g = buildState({ room: snap.room, teams: snap.teams ?? [], records: snap.records ?? [] }, state.data);
  const result = settle(g, state.data, { early: isEarly(g) });
  if (settleNext && !reducedMotion()) {
    settleNext = false;
    settleAnimating = true;
    const anim = settleAnimation(s, result, {
      awardNames: state.data.awardNames,
      onDone: () => {
        settleAnimating = false;
        render();
      },
    });
    main.replaceChildren(anim.panel);
    return;
  }
  settleNext = false;
  // 分數明細表與反思牆以分頁鈕切換（D-186）。已關閉的房間也顯示反思牆（D-191）
  const tabs = settleTabs(s, { active: settleTab, onPick: (key) => { settleTab = key; render(); } });
  if (settleTab === 'wall') {
    main.replaceChildren(tabs, wallView(s, {
      room: state.room,
      mode: snap.room.reflectMode === 'individual' ? 'individual' : 'group',
      teams: snap.room.order?.length ? snap.room.order : (snap.teams ?? []).map((t) => t.team),
      reflections: snap.reflections ?? [],
      onReveal: (list) => { reveal(state.room, list); render(); },
      onNewVersion: (r) => { showNewVersion(state.room, r); render(); },
    }));
    return;
  }
  main.replaceChildren(tabs, settleTable(s, result, { game: g, data: state.data }));
}

/** 遊戲中：出發順序（第一筆移動之前）、路線、各組欄位與即時動態 */
function playingView() {
  const s = state.strings;
  const snap = state.snap;
  game = buildState({ room: snap.room, teams: snap.teams ?? [], records: snap.records ?? [] }, state.data);
  const parts = [];
  // 彙整列放在最上方：110% 與 130% 時各組欄位在畫面外，有狀況的組在這裡也看得到（D-157）
  alertsBox = document.createElement('div');
  alertsBox.className = 'host-alerts-slot';
  parts.push(alertsBox);
  if (state.offline) {
    // 離線模式：路線上的位置已不會更新（以桌上的圖板為準），改放手動輸入總分的表格（D-163）
    parts.push(offlineView(s, { order: game.order, values: offlineTotals }));
  } else {
    if (beforeFirstMove(snap.records ?? [])) parts.push(orderView(s, game.order));
    parts.push(boardView(s, state.data, game));
  }

  const lower = document.createElement('div');
  lower.className = 'host-main';
  barsBox = document.createElement('section');
  barsBox.className = 'host-bars';
  const feedBox = document.createElement('section');
  feedBox.className = 'host-feed';
  // 橫幅放在即時動態的上方：動態欄的高度固定，橫幅出現時只少顯示幾行動態，畫面不會變高
  bannersBox = document.createElement('div');
  bannersBox.className = 'host-banners';
  const feedTitle = document.createElement('h2');
  feedTitle.className = 'host-section-title';
  appendBilingual(feedTitle, s['H-320']);
  // 即時動態只在快照內容改變時重畫（每秒的更新只換各組欄位）
  const feedScroll = document.createElement('div');
  feedScroll.className = 'feed-clip';
  // 可以捲動的區域：鍵盤也要能捲（Tab 移到這裡後用方向鍵），報讀軟體以 H-320 稱呼（D-168）
  feedScroll.tabIndex = 0;
  feedScroll.setAttribute('role', 'region');
  feedTitle.id = 'host-feed-title';
  feedScroll.setAttribute('aria-labelledby', 'host-feed-title');
  feedScroll.addEventListener('scroll', () => rememberFeed(feedScroll));
  feedClip = feedScroll;
  feedScroll.append(feedView(s, { game, data: state.data, snap }));
  // 右欄的內容放在絕對定位的內層：右欄的高度只由左側的各組欄位決定，橫幅與動態都不會把畫面撐高
  const feedInner = document.createElement('div');
  feedInner.className = 'host-feed-inner';
  feedInner.append(bannersBox, feedTitle, feedScroll);
  feedBox.append(feedInner);
  fxLayer = document.createElement('div');
  fxLayer.className = 'host-fx';
  fxLayer.setAttribute('aria-hidden', 'true');
  lower.append(barsBox, feedBox, fxLayer);
  parts.push(lower);
  renderBars();
  return parts;
}

/**
 * 記下即時動態的捲動狀態（D-168）。在最上面時只記 0：重畫後維持在最上面，新紀錄直接出現。
 * 已往下捲時，記下畫面最上方看得到的那一行，以及它與捲動區頂端的距離
 */
function rememberFeed(clip) {
  feedTop = clip.scrollTop;
  feedAnchor = null;
  if (feedTop <= 0) return;
  for (const li of clip.querySelectorAll('li[data-key]')) {
    if (li.offsetTop + li.offsetHeight > feedTop) {
      feedAnchor = { key: li.dataset.key, offset: li.offsetTop - feedTop };
      return;
    }
  }
}

/**
 * 重畫後恢復捲動位置。新紀錄加在最上面，同樣的 scrollTop 會讓內容往下跑一行，
 * 所以改以記下的那一行為準：讓它回到原本與頂端的距離，正在看的幾行不被推走。
 * 那一行已不在（作廢、超過 30 行被擠掉）時，退回原本的 scrollTop
 */
function restoreFeed(clip) {
  if (feedTop <= 0) {
    clip.scrollTop = 0;
    return;
  }
  const li = feedAnchor ? [...clip.querySelectorAll('li[data-key]')].find((x) => x.dataset.key === feedAnchor.key) : null;
  clip.scrollTop = li ? li.offsetTop - feedAnchor.offset : feedTop;
  rememberFeed(clip);
}

/** 各組欄位與彙整列：資料改變時與每秒（最後更新的秒數）重畫，只換掉這兩區 */
function renderBars() {
  if (!game || !barsBox) return;
  if (Date.now() < barsHold) return; // 分數跳動中，稍後的讀取或每秒的更新再畫
  const input = { game, data: state.data, snap: state.snap, live: state.live, now: Date.now() + state.clockOffset, offline: state.offline, lastScorer };
  barsBox.replaceChildren(barsView(state.strings, input));
  const alerts = alertsView(state.strings, input);
  alertsBox.replaceChildren(...(alerts ? [alerts] : []));
  // 橫幅：預定結束的分鐘數會隨時間改變，跟著每秒更新
  bannersBox.replaceChildren(...bannersView(state.strings, {
    game,
    room: state.snap.room,
    now: input.now,
    conceptData: state.data.concepts,
    variantNames: state.data.variantNames,
    promptDefaults: state.data.prompts,
    firstMoveDone: !beforeFirstMove(state.snap.records ?? []),
    offline: state.offline,
  }));
  fitBanners();
}

// 同時顯示的橫幅最多 2 則（D-162）
const MAX_BANNERS = 2;
// 即時動態至少保留標題以外的 2 行（以 rem 計，顯示比例改變時跟著縮放）
const FEED_RESERVE_REM = 4;

/**
 * 右欄的高度固定（D-159），橫幅太多會把即時動態擠掉，甚至被裁掉。
 * bannersView 已依優先序排列，這裡從最後一則（優先序最低）開始隱藏，
 * 直到不超過上限、而且即時動態還留得下標題與 2 行。最上面的一則一定顯示（D-162）。
 * 有橫幅被隱藏時，在最後一則顯示中的橫幅底部加上 H-404 的小字。
 * 小字算在該則的高度內，所以量高度時連小字一起量，保留給即時動態的空間不變
 */
function fitBanners() {
  const box = bannersBox;
  const all = [...box.children];
  if (!all.length) return;
  const inner = box.parentElement;
  const title = inner?.querySelector('.host-section-title');
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const gap = parseFloat(getComputedStyle(box).marginBottom) || 0;
  // 還沒放進頁面時量不到高度（clientHeight 為 0），只套用則數的上限
  const room = inner?.clientHeight
    ? inner.clientHeight - (title?.offsetHeight ?? 0) - FEED_RESERVE_REM * rem - gap
    : Infinity;
  // 從能顯示的最多則數往下試，第一個放得下的就是答案。只剩 1 則時不再減少
  for (let shown = Math.min(all.length, MAX_BANNERS); shown >= 1; shown -= 1) {
    box.replaceChildren(...all.slice(0, shown));
    const hidden = all.length - shown;
    if (hidden > 0) {
      const note = document.createElement('p');
      note.className = 'banner-hidden';
      appendBilingual(note, state.strings['H-404'], 'span', { n: hidden });
      all[shown - 1].querySelector('.banner-body').append(note);
    }
    if (shown === 1 || box.offsetHeight <= room) return;
    // 放不下：拿掉剛加上的小字，少顯示一則再試
    all[shown - 1].querySelector('.banner-hidden')?.remove();
  }
}

/** 回應中的登記中與閒置秒數。完整的快照從 teams 取閒置秒數，版本相同的回應從 idle 取 */
function updateLive(data) {
  if (data.editing) state.live.editing = data.editing;
  if (data.idle) state.live.idle = { ...state.live.idle, ...data.idle };
  if (Array.isArray(data.teams)) {
    state.live.idle = Object.fromEntries(data.teams.map((t) => [t.team, t.recorderIdle ?? null]));
  }
  const t = Date.parse(data.serverTime ?? '');
  if (Number.isFinite(t)) state.clockOffset = t - Date.now();
}

// ---------- 流程 ----------

/** 輸入房間碼（第 11.1 節第一點）。格式不符時 E-202，找不到時 E-201（D-146） */
async function enterRoom(code) {
  state.roomInput = code;
  if (!isValidId('room', code)) {
    state.roomError = 'E-202';
    render();
    return;
  }
  if (!baseUrl()) return; // 沒有伺服器時無法確認房間（頁首下方已顯示 H-110）
  state.roomError = null;
  state.room = code;
  state.snap = null;
  render();
  const res = await api.readHost(baseUrl(), code);
  if (state.room !== code) return; // 等待回應時已換了房間或伺服器
  if (!res.ok && (res.code === 'room_not_found' || res.code === 'bad_request')) {
    leaveRoom('E-201');
    return;
  }
  resetOffline();
  if (res.ok) {
    state.snap = res.data;
    updateLive(res.data);
  }
  // 連線錯誤時先進入房間，輪詢會自動再試
  writeText('session', ROOM_KEY, code);
  // 網址只留房間碼，重新整理後不必再輸入
  history.replaceState(null, '', `?room=${code}`);
  startPolling();
  render();
}

/** 回到輸入房間碼的畫面。error 為 E-201 等 */
function leaveRoom(error) {
  poller?.stop();
  poller = null;
  resetOffline();
  remove('session', ROOM_KEY);
  state.room = null;
  state.snap = null;
  state.roomError = error;
  history.replaceState(null, '', location.pathname);
  render();
}

/** 〔⚙〕套用或清除其他教師的網址之後：換伺服器重新讀取，QR Code 改帶（或不帶）api 參數 */
function changeApi(url) {
  state.customApi = url;
  renderNotes();
  if (state.room) {
    // 新的伺服器上不一定有這個房間，重新確認
    const code = state.room;
    poller?.stop();
    poller = null;
    state.room = null;
    enterRoom(code);
  } else {
    render();
  }
}

// ---------- 輪詢（每 2 秒 GET host，第 9.7 節） ----------

function startPolling() {
  poller?.stop();
  poller = api.createPoller({
    base: baseUrl(),
    room: state.room,
    role: 'host',
    onData: receive,
    onError: pollError,
  });
  poller.start();
}

function receive(data) {
  updateLive(data);
  markOk();
  // 版本相同時只有登記中的標示與閒置秒數：只重畫各組欄位
  if (data.same) {
    renderBars();
    return;
  }
  const prevGame = game;
  const prevSnap = state.snap;
  // 看到房間從遊戲中變成反思中：播放結算動畫（D-183）
  if (prevSnap?.room?.status === 'playing' && data.room?.status === 'reflecting') settleNext = true;
  state.snap = data;
  if (currentKey() !== viewKey) {
    // 重畫之前記下棋子的位置：重畫後從舊位置沿路線移動到新位置
    const oldPieces = prevGame ? capturePieces(main.querySelector('.host-route'), [...prevGame.teams.keys()]) : new Map();
    render();
    newRecordEffects(prevGame, prevSnap, oldPieces);
  } else renderBars();
}

/**
 * 新增的紀錄帶來的音效與動畫（D-171、D-172）。
 * 載入後的第一份快照（之前沒有遊戲狀態）、離線中、不是遊戲中時不觸發
 */
function newRecordEffects(prevGame, prevSnap, oldPieces) {
  if (!prevGame || !prevSnap || !game || state.offline) return;
  const ev = diffEvents(prevGame, game, prevSnap, state.snap, state.data);
  if (!ev) return;
  playSounds(ev);
  if (ev.lastScorer) {
    // 先換掉朱色的組再播動畫：分數跳動的元素就是新畫好的那一個
    lastScorer = ev.lastScorer;
    barsHold = 0;
    renderBars();
  }
  if (ev.gains.length) barsHold = Date.now() + 1600; // 分數跳動（1 秒）與底色（1.5 秒）播完之前不重畫各組欄位
  applyVisuals(state.strings, { route: main.querySelector('.host-route'), barsBox, layer: fxLayer }, ev, oldPieces);
}

function pollError(res) {
  // 房間被刪除：回到輸入房間碼的畫面。連線錯誤時輪詢會自動再試
  if (res.code === 'room_not_found') {
    leaveRoom('E-201');
    return;
  }
  markFail(res);
}

// ---------- 離線模式（第 11.7 節） ----------

/** 換房間或回到輸入房間碼時：離開離線模式，清除輸入過的總分 */
function resetOffline() {
  settleNext = false;
  settleTab = 'table';
  settleAnimating = false;
  feedTop = 0; // 換房間時即時動態從最上面開始
  lastScorer = null;
  feedAnchor = null;
  state.offline = false;
  state.lastOk = Date.now();
  offlineTotals.clear();
}

/** 讀取成功：離開離線模式。表格消失，輸入過的值留在記憶體中（D-164） */
function markOk() {
  state.lastOk = Date.now();
  if (state.offline) {
    state.offline = false;
    render();
  }
}

/**
 * 讀取失敗：從上次成功起連續 60 秒都失敗時進入離線模式。
 * 伺服器忙碌（busy）有回應，不算連不上。只在遊戲中進入（D-166）
 */
function markFail(res) {
  if (!res || !res.retryable || res.code === 'busy') return;
  if (state.offline || state.snap?.room?.status !== 'playing') return;
  if (Date.now() - state.lastOk < OFFLINE_MS) return;
  state.offline = true;
  render();
}

// ---------- 開始 ----------

async function start() {
  initLangMode();
  try {
    state.strings = (await loadJson('content/ui.json')).strings;
  } catch {
    showLoadError();
    return;
  }
  setPageTitle(state.strings['UI-04']);
  langButton = createLangButton(state.strings['UI-08']);
  soundButton = createSoundButton(state.strings);
  // 「開始」畫面：每次載入都先顯示，按下時解鎖音效（D-170）。後面的畫面照常載入
  showStartScreen(state.strings);
  try {
    // 遊戲中使用的資料。落腳地圖鑑（說明頁第 3 章）提供位置的名稱
    const [route, souvenirs, meals, guide, conceptData, promptData] = await Promise.all(
      ['route', 'souvenirs', 'meals', 'guide', 'concepts', 'prompts'].map((n) => loadJson(`content/${n}.json`)));
    const locations = [];
    const walk = (o) => {
      if (Array.isArray(o)) o.forEach(walk);
      else if (o && typeof o === 'object') {
        if (o.type === 'location') locations.push(o);
        else Object.values(o).forEach(walk);
      }
    };
    walk(guide);
    state.data = {
      route, souvenirs, meals, locations,
      concepts: conceptData.concepts,
      prompts: promptData.prompts,           // 問句的網站預設（房間設定橫幅的則數）
      variantNames: variantNamesFrom(guide), // 變體的名稱（G4-10 至 G4-40）
      awardNames: awardNamesFrom(guide),     // 成就獎賞的名稱（G5-21，D-180）
    };
  } catch {
    showLoadError();
    return;
  }
  try {
    state.configUrl = safeAppsScriptUrl((await loadJson('content/config.json')).apiUrl);
  } catch {
    state.configUrl = null;
  }
  state.customApi = savedHostApi();
  // 和 config.json 相同的網址等於預設值
  if (state.customApi === state.configUrl) state.customApi = null;
  settings = createSettings(state.strings, { configUrl: state.configUrl, onChange: changeApi });
  document.body.append(settings.dialog);
  qrDialog = createQrDialog(state.strings);
  document.body.append(qrDialog.dialog);
  qrDialog.button.addEventListener('click', () => qrDialog.open(state.room, joinUrl(state.room, state.customApi)));
  renderNotes();

  // 視窗大小或瀏覽器的顯示比例改變時，依新的大小重畫 QR Code（每格維持整數像素）
  let pending = false;
  window.addEventListener('resize', () => {
    if (pending || !redrawQr) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      redrawQr?.();
    });
  });

  // 各組欄位的「最後更新」每秒更新（只在遊戲中有內容）
  setInterval(renderBars, 1000);

  // 網址的 ?room= 優先，其次是這個分頁保存的房間碼
  const param = new URLSearchParams(location.search).get('room');
  const code = (param ?? readText('session', ROOM_KEY) ?? '').trim().toUpperCase();
  if (code && baseUrl()) {
    if (isValidId('room', code)) {
      await enterRoom(code);
      return;
    }
    state.roomInput = code;
    state.roomError = 'E-202';
  }
  render();
}

start();
