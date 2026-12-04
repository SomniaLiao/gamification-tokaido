// 內容與資料的檢查（規格書第 13.1 節）。check.html 使用。
// 檢查頁是維護用頁面，訊息只用中文，寫在程式中（D-89）。

import { isValidId, safeAnchor, safeInternalPath } from './paths.js';
import { plainText } from './ruby.js';

export const ERROR = '錯誤';
export const NOTICE = '提醒';

// ---------- 文字規則（沿用 S01 規格書第 9.2 節） ----------

const CJK = '\\u3005-\\u3007\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uff00-\\uffef';
const DASH = /[—–―‐‑‒−－]|--+/;
// 前後都是空白、中日文字或文字的開頭結尾。單字中的連字號不算
const LONE_HYPHEN = new RegExp(`(?:^|[\\s${CJK}])-(?=$|[\\s${CJK}])`, 'u');
const PENDING = /（待核對）|（要確認）/;
const TENTATIVE = /^【暫定】/;

// 回傳 [{ level, message }]。行內程式碼不受限，日語長音符「ー」與波浪號不算違規
export function checkText(text) {
  const problems = [];
  const plain = text.replace(/`[^`]+`/g, '`');
  if (/[;；]/.test(plain)) problems.push({ level: ERROR, message: '含有分號' });
  if (DASH.test(plain)) problems.push({ level: ERROR, message: '含有破折號或連續的連字號' });
  if (LONE_HYPHEN.test(plain)) problems.push({ level: ERROR, message: '含有單獨的連字號' });
  if (PENDING.test(plain)) problems.push({ level: NOTICE, message: '待核對：含有「（待核對）」或「（要確認）」' });
  if (TENTATIVE.test(plain)) problems.push({ level: NOTICE, message: '暫定文字：以「【暫定】」開頭' });
  return problems;
}

// ---------- 小工具 ----------

function collector(file) {
  const issues = [];
  const add = (id, field, level, message) => issues.push({ file, id, field, level, message });
  return { issues, add };
}

// 雙語文字：缺少翻譯與文字規則
function checkBilingual(text, id, field, add) {
  for (const key of ['zh', 'ja']) {
    const value = text?.[key];
    if (typeof value !== 'string' || value.trim() === '') {
      add(id, `${field}.${key}`, ERROR, '缺少翻譯');
      continue;
    }
    for (const problem of checkText(value)) add(id, `${field}.${key}`, problem.level, problem.message);
  }
}

function checkItems(items, id, field, add, checkItem) {
  if (!Array.isArray(items) || items.length === 0) {
    add(id, field, ERROR, '缺少內容');
    return;
  }
  items.forEach((item, index) => checkItem(item, `${field}[${index + 1}]`));
}

// 讀音：去掉讀音後與 ja 相同，讀音只含平假名與長音符（規格書第 7.5 節第三點）
function checkRuby(entry, id, add) {
  if (!Array.isArray(entry?.ruby) || entry.ruby.length === 0) {
    add(id, 'ruby', ERROR, '缺少讀音');
    return;
  }
  if (plainText(entry.ruby) !== entry.ja) add(id, 'ruby', ERROR, '去掉讀音後的文字與 ja 不同');
  for (const [, reading] of entry.ruby) {
    if (reading && !/^[ぁ-ゖー]+$/.test(reading)) {
      add(id, 'ruby', ERROR, `讀音含有平假名與長音符以外的字：${reading}`);
    }
  }
}

// 羅馬拼音（D-197）：可省略。有時只含英文字母，第一個字母大寫、其餘小寫（照卡片的寫法，例：Konpeito）
function checkRomaji(entry, id, add) {
  if (entry?.romaji === undefined) return;
  if (typeof entry.romaji !== 'string' || !/^[A-Z][a-z]*$/.test(entry.romaji)) {
    add(id, 'romaji', ERROR, `羅馬拼音應只含英文字母，第一個字母大寫、其餘小寫：${entry.romaji}`);
  }
}

// ---------- guide.json ----------

