/**
 * @OnlyCurrentDoc
 *
 * gamification-tokaido 的後端（規格書第 9 節）
 *
 * 使用方式（詳見教師頁 teacher.html 的「給教師」）：
 *   1. 在新的空白試算表選「擴充功能」→「Apps Script」，把本程式全部貼上並儲存
 *   2. 在編輯器上方選擇函式 setup，按「執行」，依畫面完成授權
 *   3. 「部署」→「新增部署作業」→ 類型「網頁應用程式」，執行身分「我」，存取權「所有人」
 *
 * 第一行的 @OnlyCurrentDoc 讓程式只要求存取「這一份試算表」的權限。
 * 本程式不含任何網址、帳號、電子郵件與憑證。
 */

// ============================================================
// 一、文字與固定資料
// ============================================================

// 介面文字只從內容稿轉換而來，程式中以編號引用（D-108）。
// GS-01 至 GS-88 為內容稿第 5 冊，P-111 至 P-115 為組名（選單的對話框使用）
// ==== GS_TEXT 開始（由 tmp/gs-embed.py 產生，不要手改） ====
const GS_TEXT = Object.freeze({
  "GS-01": "Tokaido 管理",
  "GS-02": "開新房間",
  "GS-03": "開始遊戲",
  "GS-04": "提前結束",
  "GS-05": "關閉房間",
  "GS-06": "解除交接碼鎖定",
  "GS-07": "清除這個房間的反思",
  "GS-08": "重新建立欄位",
  "GS-10": "已建立所有分頁、欄位與選單「Tokaido 管理」。下一步請把程式部署為網頁應用程式，步驟見教師頁（teacher.html）。",
  "GS-11": "已補上缺少的分頁、欄位與驗證，原有的資料沒有變動。",
  "GS-12": "請輸入房間碼。目前可以操作的房間：{text}",
  "GS-13": "目前沒有可以執行這個動作的房間。",
  "GS-14": "找不到房間碼 {room}，請確認後再試一次。",
  "GS-15": "房間 {room} 目前是「{status}」，不能執行這個動作。",
  "GS-16": "已取消，沒有任何變更。",
  "GS-17": "試算表正在處理其他操作，請稍等幾秒再試一次。",
  "GS-18": "發生錯誤，沒有任何變更。請再執行一次，仍然失敗時請重新執行「重新建立欄位」。",
  "GS-20": "已建立房間 {room}，狀態為「準備中」。請開啟主控畫面並輸入這個房間碼。",
  "GS-21": "要開始房間 {room} 的遊戲嗎？開始後會依已加入的組隨機決定出發順序，並把目前的「設定」與「問句」複製到這個房間。之後修改這兩個分頁，不會影響這個房間。",
  "GS-22": "問句：自訂 {custom} 則，預設 {default} 則。有 {n} 則在「狀態」欄有提醒，請先確認。",
  "GS-23": "目前還沒有組加入。仍要開始嗎？之後加入的組會排在出發順序的最後。",
  "GS-24": "房間 {room} 已開始。各組的畫面大約 10 秒內會更新。",
  "GS-25": "要提前結束房間 {room} 嗎？會以目前的狀態結算，記錄員還沒送出的紀錄不會計入。請先確認主控畫面沒有組在「登記中」。需要時，可以把「房間」分頁的狀態改回「遊戲中」。",
  "GS-26": "房間 {room} 已轉為「反思中」，提交時限從現在開始計算。",
  "GS-27": "要關閉房間 {room} 嗎？關閉後所有記錄員身分失效，學生不能再提交或修改反思。紀錄與反思仍保留在試算表中。",
  "GS-28": "房間 {room} 已關閉。",
  "GS-29": "目前鎖定的組：{text}。請輸入要解除的組名，例如「水色組」。",
  "GS-30": "房間 {room} 沒有被鎖定的組。",
  "GS-31": "找不到「{team}」，請輸入上面列出的組名。",
  "GS-32": "已解除{team}的鎖定，錯誤次數已歸零。",
  "GS-33": "房間 {room} 共有反思 {n} 則，最後送出時間為 {time}。清除前會先複製到「反思封存」分頁。確定要清除，請在下方輸入這個房間碼。",
  "GS-34": "輸入的房間碼不符，沒有清除任何反思。",
  "GS-35": "房間 {room} 沒有反思可以清除。",
  "GS-36": "已封存 {n} 則反思，並從「反思」分頁移除。這個房間的反思模式已解除鎖定，可以重新選擇。",
  "GS-50": "每組開始時領取的錢幣枚數。愈少，稀缺的感覺愈強。",
  "GS-51": "開啟時，旅館翻開的膳食卡只有組數張，後到的組可能沒有膳食可選。",
  "GS-52": "開啟時，路線上會插入一個関所。越過的組要付通行費，或停下一回合後免費通過。",
  "GS-53": "関所插在哪一個落腳地之後，填落腳地的編號，例如 4-06。不能填各段的最後一格。設在第 4 段時，各組抵達第 3 間旅館會看到関所的預告，設在其他段則沒有預告。",
  "GS-54": "越過関所時要付的錢幣枚數。",
  "GS-55": "開啟時，指定旅館最先抵達的組可以改吃祭り膳，得到較高的分數。",
  "GS-56": "舉辦祭典的旅館，INN-1 至 INN-3 分別是第 1 至第 3 間旅館。",
  "GS-57": "吃祭り膳得到的分數。一般膳食為 6 分。",
  "GS-58": "吃祭り膳要付的錢幣枚數。",
  "GS-59": "開啟時，輪到的組要在限定的秒數內選好位置。壓迫感最強，建議只在熟悉規則的班級使用。",
  "GS-60": "V5 開啟時，每一步選擇位置的秒數。",
  "GS-61": "小組：每組一則，由記錄員提交。個人：每台裝置各一則。這個房間送出第一則反思後就不能切換。",
  "GS-62": "從房間轉為「反思中」起算，超過時限後房間自動關閉。填 0 表示一直開放，直到教師關閉房間。",
  "GS-63": "關：不顯示概念。旅館整理：在旅館小整理與反思畫面列出遇到的概念。即時＋旅館整理：另在登記之後顯示概念標籤。",
  "GS-64": "記錄員超過這個秒數沒有連線，同組的同行者可以接手記錄。",
  "GS-65": "記錄員有紀錄超過這個分鐘數還沒送出時，計分頁顯示黃色橫幅，建議換一台裝置。",
  "GS-66": "「房間」分頁填了預定結束時刻時，在結束前幾分鐘提醒各組完成目前的登記。",
  "GS-70": "使用中",
  "GS-71": "已使用預設值（{reason}）",
  "GS-72": "超出範圍",
  "GS-73": "格式錯誤",
  "GS-80": "使用網站預設",
  "GS-81": "使用自訂",
  "GS-82": "不顯示",
  "GS-83": "中文空白，改用網站預設",
  "GS-84": "中文有 {n} 字，超過 200 字，改用網站預設",
  "GS-85": "提醒：日語空白，日語模式會顯示中文",
  "GS-86": "提醒：日語含有分號或破折號，仍會照樣使用",
  "GS-87": "（{time} 檢查）",
  "GS-88": "提醒：中文含有分號或破折號，仍會照樣使用",
  "P-111": "水色組",
  "P-112": "灰色組",
  "P-113": "綠色組",
  "P-114": "黃色組",
  "P-115": "紫色組",
});
// ==== GS_TEXT 結束 ====

// 関所可以插入的位置：全部落腳地，但不含各段的最後一格（規格書第 9.1.1 節）
// ==== GATE_SPOTS 開始（由 tmp/gs-embed.py 產生，不要手改） ====
const GATE_SPOTS = Object.freeze(["1-01", "1-02", "1-03", "1-04", "1-05", "1-06", "1-07", "1-08", "1-09", "1-10", "1-11", "1-12", "2-01", "2-02", "2-03", "2-04", "2-05", "2-06", "2-07", "2-08", "2-09", "2-10", "2-11", "3-01", "3-02", "3-03", "3-04", "3-05", "3-06", "3-07", "3-08", "3-09", "3-10", "3-11", "3-12", "4-01", "4-02", "4-03", "4-04", "4-05", "4-06", "4-07", "4-08", "4-09", "4-10", "4-11"]);
// ==== GATE_SPOTS 結束 ====

/** 取出文字並帶入 {名稱} 佔位字串 */
function t(id, vars) {
  let s = GS_TEXT[id];
  if (s === undefined) throw new Error('missing text ' + id);
  if (vars) {
    Object.keys(vars).forEach(function (k) {
      s = s.split('{' + k + '}').join(String(vars[k]));
    });
  }
  return s;
}

// 組別代碼與組名的編號（規格書第 7.9 節，組名為 P-111 至 P-115）
const TEAMS = ['mizu', 'hai', 'midori', 'ki', 'murasaki'];
const TEAM_NAME_IDS = { mizu: 'P-111', hai: 'P-112', midori: 'P-113', ki: 'P-114', murasaki: 'P-115' };

function teamName(team) {
  return t(TEAM_NAME_IDS[team]);
}

// 房間狀態：試算表中為中文，程式與通訊中為英文（規格書第 9.2.2 節第四點）
const STATUS_ZH = { ready: '準備中', playing: '遊戲中', reflecting: '反思中', closed: '已關閉' };
const STATUS_EN = { '準備中': 'ready', '遊戲中': 'playing', '反思中': 'reflecting', '已關閉': 'closed' };

// 房間碼可用的字元（規格書第 7.9 節），去掉容易看錯的 I、O、0、1
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// ============================================================
// 二、分頁與欄位（規格書第 9.1 節）
// ============================================================

// 分頁與欄位名稱只寫在規格書第 9.1 節（D-74）。
// text：設為純文字格式的欄位，避免「2-05」被當成日期、房間碼被當成數字
// checkbox：新的一列寫入時加上核取方塊
const REFLECTION_HEADERS = ['房間碼', '組別', '模式', '裝置代碼雜湊', '內容', '首次送出時間', '最後修改時間', '修改次數', '隱藏'];

const SHEET_DEFS = [
  { name: '設定', headers: ['項目', '值', '預設', '範圍', '說明', '狀態'], text: ['項目', '值', '預設', '範圍'] },
  { name: '問句', headers: ['編號', '用途', '方式', '中文', '日語', '狀態'], text: ['編號'] },
  {
    name: '房間',
    headers: ['房間碼', '桌數', '狀態', '預定結束時刻', '出發順序', '遊戲設定', '問句', '反思模式',
      '建立時間', '開始時間', '反思開始時間', '關閉時間', '備註'],
    text: ['房間碼', '出發順序', '遊戲設定', '問句', '反思模式'],
    dropdown: { '狀態': ['準備中', '遊戲中', '反思中', '已關閉'] },
  },
  {
    name: '組別',
    headers: ['房間碼', '桌', '組別', '加入順序', '交接碼錯誤次數', '解除鎖定', '對帳完成時間', '旅客'],
    text: ['房間碼', '組別'],
    checkbox: ['解除鎖定'],
  },
  {
    name: '記錄員',
    // 裝置代碼雜湊：同一台裝置重送 join 時重新發給身分字串（D-127）
    headers: ['房間碼', '組別', '身分雜湊', '建立時間', '狀態', '裝置代碼雜湊'],
    text: ['房間碼', '組別', '身分雜湊', '裝置代碼雜湊'],
    hidden: true,
  },
  {
    name: '紀錄',
    // 序號：伺服器寫入的遞增數字，判定抵達的先後。教師排序或刪除列也不會改變（D-124）
    headers: ['房間碼', '桌', '紀錄編號', '組別', '種類', '對象紀錄', '位置', '內容', '伺服器時間', '作廢', '序號'],
    text: ['房間碼', '紀錄編號', '組別', '種類', '對象紀錄', '位置', '內容'],
    checkbox: ['作廢'],
  },
  {
    name: '反思',
    headers: REFLECTION_HEADERS,
    text: ['房間碼', '組別', '模式', '裝置代碼雜湊', '內容'],
    checkbox: ['隱藏'],
  },
  {
    name: '反思封存',
    headers: REFLECTION_HEADERS.concat(['封存時間']),
    text: ['房間碼', '組別', '模式', '裝置代碼雜湊', '內容'],
  },
];

function sheetDef(name) {
  return SHEET_DEFS.filter(function (d) { return d.name === name; })[0];
}

// ============================================================
// 三、設定分頁（規格書第 9.1.1 節）
// ============================================================

