// 計分頁 play.html 的進入點（規格書第 4.3、10 節）。
// 加入流程（P2-2）：房間碼 → 選組別 → 記錄員或同行者 → 等待開始或出發順序。
// 遊戲中（P2-4）：路線圖、行動卡、登記。修正與對帳（P2-5）。草稿同步與交接（P2-6）

import { createApi, RETRY_SECONDS } from '../api.js';
import { appendBilingual, createLangButton, initLangMode, setPageTitle } from '../i18n.js';
import { isValidId } from '../paths.js';
import { readText, writeText, remove } from '../storage.js';
import { notice, orderView, roleNote, roomForm, teamLabel, teamPicker, waitingView } from './join.js';
import { buildState, currentTurn } from '../game/state.js';
import { editInfo, repositionCheck, stopFull, supplementPlaces, targetsFor } from '../game/conditions.js';
import { teamScore } from '../game/score.js';
import { hintBar, routeMap, statsRow } from './map.js';
import { createSoundButton, play as playSound, vibrate } from '../sound.js';
import { bump, coinFly, popIn, stampDown } from '../motion.js';
import { STAMP_TEXT } from '../route-svg.js';
import { showStartScreen } from '../start-screen.js';
import { actionCard, draftFrom, draftFromPayload, draftPayload, newDraft } from './action-card.js';
import { confirmBox, menuBar, recordsPanel, repositionPanel, supplementAsk, supplementPicker } from './corrections.js';
import { edoReconcile, innSummary, reconcileCounts } from './summary.js';
import { hideConceptLabel, showConceptLabel } from './concept-label.js';
import { awardNamesFrom, isEarly, settleView } from './settle.js';
import { settle } from '../game/score.js';
import { concepts, reflectConcepts } from '../game/concepts.js';
import { reflectPrompts } from '../prompts.js';
import {
  REFLECT_MAX, charCount, countLine, createReflectInput, deadlineLine, reflectView, settleFold, startReflectButton,
} from './reflect.js';
import { cleanupJourneys, markClosedSeen, saveJourney } from './journey.js';
import { journeyEndView } from './journey-end.js';
import { journeyWords } from '../learn-words.js';
import { claimPanel, handoverCode, handoverPanel, orphanPanel, takeoverBox } from './handover.js';

// 介面文字本身讀不到時也要能顯示，所以這一句另外寫在程式裡（與 UI-14 相同，規格書第 4.1 節第四點）
const LOAD_ERROR = {
  zh: '內容載入失敗，請重新整理頁面。',
  ja: '内容を読み込めませんでした。ページを再読み込みしてください。',
};

// App 內建瀏覽器（LINE、Facebook、Instagram 等）的判斷（UI-30、UI-33，D-35）
const IN_APP = /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|KAKAOTALK/i;

const api = createApi();
const head = document.getElementById('play-head');
const notices = document.getElementById('play-notices');
const main = document.getElementById('main');

const state = {
  strings: null,
  base: null,          // Apps Script 網址
  custom: false,       // 使用其他教師的網址（UI-32）
  room: null,
  team: null,
  role: null,          // recorder、companion
  token: null,         // 記錄員的身分字串，只在記憶體與 storage 中
  snap: null,          // 最新的快照
  lateJoin: false,     // 開始遊戲之後才以記錄員加入（P-122）。伺服器沒有提供 late 時（第 15 版以前）使用
  roomError: null,     // E-201、E-202
  roomInput: '',       // 輸入框中的房間碼，顯示錯誤後保留，不必重打
  messages: [],        // 暫時的提示：{ ids, kind }
  joining: false,
  // ---------- 遊戲中（P2-4） ----------
  data: null,          // route、souvenirs、meals、learn、locations（落腳地圖鑑）
  selected: null,      // 路線圖上點選的位置
  draft: null,         // 行動卡填寫中的內容（重新繪製時保留）
  full: false,         // 看全程
  reason: null,        // 不能點的原因（P-230 至 P-241）
  pop: null,           // 得分動畫（暫時版）
  queueStatus: null,   // 寫入佇列的狀態（頁首的 E-101 至 E-103）
  countdown: null,     // V5：剩下的秒數，null 表示沒有倒數
  expired: false,      // V5：時間到
  wasMyTurn: false,
  // ---------- 修正與對帳（P2-5） ----------
  mode: null,          // edit、supplement-ask、supplement-pick、supplement、reposition、handover（記錄員）、claim（同行者）
  edit: null,          // { root, versionId, canMove }
  supp: null,          // { at, isNew }
  repo: null,          // { at }
  menuOpen: false,
  confirmUntil: 0,     // 登記後 30 秒顯示「剛才的內容正確嗎？」
  flash: null,         // 修正後的提示（P-405、P-419、P-433、P-445 等）
  coinOk: new Set(),   // 錢幣對帳按了〔一樣〕的旅館
  collapsed: new Set(),// 收合的小整理
  adjustOpen: false,
  adjustValue: null,
  // ---------- 交接與接手（P2-6） ----------
  handCode: null,      // 記錄員：顯示中的交接碼
  claimValue: '',      // 同行者：輸入中的交接碼
  claimError: null,    // { id, vars }：E-302、E-303 等
  busy: false,         // claim、takeover 等待回應中
  takeoverError: null,
  orphans: [],         // 新記錄員：舊裝置送來的未送出紀錄（輪詢附帶）
  orphanHandled: new Set(), // 已選擇補登或捨棄的編號（等伺服器移除前先不顯示）
  // ---------- 連線異常（P2-7、第 10.5 節） ----------
  offline: false,      // 離線模式：連續 60 秒所有請求都失敗
  lastOk: Date.now(),  // 最後一次成功連上伺服器的時間（讀取與寫入都算）
  recovering: false,   // 剛離開離線模式，等佇列送完時顯示 E-108
  recovered: false,    // 顯示 E-108 中
  sendFailed: false,   // 這個頁面送出紀錄失敗過（重試或伺服器忙碌），佇列送完時重設
  snapSig: '',         // 快照內容的雜湊（D-144），判斷內容是否改變
  clockOffset: 0,      // 伺服器時間 − 這台裝置的時間（毫秒），預定結束的提醒以伺服器時間計算
  // ---------- 反思（P3-6、第 10.9 節） ----------
  reflectView: null,   // 'settle'：看到房間轉為反思中的當下，先顯示結算。其他時候為反思畫面（D-185）
  settleOpen: false,   // 反思畫面最上方的「本局結果」是否展開
  reflectDirty: false, // 輸入框有還沒送出的修改
  reflectBusy: false,  // 送出中
  reflectError: null,  // 送出失敗的訊息編號
  reflectCleared: false, // 教師清除了反思，但輸入框正在編輯而保留了文字：顯示 P-826（D-196）
  reflectSentAt: 0,    // 最後一次送出成功的時刻。剛送出後的舊快照可能還沒有反思，不當作被清除
  composing: false,    // 輸入法組字中：不重畫
  renderLater: false,  // 組字中有重畫的需要，組字結束後補畫
};
// 連續這麼久所有請求都失敗時進入離線模式（第 10.5 節）
const OFFLINE_MS = 60000;
let queue = null;
// 伺服器已收到、但快照還沒讀回來的紀錄。這段時間仍算進畫面，避免分數短暫退回
let sent = [];
let countdownTimer = null;
let poller = null;
let soundButton = null; // 頁首的「🔊 音效／🔇 靜音」（第 5.6 節第二點）
let draftSender = null; // 記錄員的草稿同步（第 10.3 節）
let lastDraft = 'null';  // 上一次交給 draftSender 的內容，沒有改變時不送
let langButton = null;  // 〔文〕按鈕只建立一次，避免重複加上事件監聽
let viewKey = '';       // 畫面上用到的資料，沒有改變時不重畫（避免搶走焦點）
let reflectInput = null; // 反思的輸入框：只建立一次，重畫時放回同一個元素，輸入的文字不會消失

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
  const row = document.createElement('div');
  row.className = 'play-head-row';

  if (state.team) {
    row.append(teamLabel(s, state.team, 'play-team'));
  } else {
    const title = document.createElement('span');
    title.className = 'play-title';
    appendBilingual(title, s['UI-03']);
    row.append(title);
  }
  if (state.role) {
    const role = document.createElement('span');
    role.className = 'play-role';
    appendBilingual(role, s[state.role === 'recorder' ? 'P-201' : 'P-202']);
    row.append(role);
  }
  const tools = document.createElement('div');
  tools.className = 'play-tools';
  tools.append(soundButton, langButton);
  row.append(tools);

  const rows = [row];
  if (state.room) {
    const row2 = document.createElement('div');
    row2.className = 'play-head-row';
    const room = document.createElement('span');
    room.className = 'play-room';
    // 雙語排成一行（.tl），頁首不要太高
    const line = document.createElement('span');
    line.className = 'tl';
    appendBilingual(line, s['P-203'], 'span', { room: state.room });
    room.append(line);
    // 本組還不在快照時先不顯示錢幣與分數（teamInSnapshot）
    const game = playing() && teamInSnapshot() ? gameState() : null;
    if (game) {
      const t = game.teams.get(state.team);
      const here = game.route.places.get(t.pos.at);
      const seg = here.kind === 'inn' ? Math.min(4, here.seg + 1) : here.seg;
      row2.append(statsRow(s, { coins: t.coins, score: teamScore(game, state.team, state.data).total, seg }));
    }
    row2.append(room);
    rows.push(row2);
    // 寫入的狀態：傳送中、重試、伺服器忙碌（E-101 至 E-103，第 10.5 節）
    const q = state.queueStatus;
    if (q && q.state !== 'idle') {
      const st = document.createElement('p');
      st.className = 'play-sending';
      st.setAttribute('role', 'status');
      const id = q.state === 'sending' ? 'E-101' : q.state === 'busy' ? 'E-103' : 'E-102';
      appendBilingual(st, s[id], 'span', { seconds: q.seconds });
      rows.push(st);
    }
  }
  head.replaceChildren(...rows);
}

// ---------- 提示 ----------

function renderNotices() {
  const s = state.strings;
  const list = [];
  if (IN_APP.test(navigator.userAgent)) list.push(notice(s, ['UI-30', 'UI-33'], 'warn'));
  if (state.custom) list.push(notice(s, ['UI-32'], 'info'));
  for (const m of state.messages) list.push(notice(s, m.ids, m.kind, m.vars));
  if (state.role === 'recorder' && state.snap?.room?.status === 'playing') {
    // 離線模式（E-105、E-106）：照常登記，這台裝置計分，恢復後自動補送
    if (state.offline) list.push(notice(s, ['E-105', 'E-106'], 'warn'));
    // 黃色橫幅（E-104）：有紀錄超過橫幅門檻還沒送出，建議換手並告訴老師
    const minutes = state.settings().bannerMinutes ?? 2;
    const oldest = state.queueStatus?.oldest;
    // 重新整理後佇列裡的舊紀錄一載入就超過門檻，所以要等這個頁面實際送出失敗過才顯示
    if (oldest && (state.sendFailed || state.offline) && Date.now() - oldest >= minutes * 60000) list.push(notice(s, ['E-104'], 'warn', { bannerMinutes: minutes }));
    if (state.recovered) list.push(notice(s, ['E-108'], 'info'));
  }
  const status = state.snap?.room?.status;
  // 預定結束的提醒（P-214、D-52）：進入「提前提醒」的範圍時，各組都顯示
  const left = plannedLeft();
  if (state.team && status === 'playing' && left !== null) list.push(notice(s, ['P-214'], 'warn', { minutes: left }));
  if (state.team && status === 'reflecting') list.push(notice(s, ['E-205'], 'info'));
  if (state.team && status === 'closed') list.push(notice(s, ['E-203'], 'info'));
  notices.replaceChildren(...list);
}

