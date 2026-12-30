import { burnIn, pastBurns } from "../lib/burn.js";
import { limiter } from "../lib/limit.js";
import { enter, foreign, invite, leave, network, visitor, wallet } from "../lib/session.js";
import { OPEN, credit, left } from "../lib/uses.js";

const limited = limiter(30, 60_000);

/** Turns the burns in these transactions into answers. A burn that was counted before changes nothing. `list` names each one, so the page can tell which is which. */
async function redeem(w, { hashes, top }) {
  const out = { state: "none", answers: 0, tokens: 0, counted: 0, small: 0, opus: false, list: [] };
  for (const hash of hashes) {
    const b = await burnIn(hash, w, top);
    if (b.state !== "done") { if (out.state === "none") out.state = b.state; continue; }
    if (!b.answers) { if (b.tokens && out.state === "none") { out.state = "small"; out.small = b.tokens; } continue; }
    const c = await credit(w, b);
    out.list.push({ hash, tokens: b.tokens, at: b.at ?? null, fresh: c.isNew });
    if (c.isNew) { out.state = "done"; out.answers += b.answers; out.tokens += b.tokens; out.opus ||= c.opus; } else { out.counted++; if (out.state !== "done") out.state = "counted"; }
  }
  return out;
}

// POST /api/wallet { do: "hello" | "enter" | "leave" | "redeem" | "find", … }
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (foreign(req)) return res.status(403).json({ error: "This endpoint only serves its own page" });
  let body = req.body;
  try { if (typeof body === "string") body = JSON.parse(body); } catch { body = null; }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Bad JSON" });
  if (limited(network(req))) return res.status(429).json({ error: "Too many tries. Wait a minute." });
  try {
    if (body.do === "hello") {
      const letter = invite(req, res, String(body.address || ""));
      return letter ? res.status(200).json(letter) : res.status(400).json({ error: "That is not a wallet address" });
    }
    if (body.do === "enter") {
      const w = await enter(req, res, { address: String(body.address || ""), at: body.at, signature: body.signature });
      return w ? res.status(200).json({ wallet: w }) : res.status(401).json({ error: "The signature does not match. Try again." });
    }
    if (body.do === "leave") { leave(req, res); return res.status(200).json({ wallet: null }); }
    if (body.do === "redeem" || body.do === "find") {
      const w = wallet(req);
      if (!w) return res.status(401).json({ error: "Sign in with your wallet first" });
      // another tab may have signed in with another wallet, and its burns are not the ones this page means
      if (body.wallet !== undefined && String(body.wallet).toLowerCase() !== w) return res.status(401).json({ error: "This browser is signed in with another wallet now. Sign in with the one that burned." });
      if (!OPEN) return res.status(409).json({ error: "Burning is not open yet" });
      if (body.do === "redeem" && !/^0x[0-9a-fA-F]{64}$/.test(body.hash || "")) return res.status(400).json({ error: "Bad transaction hash" });
      const got = await redeem(w, body.do === "find" ? await pastBurns(w) : { hashes: [body.hash.toLowerCase()] });
      return res.status(200).json({ ...got, left: await left(req, visitor(req, res), w) });
    }
    return res.status(400).json({ error: "Unknown request" });
  } catch (err) {
    console.error("Wallet request failed", err?.message);
    return res.status(502).json({ error: "The chain or the counter did not answer. Nothing is lost: try again in a minute." });
  }
}
