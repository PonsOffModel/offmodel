import { logoOf } from "../lib/logo.js";

export default async function handler(req, res) {
  const a = new URL(req.url, "http://localhost").searchParams.get("a") || "";
  const keep = (browser, edge, stale = 604_800) => { res.setHeader("Cache-Control", `public, max-age=${browser}`); res.setHeader("Vercel-CDN-Cache-Control", `max-age=${edge}${stale ? `, stale-while-revalidate=${stale}` : ""}`); };
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  if (!/^0x[0-9a-fA-F]{40}$/.test(a)) return res.status(400).json({ error: "Pass ?a=<token address>" });
  try {
    const { img, ours } = await logoOf(a);
    if (!img) { keep(600, 3600); return res.status(404).json({ error: "This token has no logo" }); }
    if (ours) keep(3600, 3600, 0); else keep(86_400, 86_400); // one we take down has to go from here as well
    res.setHeader("Content-Type", "image/webp");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.statusCode = 200;
    return res.end(img);
  } catch (err) {
    console.error("Logo failed", a, err?.message);
    keep(60, 300); // long enough that a dead link is not asked for on every view
    return res.status(502).json({ error: "The logo could not be fetched" });
  }
}
