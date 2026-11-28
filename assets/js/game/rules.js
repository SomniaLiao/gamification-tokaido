// 遊戲的常數。純資料，不碰 DOM（規格書第 8 節）。
// P1 只放設定的預設值，得分表、獎賞、排名分數於 P2-3 加入。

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