/**
 * 距離預定結束還有幾分鐘（無條件進位）。沒有預定結束時刻、還沒進入提前提醒的範圍、或已經過了時回傳 null。
 * 以伺服器時間計算，學生手機的時鐘不準也不受影響
 */
function plannedLeft() {
  const end = Date.parse(state.snap?.room?.plannedEnd ?? '');
  if (!Number.isFinite(end)) return null;
  const ms = end - (Date.now() + state.clockOffset);
  const remind = (state.settings().remindMinutes ?? 5) * 60000;
  return ms > 0 && ms <= remind ? Math.ceil(ms / 60000) : null;
}

/** 讀到伺服器時間時，記下與這台裝置的差距 */
function syncClock(data) {
  const t = Date.parse(data?.serverTime ?? '');
  if (Number.isFinite(t)) state.clockOffset = t - Date.now();
}

function say(ids, kind = 'warn', vars) {
  state.messages = [{ ids, kind, vars }];
  renderNotices();
}

// ---------- 畫面 ----------

/**
 * 重畫畫面。重畫前記下焦點所在的欄位、游標位置與捲動位置，重畫後恢復，
 * 輪詢更新畫面時不打斷正在輸入的欄位（D-144）。選單、小整理等打開的狀態存在 state 中，重畫後照樣打開
 */
function render() {
  // 輸入法組字中換掉畫面會打斷組字：等組字結束再畫
  if (state.composing) {
    state.renderLater = true;
    return;
  }
  const keep = captureFocus();
  // 焦點在「剛才的內容正確嗎？〔修改〕」之中（D-198）
  const inConfirm = Boolean(document.activeElement?.closest?.('.confirm-box'));
  const y = window.scrollY;
  renderView();
  restoreFocus(keep);
  if (window.scrollY !== y) window.scrollTo(0, y);
  // 30 秒後這一區消失時，焦點不掉回頁首，改移到路線上本組目前的位置（D-198 第 3 點）
  if (inConfirm && !document.querySelector('.confirm-box')) focusOwnStop();
}

/** 把焦點移到路線上本組目前的位置（雙點的分支圓點也可以）。找不到時移到路線上方的〔看全程〕 */
function focusOwnStop() {
  if (!playing()) return;
  const pos = gameState().teams.get(state.team)?.pos;
  if (!pos) return;
  const button = pos.slot === 'branch'
    ? document.querySelector(`.stop-branch[data-id="${pos.at}"]`)
    : document.querySelector(`.stop[data-id="${pos.at}"] > .stop-btn`);
  (button ?? document.querySelector('.route-tools .btn'))?.focus({ preventScroll: true });
}

/** 焦點所在的欄位：以 id 找回，沒有 id 時以 name 與 value（選項鈕）找回 */
function captureFocus() {
  const el = document.activeElement;
  // #confirm-line：登記後移入焦點的「剛才的內容正確嗎？」，輪詢重畫後也要找回（P4-1）
  if (!el || el === document.body || !el.matches('input, textarea, select, button, a, #confirm-line')) return null;
  const text = el.matches('input[type="text"], input:not([type]), textarea');
  return {
    id: el.id || null,
    name: el.getAttribute('name'),
    value: el.value ?? null,
    tag: el.tagName,
    label: el.matches('button, a') ? el.textContent : null,
    start: text ? el.selectionStart : null,
    end: text ? el.selectionEnd : null,
  };
}

function restoreFocus(keep) {
  if (!keep) return;
  let el = keep.id ? document.getElementById(keep.id) : null;
  if (!el && keep.name) {
    el = [...document.querySelectorAll(`${keep.tag}[name]`)].find((x) => x.getAttribute('name') === keep.name && x.value === keep.value) ?? null;
  }
  if (!el && keep.label !== null) {
    // 按鈕以文字找回，同名的按鈕有好幾個時不猜
    const same = [...document.querySelectorAll(keep.tag)].filter((x) => x.textContent === keep.label);
    el = same.length === 1 ? same[0] : null;
  }
  if (!el || el === document.activeElement) return;
  el.focus({ preventScroll: true });
  if (keep.start !== null && typeof el.setSelectionRange === 'function') el.setSelectionRange(keep.start, keep.end);
}

function renderView() {
  viewKey = currentKey();
  renderHead();
  renderNotices();
  const s = state.strings;

  if (!state.base) {
    // 尚未設定伺服器（UI-31）。說明頁仍可閱讀
    main.replaceChildren(notice(s, ['UI-31'], 'warn'));
    return;
  }
  if (!state.room) {
    const form = roomForm(s, { value: state.roomInput, error: state.roomError, onSubmit: enterRoom });
    main.replaceChildren(form.panel);
    if (state.roomError) form.focus();
    return;
  }
  // 房間的資料還沒讀到，或正在等加入的回應（伺服器可能需要 5 至 10 秒）
  if (!state.snap || state.joining) {
    const p = document.createElement('p');
    p.className = 'join-loading';
    main.replaceChildren(appendBilingual(p, s['UI-10']));
    return;
  }
  if (!state.team) {
    main.replaceChildren(teamPicker(s, {
      teams: state.snap.teams,
      disabled: state.joining,
      onlyJoined: ['reflecting', 'closed'].includes(state.snap.room?.status),
      onPick: chooseTeam,
    }));
    return;
  }

  const parts = [];
  if (state.role) {
    parts.push(roleNote(s, {
      role: state.role,
      persist: readText('local', `tkd.rec.${state.room}`) !== null,
      closed: state.snap.room.status === 'closed',
      onPersist: setPersist,
      onChangeTeam: changeTeam,
    }));
  }
  const room = state.snap.room;
  if (room.status === 'ready') {
    parts.push(waitingView(s, { teams: state.snap.teams, myTeam: state.team }));
    main.replaceChildren(...parts);
    return;
  }
  if (room.status === 'reflecting') {
    // 反思中：轉為反思中的當下先顯示結算，按〔開始反思〕進入反思畫面（第 10.9 節第一點）
    hideConceptLabel();
    parts.push(...reflectingView());
    main.replaceChildren(...parts);
    return;
  }
  if (room.status === 'closed') {
    // 旅程結束畫面在上，結算收合在下，不放〔開始反思〕（第 10.10 節、D-184、D-187）
    hideConceptLabel();
    parts.push(...closedView());
    main.replaceChildren(...parts);
    return;
  }
  if (room.status !== 'playing') {
    main.replaceChildren(...parts);
    return;
  }
  // 開始後才加入：join 成功後、下一次讀取拿到含本組的快照之前，先顯示讀取中
  if (!teamInSnapshot()) {
    const p = document.createElement('p');
    p.className = 'join-loading';
    main.replaceChildren(appendBilingual(p, s['UI-10']));
    return;
  }
  main.replaceChildren(...playView());
  animatePop();
  syncDraft();
}

/** 記錄員：行動卡的內容有變時送出草稿。關閉行動卡時送 null，同行者的行動卡也跟著關閉 */
function syncDraft() {
  if (!draftSender || state.role !== 'recorder') return;
  let body = null;
  if (state.draft && !state.mode && state.selected) body = draftPayload(state.draft, 'move');
  else if (state.draft && state.mode === 'edit') body = draftPayload(state.draft, 'edit', { root: state.edit.root });
  else if (state.draft && state.mode === 'supplement') body = draftPayload(state.draft, 'supplement');
  const json = JSON.stringify(body);
  if (json === lastDraft) return;
  lastDraft = json;
  draftSender.update(body);
}

// 離開頁面（瀏覽器上一頁、選單的說明頁、行動卡的完整規則）時行動卡還開著：送出草稿 null，
// 主控頁不會一直顯示登記中（D-167 補註）。頁面內的取消、登記、切換畫面由 syncDraft 送出
window.addEventListener('pagehide', () => {
  if (!draftSender || state.role !== 'recorder' || lastDraft === 'null') return;
  draftSender.closeOnLeave();
  lastDraft = 'null';
});
// 按上一頁回到這一頁（瀏覽器從快取還原，畫面維持離開前的樣子）：行動卡還開著時重新送出草稿
window.addEventListener('pageshow', (event) => {
  if (event.persisted) syncDraft();
});

// ---------- 反思（第 10.9 節、P3-6） ----------

function reflectMode() {
  return state.snap?.room?.reflectMode === 'individual' ? 'individual' : 'group';
}

/** 這台裝置可以輸入：個人模式的每台裝置、小組模式的記錄員（第 10.9 節第三、四點） */
function canWrite() {
  return reflectMode() === 'individual' || state.role === 'recorder';
}

function serverNow() {
  return Date.now() + state.clockOffset;
}

function reflectOver() {
  const end = Date.parse(state.snap?.room?.deadline ?? '');
  return Number.isFinite(end) && end <= serverNow();
}

/** 記錄員的草稿中的反思（小組模式，第 10.3 節第四點）。來自網路，先確認格式 */
function draftReflectText() {
  const body = state.snap?.draft?.body;
  return body && body.mode === 'reflect' && typeof body.text === 'string' ? body.text : null;
}

/** 反思的輸入框：第一次需要時建立。之前送出過時放入送出的內容，小組模式另可接續伺服器上的草稿 */
function reflectInputFor() {
  if (!reflectInput) {
    reflectInput = createReflectInput({
      onInput: onReflectInput,
      onComposition: (on) => {
        state.composing = on;
        if (!on && state.renderLater) {
          state.renderLater = false;
          render();
        }
      },
    });
  }
  // 還沒輸入過：帶入伺服器上的內容（送出過的反思，或重新整理前記錄員的草稿）
  if (!state.reflectDirty && !reflectInput.value) {
    const saved = state.snap.reflection?.text ?? (reflectMode() === 'group' ? draftReflectText() : null);
    if (saved) reflectInput.value = saved;
  }
  return reflectInput;
}

function onReflectInput(text) {
  state.reflectDirty = true;
  // 學生自己清空輸入框：P-826 的提醒不再需要（D-196）
  if (state.reflectCleared && !text) {
    state.reflectCleared = false;
    document.querySelector('.reflect-cleared')?.remove();
  }
  // 字數就地更新，不重畫整個畫面
  document.getElementById('reflect-count')?.replaceWith(countLine(state.strings, charCount(text)));
  if (state.reflectError === 'E-603' || state.reflectError === 'E-403') {
    state.reflectError = null;
    document.querySelector('.reflect-error')?.remove();
  }
  // 小組模式：記錄員的輸入以草稿同步給同行者（第 10.9 節第三點）
  if (reflectMode() === 'group' && state.role === 'recorder' && draftSender) {
    const body = { mode: 'reflect', text };
    lastDraft = JSON.stringify(body);
    draftSender.update(body);
  }
}