// key 與前端 assets/js/game/rules.js 的 DEFAULT_SETTINGS 相同，修改時兩邊都要改。
// 試算表中顯示中文的值（開、關等），程式中轉為 true、false 或英文代碼
const ON_OFF = { '開': true, '關': false };
const SETTING_DEFS = [
  { key: 'coins', label: '起始錢幣', type: 'int', def: 5, min: 1, max: 10, range: '1 至 10', help: 'GS-50' },
  { key: 'v1', label: 'V1 美食團', type: 'enum', def: '開', map: ON_OFF, range: '開、關', help: 'GS-51' },
  { key: 'v2', label: 'V2 箱根関所', type: 'enum', def: '開', map: ON_OFF, range: '開、關', help: 'GS-52' },
  { key: 'gateAfter', label: '関所位置', type: 'gate', def: '4-06', range: '任何落腳地的編號，但不能是各段的最後一格（緊鄰旅館）', help: 'GS-53' },
  { key: 'gateFee', label: '関所通行費', type: 'int', def: 1, min: 1, max: 3, range: '1 至 3', help: 'GS-54' },
  { key: 'v4', label: 'V4 宿場祭り', type: 'enum', def: '關', map: ON_OFF, range: '開、關', help: 'GS-55' },
  { key: 'festivalInn', label: '祭り旅館', type: 'enum', def: 'INN-2', map: { 'INN-1': 'INN-1', 'INN-2': 'INN-2', 'INN-3': 'INN-3' }, range: 'INN-1、INN-2、INN-3', help: 'GS-56' },
  { key: 'festivalScore', label: '祭り分數', type: 'int', def: 9, min: 6, max: 15, range: '6 至 15', help: 'GS-57' },
  { key: 'festivalPrice', label: '祭り價格', type: 'int', def: 3, min: 1, max: 5, range: '1 至 5', help: 'GS-58' },
  { key: 'v5', label: 'V5 倒數決策', type: 'enum', def: '關', map: ON_OFF, range: '開、關', help: 'GS-59' },
  { key: 'countdown', label: '倒數秒數', type: 'int', def: 20, min: 10, max: 60, range: '10 至 60', help: 'GS-60' },
  { key: 'reflectMode', label: '反思模式', type: 'enum', def: '小組', map: { '小組': 'group', '個人': 'individual' }, range: '小組、個人', help: 'GS-61' },
  { key: 'deadlineHours', label: '課後提交時限（小時）', type: 'int', def: 168, min: 0, max: 720, range: '0 至 720，0 表示直到教師關閉', help: 'GS-62' },
  { key: 'concepts', label: '遊戲化概念提示', type: 'enum', def: '關', map: { '關': 'off', '旅館整理': 'inn', '即時＋旅館整理': 'live' }, range: '關、旅館整理、即時＋旅館整理', help: 'GS-63' },
  { key: 'takeoverSeconds', label: '接手門檻（秒）', type: 'int', def: 60, min: 30, max: 300, range: '30 至 300', help: 'GS-64' },
  { key: 'bannerMinutes', label: '橫幅門檻（分）', type: 'int', def: 2, min: 1, max: 5, range: '1 至 5', help: 'GS-65' },
  { key: 'remindMinutes', label: '提前提醒（分鐘）', type: 'int', def: 5, min: 1, max: 15, range: '1 至 15', help: 'GS-66' },
];

/**
 * 檢查一個設定值。回傳 { value: 程式使用的值, reason: null 或 'GS-72'、'GS-73' }
 * 超出範圍或格式錯誤時改用預設值（規格書第 9.1.1 節）
 */
function checkSetting(def, raw) {
  const s = String(raw === null || raw === undefined ? '' : raw).trim();
  const fallback = def.type === 'int' ? def.def : (def.map ? def.map[def.def] : def.def);
  if (def.type === 'int') {
    if (!/^-?\d+$/.test(s)) return { value: fallback, reason: 'GS-73' };
    const n = Number(s);
    if (n < def.min || n > def.max) return { value: fallback, reason: 'GS-72' };
    return { value: n, reason: null };
  }
  if (def.type === 'gate') {
    if (!/^[1-4]-\d{2}$/.test(s)) return { value: fallback, reason: 'GS-73' };
    if (GATE_SPOTS.indexOf(s) < 0) return { value: fallback, reason: 'GS-72' };
    return { value: s, reason: null };
  }
  // 下拉選單：不在選項中時視為格式錯誤
  if (!Object.prototype.hasOwnProperty.call(def.map, s)) return { value: fallback, reason: 'GS-73' };
  return { value: def.map[s], reason: null };
}

function settingStatusText(reason) {
  return reason ? t('GS-71', { reason: t(reason) }) : t('GS-70');
}

/**
 * 讀取「設定」分頁的現值，回傳 { key: value }。
 * writeStatus 為 true 時，同時更新每一列的「狀態」欄
 */
function readSettings(writeStatus) {
  const tb = readTable('設定');
  const byLabel = {};
  tb.rows.forEach(function (r, i) { byLabel[String(r[tb.col['項目']])] = i; });
  const result = {};
  SETTING_DEFS.forEach(function (def) {
    const i = byLabel[def.label];
    const raw = i === undefined ? '' : tb.rows[i][tb.col['值']];
    const c = checkSetting(def, raw);
    result[def.key] = c.value;
    if (writeStatus && i !== undefined) {
      setCell(tb, tb.rowNumbers[i], '狀態', settingStatusText(c.reason));
    }
  });
  return result;
}

/** 檢查「設定」分頁的一列（onEdit 使用） */
function checkSettingRow(sheet, row) {
  const tb = readTable('設定');
  const i = tb.rowNumbers.indexOf(row);
  if (i < 0) return;
  const label = String(tb.rows[i][tb.col['項目']]);
  const def = SETTING_DEFS.filter(function (d) { return d.label === label; })[0];
  if (!def) return;
  const c = checkSetting(def, tb.rows[i][tb.col['值']]);
  sheet.getRange(row, tb.col['狀態'] + 1).setValue(settingStatusText(c.reason));
}

// ============================================================
// 四、問句分頁（規格書第 9.1.3 節）
// ============================================================

// 編號與用途由 setup 建立。網站預設的文字只在 prompts.json，分頁中不抄寫（D-76）
const PROMPT_DEFS = [
  { id: 'R-01', use: '第 1 間旅館' },
  { id: 'R-02', use: '第 2 間旅館' },
  { id: 'R-03', use: '第 3 間旅館' },
  { id: 'R-04', use: '第 4 間旅館（江戶）' },
  { id: 'R-11', use: '引導問句一' },
  { id: 'R-12', use: '引導問句二' },
  { id: 'R-13', use: '引導問句三' },
];
const PROMPT_MODES = ['網站預設', '自訂', '不顯示'];
const PROMPT_MAX = 200;

// 分號與破折號的判斷與檢查頁 check.js 相同
const SEMICOLON = /[;；]/;
const DASH = /[—–―‐‑‒−－]|--+/;

/**
 * 檢查一則問句。回傳 { use: 'default'|'custom'|'hidden', zh, ja, status, warn }
 * warn 為狀態欄是否有提醒（開始遊戲的確認對話框 GS-22 使用）
 */
function checkPrompt(mode, zhRaw, jaRaw) {
  const zh = String(zhRaw || '').trim();
  const ja = String(jaRaw || '').trim();
  const stamp = t('GS-87', { time: formatTime(new Date()) });
  if (mode === '不顯示') return { use: 'hidden', status: t('GS-82') + stamp, warn: false };
  if (mode !== '自訂') return { use: 'default', status: t('GS-80') + stamp, warn: false };

  // 中文空白或過長時改用網站預設。字數以字元計，表情符號等也算 1 字
  const length = Array.from(zh).length;
  if (!length) return { use: 'default', status: t('GS-83') + stamp, warn: true };
  if (length > PROMPT_MAX) return { use: 'default', status: t('GS-84', { n: length }) + stamp, warn: true };

  // 以下三種只提醒，照樣使用（D-92）
  const notes = [t('GS-81')];
  if (!ja) notes.push(t('GS-85'));
  if (ja && (SEMICOLON.test(ja) || DASH.test(ja))) notes.push(t('GS-86'));
  if (SEMICOLON.test(zh) || DASH.test(zh)) notes.push(t('GS-88'));
  return { use: 'custom', zh: zh, ja: ja, status: notes.join('。') + stamp, warn: notes.length > 1 };
}

/**
 * 檢查「問句」分頁的全部列，更新狀態欄。
 * 回傳 { prompts: 房間「問句」欄的物件, custom, def, warn }（規格書第 9.1.3 節第四、五點）
 */
function checkAllPrompts() {
  const tb = readTable('問句');
  const prompts = {};
  const count = { custom: 0, def: 0, warn: 0 };
  tb.rows.forEach(function (r, i) {
    const id = String(r[tb.col['編號']]);
    if (!PROMPT_DEFS.some(function (d) { return d.id === id; })) return;
    const c = checkPrompt(String(r[tb.col['方式']]), r[tb.col['中文']], r[tb.col['日語']]);
    setCell(tb, tb.rowNumbers[i], '狀態', c.status);
    if (c.use === 'custom') {
      prompts[id] = { mode: 'custom', zh: c.zh, ja: c.ja };
      count.custom++;
    } else if (c.use === 'hidden') {
      prompts[id] = { mode: 'hidden' };
    } else {
      count.def++;
    }
    if (c.warn) count.warn++;
  });
  return { prompts: prompts, custom: count.custom, def: count.def, warn: count.warn };
}

/**
 * 準備中的房間：「問句」分頁現況的自訂與網站預設則數（不顯示的不算）。
 * 只讀取，不寫入狀態欄。主控頁「這個房間的設定」橫幅使用（規格書第 11.4 節、D-160）
 */
function countPromptsNow() {
  const tb = readTable('問句');
  const count = { custom: 0, default: 0 };
  tb.rows.forEach(function (r) {
    const id = String(r[tb.col['編號']]);
    if (!PROMPT_DEFS.some(function (d) { return d.id === id; })) return;
    const c = checkPrompt(String(r[tb.col['方式']]), r[tb.col['中文']], r[tb.col['日語']]);
    if (c.use === 'custom') count.custom++;
    else if (c.use === 'default') count.default++;
  });
  return count;
}

/** 檢查「問句」分頁的一列（onEdit 使用） */
function checkPromptRow(sheet, row) {
  const tb = readTable('問句');
  const i = tb.rowNumbers.indexOf(row);
  if (i < 0) return;
  const r = tb.rows[i];
  if (!PROMPT_DEFS.some(function (d) { return d.id === String(r[tb.col['編號']]); })) return;
  const c = checkPrompt(String(r[tb.col['方式']]), r[tb.col['中文']], r[tb.col['日語']]);
  sheet.getRange(row, tb.col['狀態'] + 1).setValue(c.status);
}

// ============================================================
// 五、試算表的讀寫
// ============================================================

// 同一次執行中讀過的分頁（加速，D-131）。
// 每一次讀寫試算表約需 0.1 至 0.3 秒，同一個分頁在一次請求中只讀一次。
// 程式自己的寫入以 setCell、appendObject 同步更新這份資料，所以不必重讀。
// Apps Script 每一次執行（每個請求、每次選單操作）都從空的開始
let TABLE_MEMO = {};

function resetMemo() {
  TABLE_MEMO = {};
}

/** 分頁的內容被其他方式改變時（刪除列、建立欄位），下次重新讀取 */
function dirty(name) {
  delete TABLE_MEMO[name];
}

/**
 * 讀取整個分頁。col 為「欄位名稱 → 欄位位置（從 0 起）」，
 * 以名稱找欄位，教師調換欄位順序或重新建立欄位後仍能讀取
 */
function readTable(name) {
  if (TABLE_MEMO[name]) return TABLE_MEMO[name];
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sheet) throw new Error('missing sheet ' + name);
  // getDataRange 一次取得有資料的範圍（比分別查最後一列、最後一欄少兩次呼叫）
  const values = sheet.getDataRange().getValues();
  const empty = values.length === 1 && values[0].every(function (v) { return v === ''; });
  const lastRow = empty ? 0 : values.length;
  const lastCol = Math.max(values[0].length, 1);
  const col = {};
  values[0].forEach(function (h, i) { if (h !== '' && col[h] === undefined) col[h] = i; });
  sheetDef(name).headers.forEach(function (h) {
    if (col[h] === undefined) throw new Error('missing column ' + name + ' ' + h);
  });
  const rows = values.slice(1);
  const rowNumbers = rows.map(function (_, i) { return i + 2; });
  const tb = { sheet: sheet, col: col, rows: rows, rowNumbers: rowNumbers, width: lastCol, lastRow: lastRow };
  TABLE_MEMO[name] = tb;
  return tb;
}