// 第 8.4 節的會話句（Tokaido_phrase.md 的「類別-序號」）
const REQUIRED_PHRASES = [
  'A-4', 'B-2', 'B-3', 'C-1', 'C-2', 'C-3', 'D-1', 'D-2', 'D-3', 'E-1', 'E-2', 'E-3', 'E-4',
  'F-1', 'F-2', 'F-3', 'F-4', 'F-5', 'G-1', 'G-2', 'G-3', 'G-4', 'G-5', 'G-6',
  'H-1', 'H-2', 'H-3', 'H-4', 'H-5',
].map((code) => `PH-${code[0]}${code.slice(2).padStart(2, '0')}`);

const LOCATION_KINDS = ['village', 'farm', 'rice', 'mountain', 'sea', 'hotspring', 'shrine', 'encounter', 'inn', 'gate'];

const blockCheckers = {
  paragraph: (b, c) => checkBilingual(b.text, b.id, 'text', c.add),
  subheading: (b, c) => checkBilingual(b.text, b.id, 'text', c.add),
  list: (b, c) => checkItems(b.items, b.id, 'items', c.add, (item, f) => checkBilingual(item, b.id, f, c.add)),
  steps: (b, c) => checkItems(b.items, b.id, 'items', c.add, (item, f) => checkBilingual(item, b.id, f, c.add)),
  flow: (b, c) => checkItems(b.items, b.id, 'items', c.add, (item, f) => checkBilingual(item, b.id, f, c.add)),
  note: (b, c) => {
    if (!['tip', 'warning'].includes(b.variant)) c.add(b.id, 'variant', ERROR, '只能是 tip 或 warning');
    checkBilingual(b.text, b.id, 'text', c.add);
  },
  table: (b, c) => {
    checkItems(b.columns, b.id, 'columns', c.add, (item, f) => checkBilingual(item, b.id, f, c.add));
    checkItems(b.rows, b.id, 'rows', c.add, (row, rf) => {
      checkItems(row, b.id, rf, c.add, (cell, f) => checkBilingual(cell, b.id, f, c.add));
      if (row?.length !== b.columns?.length) c.add(b.id, rf, ERROR, '格數與欄位數不同');
    });
  },
  faq: (b, c) => {
    checkBilingual(b.q, b.id, 'q', c.add);
    checkBilingual(b.a, b.id, 'a', c.add);
  },
  board: (b, c) => {
    const ids = new Set();
    checkItems(b.hotspots, b.id, 'hotspots', c.add, (spot, f) => {
      ids.add(spot.id);
      checkBilingual(spot.title, b.id, `${f}.title`, c.add);
      checkBilingual(spot.text, b.id, `${f}.text`, c.add);
      if (!Number.isInteger(spot.n) || spot.n < 1 || spot.n > 20) c.add(b.id, `${f}.n`, ERROR, '編號不是 1 至 20 的整數');
      for (const axis of ['x', 'y']) {
        if (typeof spot[axis] !== 'number' || spot[axis] < 0 || spot[axis] > 100) c.add(b.id, `${f}.${axis}`, ERROR, '座標不是 0 至 100 的數字');
      }
      if (spot.link !== undefined && !safeAnchor(spot.link)) c.add(b.id, `${f}.link`, ERROR, '連結不是頁內錨點');
      if (spot.link !== undefined) c.links.push({ id: b.id, field: `${f}.link`, link: spot.link });
      if (!['always', 'v2', 'v4'].includes(spot.when)) c.add(b.id, `${f}.when`, ERROR, '只能是 always、v2、v4');
    });
    checkItems(b.steps, b.id, 'steps', c.add, (step, f) => {
      checkBilingual(step.text, b.id, `${f}.text`, c.add);
      for (const target of step.focus ?? []) {
        if (!ids.has(target)) c.add(b.id, `${f}.focus`, ERROR, `焦點的熱點不存在：${target}`);
      }
      if (!['always', 'v2', 'v4'].includes(step.when)) c.add(b.id, `${f}.when`, ERROR, '只能是 always、v2、v4');
    });
  },
  location: (b, c) => {
    if (!LOCATION_KINDS.includes(b.kind)) c.add(b.id, 'kind', ERROR, `未知的種類：${b.kind}`);
    if (b.anchor !== `#loc-${b.kind}`) c.add(b.id, 'anchor', ERROR, `錨點應為 #loc-${b.kind}`);
    for (const field of ['title', 'todo', 'condition', 'score']) checkBilingual(b[field], b.id, field, c.add);
    for (const phrase of b.phrases ?? []) c.phraseRefs.push({ id: b.id, phrase });
  },
  learn: (b, c) => {
    if (!['words', 'phrases'].includes(b.source)) c.add(b.id, 'source', ERROR, '只能是 words 或 phrases');
    checkItems(b.groups, b.id, 'groups', c.add, (group, f) => checkBilingual(group.name, b.id, `${f}.name`, c.add));
  },
  concepts: (b, c) => { if (b.source !== 'concepts') c.add(b.id, 'source', ERROR, '只能是 concepts'); },
  prompts: (b, c) => { if (b.source !== 'prompts') c.add(b.id, 'source', ERROR, '只能是 prompts'); },
  copycode: (b, c) => { if (safeInternalPath(b.file) !== 'gas/tokaido.gs') c.add(b.id, 'file', ERROR, '只能是 gas/tokaido.gs'); },
  pagelink: (b, c) => {
    if (safeInternalPath(b.href) !== 'host.html') c.add(b.id, 'href', ERROR, '只能是 host.html');
    if (!/^UI-\d{2}$/.test(b.label ?? '')) c.add(b.id, 'label', ERROR, 'label 應為介面文字的編號');
  },
};

