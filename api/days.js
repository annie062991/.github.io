// 手搖飲日記同步 API：每一天存成 Upstash Redis hash 的一個欄位。
// 依使用者要求不設密碼：知道網址的人都能讀寫，所以寫入內容要嚴格檢查。
const KEY = "tea_archive_days";
const MAX_DAYS = 400; // 一次最多幾天
const MAX_CUPS = 30; // 一天最多幾杯
const isDate = (s) => /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s);
const text = (v, n) => String(v ?? "").slice(0, n);

// 只留下需要的欄位並限制長度，避免被塞進奇怪或過大的資料
const cleanRow = (r) => ({
  shop: text(r?.shop, 40),
  item: text(r?.item, 60),
  price: text(r?.price, 6).replace(/\D/g, ""),
  sugar: text(r?.sugar, 10),
  ice: text(r?.ice, 10),
  isEco: Boolean(r?.isEco),
  isGift: Boolean(r?.isGift),
});

export default async function handler(req, res) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  res.setHeader("Cache-Control", "no-store");

  if (!url || !token) return res.status(503).json({ error: "not configured" });

  const redis = async (cmd) => {
    const r = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(cmd),
    });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error("store failed");
    return j.result;
  };

  try {
    if (req.method === "GET") {
      const flat = (await redis(["HGETALL", KEY])) || [];
      const days = {};
      for (let i = 0; i < flat.length; i += 2) days[flat[i]] = JSON.parse(flat[i + 1]);
      return res.status(200).json({ days });
    }

    if (req.method === "PUT") {
      // days: { "YYYY-MM-DD": rows 陣列，或 null 代表刪除那天 }
      const entries = Object.entries(req.body?.days || {});
      const ok = entries.every(
        ([d, rows]) => isDate(d) && (rows === null || (Array.isArray(rows) && rows.length <= MAX_CUPS))
      );
      if (!entries.length || entries.length > MAX_DAYS || !ok) return res.status(400).json({ error: "bad body" });

      const set = entries.filter(([, rows]) => rows !== null);
      const del = entries.filter(([, rows]) => rows === null).map(([d]) => d);
      if (set.length) {
        await redis(["HSET", KEY, ...set.flatMap(([d, rows]) => [d, JSON.stringify(rows.map(cleanRow))])]);
      }
      if (del.length) await redis(["HDEL", KEY, ...del]);
      return res.status(200).json({ ok: true });
    }

    res.setHeader("Allow", "GET, PUT");
    return res.status(405).json({ error: "method not allowed" });
  } catch {
    return res.status(502).json({ error: "store failed" });
  }
}
