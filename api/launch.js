import { board, check, claim, drafts, mine, prepare, ready } from "../lib/launch.js";
import { limiter } from "../lib/limit.js";
import { blur, foreign, network, wallet } from "../lib/session.js";
import { script } from "../lib/store.js";

const limited = limiter(90, 60_000), pressing = limiter(60, 600_000);
const today = () => Math.floor(Date.now() / 86_400_000);
// Tries, looks and new pictures, a day. Every one costs time, money or room, so nobody gets all of them.
const DAY = { try: { wallet: 200, network: 300, site: 5000 }, look: { wallet: 25, network: 40, site: 500 }, picture: { wallet: 15, network: 25, site: 200 } };
const COUNT = `
for i = 1, 3 do if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[i]) then return i end end
for i = 1, 3 do if redis.call('INCR', KEYS[i]) == 1 then redis.call('EXPIRE', KEYS[i], 172800) end end
return 0`;
const plain = (text) => Object.assign(new Error(text), { plain: true, status: 429 });

function spender(req, w) {
  const net = blur(network(req));
  return async (what) => {
    const key = (who) => `day:${today()}:${what}:${who}`, most = DAY[what];
    const full = Number(await script(COUNT, [key("site"), key(`network:${net}`), key(`wallet:${w}`)], [most.site, most.network, most.wallet]));
    if (full) throw plain(full === 1 ? "The launchpad has checked as many new coins as it can today. Come back tomorrow." : "That is a lot of new coins for one day. Come back tomorrow.");
  };
}

// GET /api/launch: the coins launched here, for everyone.
// POST { do: "prepare" | "check" | "mine" | "claim" | "drafts", … }: only this site's own page.
export default async function handler(req, res) {
  if (req.method === "GET") {
    res.setHeader("Access-Control-Allow-Origin", "*"); // public numbers, documented on the developers page
    if (!ready) { res.setHeader("Cache-Control", "no-store"); return res.status(200).json({ open: false, rows: [], total: 0 }); }
    try {
      const b = await board(), fresh = new URL(req.url, "http://localhost").searchParams.has("fresh"); // the daily tidy-up must reach the function itself
      res.setHeader("Cache-Control", fresh ? "no-store" : "public, max-age=10");
      if (!fresh) res.setHeader("Vercel-CDN-Cache-Control", "max-age=20, stale-while-revalidate=60");
      return res.status(200).json(b);
    } catch (err) {
      console.error("Launchpad board failed", err?.message);
      res.setHeader("Cache-Control", "no-store");
      return res.status(502).json({ error: "The list of coins did not answer" });
    }
  }
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST only" });
  if (foreign(req)) return res.status(403).json({ error: "This endpoint only serves its own page" });
  if (!ready) return res.status(503).json({ error: "The launchpad is closed on this copy of the site" });
  let body = req.body;
  try { if (typeof body === "string") body = JSON.parse(body); } catch { body = null; }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Bad JSON" });
  if (limited(network(req))) return res.status(429).json({ error: "Too many requests. Wait a minute." });
  try {
    if (body.do === "drafts") {
      const set = await drafts(String(body.key || ""));
      return set ? res.status(200).json(set) : res.status(404).json({ error: "That link opens no list" });
    }
    const w = wallet(req);
    if (!w) return res.status(401).json({ error: "Sign in with your wallet first" });
    // another tab may have signed in with another wallet, and it would pay for what this page shows
    if (String(body.wallet || "").toLowerCase() !== w) return res.status(401).json({ error: "This browser is signed in with another wallet now. Reload the page." });
    if (body.do === "mine") return res.status(200).json(await mine(w));
    if (body.do === "claim") return res.status(200).json(await claim(w));
    if (body.do === "check") {
      const list = (Array.isArray(body.list) ? body.list : []).slice(0, 40).map((a) => ({ token: String(a?.token || "").toLowerCase(), hash: /^0x[0-9a-fA-F]{64}$/.test(a?.hash || "") ? a.hash : null }));
      if (!list.length || list.some((a) => !/^0x[0-9a-f]{40}$/.test(a.token))) return res.status(400).json({ error: "Bad address" });
      return res.status(200).json(await check(w, list));
    }
    if (body.do === "prepare") {
      if (!body.draft || typeof body.draft !== "object") return res.status(400).json({ error: "Bad draft" });
      if (pressing(w)) return res.status(429).json({ error: "Too many tries. Wait a few minutes." });
      return res.status(200).json(await prepare(w, body.draft, spender(req, w)));
    }
    return res.status(400).json({ error: "Unknown request" });
  } catch (err) {
    if (err.plain) return res.status(err.status || (err.coin !== undefined ? 409 : 422)).json({ error: err.message, ...(err.field ? { field: err.field } : {}), ...(err.coin !== undefined ? { coin: err.coin } : {}) });
    console.error("Launch request failed", err?.message);
    return res.status(502).json({ error: "The chain did not answer. Nothing was sent. Try again in a minute." });
  }
}