/** 寫入一格，並同步更新讀過的資料 */
function setCell(tb, row, header, value) {
  tb.sheet.getRange(row, tb.col[header] + 1).setValue(value);
  const i = tb.rowNumbers.indexOf(row);
  if (i >= 0) tb.rows[i][tb.col[header]] = value;
}

/**
 * 在分頁最後新增一列。obj 為「欄位名稱 → 值」，回傳新的列號。
 * 不使用 appendRow：appendRow 會把「2-05」之類的文字自動轉成日期
 */
function appendObject(name, obj) {
  const tb = readTable(name);
  const def = sheetDef(name);
  const width = tb.width;
  const row = tb.lastRow + 1;
  // 列數不夠時一次加 100 列。純文字格式要在寫入前設定，否則寫入時就已經被轉換。
  // 既有的列在 setup 與「重新建立欄位」時已整欄設定，所以只有新增的列要另外設定（D-131）
  const maxRows = tb.sheet.getMaxRows();
  if (row > maxRows) {
    tb.sheet.insertRowsAfter(maxRows, 100);
    (def.text || []).forEach(function (h) { tb.sheet.getRange(maxRows + 1, tb.col[h] + 1, 100, 1).setNumberFormat('@'); });
  }
  const values = new Array(width).fill('');
  // 核取方塊的欄位預設為未勾選
  (def.checkbox || []).forEach(function (h) { values[tb.col[h]] = false; });
  Object.keys(obj).forEach(function (h) { values[tb.col[h]] = obj[h]; });
  tb.sheet.getRange(row, 1, 1, width).setValues([values]);
  // 核取方塊與下拉選單只加在新的一列（整欄預先加上核取方塊，空白列也會被算成有資料）
  applyRowValidation(tb.sheet, def, tb.col, row, 1);
  // 同步更新讀過的資料
  tb.rows.push(values);
  tb.rowNumbers.push(row);
  tb.lastRow = row;
  return row;
}

/** 為資料列加上下拉選單與核取方塊 */
function applyRowValidation(sheet, def, col, row, count) {
  if (count < 1) return;
  Object.keys(def.dropdown || {}).forEach(function (h) {
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(def.dropdown[h], true).setAllowInvalid(false).build();
    sheet.getRange(row, col[h] + 1, count, 1).setDataValidation(rule);
  });
  // 不使用 insertCheckboxes：它會把既有的勾選全部清成未勾選（重新建立欄位時會清掉「作廢」）
  const checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  (def.checkbox || []).forEach(function (h) {
    sheet.getRange(row, col[h] + 1, count, 1).setDataValidation(checkbox);
  });
}

/**
 * 使用者輸入的文字以 = + - @ 開頭時，試算表會當成公式。
 * 寫入前在最前面加上單引號，讓試算表當成純文字（單引號不會成為值的一部分）
 */
function safeCell(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function formatTime(d) {
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'M/d HH:mm');
}

function toIso(v) {
  return v instanceof Date && !isNaN(v.getTime()) ? v.toISOString() : null;
}

/** 儲存格的日期時間轉為毫秒。不是有效的日期時回傳 null */
function toTime(v) {
  return v instanceof Date && !isNaN(v.getTime()) ? v.getTime() : null;
}

/**
 * 預定結束時刻（D-143）：只輸入時刻（例如 14:30）時，視為「今天」的那個時刻。完整的日期時間照原樣使用。
 * value 為儲存格的值，text 為顯示文字。「今天」以試算表的時區判斷（getSpreadsheetTimeZone）。
 * 只輸入時刻時試算表存成 1899 年 12 月 30 日，1899 年的時區資料是各地的太陽時（台北比 +08:00 多約 6 分鐘），
 * 直接換算會差幾分鐘，所以時刻從顯示文字取出
 */
function plannedEndIso(value, text, now, tz) {
  if (value === '' || value === null || value === undefined) return null;
  if (value instanceof Date && !isNaN(value.getTime()) && value.getFullYear() >= 2000) return value.toISOString();
  const time = parseClock(typeof value === 'string' ? value : text);
  if (!time) return null;
  now = now || new Date();
  tz = tz || SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();
  const day = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  const offset = Utilities.formatDate(now, tz, 'XXX'); // 例如 +08:00，UTC 時為 Z
  const pad = function (n) { return ('0' + n).slice(-2); };
  const d = new Date(day + 'T' + pad(time.h) + ':' + pad(time.m) + ':' + pad(time.s) + offset);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** 顯示文字中的時刻：「14:30」「14:30:00」「下午 2:30」「PM 2:30:00」。日期部分（若有）略過 */
function parseClock(text) {
  if (typeof text !== 'string') return null;
  const mt = text.trim().match(/(上午|下午|午前|午後|AM|PM)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!mt) return null;
  let h = Number(mt[2]);
  const m = Number(mt[3]);
  const s = Number(mt[4] || 0);
  const ampm = String(mt[1] || mt[5] || '').toUpperCase();
  if (ampm === '下午' || ampm === '午後' || ampm === 'PM') { if (h < 12) h += 12; }
  else if ((ampm === '上午' || ampm === '午前' || ampm === 'AM') && h === 12) h = 0;
  if (h > 23 || m > 59 || s > 59) return null;
  return { h: h, m: m, s: s };
}

// ============================================================
// 六、setup 與重新建立欄位（規格書第 9 節、第 9.6 節）
// ============================================================

/** 第一次執行：建立所有分頁、欄位、驗證與選單（GS-10） */
function setup() {
  buildStructure();
  onOpen();
  notify(t('GS-10'));
}

/**
 * 建立或補上分頁、欄位、設定列、問句列與驗證。不刪除任何資料，可以重複執行
 */
function buildStructure() {
  resetMemo();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  SHEET_DEFS.forEach(function (def) {
    let sheet = ss.getSheetByName(def.name);
    if (!sheet) sheet = ss.insertSheet(def.name);

    // 只補上缺少的欄位，接在最後一欄之後，既有欄位不移動
    const lastCol = sheet.getLastColumn();
    const existing = lastCol ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
    const missing = def.headers.filter(function (h) { return existing.indexOf(h) < 0; });
    if (missing.length) {
      const start = (lastCol || 0) + 1;
      if (start + missing.length - 1 > sheet.getMaxColumns()) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), start + missing.length - 1 - sheet.getMaxColumns());
      }
      sheet.getRange(1, start, 1, missing.length).setValues([missing]);
    }
    sheet.getRange(1, 1, 1, sheet.getLastColumn()).setFontWeight('bold');
    sheet.setFrozenRows(1);

    // 純文字格式套用到整欄（格式不算內容，不影響新增列的位置）
    dirty(def.name);
    const tb = readTable(def.name);
    const maxRows = sheet.getMaxRows();
    if (maxRows > 1) {
      (def.text || []).forEach(function (h) {
        sheet.getRange(2, tb.col[h] + 1, maxRows - 1, 1).setNumberFormat('@');
      });
    }
    // 已有的資料列補上驗證
    applyRowValidation(sheet, def, tb.col, 2, sheet.getLastRow() - 1);
    if (def.hidden) sheet.hideSheet();
  });

  buildSettingRows();
  buildPromptRows();
  protectRecords();

  // 新試算表原有的空白分頁（工作表1）沒有資料時刪除，讓分頁只有規格書的 8 個
  ss.getSheets().forEach(function (sh) {
    if (!sheetDef(sh.getName()) && sh.getLastRow() === 0 && sh.getLastColumn() === 0 && ss.getSheets().length > SHEET_DEFS.length) {
      ss.deleteSheet(sh);
    }
  });
  ss.setActiveSheet(ss.getSheetByName('房間'));
}

/** 「設定」分頁：補上缺少的項目，預設、範圍、說明欄一律更新為程式的內容 */
function buildSettingRows() {
  const tb = readTable('設定');
  const byLabel = {};
  tb.rows.forEach(function (r, i) { byLabel[String(r[tb.col['項目']])] = tb.rowNumbers[i]; });
  SETTING_DEFS.forEach(function (def) {
    let row = byLabel[def.label];
    if (!row) {
      row = appendObject('設定', { '項目': def.label, '值': String(def.def) });
    }
    tb.sheet.getRange(row, tb.col['預設'] + 1).setValue(String(def.def));
    tb.sheet.getRange(row, tb.col['範圍'] + 1).setValue(def.range);
    tb.sheet.getRange(row, tb.col['說明'] + 1).setValue(t(def.help));
    // 下拉選單只用在選項固定的項目。數字的項目可以自由輸入，超出範圍時由狀態欄提醒
    if (def.map) {
      const rule = SpreadsheetApp.newDataValidation().requireValueInList(Object.keys(def.map), true).setAllowInvalid(false).build();
      tb.sheet.getRange(row, tb.col['值'] + 1).setDataValidation(rule);
    }
  });
  readSettings(true);
  tb.sheet.setColumnWidth(tb.col['說明'] + 1, 420);
  tb.sheet.getRange(1, tb.col['說明'] + 1, tb.sheet.getMaxRows(), 1).setWrap(true);
}

/** 「問句」分頁：補上缺少的編號，編號與用途欄加上保護（只警告，D-118） */
function buildPromptRows() {
  const tb = readTable('問句');
  const byId = {};
  tb.rows.forEach(function (r, i) { byId[String(r[tb.col['編號']])] = tb.rowNumbers[i]; });
  PROMPT_DEFS.forEach(function (def) {
    let row = byId[def.id];
    if (!row) row = appendObject('問句', { '編號': def.id, '用途': def.use, '方式': '網站預設' });
    tb.sheet.getRange(row, tb.col['用途'] + 1).setValue(def.use);
  });
  const sheet = tb.sheet;
  const last = sheet.getLastRow();
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(PROMPT_MODES, true).setAllowInvalid(false).build();
  sheet.getRange(2, tb.col['方式'] + 1, last - 1, 1).setDataValidation(rule);
  sheet.getRange(1, tb.col['中文'] + 1, sheet.getMaxRows(), 2).setWrap(true);
  sheet.setColumnWidth(tb.col['中文'] + 1, 320);
  sheet.setColumnWidth(tb.col['日語'] + 1, 320);

  // 試算表的擁有者不受保護的限制，所以只設定「編輯前警告」（D-118）。重新建立時先移除舊的保護
  sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE).forEach(function (p) {
    if (p.getDescription() === 'tokaido-prompt-ids') p.remove();
  });
  [tb.col['編號'], tb.col['用途']].forEach(function (c) {
    sheet.getRange(1, c + 1, last, 1).protect().setDescription('tokaido-prompt-ids').setWarningOnly(true);
  });
  checkAllPrompts();
}

/**
 * 「紀錄」分頁：除了「作廢」欄，整個分頁設為「編輯前警告」（D-124）。
 * 教師排序、刪除或修改內容時，試算表會先詢問。程式的寫入不受影響
 */
function protectRecords() {
  const tb = readTable('紀錄');
  const sheet = tb.sheet;
  sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).forEach(function (p) {
    if (p.getDescription() === 'tokaido-records') p.remove();
  });
  // 以整欄的 A1 寫法（例如 J:J）排除作廢欄，之後新增的列也包含在內
  const letter = columnLetter(tb.col['作廢'] + 1);
  sheet.protect().setDescription('tokaido-records').setWarningOnly(true)
    .setUnprotectedRanges([sheet.getRange(letter + ':' + letter)]);
}

