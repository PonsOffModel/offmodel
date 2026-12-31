// Announces every opened chest on X: who, which card, and its picture. The rarer the card, the louder.
// api/herald.js runs this once a minute. It stays silent until the chests are open and the account has given its permission.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { TIERS, deck, tierOf } from "../src/card.js";
import { poster } from "./parade.js";
import { durable, redis } from "./store.js";
import { LIVE, XMODEL, drawnSince, state } from "./xmodel.js";
import { TODAY } from "./today.js";

const [ID, SECRET, SEED] = ["X_CLIENT_ID", "X_CLIENT_SECRET", "X_REFRESH_TOKEN"].map((k) => (process.env[k] || "").trim());
const KEYS = Boolean(ID && SECRET && SEED && durable);
export const READY = KEYS && LIVE;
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
/** Waits until X has worked through a moving picture. */
async function settled(id, info, tries = 10) {
  for (let i = 0; info && !["succeeded", "failed"].includes(info.state) && i < tries; i++) {
    await nap(Math.min(5, info.check_after_secs || 1) * 1000);
    info = (await x("GET", "/2/media/upload", { query: { command: "STATUS", media_id: id } }))?.data?.processing_info;
  }
  return !info || info.state === "succeeded" ? "ready" : info.state;
}
async function upload(id, still) {
  const p = await poster(id, still);
  const j = await x("POST", "/2/media/upload", { body: { media: p.data.toString("base64"), media_category: p.category }, ms: 30_000 });
  if (!j?.data?.id || (await settled(j.data.id, j.data.processing_info)) !== "ready") throw Object.assign(new Error(`X could not use the picture of card ${id}`), { status: 400, text: "picture" });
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

/* ---------------- posts with a date ---------------- */
const GAP = Number(process.env.X_GAP ?? 300); // seconds between two planned posts, also when several are late
const SITE = process.env.X_MEDIA_URL || "https://offmodel.si", PIECE = 3 * 1024 * 1024, KINDS = { jpg: ["image/jpeg", "tweet_image"], png: ["image/png", "tweet_image"], gif: ["image/gif", "tweet_gif"], mp4: ["video/mp4", "tweet_video"] };
/** Hands a picture or a film of this site to X. A film goes in pieces; its number is kept, so a slow one is simply asked for again a minute later. */
async function bring(path) {
  const slot = `x:media:${path}`, had = await redis("GET", slot);
  if (had) { if ((await settled(had, { state: "pending" }, 4)) === "ready") return had; throw new Error(`X is still working on ${path}`); }
  const [type, category] = KINDS[path.split(".").pop()], r = await fetch(SITE + path, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw Object.assign(new Error(`${path} is not on the site`), { status: 400, text: "media" });
  const d = Buffer.from(await r.arrayBuffer());
  if (category === "tweet_image") return (await x("POST", "/2/media/upload", { body: { media: d.toString("base64"), media_category: category }, ms: 30_000 })).data.id;
  const { data: { id } } = await x("POST", "/2/media/upload/initialize", { body: { media_type: type, total_bytes: d.length, media_category: category } });
  for (let i = 0; i * PIECE < d.length; i++) await x("POST", `/2/media/upload/${id}/append`, { body: { media: d.subarray(i * PIECE, (i + 1) * PIECE).toString("base64"), segment_index: i }, ms: 30_000 });
  const end = await x("POST", `/2/media/upload/${id}/finalize`);
  await redis("SET", slot, id, "EX", 43_200);
  const how = await settled(id, end?.data?.processing_info, 4);
  if (how === "failed") { await redis("DEL", slot); throw Object.assign(new Error(`X could not use ${path}`), { status: 400, text: "media" }); }
  if (how !== "ready") throw new Error(`X is still working on ${path}`);
  return id;
}
/** A long read. The draft's number is kept, so a second try publishes the same one. */
async function article(p) {
  const slot = `x:article:${p.key}`;
  let id = await redis("GET", slot);
  if (!id) {
    const cover = p.cover && { media_id: await bring(p.cover), media_category: "tweet_image" };
    id = (await x("POST", "/2/articles/draft", { body: { title: p.title, content_state: { blocks: p.blocks, entities: p.entities || [] }, ...(cover ? { cover_media: cover } : {}) } })).data.id;
    await redis("SET", slot, id);
  }
  return (await x("POST", `/2/articles/${id}/publish`))?.data?.post_id;
}
/** The words of a post. Some are written at the moment they go out, from live numbers; they are kept, so a second try says the same. null: nothing to say. */
async function wording(p) {
  if (!p.live) return p.text;
  const slot = `x:text:${p.key}`, had = await redis("GET", slot);
  if (had) return had;
  try {
    const text = await TODAY[p.live]?.();
    if (text) await redis("SET", slot, text, "EX", 86_400);
    return text || null;
  } catch (err) {
    if ((await redis("INCR", `x:tries:${p.key}`)) >= 4) return null; // the numbers do not come: leave this one out
    throw err;
  }
}
/** X needs a minute or two for a film. One that goes out within the next ten minutes is handed over now, so that its post is on time. */
async function ahead() {
  const [raw] = await redis("ZRANGEBYSCORE", "x:plan", Date.now(), Date.now() + 600_000, "LIMIT", 0, 1), film = raw && JSON.parse(raw).media?.find((m) => m.endsWith(".mp4"));
  if (film && !(await redis("GET", `x:media:${film}`))) await bring(film).catch((err) => console.error("A film is not ready yet", err.message)); // its own minute tries again
}
/** The plan is a sorted list in the database, by time. One post a minute, each exactly once. A post X refuses is put aside and does not hold up the next. */
async function planned() {
  const [raw] = await redis("ZRANGEBYSCORE", "x:plan", "-inf", Date.now(), "LIMIT", 0, 1);
  if (!raw) { await ahead(); return 0; }
  if (await redis("GET", "x:gap")) return 0;
  const p = JSON.parse(raw), done = `x:planned:${p.key}`;
  if (!(await redis("GET", done))) {
    try {
      const media_ids = [], text = await wording(p);
      if (!p.blocks && !text) { await redis("SET", done, "left out"); await redis("ZREM", "x:plan", raw); return 1; }
      for (const m of p.media || []) media_ids.push(await bring(m));
      const id = p.blocks ? await article(p) : (await x("POST", "/2/tweets", { body: { text, ...(media_ids.length ? { media: { media_ids } } : {}) }, headers: { "Idempotency-Key": `plan-${p.key}` } }))?.data?.id;
      await redis("SET", done, id || "sent");
      if (GAP) await redis("SET", "x:gap", p.key, "EX", GAP);
    } catch (err) {
      if (err.status === 403 && /duplicate/i.test(err.text)) await redis("SET", done, "sent"); // an earlier try did arrive after all
      else if ([400, 403, 413, 422].includes(err.status)) { console.error(`Post ${p.key} was refused`, err.message); await redis("HSET", "x:refused", p.key, JSON.stringify({ why: err.message, post: p })); }
      else throw err;
    }
  }
  await redis("ZREM", "x:plan", raw);
  return 1;
}

/* ---------------- once a minute ---------------- */
/** Announces what has been drawn since the last time, in order. One run at a time; what does not fit waits for the next. */
export async function herald() {
  const tend = new Date().getUTCMinutes() === 7; // once an hour it looks after the pass, also before the chests open: an unused one must not run out
  if (!KEYS || !(LIVE || tend)) return { on: false };
  if (await redis("GET", "x:pause")) return { on: true, paused: true };
  const me = randomBytes(8).toString("hex");
  if (!(await redis("SET", "x:lock", me, "NX", "EX", 90))) return { on: true, busy: true };
  const began = Date.now();
  let said = 0;
  pass = null;
  try {
    if (tend) { const k = await chain(); if (!k || k.until < Date.now() - 3 * DAY) await renew(k); }
    if (!LIVE) return { on: false, pass: true };
    await planned();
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