// expected：這個檔案應有的章（說明頁為 g0 至 g6 與 g8，教師頁為 g7，D-115）
export function checkGuide(guide, file, expected) {
  const { issues, add } = collector(file);
  const context = { add, links: [], phraseRefs: [] };
  if (!Array.isArray(guide?.chapters)) {
    add('chapters', 'chapters', ERROR, '缺少內容');
    return { issues, context };
  }
  const anchors = new Set();
  const ids = guide.chapters.map((chapter) => chapter.id);
  if (ids.join() !== expected.join()) add('chapters', 'id', ERROR, `章應依序為 ${expected.join('、')}`);
  guide.chapters.forEach((chapter) => {
    anchors.add(chapter.id);
    checkBilingual(chapter.title, chapter.id, 'title', add);
    for (const block of chapter.blocks ?? []) {
      if (!block || !Object.hasOwn(blockCheckers, block.type)) {
        add(block?.id ?? '沒有編號', 'type', ERROR, `未知的類型：${block?.type}`);
        continue;
      }
      if (block.hidden !== undefined && typeof block.hidden !== 'boolean') add(block.id, 'hidden', ERROR, 'hidden 只能是 true 或 false');
      if (block.type === 'location') anchors.add(block.anchor?.slice(1));
      blockCheckers[block.type](block, context);
    }
  });
  // 配置圖的連結都要指向存在的章或圖鑑卡
  for (const { id, field, link } of context.links) {
    if (!anchors.has(link.slice(1))) add(id, field, ERROR, `連結的目標不存在：${link}`);
  }
  return { issues, context };
}

// ---------- ui.json ----------

export function checkUi(ui, file) {
  const { issues, add } = collector(file);
  const entries = Object.entries(ui?.strings ?? {});
  if (entries.length === 0) add('strings', 'strings', ERROR, '缺少內容');
  for (const [id, text] of entries) {
    if (!/^(UI-\d{2}|[PHE]-\d{3})$/.test(id)) add(id, 'id', ERROR, '編號格式不符');
    // 欄位名稱、紀錄種類這類清單以陣列保存（P-321、P-531、P-703、P-714）
    if (Array.isArray(text)) checkItems(text, id, 'items', add, (item, field) => checkBilingual(item, id, field, add));
    else checkBilingual(text, id, 'text', add);
  }
  return issues;
}

// ---------- route.json（規格書第 7.4 節、路線資料第 4 節） ----------

const KIND_COUNTS = { village: 7, shrine: 6, encounter: 7, farm: 6, hotspring: 6, rice: 5, mountain: 6, sea: 7 };