/** 欄位編號（從 1 起）轉為 A1 寫法的欄名：1 → A、27 → AA */
function columnLetter(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** 在試算表中顯示提示。從編輯器執行而無法顯示對話框時，改用右下角的提示 */
function notify(message) {
  try {
    SpreadsheetApp.getUi().alert(t('GS-01'), message, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (err) {
    SpreadsheetApp.getActiveSpreadsheet().toast(message, t('GS-01'), 10);
  }
}

// ============================================================
// 七、簡易觸發程序
// ============================================================

/** 開啟試算表時加上自訂選單「Tokaido 管理」（GS-01 至 GS-08） */
function onOpen() {
  SpreadsheetApp.getUi().createMenu(t('GS-01'))
    .addItem(t('GS-02'), 'menuNewRoom')
    .addItem(t('GS-03'), 'menuStartGame')
    .addItem(t('GS-04'), 'menuEndEarly')
    .addItem(t('GS-05'), 'menuCloseRoom')
    .addSeparator()
    .addItem(t('GS-06'), 'menuUnlock')
    .addItem(t('GS-07'), 'menuClearReflections')
    .addSeparator()
    .addItem(t('GS-08'), 'menuRebuild')
    .addToUi();
}

/**
 * 教師編輯試算表時：
 * 一、記下修改的時刻，下一次讀取時重讀房間（作廢、隱藏、狀態、解除鎖定、預定結束時刻等，D-39、D-203）。
 *     不分分頁一律記下，「設定」「問句」也會影響準備中的房間
 * 二、編輯「設定」或「問句」分頁時，檢查被編輯的列（規格書第 9.1.3 節第三點）。
 * 手機的試算表 App 是否執行，列入 P2-8 實測
 */
function onEdit(e) {
  resetMemo();
  try {
    cache().put(EDIT_KEY, String(Date.now()), SIX_HOURS);
  } catch (err) {
    // 記不下時，教師的修改最晚 STATUS_MAX_SECONDS 秒後生效
  }
  try {
    const sheet = e.range.getSheet();
    const name = sheet.getName();
    if (name !== '設定' && name !== '問句') return;
    for (let row = e.range.getRow(); row <= e.range.getLastRow(); row++) {
      if (row < 2) continue;
      if (name === '設定') checkSettingRow(sheet, row);
      else checkPromptRow(sheet, row);
    }
  } catch (err) {
    // 簡易觸發程序的錯誤不顯示給教師，開始遊戲時會全部重新檢查
  }
}

// ============================================================
// 八、自訂選單（規格書第 9.6 節）
// ============================================================

/**
 * 選單操作的共通流程：執行、處理錯誤（GS-18）。
 * 對話框（ask、confirmDialog、notify）會等教師按按鈕，期間不能持有鎖，
 * 否則所有計分頁與主控頁都要等到教師按下才能讀寫（D-203）。
 * 所以 fn 先在鎖外問完，真正寫入時才以 underLock 取得鎖
 */
function menuRun(fn) {
  resetMemo();
  try {
    fn(SpreadsheetApp.getUi());
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    notify(t('GS-18'));
  }
}

/**
 * 選單的寫入：取得鎖後重新讀取試算表再執行 write，結束後立刻放開鎖。
 * write 裡不可以呼叫對話框。取不到鎖時顯示 GS-17，回傳 false。
 * write 的回傳值為完成後要顯示的訊息（沒有時不顯示），在放開鎖之後才顯示
 */
function underLock(write) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    notify(t('GS-17'));
    return false;
  }
  let message = null;
  try {
    // 問話的期間其他人可能已經寫入，重新讀取
    resetMemo();
    message = write();
  } finally {
    lock.releaseLock();
  }
  if (message) notify(message);
  return true;
}

/** 鎖內重新找出房間（問話期間狀態可能已經改變）。不符時回傳要顯示的訊息 */
function recheckRoom(code, allowed) {
  const room = listRooms().filter(function (r) { return r.code === code; })[0];
  if (!room) return { message: t('GS-14', { room: code }) };
  if (allowed && allowed.indexOf(room.status) < 0) {
    return { message: t('GS-15', { room: room.code, status: STATUS_ZH[room.status] || room.statusRaw }) };
  }
  return { room: room };
}

/** 輸入框。按取消或關閉時回傳 null */
function ask(ui, message) {
  const res = ui.prompt(t('GS-01'), message, ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return null;
  return res.getResponseText().trim();
}

/** 確認對話框。按確定時回傳 true */
function confirmDialog(ui, message) {
  return ui.alert(t('GS-01'), message, ui.ButtonSet.OK_CANCEL) === ui.Button.OK;
}

/**
 * 請教師選擇房間（GS-12 至 GS-16）。allowed 為可以操作的狀態（英文），省略時全部可以。
 * 回傳房間的列資料，取消或不符時回傳 null（已顯示提示）
 */
function chooseRoom(ui, allowed) {
  const rooms = listRooms();
  const usable = rooms.filter(function (r) { return !allowed || allowed.indexOf(r.status) >= 0; });
  if (!usable.length) {
    notify(t('GS-13'));
    return null;
  }
  const text = usable.map(function (r) { return r.code + '（' + STATUS_ZH[r.status] + '）'; }).join('、');
  const input = ask(ui, t('GS-12', { text: text }));
  if (input === null) {
    notify(t('GS-16'));
    return null;
  }
  const code = input.toUpperCase();
  const room = rooms.filter(function (r) { return r.code === code; })[0];
  if (!room) {
    notify(t('GS-14', { room: input }));
    return null;
  }
  if (allowed && allowed.indexOf(room.status) < 0) {
    notify(t('GS-15', { room: room.code, status: STATUS_ZH[room.status] || room.statusRaw }));
    return null;
  }
  return room;
}

/** 「房間」分頁的全部房間 */
function listRooms() {
  const tb = readTable('房間');
  return tb.rows.map(function (r, i) {
    const raw = String(r[tb.col['狀態']]);
    return { code: String(r[tb.col['房間碼']]).trim(), status: STATUS_EN[raw] || null, statusRaw: raw, row: tb.rowNumbers[i] };
  }).filter(function (r) { return r.code; });
}

/** 開新房間（GS-20） */
function menuNewRoom() {
  menuRun(function () {
    underLock(function () {
      const used = listRooms().map(function (r) { return r.code; });
      let code;
      do {
        code = '';
        for (let i = 0; i < 5; i++) code += ROOM_CHARS.charAt(Math.floor(Math.random() * ROOM_CHARS.length));
      } while (used.indexOf(code) >= 0);
      appendObject('房間', { '房間碼': code, '桌數': 1, '狀態': STATUS_ZH.ready, '建立時間': new Date() });
      return t('GS-20', { room: code });
    });
  });
}

/**
 * 改變房間狀態的選單共用：鎖外選房間與確認，鎖內再確認一次狀態後寫入，
 * 並立刻重建快照（各頁下一次讀取就看到新的狀態，D-203）
 */
function changeRoomStatus(code, allowed, next, doneId) {
  underLock(function () {
    const check = recheckRoom(code, allowed);
    if (!check.room) return check.message;
    setRoomCell(check.room.row, '狀態', STATUS_ZH[next]);
    refreshRoom(code);
    return t(doneId, { room: code });
  });
}

/** 開始遊戲（GS-21 至 GS-24） */
function menuStartGame() {
  menuRun(function (ui) {
    const room = chooseRoom(ui, ['ready']);
    if (!room) return;
    const check = checkAllPrompts();
    const summary = t('GS-22', { custom: check.custom, 'default': check.def, n: check.warn });
    if (!confirmDialog(ui, t('GS-21', { room: room.code }) + '\n\n' + summary)) {
      notify(t('GS-16'));
      return;
    }
    if (!joinedTeams(room.code).length && !confirmDialog(ui, t('GS-23'))) {
      notify(t('GS-16'));
      return;
    }
    changeRoomStatus(room.code, ['ready'], 'playing', 'GS-24');
  });
}

/** 提前結束（GS-25、GS-26） */
function menuEndEarly() {
  menuRun(function (ui) {
    const room = chooseRoom(ui, ['playing']);
    if (!room) return;
    if (!confirmDialog(ui, t('GS-25', { room: room.code }))) {
      notify(t('GS-16'));
      return;
    }
    changeRoomStatus(room.code, ['playing'], 'reflecting', 'GS-26');
  });
}

/** 關閉房間（GS-27、GS-28） */
function menuCloseRoom() {
  menuRun(function (ui) {
    const room = chooseRoom(ui, ['ready', 'playing', 'reflecting']);
    if (!room) return;
    if (!confirmDialog(ui, t('GS-27', { room: room.code }))) {
      notify(t('GS-16'));
      return;
    }
    changeRoomStatus(room.code, ['ready', 'playing', 'reflecting'], 'closed', 'GS-28');
  });
}

/** 這個房間被鎖定的組（交接碼錯誤達上限） */
function lockedTeams(code) {
  const tb = readTable('組別');
  const locked = [];
  tb.rows.forEach(function (r, i) {
    if (String(r[tb.col['房間碼']]) === code && Number(r[tb.col['交接碼錯誤次數']]) >= CLAIM_LIMIT) {
      locked.push({ team: String(r[tb.col['組別']]), row: tb.rowNumbers[i] });
    }
  });
  return { tb: tb, locked: locked };
}

/** 解除交接碼鎖定（GS-29 至 GS-32） */
function menuUnlock() {
  menuRun(function (ui) {
    const room = chooseRoom(ui);
    if (!room) return;
    const locked = lockedTeams(room.code).locked;
    if (!locked.length) {
      notify(t('GS-30', { room: room.code }));
      return;
    }
    const names = locked.map(function (x) { return TEAM_NAME_IDS[x.team] ? teamName(x.team) : x.team; });
    const input = ask(ui, t('GS-29', { text: names.join('、') }));
    if (input === null) {
      notify(t('GS-16'));
      return;
    }
    const target = locked.filter(function (x, i) { return names[i] === input || x.team === input; })[0];
    if (!target) {
      notify(t('GS-31', { team: input }));
      return;
    }
    underLock(function () {
      // 鎖內重新讀取列號（問話期間教師可能排序過分頁）
      const now = lockedTeams(room.code);
      const row = now.locked.filter(function (x) { return x.team === target.team; })[0];
      if (row) {
        setCell(now.tb, row.row, '交接碼錯誤次數', 0);
        setCell(now.tb, row.row, '解除鎖定', false);
        refreshRoom(room.code);
      }
      return t('GS-32', { team: TEAM_NAME_IDS[target.team] ? teamName(target.team) : target.team });
    });
  });
}

/** 這個房間的反思列 */
function roomReflections(code) {
  const tb = readTable('反思');
  const mine = [];
  tb.rows.forEach(function (r, i) {
    if (String(r[tb.col['房間碼']]) === code) mine.push({ values: r, row: tb.rowNumbers[i] });
  });
  return { tb: tb, mine: mine };
}

/** 清除這個房間的反思（GS-33 至 GS-36）：先封存再移除，並解除反思模式的鎖定（D-32） */
function menuClearReflections() {
  menuRun(function (ui) {
    const room = chooseRoom(ui);
    if (!room) return;
    const found = roomReflections(room.code);
    const mine = found.mine;
    if (!mine.length) {
      notify(t('GS-35', { room: room.code }));
      return;
    }
    let last = null;
    mine.forEach(function (x) {
      const d = x.values[found.tb.col['最後修改時間']];
      if (d instanceof Date && (!last || d > last)) last = d;
    });
    const input = ask(ui, t('GS-33', { room: room.code, n: mine.length, time: last ? formatTime(last) : '' }));
    if (input === null) {
      notify(t('GS-16'));
      return;
    }
    if (input.toUpperCase() !== room.code) {
      notify(t('GS-34'));
      return;
    }
    underLock(function () {
      // 鎖內重新讀取：問話期間可能有新的反思送出，一併封存
      const cur = roomReflections(room.code);
      const tb = cur.tb;
      const now = new Date();
      cur.mine.forEach(function (x) {
        const obj = { '封存時間': now };
        REFLECTION_HEADERS.forEach(function (h) {
          const v = x.values[tb.col[h]];
          obj[h] = typeof v === 'string' ? safeCell(v) : v;
        });
        appendObject('反思封存', obj);
      });
      // 由下往上刪除，列號才不會錯位
      cur.mine.map(function (x) { return x.row; }).sort(function (a, b) { return b - a; }).forEach(function (row) {
        tb.sheet.deleteRow(row);
      });
      dirty('反思');
      const check = recheckRoom(room.code);
      if (check.room) setRoomCell(check.room.row, '反思模式', '');
      refreshRoom(room.code);
      return t('GS-36', { n: cur.mine.length });
    });
  });
}

/** 重新建立欄位（GS-11） */
function menuRebuild() {
  menuRun(function () {
    underLock(function () {
      buildStructure();
      return t('GS-11');
    });
  });
}

// ============================================================
// 九、房間的狀態轉換（規格書第 9.5 節）
// ============================================================

// 交接碼錯誤達這個次數時鎖定（規格書第 9.3 節第六點）
const CLAIM_LIMIT = 5;

/** 這個房間已加入的組，依加入順序排列 */
function joinedTeams(code) {
  const tb = readTable('組別');
  return tb.rows
    .filter(function (r) { return String(r[tb.col['房間碼']]) === code && TEAMS.indexOf(String(r[tb.col['組別']])) >= 0; })
    .sort(function (a, b) { return Number(a[tb.col['加入順序']]) - Number(b[tb.col['加入順序']]); })
    .map(function (r) { return String(r[tb.col['組別']]); });
}

function setRoomCell(row, header, value) {
  setCell(readTable('房間'), row, header, value);
}

function parseJson(s, fallback) {
  try {
    const v = JSON.parse(String(s || ''));
    return v && typeof v === 'object' ? v : fallback;
  } catch (err) {
    return fallback;
  }
}

/** 洗牌（Fisher-Yates）。出發順序以已加入的組隨機排列（D-57） */
function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

/**
 * 依「房間」分頁目前的狀態，補上狀態轉換需要的欄位，回傳房間的資料。
 * 教師可能用選單改狀態，也可能直接改下拉選單（手機），兩種都在這裡處理。
 * 呼叫者必須已經取得鎖。找不到房間時回傳 null
 */
function applyTransitions(code) {
  const tb = readTable('房間');
  const i = tb.rows.findIndex(function (r) { return String(r[tb.col['房間碼']]).trim() === code; });
  if (i < 0) return null;
  const row = tb.rowNumbers[i];
  const r = tb.rows[i];
  const c = tb.col;
  const cell = function (h) { return tb.sheet.getRange(row, c[h] + 1); };
  const now = new Date();
  let status = STATUS_EN[String(r[c['狀態']])] || 'ready';

  // 一、準備中 → 遊戲中：以「開始時間」空白判斷是否第一次開始。
  //    反思中改回遊戲中時已有開始時間，不會重新複製設定與問句
  if (status === 'playing' && !(r[c['開始時間']] instanceof Date)) {
    if (!String(r[c['出發順序']]).trim()) {
      r[c['出發順序']] = shuffle(joinedTeams(code)).join(',');
      cell('出發順序').setValue(r[c['出發順序']]);
    }
    r[c['遊戲設定']] = JSON.stringify(readSettings(true));
    r[c['問句']] = JSON.stringify(checkAllPrompts().prompts);
    r[c['開始時間']] = now;
    cell('遊戲設定').setValue(r[c['遊戲設定']]);
    cell('問句').setValue(r[c['問句']]);
    cell('開始時間').setValue(now);
  }

  // 四、反思中 → 遊戲中（教師改回）：反思開始時間清空，下次轉為反思中時重新寫入
  if (status === 'playing' && r[c['反思開始時間']] instanceof Date) {
    r[c['反思開始時間']] = '';
    cell('反思開始時間').setValue('');
  }

  // 二、三、轉為反思中：寫入反思開始時間，提交時限從這時起算
  if (status === 'reflecting' && !(r[c['反思開始時間']] instanceof Date)) {
    r[c['反思開始時間']] = now;
    cell('反思開始時間').setValue(now);
  }

  // 五、反思中 → 已關閉（自動）：時限不為 0，且超過反思開始時間 ＋ 時限
  const settings = parseJson(r[c['遊戲設定']], null) || readSettings(false);
  const deadline = roomDeadline(r[c['反思開始時間']], settings);
  if (status === 'reflecting' && deadline && now > deadline) {
    status = 'closed';
    r[c['狀態']] = STATUS_ZH.closed;
    cell('狀態').setValue(STATUS_ZH.closed);
  }

  // 六、已關閉：寫入關閉時間，所有記錄員身分失效
  if (status === 'closed' && !(r[c['關閉時間']] instanceof Date)) {
    r[c['關閉時間']] = now;
    cell('關閉時間').setValue(now);
    expireRecorders(code, null);
  }

  // 反思模式的鎖定：房間沒有反思時清空（規格書第 9.1.1 節第二點）
  if (String(r[c['反思模式']]).trim() && !roomHasReflections(code)) {
    r[c['反思模式']] = '';
    cell('反思模式').setValue('');
  }

  // 不清除快取（D-203）：呼叫者 refreshRoom 會寫入新的狀態與快照。
  // 先清除的話，重建的這幾秒內讀取的請求找不到快照，會全部排隊各自重建
  // 預定結束時刻有值時才多讀一次顯示文字（只輸入時刻時用，D-143）
  const endValue = r[c['預定結束時刻']];
  const plannedEndText = endValue === '' || endValue === null ? '' : String(cell('預定結束時刻').getDisplayValue());
  return { row: row, status: status, values: r, col: c, settings: settings, deadline: deadline, plannedEndText: plannedEndText };
}

/** 提交時限的截止時刻。時限為 0、或還沒有反思開始時間時回傳 null */
function roomDeadline(reflectStart, settings) {
  const hours = Number(settings && settings.deadlineHours);
  if (!(reflectStart instanceof Date) || !hours) return null;
  return new Date(reflectStart.getTime() + hours * 3600 * 1000);
}

function roomHasReflections(code) {
  const tb = readTable('反思');
  return tb.rows.some(function (r) { return String(r[tb.col['房間碼']]) === code; });
}

/** 把記錄員的身分改為失效。team 為 null 時，整個房間都失效 */
function expireRecorders(code, team) {
  const tb = readTable('記錄員');
  tb.rows.forEach(function (r, i) {
    if (String(r[tb.col['房間碼']]) !== code) return;
    if (team && String(r[tb.col['組別']]) !== team) return;
    if (String(r[tb.col['狀態']]) !== '有效') return;
    setCell(tb, tb.rowNumbers[i], '狀態', '失效');
  });
  const cache = CacheService.getScriptCache();
  (team ? [team] : TEAMS).forEach(function (tm) { cache.remove('rec:' + code + ':' + tm); });
}

// ============================================================
// 十、通訊的進入點（規格書第 9.2 節）
// ============================================================

// 錯誤代碼與畫面文字的對應見內容稿的 E 編號
class ApiError extends Error {
  constructor(code, extra) {
    super(code);
    this.code = code;
    this.extra = extra || null;
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 讀取：GET 的參數只有動作、房間碼、組別、版本號，不含任何憑證（規格書第 9.2 節第一點） */
function doGet(e) {
  return handle(e && e.parameter ? e.parameter : {}, GET_ACTIONS);
}

/**
 * 寫入與帶有身分字串、裝置代碼的讀取：POST，內容為 JSON 字串。
 * 前端以 text/plain 送出，不觸發預檢（規格書第 9.2 節第一點）
 */
function doPost(e) {
  let req;
  try {
    req = JSON.parse(e && e.postData ? e.postData.contents : '');
  } catch (err) {
    return reply({ ok: false, code: 'bad_request' });
  }
  if (!req || typeof req !== 'object' || Array.isArray(req)) return reply({ ok: false, code: 'bad_request' });
  return handle(req, POST_ACTIONS);
}

function handle(req, actions) {
  resetMemo();
  try {
    const fn = Object.prototype.hasOwnProperty.call(actions, req.a) ? actions[req.a] : null;
    if (!fn) throw new ApiError('bad_request');
    return reply({ ok: true, data: fn(req) });
  } catch (err) {
    if (err instanceof ApiError) {
      const res = { ok: false, code: err.code };
      if (err.extra) res.extra = err.extra;
      return reply(res);
    }
    // 未預期的錯誤只記錄堆疊，不記錄請求內容（請求中可能有身分字串，規格書第 12.2 節第三點）
    console.error(err && err.stack ? err.stack : String(err));
    return reply({ ok: false, code: 'error' });
  }
}

/** 寫入一律取得鎖，等待上限 10 秒，取不到時回可重試的錯誤 busy（規格書第 9.3 節第九點） */
function withLock(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new ApiError('busy');
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// ---------- 格式檢查（規格書第 7.9 節） ----------

const RE_ROOM = /^[A-HJ-NP-Z2-9]{5}$/;
const RE_ID22 = /^[A-Za-z0-9_-]{22}$/;   // 紀錄編號、裝置代碼
const RE_TOKEN = /^[0-9a-f]{64}$/;        // 身分字串：兩個 UUID 去掉連字號

function needRoom(v) {
  if (typeof v !== 'string' || !RE_ROOM.test(v)) throw new ApiError('bad_request');
  return v;
}
function needTeam(v) {
  if (typeof v !== 'string' || TEAMS.indexOf(v) < 0) throw new ApiError('bad_request');
  return v;
}
function needDevice(v) {
  if (typeof v !== 'string' || !RE_ID22.test(v)) throw new ApiError('bad_request');
  return v;
}
function needToken(v) {
  if (typeof v !== 'string' || !RE_TOKEN.test(v)) throw new ApiError('bad_request');
  return v;
}

/** SHA-256 的十六進位字串。身分字串與裝置代碼只保存這個值（規格書第 12.2、12.3 節） */
function sha256(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); })
    .join('');
}

// ============================================================
// 十一、快取（規格書第 9.4 節）
// ============================================================

const SIX_HOURS = 6 * 3600;
// 房間的狀態最久多少秒重讀一次「房間」分頁（D-203）。
// 前台的寫入與選單會立刻重建，教師在試算表的修改由 onEdit 標記，下一次讀取就重讀（D-39 的 10 秒內）。
// 這個秒數只是保底，處理時限到期這類依時間的轉換，以及 onEdit 沒有執行的情況
const STATUS_MAX_SECONDS = 60;
// 教師最後一次在試算表修改的時刻（毫秒），由 onEdit 寫入
const EDIT_KEY = 'edit';
// CacheService 每個值的上限為 100KB。中文在 UTF-8 中占 3 位元組，所以以字元數的三分之一切段
const CHUNK = 30000;

function cache() {
  return CacheService.getScriptCache();
}

/** 存放可能超過上限的字串：切成多段，主鍵記錄段數 */
function putLarge(key, text, seconds) {
  const parts = {};
  const n = Math.max(1, Math.ceil(text.length / CHUNK));
  for (let i = 0; i < n; i++) parts[key + ':' + i] = text.slice(i * CHUNK, (i + 1) * CHUNK);
  parts[key] = String(n);
  cache().putAll(parts, seconds);
}

/** 讀出 putLarge 存放的字串，任何一段被清除時回傳 null */
function getLarge(key) {
  const head = cache().get(key);
  if (!head) return null;
  const n = Number(head);
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + ':' + i);
  const parts = cache().getAll(keys);
  let text = '';
  for (let i = 0; i < n; i++) {
    if (typeof parts[keys[i]] !== 'string') return null;
    text += parts[keys[i]];
  }
  return text;
}

/**
 * 快取中的房間狀態。回傳 { st, fresh }，沒有快取時 st 為 null。
 * 狀態保存 6 小時，不會自己消失。fresh 表示不需要重讀：重讀後未滿 STATUS_MAX_SECONDS 秒，
 * 而且之後教師沒有在試算表修改（D-203）
 */
function cachedStatus(code) {
  const got = cache().getAll(['status:' + code, EDIT_KEY]);
  const text = got['status:' + code];
  if (!text) return { st: null, fresh: false };
  const st = JSON.parse(text);
  const at = Number(st.cachedAt) || 0;
  const editAt = Number(got[EDIT_KEY]) || 0;
  return { st: st, fresh: Date.now() - at < STATUS_MAX_SECONDS * 1000 && editAt < at };
}

/**
 * 房間的狀態、設定與問句（讀取用）。需要重讀時重讀「房間」分頁、處理狀態轉換，
 * 並重建快照（作廢與隱藏一併重讀，規格書第 9.4 節）。
 * 讀取不排隊（D-203）：已有舊的狀態時，只「試一次」取得鎖，拿不到表示有人正在重讀，
 * 先回傳舊的狀態（最多舊幾秒）。只有完全沒有快取時才等鎖
 */
function roomStatus(code) {
  const c = cachedStatus(code);
  if (c.st && c.fresh) return c.st;
  const lock = LockService.getScriptLock();
  if (c.st) {
    if (!lock.tryLock(0)) return c.st;
  } else if (!lock.tryLock(10000)) {
    throw new ApiError('busy');
  }
  try {
    // 等鎖的期間，別人可能已經重讀過
    const again = cachedStatus(code);
    if (again.st && again.fresh) return again.st;
    return refreshRoom(code).status;
  } finally {
    lock.releaseLock();
  }
}

/** 重讀房間、處理狀態轉換、重建快照（呼叫者已經取得鎖） */
function refreshRoom(code) {
  const info = applyTransitions(code);
  if (!info) throw new ApiError('room_not_found');
  const st = statusFromRow(code, info);
  st.cachedAt = Date.now();
  cache().put('status:' + code, JSON.stringify(st), SIX_HOURS);
  const snap = rebuildSnapshot(code, st);
  return { status: st, snap: snap };
}

/** 由「房間」分頁的一列整理出程式使用的房間資料 */
function statusFromRow(code, info) {
  const r = info.values;
  const c = info.col;
  const started = r[c['開始時間']] instanceof Date;
  const locked = String(r[c['反思模式']]).trim();
  // 反思模式：第一則反思送出前讀「設定」分頁的現值，送出後使用房間鎖定的值（規格書第 9.1.1 節第二點）
  const reflectMode = locked === '個人' ? 'individual' : locked === '小組' ? 'group' : readSettings(false).reflectMode;
  const order = String(r[c['出發順序']]).split(',').map(function (s) { return s.trim(); })
    .filter(function (s) { return TEAMS.indexOf(s) >= 0; });
  return {
    code: code,
    row: info.row,
    status: info.status,
    order: order,
    // 準備中的房間還沒有複製設定，回傳「設定」分頁的現值，讓等待畫面可以先顯示規則
    settings: started ? info.settings : readSettings(false),
    prompts: started ? parseJson(r[c['問句']], {}) : {},
    // 準備中的房間另附「問句」分頁現況的則數，遊戲開始後為 null（D-160）
    promptCounts: started ? null : countPromptsNow(),
    plannedEnd: plannedEndIso(r[c['預定結束時刻']], info.plannedEndText),
    // 第一次開始的時刻。主控頁的「最後更新」在該組還沒有紀錄時從這裡起算（D-150）
    started: toIso(r[c['開始時間']]),
    reflectStart: toIso(r[c['反思開始時間']]),
    reflectMode: reflectMode,
    reflectLocked: !!locked,
    deadline: info.deadline ? info.deadline.toISOString() : null,
  };
}

// ============================================================
// 十二、快照（規格書第 9.2.2 節）
// ============================================================

/**
 * 從試算表重建快照並存入快取。內容與上一份不同時版本號加一。
 * 快照中的 reflections 含裝置代碼雜湊、teams 含 hasRecorder，只在伺服器內部使用，回應前依請求者篩選
 */
function rebuildSnapshot(code, st) {
  const teamTb = readTable('組別');
  const recTb = readTable('紀錄');
  const refTb = readTable('反思');
  const recorderTb = readTable('記錄員');

  const reconciled = {};
  const records = [];
  recTb.rows.forEach(function (r, i) {
    if (String(r[recTb.col['房間碼']]) !== code) return;
    const rec = {
      seq: recordSeq(r, recTb.col, recTb.rowNumbers[i]),  // 判定抵達的先後（規格書第 8.1 節第三點、D-124）
      id: String(r[recTb.col['紀錄編號']]),
      team: String(r[recTb.col['組別']]),
      kind: String(r[recTb.col['種類']]),
      target: String(r[recTb.col['對象紀錄']]) || null,
      at: String(r[recTb.col['位置']]),
      body: parseJson(r[recTb.col['內容']], {}),
      time: toIso(r[recTb.col['伺服器時間']]),
      void: r[recTb.col['作廢']] === true,
    };
    if (rec.kind === 'reconcile' && !rec.void) reconciled[rec.team] = true;
    records.push(rec);
  });
  // 教師排序過分頁時，列的順序與登記的先後不同，所以依序號重新排列
  records.sort(function (a, b) { return a.seq - b.seq; });

  const recorders = {};
  // 各組第一次發出記錄員身分的時刻（不分有效、失效）。加入時就會發出，所以等於加入的時刻
  const firstIssued = {};
  recorderTb.rows.forEach(function (r) {
    if (String(r[recorderTb.col['房間碼']]) !== code) return;
    const team = String(r[recorderTb.col['組別']]);
    if (String(r[recorderTb.col['狀態']]) === '有效') recorders[team] = true;
    const at = toTime(r[recorderTb.col['建立時間']]);
    if (at !== null && (firstIssued[team] === undefined || at < firstIssued[team])) firstIssued[team] = at;
  });
  // 開始後才加入（P-122、D-205）：第一次發出身分的時刻晚於房間的開始時間。
  // 開始時的出發順序是隨機排列，前台無法從順序分辨，所以由伺服器判斷
  const startedAt = st.started ? new Date(st.started).getTime() : null;

  const teams = teamTb.rows
    .filter(function (r) { return String(r[teamTb.col['房間碼']]) === code && TEAMS.indexOf(String(r[teamTb.col['組別']])) >= 0; })
    .map(function (r) {
      const team = String(r[teamTb.col['組別']]);
      return {
        team: team,
        joined: Number(r[teamTb.col['加入順序']]) || 0,
        locked: Number(r[teamTb.col['交接碼錯誤次數']]) >= CLAIM_LIMIT && r[teamTb.col['解除鎖定']] !== true,
        reconciled: !!reconciled[team],
        hasRecorder: !!recorders[team],
        late: startedAt !== null && firstIssued[team] !== undefined && firstIssued[team] > startedAt,
      };
    })
    .sort(function (a, b) { return a.joined - b.joined; });

  const reflections = [];
  refTb.rows.forEach(function (r) {
    if (String(r[refTb.col['房間碼']]) !== code) return;
    const team = String(r[refTb.col['組別']]);
    const dev = String(r[refTb.col['裝置代碼雜湊']]);
    reflections.push({
      // 反思的編號：以房間、組別、裝置代碼雜湊產生，封存或刪除其他列後仍然不變（主控頁的翻開紀錄使用）
      id: sha256(code + '|' + team + '|' + dev).slice(0, 16),
      team: team,
      mode: String(r[refTb.col['模式']]) === '個人' ? 'individual' : 'group',
      dev: dev,
      text: String(r[refTb.col['內容']]),
      first: toIso(r[refTb.col['首次送出時間']]),
      last: toIso(r[refTb.col['最後修改時間']]),
      edits: Number(r[refTb.col['修改次數']]) || 0,
      hidden: r[refTb.col['隱藏']] === true,
    });
  });

  const room = {
    code: code,
    status: st.status,
    order: st.order,
    settings: st.settings,
    prompts: st.prompts,
    promptCounts: st.promptCounts,
    plannedEnd: st.plannedEnd,
    started: st.started,
    reflectStart: st.reflectStart,
    reflectMode: st.reflectMode,
    deadline: st.deadline,
  };
  const content = JSON.stringify({ room: room, teams: teams, records: records, reflections: reflections });

  // 版本號：內容改變時加一。快取被清除時以目前時間（毫秒）產生新值，一定和舊值不同
  const hash = sha256(content);
  const c = cache();
  let rev = Number(c.get('rev:' + code)) || 0;
  if (!rev) rev = Date.now();
  else if (c.get('revhash:' + code) !== hash) rev += 1;
  const meta = {};
  meta['rev:' + code] = String(rev);
  meta['revhash:' + code] = hash;
  c.putAll(meta, SIX_HOURS);
  putLarge('snap:' + code, JSON.stringify({ rev: rev, content: content }), SIX_HOURS);
  return { rev: rev, room: room, teams: teams, records: records, reflections: reflections };
}

/**
 * 一筆紀錄的序號。序號欄空白時（加上序號欄之前寫入的紀錄）以列號代替
 */
function recordSeq(r, col, rowNumber) {
  const n = Number(r[col['序號']]);
  return n > 0 ? n : rowNumber;
}

/** 快取中的快照，沒有時回傳 null */
function cachedSnapshot(code) {
  const text = getLarge('snap:' + code);
  if (!text) return null;
  const s = JSON.parse(text);
  const body = JSON.parse(s.content);
  body.rev = s.rev;
  return body;
}

/**
 * 讀取快照。快取被清除時從試算表重建。
 * 取得鎖之後要再看一次快取：排隊的期間別人可能已經重建好了。
 * 少了這一步時，排隊的每個請求都會各自重建一次，佇列消化不完（CYH53，D-203）
 */
function snapshot(code) {
  roomStatus(code);
  const snap = cachedSnapshot(code);
  if (snap) return snap;
  return withLock(function () { return cachedSnapshot(code) || refreshRoom(code).snap; });
}

// ---------- 心跳、草稿 ----------

/**
 * 記錄員距離上一次聯繫的秒數（各組）。沒有記錄員的組為 null。
 * 心跳不存在時視為剛聯繫，並寫入現在的時間，避免快取清除後立刻出現接手（規格書第 9.4 節）
 */
function idleMap(code, teams) {
  const keys = teams.map(function (tm) { return 'beat:' + code + ':' + tm.team; });
  const beats = keys.length ? cache().getAll(keys) : {};
  const now = Date.now();
  const out = {};
  const missing = {};
  teams.forEach(function (tm, i) {
    if (!tm.hasRecorder) {
      out[tm.team] = null;
      return;
    }
    const b = Number(beats[keys[i]]);
    if (b) out[tm.team] = Math.max(0, Math.round((now - b) / 1000));
    else {
      out[tm.team] = 0;
      missing[keys[i]] = String(now);
    }
  });
  if (Object.keys(missing).length) cache().putAll(missing, SIX_HOURS);
  return out;
}

function beat(code, team) {
  cache().put('beat:' + code + ':' + team, String(Date.now()), SIX_HOURS);
}

function readDraft(code, team) {
  const v = cache().get('draft:' + code + ':' + team);
  return v ? JSON.parse(v) : null;
}

// 記錄員最後一次聯繫（讀取或送出草稿）在幾秒以內，才把開著的行動卡算作登記中（D-167）
const EDITING_SECONDS = 10;

/**
 * 主控頁用：各組是否登記中（不回傳草稿內容，D-52）。
 * 行動卡開著（草稿不是 null）就算登記中，不論草稿多久沒改（D-167）。
 * 記錄員的手機關掉或切到背景時不再讀取，超過 EDITING_SECONDS 秒沒有聯繫就不算，
 * 避免草稿留在快取裡，標示一直不消失。心跳不存在時與 idleMap 相同，視為剛聯繫
 */
function editingMap(code, teams) {
  const out = {};
  const now = Date.now();
  teams.forEach(function (tm) {
    const d = readDraft(code, tm.team);
    if (!d || d.body === null || d.body === undefined) return; // 行動卡已關閉（登記、取消）
    const b = Number(cache().get('beat:' + code + ':' + tm.team));
    if (!b || now - b <= EDITING_SECONDS * 1000) out[tm.team] = true;
  });
  return out;
}

// ============================================================
// 十三、讀取的動作（規格書第 9.2.1 節）
// ============================================================

/** 對外的組別資料：加上記錄員的閒置秒數，去掉內部使用的欄位 */
function publicTeams(code, teams) {
  const idle = idleMap(code, teams);
  return teams.map(function (tm) {
    return { team: tm.team, joined: tm.joined, recorderIdle: idle[tm.team], locked: tm.locked, reconciled: tm.reconciled, late: tm.late };
  });
}

/** 本組或本裝置的反思（規格書第 9.2.2 節第三點）。deviceHash 只在 POST 帶來裝置代碼時才有 */
function ownReflection(snap, team, deviceHash) {
  const mine = snap.reflections.filter(function (r) {
    if (r.team !== team) return false;
    if (snap.room.reflectMode === 'individual') return !!deviceHash && r.mode === 'individual' && r.dev === deviceHash;
    return r.mode === 'group';
  })[0];
  return mine ? { text: mine.text, first: mine.first, last: mine.last, edits: mine.edits } : null;
}

/**
 * 計分頁的快照（state 與 poll 共用）。版本相同時只回 same、草稿與閒置秒數。
 * 閒置秒數不改變版本號，但同行者需要它判斷能否接手
 */
function stateFor(code, team, rev, deviceHash) {
  const snap = snapshot(code);
  const draft = team ? readDraft(code, team) : null;
  if (rev !== undefined && rev !== null && String(rev) === String(snap.rev)) {
    return { same: true, rev: snap.rev, draft: draft, idle: idleMap(code, snap.teams) };
  }
  return {
    rev: snap.rev,
    serverTime: new Date().toISOString(),
    room: snap.room,
    teams: publicTeams(code, snap.teams),
    records: snap.records,
    draft: draft,
    reflection: team ? ownReflection(snap, team, deviceHash) : null,
  };
}

function actionState(req) {
  const code = needRoom(req.room);
  const team = req.team === undefined || req.team === '' ? null : needTeam(req.team);
  // POST 時可帶裝置代碼，用於比對個人模式的反思（D-84）
  const deviceHash = req.device === undefined ? null : sha256(needDevice(req.device));
  return stateFor(code, team, req.rev, deviceHash);
}

/** host：主控頁的快照。含未隱藏的全部反思與各組的登記中標示，不含草稿內容 */
function actionHost(req) {
  const code = needRoom(req.room);
  const snap = snapshot(code);
  const editing = editingMap(code, snap.teams);
  if (req.rev !== undefined && String(req.rev) === String(snap.rev)) {
    return { same: true, rev: snap.rev, editing: editing, idle: idleMap(code, snap.teams) };
  }
  const counts = {};
  const reflections = [];
  snap.reflections.forEach(function (r) {
    if (r.hidden) return;
    counts[r.team] = (counts[r.team] || 0) + 1;
    reflections.push({ id: r.id, team: r.team, text: r.text, last: r.last, edits: r.edits });
  });
  return {
    rev: snap.rev,
    serverTime: new Date().toISOString(),
    room: snap.room,
    teams: publicTeams(code, snap.teams),
    records: snap.records,
    editing: editing,
    reflections: reflections,
    reflectionCounts: counts,
  };
}

// 動作的對照表。寫入的動作見第十四節
const GET_ACTIONS = { state: actionState, host: actionHost };
const POST_ACTIONS = { state: actionState };

// ============================================================
// 十四、記錄員的身分（規格書第 10.4 節、第 12.2 節）
// ============================================================

/** 新的身分字串：兩次 getUuid 組成，去掉連字號為 64 個十六進位字元 */
function newToken() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
}

