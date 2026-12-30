// The pictures of the coins launched here. A picture is drawn again from its pixels before it is kept, so nothing that
// was hidden in the file survives, and it is named after its own content, so the same picture is only kept once.
import { createHash } from "node:crypto";
import sharp from "sharp";
import { redis, script } from "./store.js";

const SIZE = 512, MOST = 60_000; // bytes; the database is small and shared with the counters
export const SHELF = 4 * 86_400; // seconds a picture waits for its coin, a day longer than the draft it belongs to
const ROOM = 400; // pictures that may wait at the same time
export const NAME = /^([0-9a-f]{24})\.(jpg|png)$/;

async function redraw(raw) {
  const open = () => sharp(raw, { limitInputPixels: 2_000_000 }), meta = await open().metadata(); // the page always sends 512 by 512
  if (!["png", "jpeg", "webp"].includes(meta.format) || Math.min(meta.width, meta.height) < 64) return null;
  const { data, info } = await open().rotate().resize(SIZE, SIZE, { fit: "cover" }).toColourspace("srgb").ensureAlpha().timeout({ seconds: 8 }).raw().toBuffer({ resolveWithObject: true });
  const base = () => sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } });
  let clear = false;
  for (let i = 3; i < data.length && !clear; i += 4) clear = data[i] < 250;
  if (clear) {
    for (const colours of [256, 96, 32]) {
      const out = await base().png({ palette: true, colours, compressionLevel: 9, effort: 8 }).toBuffer();
      if (out.length <= MOST) return { out, kind: "png" };
    }
  }
  for (const quality of [84, 72, 58, 42, 28]) {
    const out = await base().flatten({ background: "#ffffff" }).jpeg({ quality, mozjpeg: true }).toBuffer();
    if (out.length <= MOST) return { out, kind: "jpg" };
  }
  return null;
}
let line = Promise.resolve(); // one picture at a time, so a crowd cannot fill the memory
const next = (job) => { const p = line.then(job); line = p.catch(() => {}); return p; };

/** Reads a picture without keeping it: a data address from the form, or the name of one that is on the shelf. */
export async function look(what) {
  if (typeof what !== "string") return null;
  const old = NAME.exec(what);
  if (old) {
    const text = await redis("GET", `logo:${old[1]}`);
    return text ? { id: old[1], kind: old[2], text } : null; // one that was taken down is not there any more
  }
  const m = /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(what);
  if (!m || m[1].length > 1_500_000) return null;
  const made = await next(() => redraw(Buffer.from(m[1], "base64"))).catch(() => null);
  if (!made) return null;
  const id = createHash("sha256").update(made.out).digest("hex").slice(0, 24);
  if (Number(await redis("SISMEMBER", "removed", id))) throw gone();
  return { id, kind: made.kind, text: made.out.toString("base64") };
}
const gone = () => Object.assign(new Error("That picture was taken down here. Use another one."), { plain: true, field: "logo" });
/** Takes a picture down for good. The same file cannot come back under the address that stands in the coin's contract. */
export async function takeDown(name) {
  const m = NAME.exec(name || "");
  if (!m) return false;
  await redis("SADD", "removed", m[1]);
  await redis("ZREM", "shelf", m[1]);
  return Number(await redis("DEL", `logo:${m[1]}`)) === 1;
}
/** Puts a picture on the shelf, where everybody can see it. Only for pictures that have been looked at. */
export async function shelve(pic, spend) {
  const key = `logo:${pic.id}`, left = Number(await redis("TTL", key)); // -2: not there, -1: there for good
  if (left === -1 || left > SHELF - 86_400) return;
  await spend(); // staying longer costs as much as coming in
  await redis("ZREMRANGEBYSCORE", "shelf", "-inf", Date.now());
  if (left === -2 && Number(await redis("ZCARD", "shelf")) >= ROOM) throw Object.assign(new Error("Too many coins are waiting for their launch right now. Try again tomorrow."), { plain: true });
  if (Number(await script(PUT, [key, "shelf", "removed"], [pic.text, SHELF, Date.now() + SHELF * 1000, pic.id])) === -1) throw gone();
}
// KEYS: logo:<id>, shelf, removed  ARGV: picture, seconds, when it goes, id. One whose coin was launched a moment ago stays for good.
const PUT = `
if redis.call('SISMEMBER', KEYS[3], ARGV[4]) == 1 then return -1 end
if redis.call('TTL', KEYS[1]) == -1 then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[2])
redis.call('ZADD', KEYS[2], ARGV[3], ARGV[4])
return 1`;
/** The picture itself, or null. `fresh`: for how many seconds it may be shown without asking again. Short, so that one we take down is gone within a day. */
export async function picture(name) {
  const m = NAME.exec(name || ""), [text, left] = m ? await Promise.all([redis("GET", `logo:${m[1]}`), redis("TTL", `logo:${m[1]}`)]) : [];
  return text ? { fresh: Number(left) === -1 ? 86_400 : Math.max(1, Math.min(3600, Number(left))), type: text.startsWith("iVBOR") ? "image/png" : "image/jpeg", data: Buffer.from(text, "base64") } : null;
}