/**
 * 教師清除了反思：前一份伺服器快照有本組（小組）或本裝置（個人）的反思，這一份沒有（D-196）。
 * 剛送出的 20 秒內不判斷：送出前發出的讀取可能晚到，帶回還沒有反思的舊快照
 */
function reflectionCleared(before, data) {
  if (!before || before.room?.status !== 'reflecting' || data.room?.status !== 'reflecting') return false;
  if (!before.reflection || data.reflection) return false;
  return Date.now() - state.reflectSentAt > 20000;
}

/**
 * 反思被清除後的輸入框（D-196）。輸入框的文字只在這個分頁的記憶體中（小組模式另有伺服器上的草稿），
 * 不存 localStorage 或 sessionStorage，所以沒有本機的草稿要刪。
 * 不在編輯中：清空。正在編輯（有還沒送出的修改、游標在輸入框中或組字中）：保留文字，顯示 P-826
 */
function onReflectionCleared() {
  if (!reflectInput) return;
  const editing = state.reflectDirty || state.composing || document.activeElement === reflectInput;
  if (editing && reflectInput.value.trim()) {
    state.reflectCleared = true;
    return;
  }
  reflectInput.value = '';
  state.reflectDirty = false;
  state.reflectCleared = false;
}

// reflect 的錯誤 → 畫面的文字（第 10.9 節第七點）。其他（連線失敗等）為 E-602，文字保留在輸入框
const REFLECT_ERRORS = { deadline: 'E-601', too_long: 'E-403', closed: 'E-203', token_invalid: 'E-301' };

async function submitReflect() {
  if (state.reflectBusy || !reflectInput) return;
  const text = reflectInput.value;
  if (!text.trim()) {
    state.reflectError = 'E-603';
    render();
    return;
  }
  if (charCount(text) > REFLECT_MAX) {
    state.reflectError = 'E-403';
    render();
    return;
  }
  const individual = reflectMode() === 'individual';
  state.reflectBusy = true;
  state.reflectError = null;
  render();
  // 個人模式以裝置代碼，小組模式以記錄員的身分字串（D-84）
  const res = await api.reflect(state.base, state.room, state.team, text, individual ? null : state.token);
  state.reflectBusy = false;
  if (res.ok) {
    // 下一次讀取前先顯示「已送出」或「已更新」
    const old = state.snap.reflection;
    const time = res.data && res.data.time ? res.data.time : new Date(serverNow()).toISOString();
    state.snap.reflection = { text, first: old?.first ?? time, last: time, edits: old ? (Number(old.edits) || 0) + 1 : 0 };
    state.reflectDirty = false;
    state.reflectCleared = false;
    state.reflectSentAt = Date.now();
    if (!individual && draftSender) {
      draftSender.update(null); // 送出後清掉草稿，同行者改看送出的內容
      lastDraft = 'null';
    }
  } else {
    state.reflectError = REFLECT_ERRORS[res.code] ?? 'E-602';
  }
  render();
}

/** 反思中的畫面：結算（當下）或反思畫面（結算收合在最上方） */
function reflectingView() {
  const s = state.strings;
  const settleNode = settleScreen();
  if (state.reflectView === 'settle') {
    settleNode.append(startReflectButton(s, () => {
      state.reflectView = 'reflect';
      render();
      window.scrollTo(0, 0);
    }));
    return [settleNode];
  }
  const parts = [settleFold(s, settleNode, { open: state.settleOpen, onToggle: (open) => { state.settleOpen = open; } })];
  const recorder = state.role === 'recorder';
  const group = reflectMode() === 'group';
  if (state.mode === 'handover' && recorder) {
    parts.push(handoverPanel(s, { code: state.handCode, onClose: exitMode }));
  } else if (state.mode === 'claim' && !recorder) {
    parts.push(claimView());
  } else if (group && !recorder && takeoverOpen()) {
    // 小組模式：記錄員超過接手門檻沒有聯繫時可以接手（課後只剩同行者時也一樣）
    parts.push(takeoverBox(s, { seconds: takeoverLimit(), busy: state.busy, error: state.takeoverError, onTakeover: submitTakeover }));
  }
  const game = buildState({ room: state.snap.room, teams: state.snap.teams, records: state.snap.records }, state.data);
  const writer = canWrite();
  parts.push(reflectView(s, {
    mode: reflectMode(),
    writer,
    deadline: state.snap.room.deadline ?? null,
    serverNow: serverNow(),
    concepts: reflectConcepts(game, state.snap.records, state.team, { early: isEarly(game) }),
    conceptData: state.data.concepts,
    prompts: reflectPrompts(state.snap.room.prompts, state.data.prompts),
    input: writer ? reflectInputFor() : null,
    reflection: state.snap.reflection ?? null,
    companionText: writer ? null : draftReflectText(),
    busy: state.reflectBusy,
    error: state.reflectError,
    cleared: state.reflectCleared,
    over: reflectOver(),
    onSubmit: submitReflect,
  }));
  parts.push(reflectMenu());
  return parts;
}

/** 反思中的選單：記錄員為交接，小組模式的同行者為「我來當記錄員」，都附遊戲說明 */
function reflectMenu() {
  const items = [];
  if (state.role === 'recorder') items.push({ id: 'P-224', onClick: startHandover });
  else if (reflectMode() === 'group') items.push({ id: 'P-225', onClick: startClaim });
  items.push({ id: 'UI-19', href: 'index.html' });
  return menuBar(state.strings, {
    open: state.menuOpen,
    onToggle: () => { state.menuOpen = !state.menuOpen; render(); },
    disabled: false,
    reasonText: null,
    items,
  });
}

/**
 * 房間已關閉：旅程結束畫面（第 10.10 節）與收合的結算（D-187）。
 * 最終分數取自本機的旅程（tkd.journey），沒有時以快照計算並補存。已送出的反思不顯示（D-187）
 */
function closedView() {
  const s = state.strings;
  const snap = state.snap;
  const game = buildState({ room: snap.room, teams: snap.teams, records: snap.records }, state.data);
  // 最終分數是結算的合計（含成就獎賞卡與捐獻排名），不是遊戲中的分數（teamScore 不含這兩項）
  const final = settle(game, state.data, { early: isEarly(game) }).rows.find((r) => r.team === state.team);
  const journey = markClosedSeen(state.room, state.team, game, final ? final.total : teamScore(game, state.team, state.data).total);
  const parts = [];
  if (journey) {
    const { hl, ids } = journeyWords(journey, game.route);
    // 特產與膳食的詞只存 ref，文字取自 souvenirs.json 與 meals.json（D-59，與說明頁相同）
    const cards = new Map([...state.data.souvenirs.cards, ...state.data.meals.cards].map((c) => [c.id, c]));
    const words = state.data.learn.words.map((w) => (w.ref ? { ...cards.get(w.ref), id: w.id } : w));
    const byId = new Map(words.map((w) => [w.id, w]));
    parts.push(journeyEndView(s, {
      total: journey.total,
      words: ids.map((id) => byId.get(id)).filter((w) => w && w.ja && w.zh),
      hl,
    }));
  }
  parts.push(settleFold(s, settleScreen(), { open: state.settleOpen, onToggle: (open) => { state.settleOpen = open; } }));
  return parts;
}

/** 提交時限的剩餘時間隨時間更新：只換掉那一行，不重畫。超過時限時重畫（按鈕變灰） */
function tickDeadline() {
  if (state.snap?.room?.status !== 'reflecting') return;
  const line = document.getElementById('reflect-deadline');
  if (!line) return;
  const next = deadlineLine(state.strings, state.snap.room.deadline ?? null, serverNow());
  if (next.classList.contains('is-over') !== line.classList.contains('is-over')) render();
  else line.replaceWith(next);
}

// ---------- 遊戲中（第 10.6 節） ----------

function playing() {
  return Boolean(state.team && state.data && state.snap && state.snap.room && state.snap.room.status === 'playing');
}

/**
 * 快照裡有沒有本組。開始後才加入的組，在 join 送出前與 join 成功後的第一次讀取之前，
 * 快照裡還沒有這一組，直接取本組的位置、錢幣會出錯，join 也送不出去（FV2G3）
 */
function teamInSnapshot() {
  return Boolean(state.team && state.snap?.teams?.some((x) => x.team === state.team));
}

/** 快照的紀錄 ＋ 本機還沒送出的紀錄。還沒送出的也先算進畫面（登記後立即顯示得分） */
function allRecords(extra) {
  const records = state.snap.records.slice();
  const known = new Set(records.map((r) => r.id));
  let seq = records.reduce((m, r) => Math.max(m, r.seq), 0);
  sent = sent.filter((rec) => !known.has(rec.id));
  const pending = queue && state.role === 'recorder' ? queue.pending().map((x) => x.rec) : [];
  for (const rec of [...sent, ...pending, ...(extra ? [extra] : [])]) {
    if (known.has(rec.id)) continue;
    known.add(rec.id); // 同一筆不重複加入（已送出與佇列中）
    seq += 1;
    records.push({ ...rec, team: state.team, seq, void: false, target: rec.target ?? null });
  }
  return records;
}

function gameState(extra) {
  return buildState({ room: state.snap.room, teams: state.snap.teams, records: allRecords(extra) }, state.data);
}

/** 修改：排除這次停留（登記與之前的修改）後的狀態。行動卡的錢幣、已售出的卡依此計算 */
function gameStateWithout(rootId) {
  const records = allRecords();
  const drop = new Set([rootId]);
  for (const r of records) if (r.kind === 'edit' && drop.has(r.target)) drop.add(r.id);
  return buildState({ room: state.snap.room, teams: state.snap.teams, records: records.filter((r) => !drop.has(r.id)) }, state.data);
}

/**
 * 結算畫面：只用伺服器上的紀錄計算（本機還沒送出的不計入，第 8.6 節第五點）。
 * 提前結束時，本機還沒送出的紀錄與填寫中的草稿列為「未計入」（第 10.8 節第四點）
 */
function settleScreen() {
  const snap = state.snap;
  const game = buildState({ room: snap.room, teams: snap.teams, records: snap.records }, state.data);
  const result = settle(game, state.data, { early: isEarly(game) });
  const known = new Set(snap.records.map((r) => r.id));
  const pending = queue && state.role === 'recorder' ? queue.pending().map((x) => x.rec) : [];
  const records = [...sent, ...pending].filter((r) => !known.has(r.id) && r.at);
  return settleView(state.strings, result, {
    team: state.team,
    game,
    data: state.data,
    awardNames: state.data.awardNames,
    unsent: { records, draft: state.role === 'recorder' && Boolean(state.draft && state.selected) },
  });
}

/** 位置的名稱（落腳地圖鑑的名稱） */
function placeName(game, at) {
  const place = game.route.places.get(at);
  const block = state.data.locations.find((b) => b.kind === place.kind);
  return block ? block.title : { zh: '', ja: '' };
}

