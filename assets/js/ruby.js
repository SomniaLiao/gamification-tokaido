// 讀音的輸出（規格書第 4.2.2、7.5 節）。只用於「日語學習」一章，其他地方不加讀音（D-50）。

// segments 為「文字片段、讀音」的陣列，例如 [["お", ""], ["茶", "ちゃ"]]。
// 讀音為空字串的片段只輸出文字。全部以 textContent 寫入
export function appendRuby(parent, segments) {
  for (const [text, reading] of segments) {
    if (!reading) {
      parent.append(text);
      continue;
    }
    const ruby = document.createElement('ruby');
    ruby.append(text);
    // rp 讓不支援 ruby 的環境顯示成「茶（ちゃ）」
    const open = document.createElement('rp');
    open.textContent = '（';
    const rt = document.createElement('rt');
    rt.textContent = reading;
    const close = document.createElement('rp');
    close.textContent = '）';
    ruby.append(open, rt, close);
    parent.append(ruby);
  }
  return parent;
}

// 去掉讀音後的文字。檢查頁用它核對與 ja 是否相同
export function plainText(segments) {
  return segments.map(([text]) => text).join('');
}
