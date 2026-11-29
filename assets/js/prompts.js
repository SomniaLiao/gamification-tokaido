// 問句的取得：網站預設與房間的自訂（規格書第 7.7 節第三點、第 9.1.3 節）。
// 這裡只有純函式。畫面上一律以 textContent 寫入，自訂的文字也一樣

/**
 * 決定一題實際顯示的文字。
 *   roomPrompts：快照的 room.prompts，只記錄「自訂」與「不顯示」的題目
 *   defaults：prompts.json 的 prompts 陣列（網站預設）
 * 回傳 { id, source: 'custom' | 'default', text: { zh, ja } }，「不顯示」時回傳 null。
 * 自訂的日語空白時，日語也顯示中文
 */
export function resolvePrompt(id, roomPrompts, defaults) {
  const custom = roomPrompts && Object.prototype.hasOwnProperty.call(roomPrompts, id) ? roomPrompts[id] : null;
  if (custom && custom.mode === 'hidden') return null;
  if (custom && custom.mode === 'custom' && typeof custom.zh === 'string' && custom.zh.trim()) {
    const zh = custom.zh;
    const ja = typeof custom.ja === 'string' && custom.ja.trim() ? custom.ja : zh;
    return { id, source: 'custom', text: { zh, ja } };
  }
  const d = defaults.find((p) => p.id === id);
  return d ? { id, source: 'default', text: { ...d.text } } : null;
}

/** 某間旅館的小整理問句（R-01 至 R-04） */
export function innPrompt(innId, roomPrompts, defaults) {
  const d = defaults.find((p) => p.use === 'inn' && p.inn === innId);
  return d ? resolvePrompt(d.id, roomPrompts, defaults) : null;
}

/** 遊戲後反思的引導問句（R-11 至 R-13），不顯示的題目略過 */
export function reflectPrompts(roomPrompts, defaults) {
  return defaults.filter((p) => p.use === 'reflect').map((p) => resolvePrompt(p.id, roomPrompts, defaults)).filter(Boolean);
}
