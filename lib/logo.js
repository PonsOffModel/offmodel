// The real logo of a token. A Pons token carries its image address in its own contract. The
// tokenized stocks do not, so theirs is the company's logo, found by contract address in Pons' own
// list: a coin that merely calls itself TSLA never gets Tesla's.
// Strangers write these addresses, so every picture is fetched here with care and redrawn small.
import { request } from "node:https";
import { lookup } from "node:dns";
import { isIP } from "node:net";
import sharp from "sharp";
import { read, stockList } from "./pons.js";

const LOGO = "0xfb7f21eb"; // logo()
const COMPANIES = [
  (t) => `https://raw.githubusercontent.com/nvstly/icons/main/ticker_icons/${t}.png`,
  (t) => `https://financialmodelingprep.com/image-stock/${t}.png`,
];
const GATEWAYS = ["https://ipfs.filebase.io/ipfs/", "https://gateway.pinata.cloud/ipfs/"];
const MAX = 6_000_000;

const PRIVATE = /^(0|10|127|22[4-9]|2[3-5]\d)\.|^169\.254\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^192\.0\.0\.|^198\.1[89]\./;
const open = (ip) => (isIP(ip) === 4 ? !PRIVATE.test(ip) : /^[23]/.test(ip) && !/^(2001:db8|2002):/i.test(ip));
/** Checked at connect time, so a name cannot point somewhere else between the check and the call. */
const publicOnly = (host, opts, cb) => lookup(host, { ...opts, all: true }, (err, list) => {
  const ok = (list || []).filter((a) => open(a.address));
  if (err || !ok.length) return cb(err || new Error("not a public address"));
  return opts.all ? cb(null, ok) : cb(null, ok[0].address, ok[0].family);
});
function download(href, hops = 3) {
  return new Promise((ok, no) => {
    const url = new URL(href);
    if (url.protocol !== "https:" || url.port || url.username || isIP(url.hostname.replace(/^\[|\]$/g, ""))) return no(new Error("address not allowed"));
    const req = request(url, { lookup: publicOnly, signal: AbortSignal.timeout(7000), headers: { "user-agent": "Mozilla/5.0 (compatible; logo-fetch)", accept: "image/avif,image/webp,image/png,image/jpeg,image/gif" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops > 0) {
        res.resume();
        return download(new URL(res.headers.location, url).href, hops - 1).then(ok, no);
      }
      if (res.statusCode !== 200) { res.resume(); return no(new Error(`${url.host} ${res.statusCode}`)); }
      const parts = [];
      let size = 0;
      res.on("data", (c) => { if ((size += c.length) > MAX) req.destroy(new Error("too big")); else parts.push(c); });
      res.on("end", () => ok(Buffer.concat(parts)));
      res.on("error", no);
    });
    req.on("error", no);
    req.end();
  });
}
/** Pictures only. SVG is left out: it is a document that can pull in others. */
const isPicture = (b) => {
  const s = b.toString("latin1", 0, 16);
  return s.startsWith("\x89PNG") || s.startsWith("\xff\xd8\xff") || s.startsWith("GIF8") || (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP") || /^ftyp(avif|avis|mif1)/.test(s.slice(4));
};

function text(hex) {
  const b = Buffer.from((hex || "").slice(2), "hex");
  if (b.length < 64) return "";
  const at = Number(b.readBigUInt64BE(24)), n = at + 32 <= b.length ? Number(b.readBigUInt64BE(at + 24)) : 0;
  return b.toString("utf8", at + 32, Math.min(b.length, at + 32 + n)).trim();
}
async function company(address) {
  const s = (await stockList()).find((q) => q.a.toLowerCase() === address.toLowerCase());
  if (!s) return null;
  for (const url of COMPANIES) {
    const raw = await download(url(encodeURIComponent(s.sym))).catch(() => null);
    if (raw && isPicture(raw)) return raw;
  }
  return null;
}
async function own(address) {
  const src = text(await read(address, LOGO));
  const cid = src.match(/^ipfs:\/\/(?:ipfs\/)?([A-Za-z0-9]{46,}[\w./-]*)$/)?.[1] || src.match(/^https:\/\/[^/]+\/ipfs\/([A-Za-z0-9]{46,}[\w./-]*)/)?.[1];
  if (cid) return { raw: await Promise.any(GATEWAYS.map((g) => download(g + cid))) };
  return /^https:\/\//i.test(src) ? { raw: await download(src), ours: /^https:\/\/(www\.)?offmodel\.si\//i.test(src) } : {};
}

/** { img, ours }: a 96 pixel WebP, or null when the token has no logo, and whether this site keeps the original and may take it down. Throws when a source is down. */
export async function logoOf(address) {
  const firm = await company(address), { raw, ours = false } = firm ? { raw: firm } : await own(address);
  if (!raw || !isPicture(raw)) return { img: null, ours };
  const { data, info } = await sharp(raw, { limitInputPixels: 100_000_000 }).rotate().resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha().toColourspace("srgb").timeout({ seconds: 8 }).raw().toBuffer({ resolveWithObject: true });
  // a black mark on nothing would vanish on the dark board, so it gets a white card
  let ink = 0, light = 0;
  for (let i = 0; i < data.length; i += 4) { ink += data[i + 3]; light += data[i + 3] * (0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]); }
  if (!ink) return { img: null, ours };
  const img = sharp(data, { raw: info });
  return { img: await (light / ink < 45 && ink < 96 * 96 * 255 * 0.8 ? img.flatten({ background: "#fff" }) : img).webp({ quality: 84 }).toBuffer(), ours };
}
