// 遊戲的常數。純資料，不碰 DOM（規格書第 8 節）。

// 設定的預設值（規格書第 9.1.1 節）。說明頁沒有房間，規則文字以這裡的值帶入（D-20、D-100）。
// Apps Script 的「設定」分頁也有一份預設值，修改時兩邊都要改
export const DEFAULT_SETTINGS = Object.freeze({
  coins: 5,               // 起始錢幣
  v1: true,               // V1 美食團
  v2: true,               // V2 箱根関所
  gateAfter: '4-06',      // 関所位置
  gateFee: 1,             // 関所通行費
  v4: false,              // V4 宿場祭り
  festivalInn: 'INN-2',   // 祭り旅館
  festivalScore: 9,       // 祭り分數
  festivalPrice: 3,       // 祭り價格
  v5: false,              // V5 倒數決策
  countdown: 20,          // 倒數秒數
  reflectMode: 'group',   // 反思模式：group 小組、individual 個人
  deadlineHours: 168,     // 課後提交時限（小時）
  concepts: 'off',        // 遊戲化概念提示：off、inn、live
  takeoverSeconds: 60,    // 接手門檻（秒）
  bannerMinutes: 2,       // 橫幅門檻（分）
  remindMinutes: 5,       // 提前提醒（分鐘）
});

// 旅館編號對應的名稱（UI-80 至 UI-84）
export const INN_NAME_IDS = Object.freeze({
  'INN-0': 'UI-80',
  'INN-1': 'UI-81',
  'INN-2': 'UI-82',
  'INN-3': 'UI-83',
  'INN-4': 'UI-84',
});

// ---------- 遊戲的常數（規格書第 8 節，P2-3） ----------

// 全景照的張數：稻田 3、山 4、海 5。拿到的第 n 張得 n 分（第 8.4 節）
export const PANO_SIZE = Object.freeze({ rice: 3, mountain: 4, sea: 5 });
export const PANO_KINDS = Object.freeze(['rice', 'mountain', 'sea']);

// 牌疊的張數（第 8.4.3 節）。特產卡含職人翻到的
export const DECK_SIZE = Object.freeze({ hotspring: 12, encounter: 14, souvenir: 24 });

export const FARM_COINS = 3;        // 農家 ＋3 枚
export const KUGE_COINS = 3;        // 公家 ＋3 枚
export const SAMURAI_POINTS = 3;    // 侍 3 分
export const MEAL_POINTS = 6;       // 一般膳食 6 分
export const PANO_BONUS = 3;        // 每種景色第一個集滿的組 ＋3 分（第 8.5 節）
export const ACHIEVEMENT_POINTS = 3;// 成就獎賞卡各 3 分（第 8.6 節）
// 捐獻排名：第 1 至 3 名，其餘參加者 2 分（第 8.6 節第三點）
export const DONATION_RANK_POINTS = Object.freeze([10, 7, 4]);
export const DONATION_REST_POINTS = 2;

// 每次停留的上限（第 8.4、8.8 節）
export const VILLAGE_MAX_BUY = 3;
export const SHRINE_MAX_DONATE = 3;

// 邂逅卡的種類
export const ENCOUNTERS = Object.freeze(['shokunin', 'annaibito', 'samurai', 'kuge', 'miko']);

// 特產的最佳分組：第 j 層的類別數為 n 時得 f(n)（第 8.5 節）。f(1)＝1、f(2)＝4、f(3)＝9、f(4)＝16
export const SOUVENIR_LAYER_POINTS = Object.freeze([0, 1, 4, 9, 16]);