export function checkRoute(route, file) {
  const { issues, add } = collector(file);
  const spots = Array.isArray(route?.spots) ? route.spots : [];
  const inns = Array.isArray(route?.inns) ? route.inns : [];
  if (spots.length !== 50) add('spots', 'spots', ERROR, `落腳地應為 50 個，實際為 ${spots.length} 個`);
  if (inns.length !== 5) add('inns', 'inns', ERROR, `旅館應為 5 間，實際為 ${inns.length} 間`);

  const counts = {};
  const doubles = { 1: 0, 2: 0, 3: 0, 4: 0 };
  for (const spot of spots) {
    if (!isValidId('spot', spot.id)) add(spot.id, 'id', ERROR, '編號格式不符');
    if (!Object.hasOwn(KIND_COUNTS, spot.kind)) add(spot.id, 'kind', ERROR, `未知的種類：${spot.kind}`);
    if (Number(spot.id?.[0]) !== spot.seg) add(spot.id, 'seg', ERROR, '段與編號不一致');
    if (!['up', 'down'].includes(spot.side)) add(spot.id, 'side', ERROR, '只能是 up 或 down');
    if (typeof spot.double !== 'boolean') add(spot.id, 'double', ERROR, '只能是 true 或 false');
    counts[spot.kind] = (counts[spot.kind] ?? 0) + 1;
    if (spot.double) doubles[spot.seg] = (doubles[spot.seg] ?? 0) + 1;
  }
  for (const [kind, expected] of Object.entries(KIND_COUNTS)) {
    if ((counts[kind] ?? 0) !== expected) add('spots', kind, ERROR, `${kind} 應為 ${expected} 個，實際為 ${counts[kind] ?? 0} 個`);
  }
  for (const seg of [1, 2, 3, 4]) {
    if (doubles[seg] !== 6) add(`第 ${seg} 段`, 'double', ERROR, `雙點應為 6 個，實際為 ${doubles[seg]} 個`);
  }
  inns.forEach((inn, index) => {
    if (inn.id !== `INN-${index}`) add(inn.id, 'id', ERROR, `應為 INN-${index}`);
  });
  // seq 從京都的 0 起連續，旅館與落腳地各占一號
  const all = [...inns, ...spots].sort((a, b) => a.seq - b.seq);
  all.forEach((item, index) => {
    if (item.seq !== index) add(item.id, 'seq', ERROR, `seq 不連續（應為 ${index}）`);
  });
  return issues;
}

// ---------- souvenirs.json、meals.json（規格書第 7.5 節） ----------

export function checkCards(souvenirs, meals, files) {
  const { issues, add } = collector(files.souvenirs);
  const cards = souvenirs?.cards ?? [];
  if (cards.length !== 24) add('cards', 'cards', ERROR, `特產卡應為 24 張，實際為 ${cards.length} 張`);
  const categories = souvenirs?.categories ?? [];
  for (const category of categories) {
    checkBilingual(category.name, category.id, 'name', add);
    const count = cards.filter((card) => card.cat === category.id).length;
    if (count !== 6) add(category.id, 'cards', ERROR, `每類應為 6 張，實際為 ${count} 張`);
  }
  cards.forEach((card, index) => {
    const expected = `V${String(index + 1).padStart(2, '0')}`;
    if (card.id !== expected) add(card.id, 'id', ERROR, `順序或編號不符（應為 ${expected}）`);
    if (!categories.some((category) => category.id === card.cat)) add(card.id, 'cat', ERROR, `未知的類別：${card.cat}`);
    if (![1, 2, 3].includes(card.price)) add(card.id, 'price', ERROR, '價格不是 1 至 3');
    if (!card.zh) add(card.id, 'zh', ERROR, '缺少中文');
    checkRuby(card, card.id, add);
    checkRomaji(card, card.id, add);
  });

  const mealCollector = collector(files.meals);
  const mealCards = meals?.cards ?? [];
  if (mealCards.length !== 14) mealCollector.add('cards', 'cards', ERROR, `膳食應為 14 種，實際為 ${mealCards.length} 種`);
  const total = mealCards.reduce((sum, card) => sum + (card.count ?? 0), 0);
  if (total !== 25) mealCollector.add('cards', 'count', ERROR, `膳食卡應合計 25 張，實際為 ${total} 張`);
  mealCards.forEach((card, index) => {
    const expected = `M${String(index + 1).padStart(2, '0')}`;
    if (card.id !== expected) mealCollector.add(card.id, 'id', ERROR, `順序或編號不符（應為 ${expected}）`);
    if (![1, 2, 3].includes(card.price)) mealCollector.add(card.id, 'price', ERROR, '價格不是 1 至 3');
    if (!card.zh) mealCollector.add(card.id, 'zh', ERROR, '缺少中文');
    checkRuby(card, card.id, mealCollector.add);
    checkRomaji(card, card.id, mealCollector.add);
  });
  return [...issues, ...mealCollector.issues];
}

