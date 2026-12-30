import { getEconomy } from "../lib/economy.js";

// GET /api/economy: the numbers behind the economy page. Totals only, no wallet and no visitor.
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  try {
    const { whole, since, ...out } = await getEconomy();
    out.at = since;
    res.setHeader("Cache-Control", whole ? "public, max-age=15" : "no-store");
    res.setHeader("Vercel-CDN-Cache-Control", whole ? "max-age=30, stale-while-revalidate=120" : "max-age=5"); // while a source is down it is still not asked by every visitor
    return res.status(200).json(out);
  } catch (err) {
    console.error("Economy failed", err?.message);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "The books or the chain did not answer" });
  }
}