function playView() {
  const s = state.strings;
  const game = gameState();
  const team = state.team;
  const t = game.teams.get(team);
  const recorder = state.role === 'recorder';
  // 離線模式中看不到別組之後的移動：不檢查輪到誰與別組占用的位置，以桌上為準（D-139）
  const offline = state.offline && recorder;
  // 輪到的組：與主控頁共用同一個判斷（D-156）
  const turn = offline ? null : currentTurn(game);
  const myTurn = offline || turn === team;
  // V5 的倒數依「輪到你們」開始，離線時無法判斷，所以不倒數
  updateCountdown(myTurn && recorder && !offline);
  const targets = targetsFor(game, team, { expired: state.expired, offline });
  const parts = [];

  // 出發前：出發順序與排列方式（D-57）
  if (t.pos.at === 'INN-0' && !t.history.length) {
    // 開始後才加入以伺服器的 late 為準：重新整理後、同行者也看得到 P-122（D-205）。
    // 舊版伺服器沒有這個欄位時，退回這個頁面記下的狀態
    const mine = state.snap?.teams?.find((x) => x.team === team);
    const lateJoin = typeof mine?.late === 'boolean' ? mine.late : state.lateJoin;
    parts.push(orderView(s, { order: game.order, myTeam: team, lateJoin }));
  }
  const here = game.route.places.get(t.pos.at);
  parts.push(hintBar(s, {
    // 離線時不知道輪到哪一組，提示列留白
    myTurn: myTurn && !offline,
    turnTeam: turn,
    // 在旅館等待：還有組沒抵達這間旅館時才顯示。全部到齊後改顯示輪到哪一組（丙-2）
    waitingInn: !myTurn && here.kind === 'inn' && t.pos.at !== 'INN-0' && t.pos.at !== 'INN-4'
      && [...game.teams.values()].some((o) => !o.history.some((h) => h.at === t.pos.at)),
    freeGate: myTurn && t.pos.at === 'GATE',
    countdown: myTurn && recorder && state.settings().v5 ? state.countdown : null,
  }));
  if (state.expired && myTurn) parts.push(notice(s, ['P-212'], 'warn'));

  // V5 時間到時，已開啟的行動卡若不是剩下的位置就關閉（第 8.7 節 V5 第三點）
  if (!state.mode && state.selected && !targets.some((x) => x.at === state.selected && x.ok)) {
    state.selected = null;
    state.draft = null;
  }
  // 步調保護：輪到本組而記錄員正在修正（第 8.8 節第七點）
  // 交接、本組紀錄、輸入交接碼不是修正，不提示
  if (state.mode && !['handover', 'records', 'claim'].includes(state.mode) && myTurn) parts.push(notice(s, ['P-213'], 'warn'));
  if (state.flash) parts.push(notice(s, [state.flash.id], 'info', state.flash.vars));
  // 本組紀錄：記錄員與同行者都可以看（D-138）
  if (state.mode === 'records') {
    parts.push(recordsPanel(s, { rows: recordRows(game), onClose: exitMode }));
    parts.push(recorder ? menu(game) : companionMenu());
    return parts;
  }
  if (state.mode === 'handover' && recorder) {
    parts.push(handoverPanel(s, { code: state.handCode, onClose: exitMode }));
    parts.push(menu(game));
    return parts;
  }
  if (state.mode && recorder) {
    parts.push(...correctionView(game, myTurn));
    parts.push(menu(game));
    return parts;
  }
  // 同行者：輸入交接碼（第 10.4 節第一點）
  if (state.mode === 'claim' && !recorder) {
    parts.push(claimView());
    parts.push(companionMenu());
    return parts;
  }
  // 新記錄員：舊裝置上沒有送出的紀錄，逐筆選擇補登或捨棄（第 10.4 節第三點）
  if (recorder) {
    const items = orphanItems(game);
    if (items.length) parts.push(orphanPanel(s, { items, onSupplement: supplementOrphan, onDiscard: discardOrphan, busy: false }));
  }
  // 同行者：記錄員超過接手門檻沒有聯繫，或這一組沒有記錄員時（第 10.4 節第二點）
  if (!recorder && takeoverOpen()) {
    parts.push(takeoverBox(s, { seconds: takeoverLimit(), busy: state.busy, error: state.takeoverError, onTakeover: submitTakeover }));
  }
  parts.push(routeMap(s, state.data, game, team, {
    full: state.full,
    selected: recorder ? state.selected : companionAt(),
    reason: state.reason,
    targets,
    onSelect: (at) => {
      if (!recorder) return; // 同行者只看，記錄員點選的位置由草稿顯示
      state.reason = null;
      if (state.selected !== at) {
        state.selected = at;
        state.draft = newDraft(at, render);
      }
      stopCountdown(); // 在時間內點選位置即停止倒數（第 8.7 節 V5 第二點）
      render();
    },
    onReason: (id) => { state.reason = id; render(); },
    onToggle: () => { state.full = !state.full; render(); },
  }));

  if (state.pop) parts.push(scorePop(state.pop));
  // 登記後 30 秒：「剛才的內容正確嗎？〔修改〕」（D-62）
  if (recorder && Date.now() < state.confirmUntil) parts.push(confirmBox(s, startEdit));
  if (recorder && state.selected && state.draft) {
    const target = targets.find((x) => x.at === state.selected);
    parts.push(actionCard(s, state.data, game, team, { target, draft: state.draft, myTurn, onRegister: register }));
  }
  if (!recorder) {
    const card = companionCard(game, myTurn);
    if (card) parts.push(card);
  }
  // 旅館小整理：本組在旅館登記膳食之後，到下一段出發為止（第 10.7 節）
  const innNo = /^INN-[1-4]$/.test(t.pos.at) ? t.pos.at : null;
  if (innNo && stopFull(game, team, innNo)) {
    parts.push(innSummary(s, game, team, {
      inn: innNo,
      collapsed: state.collapsed.has(innNo),
      onToggle: () => { if (state.collapsed.has(innNo)) state.collapsed.delete(innNo); else state.collapsed.add(innNo); render(); },
      coinOk: state.coinOk.has(innNo),
      onSame: () => { state.coinOk.add(innNo); render(); },
      onSupplement: recorder ? startSupplement : () => {},
      onEdit: recorder ? startEdit : () => {},
      adjust: {
        open: state.adjustOpen,
        value: state.adjustValue,
        onOpen: () => { state.adjustOpen = true; render(); },
        onPick: (d) => { state.adjustValue = d; render(); },
        onConfirm: () => registerAdjust(innNo),
      },
      roomPrompts: state.snap.room.prompts,
      prompts: state.data.prompts,
      conceptData: state.data.concepts,
      records: allRecords(),
    }));
    // 江戶：對帳（第 10.8 節）
    if (innNo === 'INN-4') {
      const waiting = [...game.teams.values()].filter((o) => !o.reconciled).map((o) => o.team);
      parts.push(edoReconcile(s, game, team, state.data, {
        reconciled: t.reconciled,
        waiting,
        onDone: registerReconcile,
        onEdit: startEdit,
        onSupplement: startSupplement,
      }));
    }
  }
  // 離線模式中抵達江戶：大字顯示總分，請組員口頭告訴老師（第 10.5 節、D-140）
  if (offline && t.pos.at === 'INN-4') parts.push(offlineTotal(teamScore(game, team, state.data).total));
  parts.push(recorder ? menu(game) : companionMenu());
  return parts;
}

/** 離線時的總分（E-107、P-205）。完整的結算畫面在 P3-5 */
function offlineTotal(total) {
  const box = document.createElement('section');
  box.className = 'offline-total';
  box.setAttribute('role', 'status');
  const note = document.createElement('p');
  appendBilingual(note, state.strings['E-107']);
  const big = document.createElement('p');
  big.className = 'offline-total-value';
  appendBilingual(big, state.strings['P-205'], 'span', { n: total });
  box.append(note, big);
  return box;
}

// ---------- 連線異常（第 10.5 節、P2-7） ----------

/** 成功連上伺服器（讀取或寫入）：離開離線模式，等佇列送完時顯示 E-108 */
function markOk() {
  state.lastOk = Date.now();
  if (state.offline) {
    state.offline = false;
    // 有未送出的紀錄時，送完再顯示 E-108。沒有時不必提示
    state.recovering = Boolean(queue && queue.pending().length);
    render();
  }
}

/** 連線失敗：連續 60 秒都失敗時進入離線模式。伺服器忙碌（busy）有回應，不算失敗 */
function markFail(res) {
  if (!res || !res.retryable || res.code === 'busy') return;
  if (!state.offline && state.role === 'recorder' && Date.now() - state.lastOk >= OFFLINE_MS) {
    state.offline = true;
    state.recovering = false;
    state.recovered = false;
    render();
  }
}

/** 佇列送完：剛恢復連線時顯示 E-108，幾秒後收起 */
function queueDrained() {
  if (!state.recovering) return;
  state.recovering = false;
  state.recovered = true;
  renderNotices();
  setTimeout(() => { state.recovered = false; renderNotices(); }, 8000);
}

/** 快照存在這台裝置：離線時重新整理也能顯示（D-141）。只存遊戲中的房間，不含草稿與反思 */
function saveSnapshot(data) {
  const key = `tkd.snap.${state.room}`;
  if (!data || !data.room || data.room.status !== 'playing') {
    remove('local', key);
    remove('session', key);
    return;
  }
  // 保存位置跟著記錄員的身分字串：預設 sessionStorage，勾選 P-109 時才存 localStorage（D-141 補註）
  const area = readText('local', `tkd.rec.${state.room}`) !== null ? 'local' : 'session';
  remove(area === 'local' ? 'session' : 'local', key);
  const { draft, orphans, reflection, ...rest } = data;
  writeText(area, key, JSON.stringify(rest));
}

function loadSnapshot(code) {
  try {
    const key = `tkd.snap.${code}`;
    const data = JSON.parse(readText('session', key) ?? readText('local', key) ?? 'null');
    return data && data.room && Array.isArray(data.records) && Array.isArray(data.teams) ? data : null;
  } catch {
    return null;
  }
}

function takeoverLimit() {
  return state.settings().takeoverSeconds ?? 60;
}

/** 本組的記錄員超過接手門檻沒有聯繫，或沒有記錄員 */
function takeoverOpen() {
  const idle = state.snap.teams.find((x) => x.team === state.team)?.recorderIdle;
  return idle === null || (typeof idle === 'number' && idle >= takeoverLimit());
}

function companionAt() {
  const body = state.snap.draft?.body;
  return body && body.mode === 'move' && typeof body.at === 'string' ? body.at : null;
}