// ---------- learn.json（規格書第 7.6 節、D-49、D-59） ----------

const EXCLUDED_WORDS = ['托鉢僧', '祈祷師', '板前'];

export function checkLearn(learn, file, { phraseRefs, souvenirs, meals }) {
  const { issues, add } = collector(file);
  const words = learn?.words ?? [];
  const phrases = learn?.phrases ?? [];
  if (words.length === 0) add('words', 'words', ERROR, '缺少內容');
  for (const word of words) {
    if (['C', 'G'].includes(word.group)) add(word.id, 'group', ERROR, 'words 的 C、G 類不使用（D-59）');
    if (word.group === 'souvenir' || word.group === 'meal') {
      const source = word.group === 'souvenir' ? souvenirs : meals;
      if (!source?.cards?.some((card) => card.id === word.ref)) add(word.id, 'ref', ERROR, `找不到卡片：${word.ref}`);
      // 羅馬拼音只存在卡片上，詞彙經 ref 取用，不重複存（D-59、D-197）
      if (word.romaji !== undefined) add(word.id, 'romaji', ERROR, '特產與膳食的羅馬拼音由卡片取用，詞彙不另存');
      continue;
    }
    if (EXCLUDED_WORDS.some((excluded) => word.ja?.includes(excluded))) add(word.id, 'ja', ERROR, 'F 類不收錄托鉢僧、祈祷師、板前');
    if (!word.zh) add(word.id, 'zh', ERROR, '缺少中文');
    checkRuby(word, word.id, add);
    checkRomaji(word, word.id, add);
  }
  const phraseIds = new Set(phrases.map((phrase) => phrase.id));
  for (const phrase of phrases) {
    if (!phrase.zh) add(phrase.id, 'zh', ERROR, '缺少中文（G6-40）');
    else for (const problem of checkText(phrase.zh)) add(phrase.id, 'zh', problem.level, problem.message);
    checkRuby(phrase, phrase.id, add);
  }
  for (const id of REQUIRED_PHRASES) {
    if (!phraseIds.has(id)) add(id, 'phrases', ERROR, '第 8.4 節的會話句不存在');
  }
  for (const { id, phrase } of phraseRefs) {
    if (!phraseIds.has(phrase)) add(id, 'phrases', ERROR, `圖鑑卡的會話句不存在：${phrase}`);
  }
  return issues;
}

// ---------- concepts.json、prompts.json（規格書第 7.7 節） ----------

export function checkConcepts(concepts, file) {
  const { issues, add } = collector(file);
  const list = concepts?.concepts ?? [];
  const expected = ['K01', 'K02', 'K03', 'K04', 'K05', 'K06', 'K07', 'K08'];
  if (list.map((concept) => concept.id).join() !== expected.join()) add('concepts', 'id', ERROR, '應依序為 K01 至 K08');
  for (const concept of list) {
    checkBilingual(concept.name, concept.id, 'name', add);
    checkBilingual(concept.short, concept.id, 'short', add);
    // 日語以「」標註中文（規格書第 6.2 節第二點）。K01、K02 冒號後的分類照常翻譯
    const head = concept.name?.zh?.split('：')[0];
    if (head && !concept.name.ja?.startsWith(`「${head}」`)) add(concept.id, 'name.ja', NOTICE, '概念名稱的日語沒有以「」標註中文');
  }
  return issues;
}

