// Announces every opened chest on X: who, which card, and its picture. The rarer the card, the louder.
// api/herald.js runs this once a minute. It stays silent until the chests are open and the account has given its permission.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { TIERS, deck, tierOf } from "../src/card.js";
import { poster } from "./parade.js";
import { durable, redis } from "./store.js";
import { LIVE, XMODEL, drawnSince, state } from "./xmodel.js";

const [ID, SECRET, SEED] = ["X_CLIENT_ID", "X_CLIENT_SECRET", "X_REFRESH_TOKEN"].map((k) => (process.env[k] || "").trim());
export const READY = Boolean(ID && SECRET && SEED && LIVE && durable);
const API = process.env.X_API_URL || "https://api.x.com", RUN = 6, FRESH = 36_000; // posts in one run, X allows 100 in 15 minutes; blocks to look back at the very start, about an hour
const short = (w) => `${w.slice(0, 6)}…${w.slice(-4)}`, num = (n) => n.toLocaleString("en-US");

/* ---------------- the words ---------------- */
/** No link in here: X charges thirteen times as much for a post with one, and "offmodel.si" would count as one. */
export function words(id, who, left) {
  const t = tierOf(id), n = `${deck()[id].name} #${id}`, w = short(who), { count } = TIERS[t], pick = (list) => list[id % list.length];
  const still = left === 1 ? "1 is" : `${num(left)} are`;
  if (t === 0) return pick([`${w} opened a chest.\n\n${n}. Common, one of ${num(count)}.`, `A chest for ${w}.\n\nInside: ${n}, a Common.`, `${n} is out.\n\nCommon. It lives with ${w} now.`]);
  if (t === 1) return pick([`${w} drew an Uncommon.\n\n${n}, one of ${num(count)}.`, `An Uncommon came out: ${n}.\n\n${w} opened the chest.`]);
  if (t === 2) return pick([`RARE.\n\n${w} just drew ${n}.\n\nOne of ${num(count)}. ${num(left)} still inside.`, `That one is RARE.\n\n${n} goes to ${w}.\n\n${num(left)} of ${num(count)} still inside.`]);
  if (t === 3) return pick([`⚡ EPIC ⚡\n\n${w} opened a chest and ${n.toUpperCase()} looked back.\n\n${num(count)} of these exist. ${still} still in a chest.`, `⚡ EPIC PULL ⚡\n\n${n.toUpperCase()}\n\nto ${w}. One of ${num(count)}, and ${still} still inside.`]);
  return `🚨 LEGENDARY 🚨\n\n${w} JUST PULLED ONE OF THE TEN.\n\n${n.toUpperCase()}\n\n1,000 cards in the whole set. ${num(count)} Legendary. ${left ? `${still} still in a chest.` : "THAT WAS THE LAST ONE."}`;
}

/* ---------------- talking to X ---------------- */
/** OAuth 2.0: X hands out a pass for two hours and a refresh token that buys the next one. Every renewal may bring a new
    refresh token, so the latest one lives in the database, sealed with the client secret. X_REFRESH_TOKEN only starts the chain;
    a new value there starts a new one. Everything here runs inside herald(), so never twice at a time. */