/** 同行者：記錄員正在填寫的行動卡，唯讀（第 10.3 節第二點） */
function companionCard(game, myTurn) {
  const d = draftFromPayload(state.snap.draft?.body, state.data, game.route);
  if (!d) return null;
  // 修改時以「沒有這次停留」的狀態計算，和記錄員看到的錢幣與選項一致
  const known = d.mode === 'edit' && d.root && state.snap.records.some((r) => r.id === d.root);
  const base = known ? gameStateWithout(d.root) : game;
  const target = targetsFor(base, state.team).find((x) => x.at === d.draft.at) ?? { at: d.draft.at, ok: true, toll: 0 };
  return actionCard(state.strings, state.data, base, state.team, {
    target: d.mode === 'supplement' ? null : target, draft: d.draft, myTurn, mode: d.mode, readonly: true, onRegister: () => {},
  });
}

// ---------- 修正類（第 8.8 節、P2-5） ----------

/** 最下方的選單：修改、補登、修正位置。V5 倒數中與對帳完成後變灰 */
function menu(game) {
  const s = state.strings;
  const t = game.teams.get(state.team);
  const counting = state.countdown !== null && state.countdown !== undefined;
  return menuBar(s, {
    open: state.menuOpen,
    onToggle: () => { state.menuOpen = !state.menuOpen; render(); },
    disabled: counting || t.reconciled,
    reasonText: counting ? s['P-450'] : t.reconciled ? s['E-404'] : null,
    items: [
      { id: 'P-221', onClick: startEdit },
      { id: 'P-222', onClick: startSupplement },
      { id: 'P-223', onClick: startReposition },
      // 交接不受倒數與對帳的限制
      { id: 'P-224', onClick: startHandover, always: true },
      { id: 'P-226', onClick: startRecords, always: true },
      { id: 'UI-19', href: 'index.html' },
    ],
  });
}

/** 同行者的選單：我來當記錄員（P-225） */
function companionMenu() {
  return menuBar(state.strings, {
    open: state.menuOpen,
    onToggle: () => { state.menuOpen = !state.menuOpen; render(); },
    disabled: false,
    reasonText: null,
    items: [{ id: 'P-225', onClick: startClaim }, { id: 'P-226', onClick: startRecords }, { id: 'UI-19', href: 'index.html' }],
  });
}

// ---------- 交接與接手（第 10.4 節、P2-6） ----------

async function startHandover() {
  state.menuOpen = false;
  state.mode = 'handover';
  state.handCode = null;
  render();
  state.handCode = await handoverCode(state.token);
  if (state.mode === 'handover') render();
}

function startRecords() {
  state.menuOpen = false;
  state.mode = 'records';
  render();
}

/** 本組紀錄的各列：依序號，含尚未送出的紀錄 */
function recordRows(game) {
  return allRecords()
    .filter((r) => r.team === state.team && KINDS.includes(r.kind) && game.route.places.has(r.at))
    .sort((a, b) => a.seq - b.seq)
    .map((r) => {
      const name = placeName(game, r.at);
      const body = r.body && typeof r.body === 'object' ? r.body : {};
      const act = body.act && typeof body.act === 'object' ? body.act : null;
      return {
        seq: r.seq,
        kind: KINDS.indexOf(r.kind),
        place: { zh: `${r.at} ${name.zh}`, ja: `${r.at} ${name.ja}` },
        detail: actDetail(act, body),
        void: Boolean(r.void),
      };
    });
}

/** 同行者：輸入交接碼的畫面（遊戲中與反思中共用） */
function claimView() {
  return claimPanel(state.strings, {
    value: state.claimValue,
    error: state.claimError,
    busy: state.busy,
    onInput: (v) => {
      const wasReady = /^\d{4}$/.test(state.claimValue);
      state.claimValue = v;
      // 按鈕的可按狀態改變時才重畫，避免每打一個字就重建輸入框。
      // 鎖定的說明（E-303）保留到下一次回應，老師解除後可以直接重試
      const keep = state.claimError && state.claimError.id === 'E-303';
      if (wasReady !== /^\d{4}$/.test(v) || (state.claimError && !keep)) {
        if (!keep) state.claimError = null;
        render();
      }
    },
    onSubmit: submitClaim,
    onCancel: exitMode,
  });
}

function startClaim() {
  state.menuOpen = false;
  state.mode = 'claim';
  state.claimValue = '';
  state.claimError = null;
  render();
  document.getElementById('claim-code')?.focus();
}

// claim、takeover 的錯誤 → 畫面的文字
const CLAIM_IDS = { code_wrong: 'E-302', locked: 'E-303', recorder_active: 'E-304' };

function claimError(res) {
  if (CLAIM_IDS[res.code]) return { id: CLAIM_IDS[res.code], vars: res.extra ?? {} };
  if (res.retryable) return { id: 'E-102', vars: { seconds: POLL_RETRY } };
  return { id: 'E-901', vars: {} };
}

async function submitClaim() {
  if (state.busy || !/^\d{4}$/.test(state.claimValue)) return;
  state.busy = true;
  // 等待回應時先收起上一次的說明，回應後再顯示新的結果
  state.claimError = null;
  render();
  const res = await api.claim(state.base, state.room, state.team, state.claimValue);
  state.busy = false;
  if (res.ok) becomeRecorder(res.data.token);
  else {
    state.claimError = claimError(res);
    // 錯誤時清空，重新輸入
    state.claimValue = '';
    render();
  }
}

async function submitTakeover() {
  if (state.busy) return;
  state.busy = true;
  state.takeoverError = null;
  render();
  const res = await api.takeover(state.base, state.room, state.team);
  state.busy = false;
  if (res.ok) becomeRecorder(res.data.token);
  else {
    state.takeoverError = claimError(res);
    render();
  }
}

// ---------- 舊裝置的未送出紀錄（第 10.4 節第三點） ----------

const KINDS = ['move', 'edit', 'supplement', 'reposition', 'adjust', 'reconcile']; // P-531 的順序
const ENC_IDS = { shokunin: 'UI-90', annaibito: 'UI-91', samurai: 'UI-92', kuge: 'UI-93', miko: 'UI-94' };
const ACT_KINDS = ['move', 'edit', 'supplement']; // 這三種的行動可以補登

/**
 * 舊手機：身分失效時，佇列中尚未送出的紀錄以 orphan 交給伺服器，成功後清空佇列。
 * 連線錯誤時依重試的間隔再送
 */
async function sendOrphans(oldToken, attempt = 0) {
  const recs = queue ? queue.pending().map((x) => x.rec) : [];
  if (!recs.length || !oldToken) return;
  const res = await api.orphan(state.base, state.room, state.team, oldToken, recs.slice(0, 50));
  if (res.ok || !res.retryable) {
    // 伺服器不收時（房間已結束等）也清空，避免下次成為記錄員時被送出
    queue.clear();
    render();
    return;
  }
  const seconds = RETRY_SECONDS[Math.min(attempt, RETRY_SECONDS.length - 1)];
  setTimeout(() => sendOrphans(oldToken, attempt + 1), seconds * 1000);
}

/** 尚未處理的舊紀錄。來自網路，先確認格式 */
function visibleOrphans(game) {
  return state.orphans.filter((o) => o && typeof o.id === 'string' && KINDS.includes(o.kind)
    && game.route.places.has(o.at) && !state.orphanHandled.has(o.id));
}

/** 畫面用的清單：種類、位置、內容、可能重複、能否補登 */
function orphanItems(game) {
  const s = state.strings;
  const team = state.team;
  const t = game.teams.get(team);
  const records = allRecords().filter((r) => r.team === team && !r.void);
  const places = supplementPlaces(game, team);
  return visibleOrphans(game).map((o) => {
    const body = o.body && typeof o.body === 'object' ? o.body : {};
    const act = ACT_KINDS.includes(o.kind) && body.act && typeof body.act === 'object' ? body.act : null;
    const name = placeName(game, o.at);
    // 與已登記的相同內容（同位置、同行動）標「可能重複」
    const dup = records.some((r) => r.at === o.at && (act
      ? ACT_KINDS.includes(r.kind) && JSON.stringify(r.body?.act ?? null) === JSON.stringify(act)
      : r.kind === o.kind));
    // 移動類的紀錄只取其行動，補在該位置。位置要在補登的範圍內，且這次停留還沒到上限（第 8.8 節第二點）
    const inRange = places.visited.includes(o.at) || places.newVisit.includes(o.at);
    const canSupplement = Boolean(act) && !t.reconciled && inRange && !stopFull(game, team, o.at);
    // 不能補登的原因（D-137）：這一種只能捨棄（P-526），或位置已經不能補登（P-527）
    let reason = null;
    if (!ACT_KINDS.includes(o.kind)) reason = { id: 'P-526', vars: { text: s['P-531'][KINDS.indexOf(o.kind)] } };
    else if (!canSupplement) reason = { id: 'P-527', vars: null };
    return {
      id: o.id,
      kind: KINDS.indexOf(o.kind),
      place: { zh: `${o.at} ${name.zh}`, ja: `${o.at} ${name.ja}` },
      detail: actDetail(act, body),
      dup,
      canSupplement,
      reason,
    };
  });
}

/** 行動的內容，讓新記錄員對照桌上的卡片（卡名、數字取自素材的資料。卡名不加編號，D-201） */
function actDetail(act, body) {
  const s = state.strings;
  const out = [];
  if (typeof body.delta === 'number') out.push(fill(s['P-442'], { delta: body.delta > 0 ? `+${body.delta}` : String(body.delta) }));
  if (!act) return out;
  const cards = new Map(state.data.souvenirs.cards.map((c) => [c.id, c]));
  const named = (ids) => ids.filter((id) => cards.has(id)).map((id) => cards.get(id));
  if (Array.isArray(act.buy) && act.buy.length) {
    const list = named(act.buy);
    out.push({ zh: list.map((c) => c.zh).join('、'), ja: list.map((c) => c.ja).join('、') });
  }
  if (act.value === 2 || act.value === 3) out.push(fill(s['P-308'], { n: act.value }));
  if ([1, 2, 3].includes(act.donate)) out.push(fill(s['P-346'], { n: act.donate }));
  if (ENC_IDS[act.enc]) out.push(s[ENC_IDS[act.enc]]);
  if (act.card && cards.has(act.card)) out.push({ zh: cards.get(act.card).zh, ja: cards.get(act.card).ja });
  if (typeof act.pano === 'string') {
    const block = state.data.locations.find((b) => b.kind === act.pano);
    if (block) out.push(block.title);
  }
  if (act.meal === 'skip') out.push(s['P-371']);
  else if (act.meal === 'festival') out.push(fill(s['P-376'], { festivalPrice: state.settings().festivalPrice, festivalScore: state.settings().festivalScore }));
  else if (typeof act.meal === 'string') {
    const m = state.data.meals.cards.find((c) => c.id === act.meal);
    if (m) out.push({ zh: m.zh, ja: m.ja });
  }
  return out;
}

/** 佔位字串先填好，畫面元件只負責以 textContent 寫入 */
function fill(text, vars) {
  const one = (t) => t.replace(/\{(\w+)\}/g, (all, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : all));
  return { zh: one(text.zh), ja: one(text.ja) };
}

function supplementOrphan(id) {
  const game = gameState();
  const o = visibleOrphans(game).find((x) => x.id === id);
  const item = o && orphanItems(game).find((x) => x.id === id);
  if (!o || !item || !item.canSupplement) return;
  const places = supplementPlaces(game, state.team);
  queue.add({ id: api.randomId(), kind: 'supplement', target: null, at: o.at, body: { act: o.body.act, newVisit: !places.visited.includes(o.at) } });
  flash('P-419');
  finishOrphan(id);
}

