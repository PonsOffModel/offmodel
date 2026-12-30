import { herald } from "../lib/herald.js";

// GET /api/herald: Vercel calls this once a minute (vercel.json). Calling it more often changes nothing: it only posts
// cards that have really left a chest and were not announced yet, a few at a time, and one run at a time.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).json({ error: "Only the clock may call this" });
  try { return res.status(200).json(await herald()); } catch (err) { console.error("Herald failed", err?.message); return res.status(502).json({ error: "Something did not answer" }); }
}
