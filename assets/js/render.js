// 說明頁的區塊渲染（規格書第 7.3、7.8 節，沿用 S01）。所有文字一律以 textContent 寫入。
// S02 另加：board、location、learn、concepts、prompts、copycode 與佔位字串的帶入。

import { renderBoard } from './board-svg.js';
import { appendBilingual, appendChapterTitle, attributeText, fillText, LANG_EVENT } from './i18n.js';
import { safeInternalPath } from './paths.js';
import { createIcon, LOCATION_KINDS } from './route-svg.js';
import { categoryIcon } from './cat-icon.js';
import { appendRuby } from './ruby.js';
import { speak } from './speech.js';
import { INN_NAME_IDS } from './game/rules.js';

// ---------- 小工具 ----------

function element(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

// 雙語文字一律經過佔位字串的帶入（{coins} 等，規格書第 4.2 節第三點）
function bilingual(tag, className, text, context, childTag = 'span') {
  return appendBilingual(element(tag, className), text, childTag, context?.vars);
}

// 短文字：雙語時排在同一行，以「／」分隔
function shortText(text, context) {
  return bilingual('span', 'tl', text, context);
}

function warn(block, message) {
  console.warn(`[${block.id ?? '沒有編號'}] ${message}`);
}

// 屬性只能放一種語言，切換語言時要更新（UI-48、UI-71 等）
const attributeUpdaters = [];
function bindAttribute(node, name, text, vars) {
  const update = () => node.setAttribute(name, attributeText(text, vars));
  update();
  attributeUpdaters.push(update);
}
document.addEventListener(LANG_EVENT, () => attributeUpdaters.forEach((update) => update()));

// ---------- 日語學習（規格書第 4.2.2 節） ----------

// 朗讀按鈕（UI-47，屬性 UI-48）。沒有日語語音時由 CSS 隱藏
function speakButton(ja, context) {
  const button = element('button', 'btn btn-speak', shortText(context.strings['UI-47']));
  button.type = 'button';
  bindAttribute(button, 'aria-label', context.strings['UI-48'], { text: ja });
  button.addEventListener('click', () => speak(ja));
  return button;
}

// 一個詞或句子：讀音、日語、朗讀、中文。不論語言模式一律三者都顯示（D-50）
function learnItem(entry, context) {
  const item = element('li', 'learn-item');
  item.id = entry.id;
  if (context.hl.has(entry.id)) {
    item.classList.add('is-hl');
    item.append(element('span', 'hl-mark', shortText(context.strings['UI-49'])));
  }
  const ja = appendRuby(element('p', 'learn-ja'), entry.ruby);
  ja.lang = 'ja';
  // 羅馬拼音（卡片上印的寫法）：接在日語的右側，只在這一章顯示。朗讀只讀 ja，不讀這裡（D-197）
  if (entry.romaji) {
    const romaji = element('span', 'learn-romaji');
    romaji.lang = 'ja-Latn';
    romaji.textContent = entry.romaji;
    ja.append(romaji);
  }
  const zh = element('p', 'learn-zh');
  zh.lang = 'zh-Hant-TW';
  zh.textContent = entry.zh;
  item.append(element('div', 'learn-row', ja, speakButton(entry.ja, context)), zh);
  return item;
}

// 特產與膳食只存 ref，文字從 souvenirs.json 與 meals.json 讀取（D-59）
function resolveWord(word, data) {
  if (word.group === 'souvenir') return { ...data.souvenirs.get(word.ref), id: word.id };
  if (word.group === 'meal') return { ...data.meals.get(word.ref), id: word.id };
  return word;
}

function learnGroup(title, entries, context, level = 'h4') {
  const list = element('ul', 'learn-list', ...entries.map((entry) => learnItem(entry, context)));
  return element('div', 'learn-group', bilingual(level, 'learn-group-title', title, context), list);
}

function renderLearn(block, context) {
  const learn = context.data.learn;
  if (!learn) throw new Error('沒有 learn.json');
  const groups = Array.isArray(block.groups) ? block.groups : [];
  const node = element('div', 'learn');
  if (block.source === 'phrases') {
    for (const group of groups) {
      const entries = learn.phrases.filter((phrase) => phrase.group === group.key);
      if (entries.length > 0) node.append(learnGroup(group.name, entries, context));
    }
    return node;
  }
  for (const group of groups) {
    const words = learn.words.filter((word) => word.group === group.key).map((word) => resolveWord(word, context.data));
    if (words.length === 0) continue;
    if (group.key === 'souvenir') {
      // 特產卡依四個類別分組，類別名稱取自 souvenirs.json
      const wrap = element('div', 'learn-group', bilingual('h4', 'learn-group-title', group.name, context));
      for (const category of context.data.souvenirCategories) {
        const entries = words.filter((word) => word.cat === category.id);
        if (entries.length === 0) continue;
        const group = learnGroup(category.name, entries, context, 'h5');
        // 分組標題的類別名稱前加圖示（D-201）。圖示只是標示，和卡片上的圖示不同（G3-11）
        const icon = categoryIcon(category.id);
        if (icon) {
          const title = group.querySelector('.learn-group-title');
          title.classList.add('learn-group-title-cat');
          title.prepend(icon);
        }
        wrap.append(group);
      }
      node.append(wrap);
    } else {
      node.append(learnGroup(group.name, words, context));
    }
  }
  return node;
}

// ---------- 複製程式（D-90、D-102） ----------

function renderCopyCode(block, context) {
  const { strings } = context;
  const path = safeInternalPath(block.file);
  if (!path) throw new Error(`程式檔的路徑不符合規則：${block.file}`);

  const button = element('button', 'btn btn-primary', shortText(strings['UI-68']));
  button.type = 'button';
  const status = element('p', 'copy-status');
  status.setAttribute('role', 'status');
  const box = element('div', 'copy-box', element('div', '', button), status);

  let source = null; // 讀到的程式全文，只讀一次

  function showFallback() {
    status.className = 'copy-status is-error';
    status.replaceChildren(...appendBilingual(element('span'), strings['UI-70']).childNodes);
    let area = box.querySelector('textarea');
    if (!area) {
      area = element('textarea', 'code');
      area.readOnly = true;
      area.lang = 'en';
      area.spellcheck = false;
      bindAttribute(area, 'aria-label', strings['UI-71']);
      box.append(area);
    }
    area.value = source; // value 不會被解讀為 HTML
    area.focus();
    area.select();
  }

  button.addEventListener('click', async () => {
    try {
      if (source === null) {
        const response = await fetch(path, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`回應 ${response.status}`);
        source = await response.text();
      }
    } catch (error) {
      warn(block, `無法讀取 ${path}：${error.message}`);
      status.className = 'copy-status is-error';
      status.replaceChildren(...appendBilingual(element('span'), strings['UI-14']).childNodes);
      return;
    }
    try {
      await navigator.clipboard.writeText(source);
      status.className = 'copy-status';
      status.replaceChildren(...appendBilingual(element('span'), strings['UI-69']).childNodes);
    } catch {
      showFallback(); // 剪貼簿不可用或被拒
    }
  });
  return box;
}

// ---------- 各類型的區塊，每種一個函式 ----------

const renderers = {
  paragraph: (block, context) => bilingual('div', 'paragraph', block.text, context, 'p'),

  subheading: (block, context) => {
    const node = bilingual('h3', 'section-title font-head', block.text, context);
    // 第 4 章各變體的預設開關。說明頁沒有房間，一律顯示預設值（UI-60、UI-58、UI-59，D-110）
    if (block.variant) {
      const { strings } = context;
      const state = strings[block.defaultOn ? 'UI-58' : 'UI-59'];
      const label = { zh: `${strings['UI-60'].zh}：${state.zh}`, ja: `${strings['UI-60'].ja}：${state.ja}` };
      const badge = element('span', `badge-default ${block.defaultOn ? 'is-on' : 'is-off'}`, shortText(label));
      node.append(badge);
    }
    return node;
  },

  list: (block, context) => element('ul', 'list', ...block.items.map((item) => bilingual('li', '', item, context))),

  steps: (block, context) => element('div', '',
    bilingual('div', 'steps-label', context.strings['UI-46'], context),
    element('ol', 'steps', ...block.items.map((item) => bilingual('li', '', item, context)))),

  note: (block, context) => {
    const isWarning = block.variant === 'warning';
    const node = element('div', `note ${isWarning ? 'note-warning' : 'note-tip'}`,
      bilingual('div', 'note-label', context.strings[isWarning ? 'UI-44' : 'UI-45'], context));
    return appendBilingual(node, block.text, 'p', context.vars);
  },

  flow: (block, context) => element('ol', 'flow', ...block.items.map((item) => bilingual('li', '', item, context))),

  table: (block, context) => {
    const headCells = block.columns.map((column) => {
      const cell = bilingual('th', '', column, context);
      cell.scope = 'col';
      return cell;
    });
    const rows = block.rows.map((row) => element('tr', '', ...row.map((cell) => bilingual('td', '', cell, context))));
    const wrap = element('div', 'table-wrap',
      element('table', 'table', element('thead', '', element('tr', '', ...headCells)), element('tbody', '', ...rows)));
    wrap.tabIndex = 0; // 讓鍵盤也能水平捲動
    return wrap;
  },

  faq: (block, context) => element('details', 'faq',
    bilingual('summary', '', block.q, context),
    bilingual('div', 'faq-answer', block.a, context, 'p')),

  board: (block, context) => renderBoard(block, context),

  // 落腳地圖鑑的一張卡。計分頁的行動卡讀取同一份文字（D-15）
  location: (block, context) => {
    if (!LOCATION_KINDS.includes(block.kind)) throw new Error(`未知的種類：${block.kind}`);
    const { strings } = context;
    const field = (labelId, text) => [
      bilingual('dt', '', strings[labelId], context),
      bilingual('dd', '', text, context),
    ];
    const fields = element('dl', 'loc-fields',
      ...field('UI-62', block.todo), ...field('UI-63', block.condition), ...field('UI-64', block.score));
    const body = element('div', 'loc-card-body', fields);

    // 會話句：說明頁不加讀音，中文模式不顯示（D-19、規格書第 6.3 節）
    const phrases = (block.phrases ?? [])
      .map((id) => context.data.learn?.phrases.find((phrase) => phrase.id === id))
      .filter(Boolean);
    if (phrases.length > 0) {
      const list = element('div', 'loc-phrases', bilingual('div', 'loc-phrases-label', strings['UI-65'], context));
      for (const phrase of phrases) {
        const line = element('p');
        line.lang = 'ja';
        line.textContent = phrase.ja;
        list.append(line);
      }
      body.append(list);
    }
    const title = bilingual('h3', 'loc-card-title font-head', block.title, context);
    // 関所只在 V2 開啟時出現。說明頁讀不到設定，一律顯示並標 UI-74（D-110）。UI-57 只用於擺設步驟
    if (block.when === 'v2' || block.when === 'v4') {
      title.append(element('span', 'badge-optional', shortText(strings['UI-74'])));
    }
    return element('article', 'loc-card', element('div', 'loc-card-icon', createIcon(block.kind)), title, body);
  },

  learn: (block, context) => renderLearn(block, context),

  // 概念一覽（G8-13）：依序顯示 concepts.json 的名稱與說明（D-79）
  concepts: (block, context) => {
    const items = (context.data.concepts ?? []).map((concept) => element('li', '',
      bilingual('div', 'embed-name', concept.name, context),
      bilingual('div', '', concept.short, context, 'p')));
    if (items.length === 0) throw new Error('沒有 concepts.json');
    return element('ul', 'embed-list', ...items);
  },

  // 網站預設問句一覽（G7-84）：每則前面標用途（D-80）。不讀房間的自訂問句
  prompts: (block, context) => {
    const { strings } = context;
    const items = (context.data.prompts ?? []).map((prompt) => {
      let use;
      if (prompt.use === 'inn') {
        use = fillText(strings['UI-73'], { name: strings[INN_NAME_IDS[prompt.inn]] });
      } else {
        use = fillText(strings['UI-72'], { n: Number(prompt.id.slice(2)) - 10 }); // R-11 → 1
      }
      return element('li', '',
        bilingual('div', 'embed-use', use, context),
        bilingual('div', '', prompt.text, context, 'p'));
    });
    if (items.length === 0) throw new Error('沒有 prompts.json');
    return element('ul', 'embed-list', ...items);
  },

  copycode: (block, context) => renderCopyCode(block, context),

  // 頁面之間的連結（教師頁的〔開啟主控畫面〕，D-115）。文字為 label 指定的介面文字
  pagelink: (block, context) => {
    const href = safeInternalPath(block.href);
    if (!href || !context.strings[block.label]) throw new Error(`連結不符合規則：${block.href}`);
    // 開新視窗，教師可以一邊看本頁一邊操作主控畫面（P4-2）。
    // 文字後面接 UI-76，事先告知會開新視窗。兩種語言各自接上，雙語時每一行都有提示
    const label = context.strings[block.label];
    const note = context.strings['UI-76'] ?? { zh: '', ja: '' };
    const text = { zh: `${label.zh}${note.zh}`, ja: `${label.ja}${note.ja}` };
    const link = element('a', 'btn btn-primary', shortText(text));
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener'; // 新開的頁面不能反過來操作本頁
    return element('p', 'page-link', link);
  },
};

// ---------- 對外的函式 ----------

// context 的格式：{ strings, vars, data, hl, locationTitles, chapterTitles }
export function renderBlock(block, context) {
  // 用 hasOwn 判斷，避免 type 寫成 constructor 之類的內建名稱
  if (!Object.hasOwn(renderers, block.type)) {
    warn(block, `未知的類型：${block.type}`);
    return null;
  }
  try {
    const node = renderers[block.type](block, context);
    if (!node) return null;
    // 落腳地圖鑑以錨點為 id（#loc-village 等，計分頁的行動卡連到這裡），區塊編號另存
    node.id = block.type === 'location' && block.anchor ? block.anchor.replace(/^#/, '') : block.id;
    node.dataset.block = block.id;
    if (block.type !== 'subheading') node.classList.add('block');
    return node;
  } catch (error) {
    // 一個區塊的資料有誤時，不影響其他區塊
    warn(block, `無法渲染：${error.message}`);
    return bilingual('div', 'load-error block', context.strings['UI-14'], context, 'p');
  }
}

export function renderBlocks(blocks, context) {
  const fragment = document.createDocumentFragment();
  for (const block of blocks) {
    if (block.hidden === true) continue; // 不需要顯示的內容以「隱藏」處理
    const node = renderBlock(block, context);
    if (node) fragment.append(node);
  }
  return fragment;
}

// 章：第 1 至 8 章加上「第 N 章」，編號由章的 id 產生（D-83）
export function renderChapter(chapter, number, context) {
  const title = element('h2', 'chapter-title font-head');
  appendChapterTitle(title, number, fillText(chapter.title, context.vars));
  title.id = chapter.id;
  return element('section', 'chapter', title, renderBlocks(chapter.blocks, context));
}