const hash = (v) => createHash("sha256").update(v), seed = hash(SEED).digest("hex").slice(0, 16), box = hash(SECRET).digest(), DAY = 86_400_000;
function seal(v) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", box, iv), d = Buffer.concat([c.update(JSON.stringify(v)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString("base64");
}
function unseal(v) {
  try {
    const b = Buffer.from(v, "base64"), d = createDecipheriv("aes-256-gcm", box, b.subarray(0, 12)).setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]));
  } catch { return null; }
}
let pass = null;
const chain = async () => { const k = unseal(await redis("GET", "x:pass")); return k?.seed === seed ? k : null; };
async function renew(old) {
  const r = await fetch(`${API}/2/oauth2/token`, { method: "POST", headers: { authorization: `Basic ${Buffer.from(`${encodeURIComponent(ID)}:${encodeURIComponent(SECRET)}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: old?.refresh || SEED }), signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.access_token) throw Object.assign(new Error(`X did not renew the pass (${r.status} ${String(j?.error || "").slice(0, 60)}). If this goes on, make a new refresh token and set X_REFRESH_TOKEN.`), { status: r.status, text: "pass" });
  const next = seal({ seed, access: j.access_token, refresh: j.refresh_token || old?.refresh || SEED, until: Date.now() + (Number(j.expires_in) || 7200) * 1000 });
  for (let i = 0; ; i++) try { await redis("SET", "x:pass", next); break; } catch (err) { if (i > 3) throw err; await nap(400 * (i + 1)); } // the old one is spent, so this has to arrive
  return (pass = j.access_token);
}
async function permit() {
  if (pass) return pass;
  const k = await chain();
  return k?.until > Date.now() + 300_000 ? (pass = k.access) : renew(k);
}
async function x(method, path, { body, query, headers = {}, ms = 20_000 } = {}, again = false) {
  const url = API + path, r = await fetch(query ? `${url}?${new URLSearchParams(query)}` : url, { method, headers: { authorization: `Bearer ${await permit()}`, ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(ms) });
  const j = await r.json().catch(() => null);
  if (r.ok) return j;
  if (r.status === 401 && !again) { await renew(await chain()); return x(method, path, { body, query, headers, ms }, true); } // the pass ran out early
  const text = JSON.stringify(j || {}).slice(0, 400);
  throw Object.assign(new Error(`X said ${r.status} to ${path}: ${text}`), { status: r.status, text, reset: Number(r.headers.get("x-rate-limit-reset")) || 0 });
}
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
async function upload(id, still) {
  const p = await poster(id, still);
  const j = await x("POST", "/2/media/upload", { body: { media: p.data.toString("base64"), media_category: p.category }, ms: 30_000 });
  let info = j?.data?.processing_info;
  for (let i = 0; info && !["succeeded", "failed"].includes(info.state) && i < 10; i++) {
    await nap(Math.min(5, info.check_after_secs || 1) * 1000);
    info = (await x("GET", "/2/media/upload", { query: { command: "STATUS", media_id: j.data.id } }))?.data?.processing_info;
  }
  if (!j?.data?.id || (info && info.state !== "succeeded")) throw Object.assign(new Error(`X could not use the picture of card ${id}`), { status: 400, text: "picture" });
  return j.data.id;
}
/** Says one card. Calling it twice for the same card is safe: X replays the first answer for the same key, or refuses the same words. */
async function say(d, left) {
  const kept = JSON.parse((await redis("GET", `x:draft:${d.id}`)) || "null"), text = kept?.text || words(d.id, d.who, left);
  const media = kept?.media || (await upload(d.id, false).catch((err) => { if (err.status !== 400 || tierOf(d.id) < 3) throw err; return upload(d.id, true); }));
  if (!kept) await redis("SET", `x:draft:${d.id}`, JSON.stringify({ text, media }), "EX", 43_200); // so a second try sends exactly the same
  try {
    const j = await x("POST", "/2/tweets", { body: { text, media: { media_ids: [media] } }, headers: { "Idempotency-Key": `xmodel-${XMODEL.slice(2, 12).toLowerCase()}-${d.id}` } });
    return j?.data?.id || "sent";
  } catch (err) {
    if (err.status === 403 && /duplicate/i.test(err.text)) return "sent"; // an earlier try did arrive after all
    if (err.status === 400) await redis("DEL", `x:draft:${d.id}`); // the picture may have expired
    throw err;
  }
}

/* ---------------- once a minute ---------------- */
/** Announces what has been drawn since the last time, in order. One run at a time; what does not fit waits for the next. */
export async function herald() {
  if (!READY) return { on: false };
  if (await redis("GET", "x:pause")) return { on: true, paused: true };
  const me = randomBytes(8).toString("hex");
  if (!(await redis("SET", "x:lock", me, "NX", "EX", 90))) return { on: true, busy: true };
  const began = Date.now();
  let said = 0;
  pass = null;
  try {
    if (new Date().getUTCMinutes() === 7) { const k = await chain(); if (!k || k.until < Date.now() - 3 * DAY) await renew(k); } // a quiet month must not end the chain
    const from = Number(await redis("GET", "x:from")) || null, { rows, top } = await drawnSince(from, FRESH), todo = [];
    if (rows.length) { const known = await redis("MGET", ...rows.map((d) => `x:said:${d.id}`)); rows.forEach((d, i) => { if (!known[i]) todo.push(d); }); }
    const left = todo.length ? (await state()).left : null;
    for (const d of todo) {
      if (said >= RUN || Date.now() - began > 30_000) { await redis("SET", "x:from", d.block); return { on: true, said, waiting: todo.length - said }; }
      await redis("SET", "x:from", d.block); // whatever happens now, the next run starts here
      await redis("SET", `x:said:${d.id}`, await say(d, left[tierOf(d.id)]));
      said++;
    }
    await redis("SET", "x:from", top + 1);
    return { on: true, said, waiting: 0 };
  } catch (err) {
    console.error("Herald stopped", err.message);
    // no credits, wrong keys, too many posts: nothing is lost, it goes on from the same card after a rest
    if (err.status) await redis("SET", "x:pause", String(err.status), "EX", err.status === 429 && err.reset ? Math.min(3600, Math.max(30, err.reset - Math.floor(Date.now() / 1000))) : 600);
    return { on: true, said, paused: true };
  } finally {
    await redis("EVAL", "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0", 1, "x:lock", me).catch(() => {});
  }
}
