// src/storage.js
export const KEY_PREFIX = "tea-archive-pro::day::";

function dayKey(dateStr) {
  return `${KEY_PREFIX}${dateStr}`;
}

export function loadDay(dateStr) {
  try {
    const raw = localStorage.getItem(dayKey(dateStr));
    if (!raw) return null;
    const doc = JSON.parse(raw);
    // doc: { dateStr, rows }
    if (!doc || typeof doc !== "object") return null;
    if (!Array.isArray(doc.rows)) doc.rows = [];
    return doc;
  } catch {
    return null;
  }
}

export function saveDay(dateStr, rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const doc = { dateStr, rows: safeRows };
  localStorage.setItem(dayKey(dateStr), JSON.stringify(doc));
  return doc;
}
export function deleteDay(dateStr) {
  localStorage.removeItem(dayKey(dateStr));
}
export function listDays() {
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(KEY_PREFIX))
    .map((k) => k.slice(KEY_PREFIX.length));
}
// ------- helpers -------
function calcFinalPrice(row) {
  const p = Number(row?.price) || 0;
  if (row?.isGift) return 0;
  if (row?.isEco) return Math.max(0, p - 5);
  return p;
}

function isValidDateStr(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

// ------- Year load -------
export function loadYearDocs(year) {
  const y = String(year);
  const docs = [];

  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(KEY_PREFIX)) continue;

    const dateStr = k.slice(KEY_PREFIX.length);
    if (!isValidDateStr(dateStr)) continue;
    if (!dateStr.startsWith(`${y}-`)) continue;

    const doc = loadDay(dateStr);
    if (doc) docs.push(doc);
  }

  // sort by date
  docs.sort((a, b) => (a.dateStr < b.dateStr ? -1 : a.dateStr > b.dateStr ? 1 : 0));
  return docs;
}

// ------- Streak -------
export function bestStreakDays(dateStrs = []) {
  if (!Array.isArray(dateStrs) || dateStrs.length === 0) return 0;

  const sorted = [...new Set(dateStrs.filter(isValidDateStr))].sort();

  const toTime = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  };

  let best = 1;
  let cur = 1;

  for (let i = 1; i < sorted.length; i++) {
    const diffDays = Math.round((toTime(sorted[i]) - toTime(sorted[i - 1])) / 86400000);
    if (diffDays === 1) {
      cur += 1;
      best = Math.max(best, cur);
    } else {
      cur = 1;
    }
  }
  return best;
}

// ------- Top shops / combos / weekday -------
export function topShops(docs = [], n = 5) {
  const m = new Map();
  for (const d of Array.isArray(docs) ? docs : []) {
    const rows = Array.isArray(d?.rows) ? d.rows : [];
    for (const r of rows) {
      const shop = (r?.shop || "").trim();
      if (!shop) continue;
      m.set(shop, (m.get(shop) || 0) + 1);
    }
  }
  return Array.from(m.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([shop, count]) => ({ shop, count }));
}

export function topCombos(docs = [], n = 5) {
  const m = new Map();
  for (const d of Array.isArray(docs) ? docs : []) {
    const rows = Array.isArray(d?.rows) ? d.rows : [];
    for (const r of rows) {
      const shop = (r?.shop || "").trim();
      const item = (r?.item || "").trim();
      const sugar = (r?.sugar || "").trim();
      const ice = (r?.ice || "").trim();

      if (!item) continue; // 刷卡補登的沒有品項，不列入組合排行

      const key = `${shop}｜${item}（${sugar}/${ice}）`;
      m.set(key, (m.get(key) || 0) + 1);
    }
  }

  return Array.from(m.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([key, count]) => {
      // 解析回去給 UI 用（你也可以直接用 key 顯示）
      const [left, right] = key.split("（");
      const [shop, item] = left.split("｜");
      const [sugar, ice] = (right || "").replace("）", "").split("/");
      return { shop: shop || "", item: item || "", sugar: sugar || "", ice: ice || "", count };
    });
}

export function weekdayHistogram(docs = []) {
  // Sun..Sat 0..6
  const hist = Array(7).fill(0);

  for (const d of Array.isArray(docs) ? docs : []) {
    const ds = d?.dateStr;
    const rows = Array.isArray(d?.rows) ? d.rows : [];
    if (!isValidDateStr(ds)) continue;

    const date = new Date(ds); // YYYY-MM-DD
    const w = date.getDay();
    hist[w] += rows.length;
  }

  return hist;
}

// ------- Build year stats (basic totals + docs) -------
export function buildYearStats(year) {
  const docs = loadYearDocs(year);

  let totalCups = 0;
  let totalSpend = 0;

  for (const d of docs) {
    const rows = Array.isArray(d?.rows) ? d.rows : [];
    totalCups += rows.length;
    for (const r of rows) totalSpend += calcFinalPrice(r);
  }

  const streak = bestStreakDays(docs.filter((d) => (d?.rows || []).length > 0).map((d) => d.dateStr));
  const shopDistinct = new Set(
    docs.flatMap((d) => (d?.rows || []).map((r) => (r?.shop || "").trim()).filter(Boolean))
  ).size;

  return {
    year,
    docs,
    totalCups,
    totalSpend,
    bestStreakDays: streak,
    shopDistinct,
  };
}
// ------- 最常用的店家或品項（杯數多、而且越近期的排越前面）-------
const HALF_LIFE_DAYS = 45; // 每過 45 天，一杯的分量減半，最近喝的才排得上來
export function mostUsed(docs, field) {
  const stats = new Map(); // 名稱 -> { score, last }
  for (const { dateStr, rows } of docs) {
    const age = Math.max(0, (Date.now() - new Date(`${dateStr}T00:00`)) / 86400000);
    const weight = 0.5 ** (age / HALF_LIFE_DAYS);
    for (const r of rows) {
      const name = (r?.[field] || "").trim();
      if (!name) continue;
      const x = stats.get(name) || { score: 0, last: "" };
      stats.set(name, { score: x.score + weight, last: dateStr > x.last ? dateStr : x.last });
    }
  }
  return [...stats]
    .sort(([, a], [, b]) => b.score - a.score || b.last.localeCompare(a.last))
    .map(([name]) => name);
}

export function loadAllDocs() {
  return listDays()
    .map((d) => ({ dateStr: d, rows: loadDay(d)?.rows || [] }))
    .sort((a, b) => a.dateStr.localeCompare(b.dateStr));
}

// 這家店這個品項最近一次的金額，沒有就回傳空字串
export function lastPrice(docs, shop, item) {
  for (let i = docs.length - 1; i >= 0; i--) {
    const hit = docs[i].rows.find((r) => r.shop === shop && r.item === item && Number(r.price) > 0);
    if (hit) return String(hit.price);
  }
  return "";
}
