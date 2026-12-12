// 店家簡稱 -> 全名。打簡稱存檔時會自動換成全名，要加新的簡稱改這裡就好
const ALIASES = {
  得正: "得正OOLONG TEA PROJECT",
  台灣第一味: "TEA TOP 第一味",
  第一味: "TEA TOP 第一味",
  TEATOP: "TEA TOP 第一味",
  麻古: "麻古茶坊",
  大茗: "大茗本味製茶堂",
};

// 比對用：不分大小寫、忽略空白
const norm = (s) => (s || "").toLowerCase().replace(/\s/g, "");
const FULL = new Map(Object.entries(ALIASES).map(([short, full]) => [norm(short), full]));

export const fullShopName = (shop) => FULL.get(norm(shop)) || (shop || "").trim();

// 輸入的字有出現在名稱（或它的簡稱）裡就算符合
export function matches(name, typed) {
  const q = norm(typed);
  return norm(name).includes(q) || [...FULL].some(([short, full]) => full === name && short.includes(q));
}