function discardOrphan(id) {
  finishOrphan(id);
}

/** 補登或捨棄之後：畫面先移除，再請伺服器移除（D-137）。連線錯誤時稍後再送 */
function finishOrphan(id, attempt = 0) {
  if (attempt === 0) {
    state.orphanHandled.add(id);
    if (!visibleOrphans(gameState()).length) flash('P-525');
    render();
  }
  api.orphanDone(state.base, state.room, state.token, [id]).then((res) => {
    if (res.ok || !res.retryable || attempt >= 5) return;
    const seconds = RETRY_SECONDS[Math.min(attempt, RETRY_SECONDS.length - 1)];
    setTimeout(() => finishOrphan(id, attempt + 1), seconds * 1000);
  });
}

/** 交接或接手成功：這台裝置成為記錄員（P-507）。身分字串預設存 sessionStorage */
function becomeRecorder(token) {
  state.token = token;
  state.role = 'recorder';
  state.mode = null;
  state.claimValue = '';
  state.claimError = null;
  state.takeoverError = null;
  state.menuOpen = false;
  if (!api.saveToken(state.room, token, false)) say(['E-305'], 'warn');
  else say(['P-507'], 'info');
  poller.setRole('recorder');
  startQueue();
  render();
}

function exitMode() {
  state.mode = null;
  state.edit = null;
  state.supp = null;
  state.repo = null;
  state.handCode = null;
  state.draft = null;
  state.selected = null;
  state.reason = null;
  render();
}

function flash(id, vars) {
  state.flash = { id, vars };
  setTimeout(() => { if (state.flash && state.flash.id === id) { state.flash = null; render(); } }, 5000);
}

/** 修改：對象為本組最後一筆登記或補登，原本的內容帶入行動卡（第 8.8 節第一點） */
function startEdit() {
  const game = gameState();
  const info = editInfo(game, allRecords(), state.team);
  state.menuOpen = false;
  if (!info.allowed) {
    flash(info.reason === 'reconciled' ? 'E-404' : 'P-404');
    render();
    return;
  }
  const version = game.effects.find((e) => e.rootId === info.target);
  const at = version ? version.at : info.at;
  state.edit = { root: info.target, versionId: version ? version.id : info.target, canMove: info.canMove, kind: version ? version.kind : 'move' };
  state.mode = 'edit';
  state.selected = at;
  state.draft = draftFrom(at, version ? version.gate : null, version ? version.act : null, render);
  render();
}

/** 補登：不在旅館時先詢問（第 8.8 節第七點） */
function startSupplement() {
  const game = gameState();
  const t = game.teams.get(state.team);
  state.menuOpen = false;
  state.mode = /^INN-[1-4]$/.test(t.pos.at) ? 'supplement-pick' : 'supplement-ask';
  render();
}

function startReposition() {
  state.menuOpen = false;
  state.mode = 'reposition';
  state.repo = { at: null };
  render();
}

/** 修正中的畫面：修改、補登、修正位置 */
function correctionView(game, myTurn) {
  const s = state.strings;
  const team = state.team;
  const parts = [];
  if (state.mode === 'edit') {
    // 以「沒有這次停留」的狀態計算可以選的位置、錢幣與卡片
    const base = gameStateWithout(state.edit.root);
    const all = targetsFor(base, team);
    const targets = state.edit.canMove && state.edit.kind === 'move'
      ? all
      : all.map((x) => (x.at === state.selected ? x : { ...x, ok: false, reason: x.ok ? null : x.reason }));
    parts.push(routeMap(s, state.data, base, team, {
      full: state.full,
      selected: state.selected,
      reason: state.reason,
      targets: targets.length ? targets : [{ at: state.selected, ok: true, toll: 0 }],
      onSelect: (at) => {
        state.reason = null;
        if (at !== state.draft.at) state.draft = newDraft(at, render);
        state.selected = at;
        render();
      },
      onReason: (id) => { state.reason = state.edit.canMove ? id : 'P-403'; render(); },
      onToggle: () => { state.full = !state.full; render(); },
    }));
    const target = all.find((x) => x.at === state.selected) ?? { at: state.selected, ok: true, toll: 0 };
    parts.push(actionCard(s, state.data, base, team, {
      target, draft: state.draft, myTurn, mode: 'edit', canMove: state.edit.canMove,
      onRegister: registerEdit, onCancel: exitMode,
    }));
  } else if (state.mode === 'supplement-ask') {
    parts.push(supplementAsk(s, () => { state.mode = 'supplement-pick'; render(); }, exitMode));
  } else if (state.mode === 'supplement-pick') {
    const places = supplementPlaces(game, team);
    parts.push(supplementPicker(s, {
      visited: places.visited,
      newVisit: places.newVisit,
      names: (at) => placeName(game, at),
      onPick: (at, isNew) => {
        if (stopFull(game, team, at)) {
          flash('P-418');
          render();
          return;
        }
        state.mode = 'supplement';
        state.supp = { at, isNew };
        state.draft = newDraft(at, render);
        render();
      },
      onCancel: exitMode,
    }));
  } else if (state.mode === 'supplement') {
    parts.push(actionCard(s, state.data, game, team, {
      target: null, draft: state.draft, myTurn, mode: 'supplement', onRegister: registerSupplement, onCancel: exitMode,
    }));
  } else if (state.mode === 'reposition') {
    // 修正位置：路線圖上任何位置都可以點，空著的位置才能確認（第 8.8 節的表格）
    const targets = game.route.list.filter((p) => p.id !== 'INN-0').map((p) => ({ at: p.id, ok: true, toll: 0 }));
    parts.push(routeMap(s, state.data, game, team, {
      full: state.full,
      selected: state.repo.at,
      reason: state.reason,
      targets,
      onSelect: (at) => {
        const why = repositionCheck(game, team, at);
        state.reason = why ? 'P-432' : null;
        state.repo.at = why ? null : at;
        render();
      },
      onReason: (id) => { state.reason = id; render(); },
      onToggle: () => { state.full = !state.full; render(); },
    }));
    parts.push(repositionPanel(s, {
      at: state.repo.at,
      name: state.repo.at ? placeName(game, state.repo.at) : null,
      onConfirm: registerReposition,
      onCancel: exitMode,
    }));
  }
  return parts;
}

/** 得分動畫（暫時版，正式的動畫與音效在 P3-3） */
function scorePop(pop) {
  const s = state.strings;
  const box = document.createElement('div');
  box.className = 'score-pop';
  box.setAttribute('role', 'status');
  // 宿場印章（抵達旅館，第 5.5 節）：裝飾，報讀軟體不讀
  if (pop.inn && STAMP_TEXT[pop.inn]) {
    const stamp = document.createElement('span');
    stamp.className = 'score-pop-stamp';
    stamp.setAttribute('aria-hidden', 'true');
    stamp.textContent = STAMP_TEXT[pop.inn];
    box.append(stamp);
  }
  // 小判（得分、拿到錢幣）：裝飾
  if (pop.points > 0 || pop.coins > 0) {
    const coin = document.createElement('span');
    coin.className = 'score-pop-coin';
    coin.setAttribute('aria-hidden', 'true');
    coin.textContent = '🪙';
    box.append(coin);
  }
  // 加分時才顯示分數（農家、公家等只有錢幣）
  if (pop.points > 0) {
    const value = document.createElement('span');
    value.className = 'score-pop-value';
    appendBilingual(value, s['P-308'], 'span', { n: pop.points });
    box.append(value);
  }
  // 錢幣增加時才顯示（P-309）。花費已反映在頁首的錢幣數字
  if (pop.coins > 0) {
    const c = document.createElement('span');
    appendBilingual(c, s['P-309'], 'span', { n: pop.coins });
    box.append(c);
  }
  if (pop.panoFirst) {
    const f = document.createElement('span');
    appendBilingual(f, s['P-361']);
    box.append(f);
  }
  return box;
}

/** 登記：組成紀錄，放入佇列送出（第 9.2.3 節、第 10.6.4 節） */
function register(record) {
  const rec = { id: api.randomId(), kind: 'move', target: null, at: record.at, body: { gate: record.gate, act: record.act } };
  const before = gameState();
  const after = gameState(rec);
  const b = before.teams.get(state.team);
  const a = after.teams.get(state.team);
  const effect = after.effects.find((e) => e.id === rec.id);
  // 沒有加分也沒有增加錢幣時（例如停在関所、這次不用膳）不顯示得分動畫
  state.pop = {
    points: teamScore(after, state.team, state.data).total - teamScore(before, state.team, state.data).total,
    // 得分動畫的錢幣：行動拿到的錢幣（農家、公家）。通行費與花費另外反映在頁首的錢幣
    coins: a.coins - b.coins + (record.gate === 'pay' ? after.settings.gateFee : 0),
    panoFirst: Boolean(effect && effect.pano && effect.pano.first),
    inn: /^INN-[1-4]$/.test(record.at) ? record.at : null, // 抵達旅館：太鼓與印章
    fresh: true, // 還沒播過動畫：畫面重畫時不重播
  };
  if (state.pop.points <= 0 && state.pop.coins <= 0 && !state.pop.panoFirst && !state.pop.inn) state.pop = null;
  else {
    popSound(state.pop);
    const pop = state.pop;
    setTimeout(() => { if (state.pop === pop) { state.pop = null; render(); } }, 5000);
  }
  state.selected = null;
  state.draft = null;
  state.reason = null;
  state.expired = false;
  // 登記後 30 秒內顯示「剛才的內容正確嗎？〔修改〕」，之後收進選單（D-62）
  state.confirmUntil = Date.now() + 30000;
  setTimeout(render, 30000);
  queue.add(rec);
  saveJourney(state.room, state.team, after, teamScore(after, state.team, state.data).total);
  render();
  // 行動卡關閉後焦點會掉到頁首：移到「剛才的內容正確嗎？」，下一個 Tab 就是〔修改〕（P4-1）
  document.getElementById('confirm-line')?.focus();
  // 即時標籤：得分動畫播完再滑入（第 10.6.4 節第三點）
  liveLabel(after, [rec.id], state.pop ? POP_MS : 0);
}

// 得分框的動畫約 0.6 秒，即時標籤在這之後滑入
const POP_MS = 700;

/**
 * 這幾筆登記中有即時標籤的概念時顯示（最後一筆為準）。
 * 是否顯示、顯示哪一個由 game/concepts.js 判斷（每次 1 則、每段 1 則、整局一次，第 8.9 節）
 */
function liveLabel(game, ids, delay) {
  if (!state.data.concepts) return;
  const set = new Set(ids);
  const ev = concepts(game).events.filter((e) => set.has(e.id) && e.live).pop();
  if (!ev) return;
  showConceptLabel(state.strings, state.data.concepts.find((c) => c.id === ev.live), delay);
}

