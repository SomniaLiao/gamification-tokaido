// 計分頁 play.html 的進入點（規格書第 4.3、10 節）。
// P2-2 先完成加入流程：房間碼 → 選組別 → 記錄員或同行者 → 等待開始或出發順序。
// 路線圖與登記在 P2-4 以後加入。

import { createApi, RETRY_SECONDS } from '../api.js';
import { appendBilingual, createLangButton, initLangMode, setPageTitle } from '../i18n.js';
import { isValidId } from '../paths.js';
import { readText, writeText, remove } from '../storage.js';
import { notice, orderView, roleNote, roomForm, teamLabel, teamPicker, waitingView } from './join.js';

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
  lateJoin: false,     // 開始遊戲之後才加入（P-122）
  roomError: null,     // E-201、E-202
  roomInput: '',       // 輸入框中的房間碼，顯示錯誤後保留，不必重打
  messages: [],        // 暫時的提示：{ ids, kind }
  joining: false,
};
let poller = null;
let langButton = null;  // 〔文〕按鈕只建立一次，避免重複加上事件監聽
let viewKey = '';       // 畫面上用到的資料，沒有改變時不重畫（避免搶走焦點）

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
  tools.append(langButton);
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
    row2.append(room);
    rows.push(row2);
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
  const status = state.snap?.room?.status;
  if (state.team && status === 'reflecting') list.push(notice(s, ['E-205'], 'info'));
  if (state.team && status === 'closed') list.push(notice(s, ['E-203'], 'info'));
  notices.replaceChildren(...list);
}

function say(ids, kind = 'warn', vars) {
  state.messages = [{ ids, kind, vars }];
  renderNotices();
}

// ---------- 畫面 ----------

function render() {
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
    main.replaceChildren(teamPicker(s, { teams: state.snap.teams, disabled: state.joining, onPick: chooseTeam }));
    return;
  }

  const parts = [];
  if (state.role) {
    parts.push(roleNote(s, {
      role: state.role,
      persist: readText('local', `tkd.rec.${state.room}`) !== null,
      onPersist: setPersist,
      onChangeTeam: changeTeam,
    }));
  }
  const room = state.snap.room;
  if (room.status === 'ready') {
    parts.push(waitingView(s, { teams: state.snap.teams, myTeam: state.team }));
  } else if (room.status === 'playing') {
    parts.push(orderView(s, { order: room.order, myTeam: state.team, lateJoin: state.lateJoin }));
  }
  main.replaceChildren(...parts);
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
    // 連線錯誤：輪詢會自動再試
    say(['E-102'], 'warn', { seconds: POLL_RETRY });
  } else {
    state.snap = res.data;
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
        // 預設存 sessionStorage。無法保存時提醒不要重新整理（E-305）
        if (!api.saveToken(state.room, res.data.token, false)) say(['E-305'], 'warn');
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
  render();
}

/** 同行者改選組別（P-123） */
function changeTeam() {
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
}

// ---------- 輪詢 ----------

function startPolling() {
  poller?.stop();
  poller = api.createPoller({
    base: state.base,
    room: state.room,
    team: state.team,
    role: state.role === 'recorder' ? 'recorder' : 'companion',
    getToken: () => state.token,
    isReflecting: () => state.snap?.room?.status === 'reflecting',
    onData: receive,
    onError: pollError,
  });
  poller.start();
}

/** 畫面上用到的資料：狀態、出發順序、各組與是否已有記錄員 */
function currentKey() {
  const snap = state.snap;
  if (!snap || !snap.room) return '';
  const teams = snap.teams.map((t) => `${t.team}:${t.joined}:${t.recorderIdle === null ? 0 : 1}`).join(',');
  return [snap.room.status, snap.room.order.join(','), teams].join('|');
}

/** 合併快照：版本相同時只更新草稿與閒置秒數 */
function receive(data) {
  // 連線恢復：收起連線錯誤的提示
  if (state.messages.some((m) => m.ids.includes('E-102'))) {
    state.messages = [];
    renderNotices();
  }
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
  state.snap = data;
  if (currentKey() !== viewKey) render();
  else renderNotices();
}

function pollError(res) {
  if (res.code === 'token_invalid') {
    // 身分已失效：交給別的裝置，或房間已關閉。改為同行者（E-301）
    api.clearToken(state.room);
    state.token = null;
    state.role = 'companion';
    say(['E-301'], 'warn');
    poller.setRole('companion');
    render();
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
  const resolved = await api.resolveApiUrl();
  state.base = resolved.url;
  state.custom = resolved.custom;
  api.deviceId(); // 第一次開啟計分頁時產生裝置代碼（第 12.3 節）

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

start();
