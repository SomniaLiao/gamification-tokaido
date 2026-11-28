// 說明頁 index.html 的進入點（規格書第 4.2 節）。

import { DEFAULT_SETTINGS, INN_NAME_IDS } from '../game/rules.js';
import { appendBilingual, createLangSwitch, initLangMode, setPageTitle } from '../i18n.js';
import { isValidId } from '../paths.js';
import { renderBlocks, renderChapter } from '../render.js';
import { initSidebar } from '../sidebar.js';
import { initSpeech } from '../speech.js';

// 介面文字本身讀不到時也要能顯示，所以這一句另外寫在程式裡（與 UI-14 相同，規格書第 4.1 節第四點）
const LOAD_ERROR = {
  zh: '內容載入失敗，請重新整理頁面。',
  ja: '内容を読み込めませんでした。ページを再読み込みしてください。',
};

const article = document.getElementById('article');

// 資料的位置。正式為 content/。開發時 tmp/ 中的測試頁以 data-content 指定測試資料的資料夾（tmp/ 不進 repo）
function contentBase() {
  const value = document.body.dataset.content;
  return typeof value === 'string' && /^[a-z0-9-]+\/$/.test(value) ? value : 'content/';
}

async function loadJson(path) {
  // no-cache 會先向伺服器確認有沒有新版，內容更新後讀者才看得到
  const response = await fetch(path, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${path} 回應 ${response.status}`);
  return response.json();
}

// 讀不到時回傳 null，使用這份資料的區塊各自顯示 UI-14
async function loadOptional(path) {
  try {
    return await loadJson(path);
  } catch (error) {
    console.warn(error.message);
    return null;
  }
}

function showLoadError(error) {
  console.error(error);
  const box = document.createElement('div');
  box.className = 'load-error block';
  box.setAttribute('role', 'alert');
  article.append(appendBilingual(box, LOAD_ERROR, 'p'));
}

// ---------- 這一局遇到的詞（規格書第 4.2.2 節第四點、D-86） ----------

const LOC_WORDS = {
  village: 'W-A01', hotspring: 'W-A03', shrine: 'W-A04', encounter: 'W-A05',
  inn: 'W-A06', farm: 'W-A07', rice: 'W-D01', mountain: 'W-D02', sea: 'W-D03',
};
const ENC_WORDS = { shokunin: 'W-F01', annaibito: 'W-F02', samurai: 'W-F03', kuge: 'W-F04', miko: 'W-F05' };

// 網址為 index.html#g6?hl=souvenir:V01,meal:M03,loc:village,enc:samurai。
// 只接受這四種格式，其他一律忽略
function parseHash() {
  let hash = '';
  try {
    hash = decodeURIComponent(location.hash.slice(1));
  } catch {
    return { id: '', hl: new Set() }; // 百分號編碼不完整
  }
  const [id, query = ''] = hash.split('?');
  const hl = new Set();
  const value = new URLSearchParams(query).get('hl') ?? '';
  for (const token of value.split(',').slice(0, 60)) {
    const [kind, code] = token.split(':');
    if (kind === 'souvenir' && isValidId('souvenir', code)) hl.add(`W-${code}`);
    else if (kind === 'meal' && isValidId('meal', code)) hl.add(`W-${code}`);
    else if (kind === 'loc' && Object.hasOwn(LOC_WORDS, code)) hl.add(LOC_WORDS[code]);
    else if (kind === 'enc' && Object.hasOwn(ENC_WORDS, code)) hl.add(ENC_WORDS[code]);
  }
  return { id, hl };
}

// ---------- 畫面 ----------

function renderHeader(strings, updated) {
  const head = document.createElement('header');
  head.className = 'page-head';
  const title = document.createElement('h1');
  title.className = 'page-title font-head';
  const subtitle = document.createElement('p');
  subtitle.className = 'page-subtitle';
  head.append(appendBilingual(title, strings['UI-01']), appendBilingual(subtitle, strings['UI-05']));
  // 資料更新日期放在頁首（通用決策第 5 節）
  if (typeof updated === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(updated)) {
    const date = document.createElement('p');
    date.className = 'page-updated';
    appendBilingual(date, strings['UI-12']);
    date.append(updated);
    head.append(date);
  }
  article.append(head);
}

// 規則文字中的 {coins} 等以設定的預設值帶入（說明頁沒有房間，D-20）
function settingVars(strings) {
  const s = DEFAULT_SETTINGS;
  return {
    coins: s.coins,
    gateAfter: s.gateAfter,
    gateFee: s.gateFee,
    festivalInn: strings[INN_NAME_IDS[s.festivalInn]],
    festivalScore: s.festivalScore,
    festivalPrice: s.festivalPrice,
    countdown: s.countdown,
    takeoverSeconds: s.takeoverSeconds,
    bannerMinutes: s.bannerMinutes,
    remindMinutes: s.remindMinutes,
  };
}

const chapterNumber = (id) => Number(id.slice(1)); // g3 → 3

// 落腳地圖鑑的標題與各章的標題，配置圖的連結文字會用到
function collectTitles(chapters) {
  const locationTitles = {};
  const chapterTitles = {};
  for (const chapter of chapters) {
    chapterTitles[chapter.id] = { number: chapterNumber(chapter.id), title: chapter.title };
    for (const block of chapter.blocks) {
      if (block.type === 'location' && block.anchor) locationTitles[block.anchor.replace(/^#/, '')] = block.title;
    }
  }
  return { locationTitles, chapterTitles };
}

// 目錄由內容產生。第 0 項「開始之前」指向頁面頂端，兼作回到頂端
function toTocChapters(chapters) {
  return chapters.map((chapter) => ({
    id: chapter.id === 'g0' ? article.id : chapter.id,
    number: chapterNumber(chapter.id),
    title: chapter.title,
    sections: chapter.blocks
      .filter((block) => block.type === 'subheading' && block.hidden !== true)
      .map((block) => ({ id: block.id, title: block.text })),
  }));
}

// 內容是載入後才建立的，瀏覽器找不到網址中的錨點，所以自己跳一次。
// 有「這一局遇到的詞」時捲到第一個
function restoreAnchor(id) {
  const target = article.querySelector('.learn-item.is-hl') ?? (id ? document.getElementById(id) : null);
  if (target) target.scrollIntoView();
}

async function start() {
  initLangMode();
  initSpeech();
  const base = contentBase();

  let strings;
  try {
    ({ strings } = await loadJson(`${base}ui.json`));
  } catch (error) {
    showLoadError(error);
    return;
  }

  setPageTitle({
    zh: `${strings['UI-01'].zh}｜${strings['UI-02'].zh}`,
    ja: `${strings['UI-01'].ja}｜${strings['UI-02'].ja}`,
  });
  appendBilingual(document.querySelector('.skip-link'), strings['UI-11']);

  const [guide, config, learn, souvenirs, meals, concepts, prompts, route] = await Promise.all([
    loadOptional(`${base}guide.json`),
    loadOptional(`${base}config.json`),
    loadOptional(`${base}learn.json`),
    loadOptional(`${base}souvenirs.json`),
    loadOptional(`${base}meals.json`),
    loadOptional(`${base}concepts.json`),
    loadOptional(`${base}prompts.json`),
    loadOptional(`${base}route.json`),
  ]);

  renderHeader(strings, config?.updated);

  const { id: hashId, hl } = parseHash();
  let tocChapters = [];
  if (guide && Array.isArray(guide.chapters)) {
    const context = {
      strings,
      vars: settingVars(strings),
      hl,
      data: {
        learn,
        souvenirs: new Map((souvenirs?.cards ?? []).map((card) => [card.id, card])),
        souvenirCategories: souvenirs?.categories ?? [],
        meals: new Map((meals?.cards ?? []).map((card) => [card.id, card])),
        concepts: concepts?.concepts ?? null,
        prompts: prompts?.prompts ?? null,
        route,
      },
      ...collectTitles(guide.chapters),
    };
    for (const chapter of guide.chapters) {
      // 第 0 章「開始之前」沒有章標題，內容接在頁首之後
      if (chapter.id === 'g0') {
        const intro = document.createElement('div');
        intro.className = 'page-intro';
        intro.append(renderBlocks(chapter.blocks, context));
        article.append(intro);
      } else {
        const section = renderChapter(chapter, chapterNumber(chapter.id), context);
        // 第 4 章開頭註明「實際數值以老師的設定為準」（UI-40，規格書第 4.2 節第三點）
        if (chapter.id === 'g4') {
          const note = appendBilingual(document.createElement('p'), strings['UI-40'], 'span');
          note.className = 'block chapter-lead';
          section.querySelector('.chapter-title').after(note);
        }
        article.append(section);
      }
    }
    tocChapters = toTocChapters(guide.chapters);
  } else {
    showLoadError(new Error('guide.json 讀取失敗'));
  }

  // 內容讀取失敗時，左側欄仍可切換語言
  initSidebar({ strings, chapters: tocChapters, langSwitch: createLangSwitch(strings['UI-08']) });
  restoreAnchor(hashId);
}

start();
