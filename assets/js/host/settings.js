// 主控頁的〔⚙〕設定（規格書第 11.1 節第二點、D-44）：
// 其他教師的 Apps Script 網址（tkd.host.api，localStorage）、清除網址、語言。
// 音效的切換在 P3-3 加入。文字一律以 textContent 寫入

import { appendBilingual, attributeText, createLangSwitch, LANG_EVENT } from '../i18n.js';
import { safeAppsScriptUrl } from '../paths.js';
import { readText, writeText, remove } from '../storage.js';

const STORAGE_KEY = 'tkd.host.api';

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function buttonText(text) {
  return appendBilingual(el('span', 'tl'), text);
}

/** 這台裝置保存的其他教師網址。格式不符時視為沒有 */
export function savedHostApi() {
  return safeAppsScriptUrl(readText('local', STORAGE_KEY));
}

/**
 * 建立設定按鈕與對話框。
 * configUrl：config.json 的網址（與它相同的網址不算「其他教師」，不另外保存）
 * onChange(url)：套用或清除之後呼叫，url 為其他教師的網址或 null
 */
export function createSettings(strings, { configUrl, onChange }) {
  const button = el('button', 'tool-btn');
  button.type = 'button';
  button.textContent = '⚙';
  button.setAttribute('aria-haspopup', 'dialog');
  const updateLabel = () => button.setAttribute('aria-label', attributeText(strings['H-101']));
  updateLabel();
  document.addEventListener(LANG_EVENT, updateLabel);

  const dialog = el('dialog', 'host-settings');
  dialog.setAttribute('aria-labelledby', 'host-settings-title');
  const title = el('h2', 'host-settings-title');
  title.id = 'host-settings-title';
  appendBilingual(title, strings['H-102']);

  // ---------- 其他教師的網址 ----------
  const form = el('form', 'api-form');
  form.noValidate = true; // 格式由程式檢查，訊息用內容稿的文字
  const label = el('label', 'api-label');
  label.htmlFor = 'host-api-input';
  appendBilingual(label, strings['H-103']);
  const input = el('input', 'api-input');
  input.id = 'host-api-input';
  input.type = 'url';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-describedby', 'host-api-help');
  const help = el('p', 'api-help');
  help.id = 'host-api-help';
  appendBilingual(help, strings['H-104']);
  const error = el('p', 'form-error');
  error.id = 'host-api-error';
  appendBilingual(error, strings['H-105']);
  // 套用中的提示（H-106）：網址已保存時才顯示，說明 QR Code 會帶上這個網址
  const applied = el('p', 'api-applied');
  applied.setAttribute('role', 'status');
  const actions = el('div', 'api-actions');
  const apply = el('button', 'btn btn-primary');
  apply.type = 'submit';
  apply.append(buttonText(strings['UI-16']));
  const clear = el('button', 'btn');
  clear.type = 'button';
  clear.append(buttonText(strings['H-107']));
  actions.append(apply, clear);
  form.append(label, input, help, error, applied, actions);

  // ---------- 語言 ----------
  // 語言的選項放在自己的 form 中：選項鈕以 form 分組，才不會和頁首〔語〕的選項鈕互相干擾
  const langForm = el('form', 'host-lang');
  langForm.addEventListener('submit', (event) => event.preventDefault());
  langForm.append(createLangSwitch(strings['UI-08']));

  const close = el('button', 'btn host-settings-close');
  close.type = 'button';
  close.append(buttonText(strings['UI-18']));

  // 對話框本身不留內距，內容放在內層。點到對話框本身就表示點在外側的背景
  const inner = el('div', 'host-settings-inner');
  inner.append(title, form, langForm, close);
  dialog.append(inner);

  /** 依保存的網址更新畫面：輸入框、H-106、〔清除〕 */
  function sync(showError = false) {
    const saved = savedHostApi();
    error.hidden = !showError;
    if (showError) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', 'host-api-help host-api-error');
    } else {
      input.removeAttribute('aria-invalid');
      input.setAttribute('aria-describedby', 'host-api-help');
    }
    applied.replaceChildren();
    if (saved) appendBilingual(applied, strings['H-106']);
    applied.hidden = !saved;
    clear.hidden = !saved;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const raw = input.value.trim();
    if (raw === '') {
      clearUrl();
      return;
    }
    const url = safeAppsScriptUrl(raw);
    if (!url) {
      sync(true);
      input.focus();
      return;
    }
    input.value = url;
    // 和 config.json 相同的網址等於預設值，不另外保存
    if (url === configUrl) remove('local', STORAGE_KEY);
    else writeText('local', STORAGE_KEY, url);
    sync(false);
    onChange(savedHostApi());
  });

  function clearUrl() {
    remove('local', STORAGE_KEY);
    input.value = '';
    sync(false);
    onChange(null);
    input.focus();
  }
  clear.addEventListener('click', clearUrl);

  close.addEventListener('click', () => dialog.close());
  // 點對話框外側（背景）時關閉
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => button.focus());

  button.addEventListener('click', () => {
    input.value = savedHostApi() ?? '';
    sync(false);
    dialog.showModal();
    input.focus();
  });

  return { button, dialog };
}