export function checkPrompts(prompts, file) {
  const { issues, add } = collector(file);
  const list = prompts?.prompts ?? [];
  const expected = ['R-01', 'R-02', 'R-03', 'R-04', 'R-11', 'R-12', 'R-13'];
  if (list.map((prompt) => prompt.id).join() !== expected.join()) add('prompts', 'id', ERROR, '應依序為 R-01 至 R-04、R-11 至 R-13');
  for (const prompt of list) {
    if (!isValidId('prompt', prompt.id)) add(prompt.id, 'id', ERROR, '編號格式不符');
    checkBilingual(prompt.text, prompt.id, 'text', add);
    const inn = prompt.id < 'R-11';
    if (prompt.use !== (inn ? 'inn' : 'reflect')) add(prompt.id, 'use', ERROR, `use 應為 ${inn ? 'inn' : 'reflect'}`);
    if (inn && prompt.inn !== `INN-${Number(prompt.id.slice(2))}`) add(prompt.id, 'inn', ERROR, '旅館的編號不符');
  }
  return issues;
}

// ---------- config.json ----------

export function checkConfig(config, file) {
  const { issues, add } = collector(file);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(config?.updated ?? '')) add('updated', 'updated', ERROR, '資料更新日期的格式不是 YYYY-MM-DD');
  if (typeof config?.apiUrl !== 'string') add('apiUrl', 'apiUrl', ERROR, 'apiUrl 應為字串（未設定時為空字串）');
  return issues;
}

// ---------- check.html ----------

const FILES = {
  ui: 'content/ui.json',
  guide: 'content/guide.json',
  teacher: 'content/teacher.json',
  route: 'content/route.json',
  souvenirs: 'content/souvenirs.json',
  meals: 'content/meals.json',
  learn: 'content/learn.json',
  concepts: 'content/concepts.json',
  prompts: 'content/prompts.json',
  config: 'content/config.json',
};

async function load(file, issues) {
  try {
    const response = await fetch(file, { cache: 'no-store' });
    if (!response.ok) throw new Error(`回應 ${response.status}`);
    return await response.json();
  } catch (error) {
    issues.push({ file, id: '整個檔案', field: '整個檔案', level: ERROR, message: `無法讀取：${error.message}` });
    return null;
  }
}

function showResult(issues) {
  const errors = issues.filter((issue) => issue.level === ERROR);
  const notices = issues.filter((issue) => issue.level === NOTICE);
  document.getElementById('check-summary').textContent = `錯誤 ${errors.length} 項，提醒 ${notices.length} 項。`;
  const body = document.getElementById('check-rows');
  body.replaceChildren();
  for (const issue of [...errors, ...notices]) {
    const row = document.createElement('tr');
    row.className = issue.level === ERROR ? 'check-error' : 'check-notice';
    for (const value of [issue.level, issue.file, issue.id, issue.field, issue.message]) {
      const cell = document.createElement('td');
      cell.textContent = value;
      row.append(cell);
    }
    body.append(row);
  }
  document.getElementById('check-table').hidden = issues.length === 0;
}

async function runCheckPage() {
  const issues = [];
  const data = {};
  await Promise.all(Object.entries(FILES).map(async ([key, file]) => { data[key] = await load(file, issues); }));

  if (data.ui) issues.push(...checkUi(data.ui, FILES.ui));
  let phraseRefs = [];
  for (const [key, expected] of [['guide', ['g0', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g8']], ['teacher', ['g7']]]) {
    if (!data[key]) continue;
    const result = checkGuide(data[key], FILES[key], expected);
    issues.push(...result.issues);
    phraseRefs = phraseRefs.concat(result.context.phraseRefs);
  }
  if (data.route) issues.push(...checkRoute(data.route, FILES.route));
  if (data.souvenirs && data.meals) issues.push(...checkCards(data.souvenirs, data.meals, FILES));
  if (data.learn) issues.push(...checkLearn(data.learn, FILES.learn, { phraseRefs, souvenirs: data.souvenirs, meals: data.meals }));
  if (data.concepts) issues.push(...checkConcepts(data.concepts, FILES.concepts));
  if (data.prompts) issues.push(...checkPrompts(data.prompts, FILES.prompts));
  if (data.config) issues.push(...checkConfig(data.config, FILES.config));
  showResult(issues);
}

if (globalThis.document?.body?.dataset.page === 'check') runCheckPage();
