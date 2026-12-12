// 手搖飲日記同步 API：每一天存成 Upstash Redis hash 的一個欄位，用密碼保護
const KEY = "tea_archive_days";
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export default async function handler(req, res) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const pass = process.env.TEA_PASSWORD;
  res.setHeader("Cache-Control", "no-store");

  if (!url || !token || !pass) return res.status(503).json({ error: "not configured" });
  if ((req.headers["x-tea-key"] || "") !== encodeURIComponent(pass)) {
    return res.status(401).json({ error: "unauthorized" });
  }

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
      const ok = entries.every(([d, rows]) => isDate(d) && (rows === null || Array.isArray(rows)));
      if (!entries.length || !ok) return res.status(400).json({ error: "bad body" });

      const set = entries.filter(([, rows]) => rows !== null);
      const del = entries.filter(([, rows]) => rows === null).map(([d]) => d);
      if (set.length) {
        await redis(["HSET", KEY, ...set.flatMap(([d, rows]) => [d, JSON.stringify(rows)])]);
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