/** 修正類的紀錄：放入佇列，畫面立即重算 */
function sendCorrection(rec, flashId) {
  queue.add({ id: api.randomId(), target: null, ...rec });
  if (flashId) flash(flashId);
  state.confirmUntil = 0;
  const game = gameState();
  saveJourney(state.room, state.team, game, teamScore(game, state.team, state.data).total);
  exitMode();
}

function registerEdit(record) {
  sendCorrection({ kind: 'edit', target: state.edit.versionId, at: record.at, body: { gate: record.gate, act: record.act } }, 'P-405');
}

function registerSupplement(record) {
  sendCorrection({ kind: 'supplement', at: state.supp.at, body: { act: record.act, newVisit: state.supp.isNew } }, 'P-419');
}

function registerReposition() {
  if (!state.repo || !state.repo.at) return;
  sendCorrection({ kind: 'reposition', at: state.repo.at, body: {} }, 'P-433');
}

/** 錢幣調整：每間旅館一次，−3 至 ＋3（第 8.8 節第三點） */
function registerAdjust(inn) {
  if (state.adjustValue === null) return;
  const delta = state.adjustValue;
  state.adjustOpen = false;
  state.adjustValue = null;
  sendCorrection({ kind: 'adjust', at: inn, body: { delta } }, 'P-445');
}

/** 江戶的對帳完成：送出當下的網站數字，之後不能再修正（第 10.8 節第二點） */
function registerReconcile() {
  const game = gameState();
  const t = game.teams.get(state.team);
  sendCorrection({ kind: 'reconcile', at: 'INN-4', body: { coins: t.coins, counts: reconcileCounts(game, state.team, state.data) } }, null);
}

// ---------- V5 倒數（第 8.7 節） ----------

/** 偵測到「輪到你們」的那一刻開始倒數。重新整理頁面會讓倒數重來（第 8.7 節 V5 第五點） */
function updateCountdown(myTurn) {
  const v5 = state.settings().v5;
  if (myTurn && !state.wasMyTurn && v5) {
    state.countdown = state.settings().countdown;
    state.expired = false;
    clearInterval(countdownTimer);
    countdownTimer = setInterval(() => {
      if (state.countdown === null) return;
      state.countdown -= 1;
      if (state.countdown <= 0) {
        state.countdown = null;
        state.expired = true;
        clearInterval(countdownTimer);
      }
      render();
    }, 1000);
  }
  if (!myTurn) stopCountdown();
  state.wasMyTurn = myTurn;
}

function stopCountdown() {
  clearInterval(countdownTimer);
  state.countdown = null;
}

// ---------- 流程 ----------

/** 輸入房間碼（第 10.1 節第一點）。格式不符時 E-202，找不到時 E-201 */
async function enterRoom(code) {
  state.roomInput = code;
  if (!isValidId('room', code)) {
    state.roomError = 'E-202';
    render();
    return;
  }
  state.roomError = null;
  state.room = code;
  state.snap = null;
  render();
  const res = await api.readState(state.base, code, null);
  if (!res.ok) {
    if (res.code === 'room_not_found' || res.code === 'bad_request') {
      state.room = null;
      state.roomError = 'E-201';
      render();
      return;
    }
    // 連線錯誤：輪詢會自動再試。存過快照時先顯示它，直接進入離線模式（D-141）
    const cached = loadSnapshot(code);
    if (cached) {
      state.snap = cached;
      state.snapCached = true; // 本機存下的快照：之後第一份伺服器的快照仍算「載入後的第一份」（D-171 補註）
      state.snapSig = contentSig(cached);
      state.lastOk = 0;
      state.offline = true;
    } else {
      say(['E-102'], 'warn', { seconds: POLL_RETRY });
    }
  } else {
    state.snap = res.data;
    state.snapCached = false;
    state.snapSig = contentSig(res.data);
    syncClock(res.data);
    saveSnapshot(res.data);
  }
  // 網址只留房間碼，重新整理後不必再輸入（其他教師的網址存在 tkd.api）
  history.replaceState(null, '', `?room=${code}`);

  const saved = readText('local', `tkd.team.${code}`);
  if (isValidId('team', saved)) {
    await chooseTeam(saved);
  } else {
    startPolling();
    render();
  }
}
const POLL_RETRY = 5;

/** 房間的設定（遊戲中為開始時複製的值） */
state.settings = () => state.snap?.room?.settings ?? {};

/**
 * 選組別。已有本組的身分字串時直接成為記錄員（重新整理後）。
 * 沒有時送出 join：沒有記錄員就成為記錄員，否則成為同行者（第 10.1 節）
 */
async function chooseTeam(team, attempt = 0) {
  state.team = team;
  writeText('local', `tkd.team.${state.room}`, team);
  const status = state.snap?.room?.status;
  const token = api.getToken(state.room);

  if (token) {
    state.token = token;
    state.role = 'recorder';
  } else if (status === 'ready' || status === 'playing' || !status) {
    state.joining = true;
    render();
    const res = await api.join(state.base, state.room, team);
    state.joining = false;
    if (res.ok) {
      state.messages = [];
      state.role = res.data.role;
      if (res.data.role === 'recorder') {
        state.token = res.data.token;
        state.lateJoin = status === 'playing';
        // 預設存 sessionStorage。無法保存時提醒不要重新整理（E-305），這時不顯示 P-507
        if (!api.saveToken(state.room, res.data.token, false)) say(['E-305'], 'warn');
        // 房間不是準備中時，遊戲畫面沒有角色說明（P-107），改以提示顯示一次 P-507（D-204 補充）。
        // D-127 的重新發給也走這裡。準備中的畫面上方已有 P-107，不重複
        else if (status && status !== 'ready') say(['P-507'], 'info');
      }
    } else if (res.retryable) {
      // 連線錯誤：依重試的間隔再送一次 join
      const seconds = RETRY_SECONDS[Math.min(attempt, RETRY_SECONDS.length - 1)];
      say(['E-102'], 'warn', { seconds });
      setTimeout(() => { if (state.team === team && !state.role) chooseTeam(team, attempt + 1); }, seconds * 1000);
      render();
      return;
    } else {
      // 反思中、已關閉：不能加入，以同行者查看
      state.role = 'companion';
      if (res.code === 'closed') say(['E-203'], 'info');
      if (res.code === 'not_playing') say(['E-205'], 'info');
    }
  } else {
    state.role = 'companion';
  }
  startPolling();
  startQueue();
  render();
}

/** 同行者改選組別（P-123） */
function changeTeam() {
  hideConceptLabel();
  // 反思的輸入框屬於原本的組
  reflectInput = null;
  state.reflectDirty = false;
  state.reflectCleared = false;
  state.reflectError = null;
  remove('local', `tkd.team.${state.room}`);
  state.team = null;
  state.role = null;
  state.messages = [];
  startPolling();
  render();
}

/** 勾選「在這台裝置保留記錄員身分」：身分字串改存 localStorage（P-109、D-40） */
function setPersist(persist) {
  if (!state.token) return;
  if (!api.saveToken(state.room, state.token, persist)) say(['E-305'], 'warn');
  // 快照跟著身分字串搬到同一個地方（D-141 補註）
  if (state.snap) saveSnapshot(state.snap);
}

// ---------- 寫入佇列 ----------

// 伺服器拒絕的原因 → 畫面的文字（E 編號）
const REJECT_IDS = { bad_request: 'E-401', wrong_team: 'E-402', too_long: 'E-403', reconciled: 'E-404', closed: 'E-203' };

function startQueue() {
  if (state.role !== 'recorder') return;
  // 交接後同一台裝置可能再次成為記錄員：佇列與草稿各自只建立一次
  if (!draftSender) {
    draftSender = api.createDraftSender({ base: state.base, room: state.room, getToken: () => state.token });
    // 不設為 'null'：重新載入或從別的頁面回來時，伺服器上可能還留著前一個頁面的草稿。
    // 第一次同步時行動卡沒開，就送出 null 清掉，主控頁不會一直顯示登記中（D-167 補註）
    lastDraft = '';
  }
  if (queue) {
    queue.resume();
    return;
  }
  queue = api.createQueue({
    base: state.base,
    room: state.room,
    getToken: () => state.token,
    onStatus: (st) => {
      state.queueStatus = st;
      renderHead();
      // 黃色橫幅與離線模式的提示隨佇列的狀態更新
      renderNotices();
      if (st.state === 'retry') markFail({ retryable: true });
      if (st.state === 'retry' || st.state === 'busy') state.sendFailed = true;
      if (st.pending === 0) {
        state.sendFailed = false;
        queueDrained();
      }
    },
    onSent: (rec) => {
      sent.push(rec);
      markOk();
      poller?.refresh();
    },
    onRejected: (rec, res) => {
      const id = REJECT_IDS[res.code] ?? (res.code === 'not_playing' ? (state.snap?.room?.status === 'ready' ? 'E-204' : 'E-205') : 'E-901');
      say([id], 'warn', res.extra ?? {});
      render();
    },
    onTokenInvalid: () => pollError({ code: 'token_invalid' }),
    onStorageError: () => say(['E-305'], 'warn'),
  });
  queue.resume();
}

// ---------- 輪詢 ----------

function startPolling() {
  poller?.stop();
  // 房間已關閉：不再輪詢（第 10.10 節）
  if (state.snap?.room?.status === 'closed') return;
  poller = api.createPoller({
    base: state.base,
    room: state.room,
    team: state.team,
    role: state.role === 'recorder' ? 'recorder' : 'companion',
    getToken: () => state.token,
    isReflecting: () => state.snap?.room?.status === 'reflecting',
    // 個人模式：記錄員也以裝置代碼讀取，才讀得到本裝置的反思（D-193）
    readByDevice: () => state.snap?.room?.status === 'reflecting' && reflectMode() === 'individual',
    onData: receive,
    onError: pollError,
  });
  poller.start();
}

/** 畫面上用到的資料：狀態、出發順序、各組與是否已有記錄員 */
function currentKey() {
  const snap = state.snap;
  if (!snap || !snap.room) return '';
  // 遊戲中：紀錄有變（版本號）或未送出的紀錄有變時重畫
  if (snap.room.status === 'playing' && state.team) {
    // 同行者另看草稿的時間，記錄員每次改動都跟著重畫
    const draftTime = state.role === 'recorder' || state.mode === 'claim' ? '' : (snap.draft?.time ?? '');
    // 同行者另看「接手記錄」是否該出現
    const over = state.role === 'recorder' ? '' : String(takeoverOpen());
    // 記錄員另看還沒處理的舊紀錄
    const orphanKey = state.role === 'recorder' ? state.orphans.map((o) => o && o.id).filter((id) => !state.orphanHandled.has(id)).join(',') : '';
    // 以資料內容（雜湊）判斷，不以版本號判斷：版本號沒有更新時，內容改變也會重畫（D-144）
    return `${snap.room.status}|${state.snapSig}|${queue ? queue.pending().length : 0}|${sent.length}|${draftTime}|${over}|${orphanKey}`;
  }
  // 反思中：本組或本裝置的反思、同行者看的草稿與能否接手
  if (snap.room.status === 'reflecting' && state.team) {
    const r = snap.reflection ? `${snap.reflection.last}:${snap.reflection.edits}` : '';
    const draftTime = canWrite() || state.mode === 'claim' ? '' : (snap.draft?.time ?? '');
    const over = state.role === 'recorder' ? '' : String(takeoverOpen());
    return `reflecting|${state.snapSig}|${r}|${draftTime}|${over}|${state.role}`;
  }
  const teams = snap.teams.map((t) => `${t.team}:${t.joined}:${t.recorderIdle === null ? 0 : 1}`).join(',');
  return [snap.room.status, snap.room.order.join(','), teams, state.snapSig].join('|');
}