/**
 * 交接碼：身分字串的 SHA-256 雜湊取前 8 個十六進位字元轉為整數，除以 10,000 的餘數，補足 4 位。
 * 前端以身分字串算出，伺服器以保存的雜湊算出，兩者相同（規格書第 10.4 節第一點）
 */
function handoffCode(hash) {
  return ('000' + (parseInt(hash.slice(0, 8), 16) % 10000)).slice(-4);
}

/**
 * 各組有效的記錄員身分雜湊，快取 6 小時，沒有記錄員的組存為「-」。
 * 任何一組的快取被清除時，從「記錄員」分頁重讀整個房間
 */
function recorderHashes(code) {
  const keys = TEAMS.map(function (tm) { return 'rec:' + code + ':' + tm; });
  const got = cache().getAll(keys);
  if (keys.every(function (k) { return typeof got[k] === 'string'; })) {
    const out = {};
    TEAMS.forEach(function (tm, i) { if (got[keys[i]] !== '-') out[tm] = got[keys[i]]; });
    return out;
  }
  const tb = readTable('記錄員');
  const out = {};
  tb.rows.forEach(function (r) {
    if (String(r[tb.col['房間碼']]) === code && String(r[tb.col['狀態']]) === '有效') {
      out[String(r[tb.col['組別']])] = String(r[tb.col['身分雜湊']]);
    }
  });
  const put = {};
  TEAMS.forEach(function (tm, i) { put[keys[i]] = out[tm] || '-'; });
  cache().putAll(put, SIX_HOURS);
  return out;
}

