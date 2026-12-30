import { limiter } from "../lib/limit.js";
import { foreign, network, wallet } from "../lib/session.js";
import { activity, claim, drawn, me, outcome, prepare, rests, state } from "../lib/xmodel.js";

const limited = limiter(120, 60_000), reading = limiter(300, 60_000), claiming = limiter(10, 60_000);

// GET /api/xmodel: the chests, the market and every card that left a chest. ?events=1: what happened lately.
// ?rest=<number>: in how many seconds a card gives answers again.
// POST { do: "me" | "tx" | "check" | "drawn" | "claim", … }: only this site's own pages, for the wallet that signed in.
export default async function handler(req, res) {
  if (req.method === "GET") {
    res.setHeader("Access-Control-Allow-Origin", "*"); // public numbers, documented on the developers page
    if (reading(network(req))) { res.setHeader("Cache-Control", "no-store"); return res.status(429).json({ error: "Too many requests. Wait a minute." }); }
    try {
      const q = new URL(req.url, "http://localhost").searchParams, events = q.has("events") || q.has("rest"), out = q.has("rest") ? await rests(Number(q.get("rest"))) : events ? await activity() : await state();
      res.setHeader("Cache-Control", "public, max-age=3");
      res.setHeader("Vercel-CDN-Cache-Control", events ? "max-age=15, stale-while-revalidate=30" : "max-age=4, stale-while-revalidate=10");
      return res.status(200).json(out);
    } catch (err) {
      console.error("xMODEL state failed", err?.message);
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({ error: "The chain did not answer. Try again in a minute." });
    }
  }
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST only" });
  if (foreign(req)) return res.status(403).json({ error: "This endpoint only serves its own page" });
  let body = req.body;
  try { if (typeof body === "string") body = JSON.parse(body); } catch { body = null; }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Bad JSON" });
  if (limited(network(req))) return res.status(429).json({ error: "Too many requests. Wait a minute." });
  const w = wallet(req);
  if (!w) return res.status(401).json({ error: "Sign in with your wallet first" });
  // another tab may have signed in with another wallet, and it would pay for what this page shows
  if (String(body.wallet || "").toLowerCase() !== w) return res.status(401).json({ error: "This browser is signed in with another wallet now. Reload the page." });
  try {
    if (body.do === "me") return res.status(200).json(await me(w));
    if (body.do === "tx") return res.status(200).json(await prepare(w, body));
    if (body.do === "claim") return claiming(w) ? res.status(429).json({ error: "Too many tries. Wait a minute." }) : res.status(200).json(await claim(w));
    if (body.do === "drawn") return res.status(200).json(await drawn(w, Array.isArray(body.orders) ? body.orders : []));
    if (body.do === "check") return /^0x[0-9a-fA-F]{64}$/.test(body.hash || "") ? res.status(200).json(await outcome(w, body.hash)) : res.status(400).json({ error: "Bad transaction hash" });
    return res.status(400).json({ error: "Unknown request" });
  } catch (err) {
    if (err.plain) return res.status(422).json({ error: err.message });
    console.error("xMODEL request failed", err?.message);
    return res.status(502).json({ error: "The chain did not answer. Nothing was sent. Try again in a minute." });
  }
}