/**
 * 快照內容的雜湊：房間、各組、紀錄。各組的閒置秒數每次讀取都不同，不列入（另由 same 的回應更新）。
 * 用來判斷內容是否改變（D-144）
 */
function contentSig(data) {
  if (!data || !data.room) return '';
  const teams = (data.teams ?? []).map(({ recorderIdle, ...rest }) => rest);
  const text = JSON.stringify([data.room, teams, data.records ?? []]);
  // FNV-1a：簡單的字串雜湊，只用來比對是否相同
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${text.length}:${h.toString(16)}`;
}

/** 合併快照：版本相同時只更新草稿與閒置秒數 */
function receive(data) {
  markOk();
  // 讀取成功表示連得上伺服器：佇列正在等重試時立即補送，不必等到下一次（最長 60 秒）
  if (queue && state.role === 'recorder' && state.queueStatus && state.queueStatus.state === 'retry') queue.retryNow();
  // 連線恢復：收起連線錯誤的提示
  if (state.messages.some((m) => m.ids.includes('E-102'))) {
    state.messages = [];
    renderNotices();
  }
  if (Array.isArray(data.orphans)) state.orphans = data.orphans;
  if (data.same && state.snap) {
    state.snap.draft = data.draft ?? null;
    if (data.idle) {
      for (const t of state.snap.teams) if (Object.hasOwn(data.idle, t.team)) t.recorderIdle = data.idle[t.team];
    }
    // 選組畫面上「已有記錄員」可能改變
    if (currentKey() !== viewKey) render();
    return;
  }
  if (data.same) return;
  // 載入後的第一份快照只用來顯示，不播音效、不跑動畫（D-171 補註）。
  // 之前沒有快照，或之前顯示的是本機存下的快照（連不上時，D-141）時，都當作第一份
  const before = state.snapCached ? null : state.snap;
  state.snapCached = false;
  const wasMyTurn = before ? myTurnNow() : true;
  // 看到房間從遊戲中變成反思中的當下：先顯示結算（第 10.9 節第一點）。
  // 只比較兩份伺服器的快照，載入後的第一份或本機存下的快照不算（D-185）
  if (before?.room?.status === 'playing' && data.room?.status === 'reflecting') state.reflectView = 'settle';
  if (data.room?.status === 'playing') state.reflectView = null;
  if (reflectionCleared(before, data)) onReflectionCleared();
  state.snap = data;
  // 房間已關閉：不再輪詢，改顯示旅程結束畫面（第 10.10 節）
  if (data.room?.status === 'closed') poller?.stop();
  state.snapSig = contentSig(data);
  syncClock(data);
  saveSnapshot(data);
  companionPop(before);
  // 輪到本組：拍子木與震動，只在「別組 → 本組」改變的那一次（第 10.6.1 節第三點、第 5.6 節第五點）
  if (!wasMyTurn && myTurnNow()) {
    playSound('hyoshigi');
    vibrate([80, 60, 80]);
  }
  if (currentKey() !== viewKey) render();
  else renderNotices();
}

/**
 * 同行者：讀到本組新的登記時顯示得分動畫（第 10.3 節第三點）。
 * 以新舊快照各算一次，差額就是這次登記得到的分數與錢幣
 */
function companionPop(before) {
  if (state.role === 'recorder' || !before || !before.records || !state.data) return;
  if (before.room?.status !== 'playing' || state.snap.room?.status !== 'playing') return;
  // 舊的快照還沒有本組（開始後才加入）時沒有比較的基準
  if (!before.teams?.some((x) => x.team === state.team)) return;
  const old = new Set(before.records.map((r) => r.id));
  const fresh = state.snap.records.filter((r) => !old.has(r.id) && r.team === state.team && r.kind === 'move');
  if (!fresh.length) return;
  const a = buildState({ room: before.room, teams: before.teams, records: before.records }, state.data);
  const b = buildState({ room: state.snap.room, teams: state.snap.teams, records: state.snap.records }, state.data);
  const effect = b.effects.find((e) => e.id === fresh[fresh.length - 1].id);
  const toll = fresh.some((r) => r.body && r.body.gate === 'pay') ? b.settings.gateFee : 0;
  const pop = {
    points: teamScore(b, state.team, state.data).total - teamScore(a, state.team, state.data).total,
    coins: b.teams.get(state.team).coins - a.teams.get(state.team).coins + toll,
    panoFirst: Boolean(effect && effect.pano && effect.pano.first),
    inn: [...fresh].reverse().find((r) => /^INN-[1-4]$/.test(r.at))?.at ?? null,
    fresh: true,
  };
  // 即時標籤：同行者在讀到該紀錄時顯示同樣的標籤（第 10.6.4 節第三點）
  const hasPop = !(pop.points <= 0 && pop.coins <= 0 && !pop.panoFirst && !pop.inn);
  liveLabel(b, fresh.map((r) => r.id), hasPop ? POP_MS : 0);
  if (!hasPop) return;
  state.pop = pop;
  popSound(pop);
  setTimeout(() => { if (state.pop === pop) { state.pop = null; render(); } }, 5000);
}

/** 得分動畫的音效：抵達旅館為太鼓，其他有得分或錢幣時為小判（第 5.6 節），一次只發一聲 */
function popSound(pop) {
  if (pop.inn) playSound('taiko');
  else if (pop.points > 0 || pop.coins > 0) playSound('koban');
}

/** 剛出現的得分框播一次動畫（D-113：減少動態效果時 motion.js 不做） */
function animatePop() {
  if (!state.pop || !state.pop.fresh) return;
  const box = main.querySelector('.score-pop');
  if (!box) return;
  state.pop.fresh = false;
  popIn(box);
  bump(box.querySelector('.score-pop-value'), 200);
  coinFly(box.querySelector('.score-pop-coin'), 120);
  stampDown(box.querySelector('.score-pop-stamp'), 60);
}

/** 現在是否輪到本組（拍子木與震動的判斷）。離線時不判斷輪到誰（D-139） */
function myTurnNow() {
  if (!playing() || state.offline) return false;
  return currentTurn(gameState()) === state.team;
}

/**
 * 身分失效的原因：房間已關閉時所有記錄員的身分都會失效，這時不顯示「交給別的裝置」（E-301），
 * 只顯示房間已關閉（E-203），也不送出舊紀錄。其他情況才是交接，顯示 E-301 並送出 orphan
 */
async function explainTokenInvalid(oldToken) {
  const res = await api.readState(state.base, state.room, state.team);
  if (res.ok && res.data && res.data.room && res.data.room.status === 'closed') {
    state.snap = res.data;
    state.snapSig = contentSig(res.data);
    render();
    return;
  }
  say(['E-301'], 'warn');
  render();
  sendOrphans(oldToken);
}

function pollError(res) {
  markFail(res);
  if (res.code === 'token_invalid') {
    // 身分已失效：交給別的裝置，或房間已關閉。改為同行者（E-301）
    const oldToken = state.token;
    api.clearToken(state.room);
    draftSender?.cancel();
    draftSender = null;
    state.token = null;
    state.mode = null;
    state.handCode = null;
    state.menuOpen = false;
    state.role = 'companion';
    poller.setRole('companion');
    render();
    explainTokenInvalid(oldToken);
  } else if (res.code === 'room_not_found') {
    poller.stop();
    state.room = null;
    state.team = null;
    state.role = null;
    state.snap = null;
    state.roomError = 'E-201';
    history.replaceState(null, '', location.pathname);
    render();
  }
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
  setPageTitle(state.strings['UI-03']);
  langButton = createLangButton(state.strings['UI-08']);
  soundButton = createSoundButton(state.strings);
  // 「開始」畫面放在加入流程的最前面（D-130）。不等它關閉：後面的資料與房間照常載入，
  // 學生讀完說明按下〔開始〕時，畫面通常已經準備好了（D-170）
  showStartScreen(state.strings);
  try {
    // 遊戲中使用的資料。落腳地圖鑑（說明頁第 3 章）提供名稱、要做的事、會話句
    const [route, souvenirs, meals, learn, guide, prompts, conceptData] = await Promise.all(
      ['route', 'souvenirs', 'meals', 'learn', 'guide', 'prompts', 'concepts'].map((n) => loadJson(`content/${n}.json`)));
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
      route, souvenirs, meals, learn, locations, prompts: prompts.prompts, concepts: conceptData.concepts,
      awardNames: awardNamesFrom(guide), // 成就獎賞的名稱（說明頁的 G5-21，D-180）
    };
  } catch {
    showLoadError();
    return;
  }
  const resolved = await api.resolveApiUrl();
  state.base = resolved.url;
  state.custom = resolved.custom;
  api.deviceId(); // 第一次開啟計分頁時產生裝置代碼（第 12.3 節）
  cleanupJourneys(); // 房間關閉超過 30 天的旅程與佇列（第 7.10 節第二點、D-192）
  registerOffline();
  // 黃色橫幅的門檻（分鐘）要定時檢查：佇列重試的間隔最長 60 秒，只靠狀態更新會晚出現
  // 預定結束的提醒也要隨時間更新分鐘數
  setInterval(() => { if ((state.queueStatus && state.queueStatus.pending) || state.snap?.room?.plannedEnd) renderNotices(); }, 15000);
  // 反思的提交時限：剩餘時間每 30 秒更新
  setInterval(tickDeadline, 30000);

  const room = new URLSearchParams(location.search).get('room');
  if (state.base && room) {
    const code = room.trim().toUpperCase();
    if (isValidId('room', code)) {
      await enterRoom(code);
      return;
    }
    state.roomError = 'E-202';
  }
  render();
}

/**
 * 斷網時重新整理也能打開計分頁（D-142）：註冊 Service Worker（sw.js，網路優先）。
 * 第一次載入的檔案不會經過 Service Worker，所以把這個頁面用到的同網站檔案清單交給它存下
 */
async function registerOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    // 作用範圍限在 repo 的路徑內（sw.js 所在的資料夾）
    await navigator.serviceWorker.register('sw.js', { scope: './' });
    const reg = await navigator.serviceWorker.ready;
    // 這個頁面與它用到的檔案。網址參數與範圍外的檔案由 sw.js 去除
    const urls = [location.href, ...performance.getEntriesByType('resource').map((e) => e.name)]
      .filter((u) => new URL(u).origin === location.origin);
    reg.active?.postMessage({ type: 'cache', urls: [...new Set(urls)] });
  } catch {
    // 不支援或被瀏覽器拒絕時，照常使用（只是斷網時無法重新整理）
  }
}

start();