/** 以身分字串找出所屬的組。不符時回 token_invalid（E-301） */
function recorderTeam(code, token) {
  const hash = sha256(needToken(token));
  const hashes = recorderHashes(code);
  const team = TEAMS.filter(function (tm) { return hashes[tm] === hash; })[0];
  if (!team) throw new ApiError('token_invalid');
  return team;
}

/** 產生新的記錄員。同組原有的身分全部失效（同一組別只能有一個有效的記錄員，規格書第 9.3 節第七點） */
function addRecorder(code, team, deviceHash) {
  expireRecorders(code, team);
  const token = newToken();
  appendObject('記錄員', {
    '房間碼': code, '組別': team, '身分雜湊': sha256(token), '建立時間': new Date(), '狀態': '有效',
    '裝置代碼雜湊': deviceHash,
  });
  cache().remove('rec:' + code + ':' + team);
  // 交接（claim）、接手（takeover）時，舊記錄員留下的草稿不延續到新記錄員（D-167 補註）。
  // 設為 null：主控頁不再顯示登記中，同行者的行動卡也跟著關閉
  writeDraft(code, team, null);
  beat(code, team);
  return token;
}

// ============================================================
// 十五、紀錄的格式檢查（規格書第 9.2.3 節、第 9.3 節第三點）
// ============================================================

