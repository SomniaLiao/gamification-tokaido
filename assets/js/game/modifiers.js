// 修正規則的掛載點（D-47）。
// 日後加入旅客紙板時，旅客的能力在這裡修改狀態（例如起始錢幣、膳食的價格、額外的得分），
// 計分邏輯本身不必重寫。本次沒有旅客，原樣回傳

export function applyModifiers(state) {
  return state;
}
