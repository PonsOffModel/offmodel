import { DEAD } from "../lib/burn.js";
import { coins, holdings } from "../lib/holdings.js";
import { ask, read } from "../lib/pons.js";
import { limiter } from "../lib/limit.js";
import { network, visitor, wallet } from "../lib/session.js";
import { durable } from "../lib/store.js";
import { DAILY, FREE, OPEN, OPUS, PER_BURN, PRICE, TOKEN, left, record } from "../lib/uses.js";

const word = (a) => a.slice(2).toLowerCase().padStart(64, "0");
const PHONE = /^[0-9a-f]{32}$/.test(process.env.WALLETCONNECT_PROJECT_ID || "") ? process.env.WALLETCONNECT_PROJECT_ID : null; // public by design: every page that uses it shows it
const busy = limiter(60, 60_000), looking = limiter(20, 60_000);
const soon = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms, new Error("too slow")))]);

// GET /api/me: what this browser has left. With ?all=1 also what the signed-in wallet holds and has burned.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  if (busy(network(req))) return res.status(429).json({ error: "Too many requests. Try again in a minute." });
  const v = visitor(req, res), w = wallet(req);
  const out = { now: Date.now(), wallet: w, offer: { token: TOKEN, price: PRICE, answers: PER_BURN, opus: OPUS, free: FREE, daily: DAILY, open: OPEN, dead: DEAD, phone: PHONE } };
  try { out.left = await left(req, v, w); } catch (err) { console.error("Counter failed", err.message); out.left = null; }
  if (w && new URL(req.url, "http://localhost").searchParams.has("all")) {
    if (looking(w)) return res.status(429).json({ error: "Too many requests. Try again in a minute." });
    const quiet = (p, ms = 12_000) => soon(p, ms).catch((err) => { console.error("Dashboard part failed", err.message); return null; });
    const [eth, own, held, book, burnable] = await Promise.all([
      quiet(ask("eth_getBalance", [w, "latest"]).then(coins)),
      TOKEN ? quiet(read(TOKEN, `0x70a08231${word(w)}`).then(coins)) : null,
      quiet(holdings(w), 6000), // a list of other coins is not worth keeping the balance back for
      durable ? quiet(record(w)) : null,
      // burning nothing succeeds when the coin has burn(uint256) and is refused when it has not; the zero address may never ask
      TOKEN ? quiet(read(TOKEN, `0x42966c68${"0".repeat(64)}`, w).then((r) => r !== null)) : null,
    ]);
    Object.assign(out, { eth, own, held, book, burnable });
  }
  return res.status(200).json(out);
}