const RE_SPOT = /^[1-4]-\d{2}$/;
const RE_INN = /^INN-[1-4]$/;   // 抵達的旅館。京都 INN-0 是起點，不會成為目的地
const RE_CARD = /^V\d{2}$/;
const RE_MEAL = /^M\d{2}$/;
const KINDS = ['move', 'edit', 'supplement', 'reposition', 'adjust', 'reconcile'];
const CORRECTION_KINDS = ['edit', 'supplement', 'reposition', 'adjust'];
const TEXT_MAX = { record: 2000, draft: 2000, reflect: 1000 };

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** 物件的鍵必須剛好是 keys（順序不拘） */
function hasKeys(obj, keys) {
  const own = Object.keys(obj);
  return own.length === keys.length && keys.every(function (k) { return Object.prototype.hasOwnProperty.call(obj, k); });
}

function isInt(v, min, max) {
  return typeof v === 'number' && Math.floor(v) === v && v >= min && v <= max;
}

/** 行動 act 的格式（規格書第 9.2.3 節的第二個表）。伺服器不判斷這個行動是否符合該位置的種類 */
function validAct(act) {
  if (!isPlainObject(act)) return false;
  const k = Object.keys(act);
  if (!k.length) return true;  // 農家、稻田、山、海
  if (hasKeys(act, ['buy'])) {
    return Array.isArray(act.buy) && act.buy.length <= 3 && act.buy.every(function (c) { return typeof c === 'string' && RE_CARD.test(c); });
  }
  if (hasKeys(act, ['value'])) return act.value === 2 || act.value === 3;
  if (hasKeys(act, ['none'])) return act.none === true;
  if (hasKeys(act, ['donate'])) return isInt(act.donate, 1, 3);
  if (hasKeys(act, ['meal'])) return typeof act.meal === 'string' && (RE_MEAL.test(act.meal) || act.meal === 'skip' || act.meal === 'festival');
  if (hasKeys(act, ['enc', 'card'])) return act.enc === 'shokunin' && typeof act.card === 'string' && RE_CARD.test(act.card);
  if (hasKeys(act, ['enc', 'pano'])) return act.enc === 'annaibito' && ['rice', 'mountain', 'sea'].indexOf(act.pano) >= 0;
  // 案内人：三種景色都已集滿時沒有景色（沒有效果，但仍計入邂逅卡的張數，D-135）
  if (hasKeys(act, ['enc'])) return ['samurai', 'kuge', 'miko', 'annaibito'].indexOf(act.enc) >= 0;
  return false;
}

/** move 與 edit 的內容：停在関所時 at 為 GATE、act 為 null */
function validMoveBody(at, body) {
  if (!hasKeys(body, ['gate', 'act'])) return false;
  if ([null, 'pay', 'stop', 'free'].indexOf(body.gate) < 0) return false;
  if (at === 'GATE') return body.gate === 'stop' && body.act === null;
  return (RE_SPOT.test(at) || RE_INN.test(at)) && validAct(body.act);
}

/**
 * 檢查一筆紀錄，回傳整理後的紀錄。格式不符時回 bad_request（E-401），過長時回 too_long（E-403）
 */
function checkRecord(rec) {
  const bad = function () { throw new ApiError('bad_request'); };
  if (!isPlainObject(rec)) bad();
  if (typeof rec.id !== 'string' || !RE_ID22.test(rec.id)) bad();
  if (KINDS.indexOf(rec.kind) < 0) bad();
  if (typeof rec.at !== 'string') bad();
  const body = rec.body;
  if (!isPlainObject(body)) bad();
  const at = rec.at;
  let target = null;
  let valid = false;
  switch (rec.kind) {
    case 'move':
      valid = validMoveBody(at, body);
      break;
    case 'edit':
      // 修改：target 為被修改的紀錄編號
      target = rec.target;
      valid = typeof target === 'string' && RE_ID22.test(target) && validMoveBody(at, body);
      break;
    case 'supplement':
      valid = (RE_SPOT.test(at) || RE_INN.test(at)) && hasKeys(body, ['act', 'newVisit']) &&
        typeof body.newVisit === 'boolean' && validAct(body.act);
      break;
    case 'reposition':
      valid = (RE_SPOT.test(at) || RE_INN.test(at) || at === 'GATE') && hasKeys(body, []);
      break;
    case 'adjust':
      valid = RE_INN.test(at) && hasKeys(body, ['delta']) && isInt(body.delta, -3, 3) && body.delta !== 0;
      break;
    case 'reconcile':
      valid = at === 'INN-4' && hasKeys(body, ['coins', 'counts']) && isInt(body.coins, 0, 999) &&
        isPlainObject(body.counts) && Object.keys(body.counts).length <= 20 &&
        Object.keys(body.counts).every(function (k) { return /^[A-Za-z]{1,20}$/.test(k) && isInt(body.counts[k], 0, 999); });
      break;
  }
  if (rec.kind !== 'edit' && rec.target !== undefined && rec.target !== null) valid = false;
  if (!valid) bad();
  const json = JSON.stringify(body);
  if (json.length > TEXT_MAX.record) throw new ApiError('too_long', { max: TEXT_MAX.record });
  return { id: rec.id, kind: rec.kind, target: target, at: at, json: json };
}

// ============================================================
// 十六、寫入的動作（規格書第 9.2.1 節、第 9.3 節）
// ============================================================

/** 房間的狀態必須在 allowed 之中。已關閉回 closed（E-203），其他回 not_playing（E-204、E-205） */
function needStatus(st, allowed) {
  if (allowed.indexOf(st.status) >= 0) return;
  throw new ApiError(st.status === 'closed' ? 'closed' : 'not_playing');
}

/** 已經取得鎖時讀取房間的狀態（不再取一次鎖） */
function statusLocked(code) {
  const c = cachedStatus(code);
  return c.st && c.fresh ? c.st : refreshRoom(code).status;
}

/** 「組別」分頁中這一組的列 */
function teamRow(code, team) {
  const tb = readTable('組別');
  const i = tb.rows.findIndex(function (r) { return String(r[tb.col['房間碼']]) === code && String(r[tb.col['組別']]) === team; });
  return i < 0 ? null : { tb: tb, row: tb.rowNumbers[i], values: tb.rows[i] };
}

/** join：沒有記錄員時成為記錄員並取得身分字串，已有記錄員時成為同行者 */
function actionJoin(req) {
  const code = needRoom(req.room);
  const team = needTeam(req.team);
  const deviceHash = sha256(needDevice(req.device));
  return withLock(function () {
    const st = statusLocked(code);
    needStatus(st, ['ready', 'playing']);
    if (recorderHashes(code)[team]) {
      // 已有記錄員。若就是這台裝置在 2 分鐘內取得的（上一次的回應在路上遺失、逾時後重送），
      // 重新發給身分字串，舊的作廢。其他情況成為同行者（D-127、D-133）
      if (!recentSameDevice(code, team, deviceHash)) return { role: 'companion' };
      const again = addRecorder(code, team, deviceHash);
      refreshRoom(code);
      return { role: 'recorder', token: again };
    }

    if (!teamRow(code, team)) {
      const joined = joinedTeams(code);
      appendObject('組別', { '房間碼': code, '桌': 1, '組別': team, '加入順序': joined.length + 1, '交接碼錯誤次數': 0 });
      // 開始遊戲後才加入的組，排在出發順序的最後（D-57）
      if (st.status === 'playing' && st.order.indexOf(team) < 0) {
        setRoomCell(st.row, '出發順序', st.order.concat([team]).join(','));
      }
    }
    const token = addRecorder(code, team, deviceHash);
    refreshRoom(code);
    return { role: 'recorder', token: token };
  });
}

// 同一台裝置可以重新取得身分的期限（秒，D-133）。回應遺失後的重送都在這段時間內。
// 超過後回到原本的規則（D-40）：同一台裝置也要接手或輸入交接碼
const RESEND_SECONDS = 120;

/**
 * 這一組有效的身分是否由這台裝置取得，而且發出還不到 RESEND_SECONDS 秒（D-127、D-133）。
 * 裝置代碼存在 localStorage，不設期限時，共用的裝置上後來的人也能換到記錄員身分
 */
function recentSameDevice(code, team, deviceHash) {
  const tb = readTable('記錄員');
  for (let i = tb.rows.length - 1; i >= 0; i--) {
    const r = tb.rows[i];
    if (String(r[tb.col['房間碼']]) === code && String(r[tb.col['組別']]) === team && String(r[tb.col['狀態']]) === '有效') {
      const created = r[tb.col['建立時間']];
      const fresh = created instanceof Date && Date.now() - created.getTime() < RESEND_SECONDS * 1000;
      return fresh && String(r[tb.col['裝置代碼雜湊']]) === deviceHash;
    }
  }
  return false;
}

