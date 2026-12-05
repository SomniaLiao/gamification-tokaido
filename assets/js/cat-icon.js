// 特產卡類別的圖示（規格書第 3 節、D-201）。
// 圖示檔在 assets/img/icons/，由 CSS 以 mask 引用，所以顏色跟隨文字（選中的選項反白時也跟著變）。
// 只建立空的 span，不以 innerHTML 插入 SVG。圖示只是標示，aria-hidden，讀屏軟體只讀類別名稱

import { appendBilingual } from './i18n.js';

// 只認得這四個類別。其他值不顯示圖示，避免 CSS 找不到對應的 mask 時變成實心方塊
const CATEGORY_IDS = new Set(['komono', 'irui', 'kogeihin', 'shokuhin']);

/** 類別圖示。不認得的類別回傳 null */
export function categoryIcon(id) {
  if (!CATEGORY_IDS.has(id)) return null;
  const icon = document.createElement('span');
  icon.className = 'cat-icon';
  icon.dataset.cat = id;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

/**
 * 類別名稱作為標籤時：圖示在左，名稱在右。
 * 中日並列時名稱上下兩行，圖示對齊兩行的中間（CSS 的 .cat-label）。
 * category 為 souvenirs.json 的類別 { id, name }
 */
export function categoryLabel(category, className = '') {
  const wrap = document.createElement('span');
  wrap.className = `cat-label ${className}`.trim();
  const icon = categoryIcon(category.id);
  if (icon) wrap.append(icon);
  const text = document.createElement('span');
  text.className = 'cat-label-text';
  appendBilingual(text, category.name);
  wrap.append(text);
  return wrap;
}