/** poll：同 state，兼作記錄員的心跳，另附舊手機的未送出紀錄 */
function actionPoll(req) {
  const code = needRoom(req.room);
  const team = recorderTeam(code, req.token);
  beat(code, team);
  const data = stateFor(code, team, req.rev, null);
  const orphans = getLarge('orphan:' + code + ':' + team);
  data.orphans = orphans ? JSON.parse(orphans) : [];
  return data;
}

/** draft：草稿只存在快取，不寫進試算表（規格書第 10.3 節）。最多每 2 秒一次，超過的忽略 */
function actionDraft(req) {
  const code = needRoom(req.room);
  needStatus(roomStatus(code), ['playing', 'reflecting']);
  const team = recorderTeam(code, req.token);
  if (req.draft !== null && !isPlainObject(req.draft)) throw new ApiError('bad_request');
  const json = JSON.stringify(req.draft);
  if (json.length > TEXT_MAX.draft) throw new ApiError('too_long', { max: TEXT_MAX.draft });
  beat(code, team);
  const old = readDraft(code, team);
  // 關閉行動卡（null）一律接受：離開頁面時只送得出這一次，被忽略的話主控頁會留著登記中（D-167 補註）
  if (req.draft !== null && old && Date.now() - Date.parse(old.time) < 2000) return { ignored: true };
  writeDraft(code, team, req.draft);
  return {};
}

function writeDraft(code, team, body) {
  cache().put('draft:' + code + ':' + team, JSON.stringify({ team: team, body: body, time: new Date().toISOString() }), SIX_HOURS);
}

/**
 * record：寫入一筆紀錄。紀錄編號重複時回 ok，不重複寫入（規格書第 9.3 節第五點）。
 * 只能寫入身分字串所屬的組（第二點）
 */
function actionRecord(req) {
  const code = needRoom(req.room);
  const rec = checkRecord(req.rec);
  return withLock(function () {
    // 先檢查狀態：已關閉時所有身分都已失效，回 closed 比回 token_invalid 更容易理解
    const st = statusLocked(code);
    needStatus(st, ['playing']);
    const team = recorderTeam(code, req.token);
    if ((req.team !== undefined && req.team !== team) || (req.rec.team !== undefined && req.rec.team !== team)) {
      throw new ApiError('wrong_team');
    }
    beat(code, team);

    const tb = readTable('紀錄');
    const c = tb.col;
    let hasReconcile = false;
    let maxSeq = 0;
    for (let i = 0; i < tb.rows.length; i++) {
      const r = tb.rows[i];
      // 序號在整個分頁中遞增（不分房間），計算時包含所有房間的列
      maxSeq = Math.max(maxSeq, recordSeq(r, c, tb.rowNumbers[i]));
      if (String(r[c['房間碼']]) !== code) continue;
      if (String(r[c['紀錄編號']]) === rec.id) {
        return { time: toIso(r[c['伺服器時間']]), seq: recordSeq(r, c, tb.rowNumbers[i]), duplicate: true };
      }
      if (String(r[c['組別']]) === team && String(r[c['種類']]) === 'reconcile' && r[c['作廢']] !== true) hasReconcile = true;
    }
    // 對帳完成後拒收修正（D-85）
    if (hasReconcile && CORRECTION_KINDS.indexOf(rec.kind) >= 0) throw new ApiError('reconciled');

    const now = new Date();
    const seq = maxSeq + 1;
    appendObject('紀錄', {
      '房間碼': code, '桌': 1, '紀錄編號': rec.id, '組別': team, '種類': rec.kind,
      '對象紀錄': rec.target || '', '位置': rec.at, '內容': rec.json, '伺服器時間': now, '序號': seq,
    });

    if (rec.kind === 'reconcile') {
      const tr = teamRow(code, team);
      if (tr) setCell(tr.tb, tr.row, '對帳完成時間', now);
      // 已加入的組全部對帳完成時，自動轉為反思中（規格書第 9.5 節第二點）
      const snap = refreshRoom(code).snap;
      if (snap.teams.length && snap.teams.every(function (tm) { return tm.reconciled; })) {
        setRoomCell(st.row, '狀態', STATUS_ZH.reflecting);
      }
    }
    refreshRoom(code);
    return { time: now.toISOString(), seq: seq };
  });
}

/**
 * claim：以交接碼成為記錄員，舊的身分失效。錯誤 5 次後鎖定，直到教師勾選「解除鎖定」
 * （規格書第 9.2.1 節、第 9.3 節第六點）
 */
function actionClaim(req) {
  const code = needRoom(req.room);
  const team = needTeam(req.team);
  const deviceHash = sha256(needDevice(req.device));
  if (typeof req.code !== 'string' || !/^\d{4}$/.test(req.code)) throw new ApiError('bad_request');
  return withLock(function () {
    needStatus(statusLocked(code), ['playing', 'reflecting']);
    const tr = teamRow(code, team);
    if (!tr) throw new ApiError('code_wrong');
    const c = tr.tb.col;
    const set = function (h, v) { setCell(tr.tb, tr.row, h, v); };
    let count = Number(tr.values[c['交接碼錯誤次數']]) || 0;
    // 教師勾選「解除鎖定」：錯誤次數歸零並取消勾選（規格書第 9.1.2 節第四點）
    if (tr.values[c['解除鎖定']] === true) {
      count = 0;
      set('交接碼錯誤次數', 0);
      set('解除鎖定', false);
    }
    if (count >= CLAIM_LIMIT) throw new ApiError('locked');
    // 這台裝置在 2 分鐘內以交接碼成為記錄員（上一次的回應遺失後重送）：重新發給身分字串。
    // 鎖定的檢查在前面，成功的 claim 會把錯誤次數歸零，所以正常的重送不受影響（D-127、D-133）
    if (recorderHashes(code)[team] && recentSameDevice(code, team, deviceHash)) {
      const again = addRecorder(code, team, deviceHash);
      refreshRoom(code);
      return { token: again };
    }

    const hash = recorderHashes(code)[team];
    if (!hash || handoffCode(hash) !== req.code) {
      count += 1;
      set('交接碼錯誤次數', count);
      refreshRoom(code);
      // 剩餘次數供 E-302「還可以再試 {left} 次」使用（D-126）
      if (count >= CLAIM_LIMIT) throw new ApiError('locked');
      throw new ApiError('code_wrong', { left: CLAIM_LIMIT - count });
    }
    set('交接碼錯誤次數', 0);
    const token = addRecorder(code, team, deviceHash);
    refreshRoom(code);
    return { token: token };
  });
}

/** takeover：記錄員超過接手門檻沒有聯繫時，同行者成為記錄員（規格書第 10.4 節第二點） */
function actionTakeover(req) {
  const code = needRoom(req.room);
  const team = needTeam(req.team);
  const deviceHash = sha256(needDevice(req.device));
  return withLock(function () {
    const st = statusLocked(code);
    needStatus(st, ['playing', 'reflecting']);
    if (!teamRow(code, team)) throw new ApiError('bad_request');
    // 這台裝置在 2 分鐘內取得身分時直接重新發給（D-127、D-133），否則要等記錄員超過接手門檻
    if (recorderHashes(code)[team] && !recentSameDevice(code, team, deviceHash)) {
      const b = Number(cache().get('beat:' + code + ':' + team));
      if (!b) {
        // 心跳不存在時視為剛聯繫
        beat(code, team);
        throw new ApiError('recorder_active');
      }
      const limit = Number(st.settings && st.settings.takeoverSeconds) || 60;
      if ((Date.now() - b) / 1000 < limit) throw new ApiError('recorder_active');
    }
    const token = addRecorder(code, team, deviceHash);
    refreshRoom(code);
    return { token: token };
  });
}

/**
 * orphan：舊手機恢復後，把尚未送出的紀錄交給伺服器，保存在快取，由新記錄員選擇補登或捨棄
 * （規格書第 10.4 節第三點）。舊身分必須曾經是這一組的記錄員
 */
function actionOrphan(req) {
  const code = needRoom(req.room);
  const team = needTeam(req.team);
  const oldHash = sha256(needToken(req.oldToken));
  if (!Array.isArray(req.recs) || !req.recs.length || req.recs.length > 50) throw new ApiError('bad_request');
  const recs = req.recs.map(function (r) {
    const x = checkRecord(r);
    return { id: x.id, kind: x.kind, target: x.target, at: x.at, body: JSON.parse(x.json) };
  });
  return withLock(function () {
    needStatus(statusLocked(code), ['playing']);
    const tb = readTable('記錄員');
    const known = tb.rows.some(function (r) {
      return String(r[tb.col['房間碼']]) === code && String(r[tb.col['組別']]) === team && String(r[tb.col['身分雜湊']]) === oldHash;
    });
    if (!known) throw new ApiError('token_invalid');
    const key = 'orphan:' + code + ':' + team;
    const old = getLarge(key);
    const list = old ? JSON.parse(old) : [];
    recs.forEach(function (r) {
      if (!list.some(function (x) { return x.id === r.id; })) list.push(r);
    });
    putLarge(key, JSON.stringify(list), SIX_HOURS);
    return {};
  });
}

/**
 * orphanDone：新記錄員對舊手機的紀錄選擇「補登」或「捨棄」之後，從快取移除（D-137）。
 * 補登時前端先把 supplement 放進佇列，再送 orphanDone。只有目前的記錄員可以移除
 */
function actionOrphanDone(req) {
  const code = needRoom(req.room);
  const team = recorderTeam(code, req.token);
  if (!Array.isArray(req.ids) || !req.ids.length || req.ids.length > 50) throw new ApiError('bad_request');
  const ids = req.ids.map(function (id) {
    if (typeof id !== 'string' || !id || id.length > 64) throw new ApiError('bad_request');
    return id;
  });
  return withLock(function () {
    const key = 'orphan:' + code + ':' + team;
    const old = getLarge(key);
    const list = old ? JSON.parse(old) : [];
    const left = list.filter(function (r) { return ids.indexOf(r.id) < 0; });
    // 已經移除過的編號（重送）也回 ok
    putLarge(key, JSON.stringify(left), SIX_HOURS);
    return { left: left.length };
  });
}

/**
 * reflect：送出或修改反思。已有反思時視為修改，更新最後修改時間與修改次數（規格書第 9.2.1 節、D-69）。
 * 小組模式以記錄員的身分字串，個人模式以裝置代碼識別（D-84）
 */
function actionReflect(req) {
  const code = needRoom(req.room);
  const team = needTeam(req.team);
  if (typeof req.text !== 'string' || !req.text.trim()) throw new ApiError('bad_request');
  if (Array.from(req.text).length > TEXT_MAX.reflect) throw new ApiError('too_long', { max: TEXT_MAX.reflect });
  return withLock(function () {
    const st = statusLocked(code);
    needStatus(st, ['reflecting']);
    if (st.deadline && Date.now() > Date.parse(st.deadline)) throw new ApiError('deadline');

    const individual = st.reflectMode === 'individual';
    let devHash = '';
    if (individual) {
      devHash = sha256(needDevice(req.device));
    } else {
      if (recorderTeam(code, req.token) !== team) throw new ApiError('wrong_team');
    }
    const modeZh = individual ? '個人' : '小組';
    const now = new Date();
    const tb = readTable('反思');
    const c = tb.col;
    const i = tb.rows.findIndex(function (r) {
      return String(r[c['房間碼']]) === code && String(r[c['組別']]) === team &&
        String(r[c['模式']]) === modeZh && String(r[c['裝置代碼雜湊']]) === devHash;
    });
    if (i >= 0) {
      const row = tb.rowNumbers[i];
      setCell(tb, row, '內容', safeCell(req.text));
      setCell(tb, row, '最後修改時間', now);
      setCell(tb, row, '修改次數', (Number(tb.rows[i][c['修改次數']]) || 0) + 1);
    } else {
      appendObject('反思', {
        '房間碼': code, '組別': team, '模式': modeZh, '裝置代碼雜湊': devHash, '內容': safeCell(req.text),
        '首次送出時間': now, '最後修改時間': now, '修改次數': 0,
      });
    }
    // 第一則反思送出時鎖定反思模式（規格書第 9.1.1 節第二點）
    if (!st.reflectLocked) setRoomCell(st.row, '反思模式', modeZh);
    refreshRoom(code);
    return { time: now.toISOString() };
  });
}

POST_ACTIONS.join = actionJoin;
POST_ACTIONS.poll = actionPoll;
POST_ACTIONS.draft = actionDraft;
POST_ACTIONS.record = actionRecord;
POST_ACTIONS.claim = actionClaim;
POST_ACTIONS.takeover = actionTakeover;
POST_ACTIONS.orphan = actionOrphan;
POST_ACTIONS.orphanDone = actionOrphanDone;
POST_ACTIONS.reflect = actionReflect;
