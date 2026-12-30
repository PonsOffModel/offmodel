import sharp from "sharp";
import { H, SUPPLY, TIERS, W, deck, flat, tierOf, traits } from "../src/card.js";
import { limiter } from "../lib/limit.js";
import { network } from "../lib/session.js";

const SITE = "https://offmodel.si", limited = limiter(240, 60_000), near = new Map();

// GET /x/<number>: the card in words, as wallets and marketplaces ask for it. /x/<number>.png: its picture. /x/0: the collection.
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).json({ error: "GET only" });
  const url = new URL(req.url, "http://localhost"), name = url.searchParams.get("name") || url.pathname.split("/").pop(), m = /^(0|[1-9]\d{0,3})(\.png)?$/.exec(name), id = Number(m?.[1]);
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.setHeader("Vercel-CDN-Cache-Control", "max-age=86400");
  if (!m || id > SUPPLY) return res.status(404).json({ error: "No such card" });
  if (m[2]) {
    let png = near.get(id);
    if (!png) {
      if (limited(network(req))) { res.setHeader("Cache-Control", "no-store"); res.setHeader("Vercel-CDN-Cache-Control", "no-store"); return res.status(429).json({ error: "Too many pictures at once. Wait a minute." }); }
      png = await sharp(Buffer.from(flat(id || 1).buffer), { raw: { width: W, height: H, channels: 4 } }).resize(W * 5, H * 5, { kernel: "nearest" }).png({ palette: true, compressionLevel: 9 }).toBuffer();
      near.set(id, png);
      if (near.size > 60) near.delete(near.keys().next().value);
    }
    res.setHeader("Content-Type", "image/png");
    res.status(200);
    return res.end(req.method === "HEAD" ? undefined : png);
  }
  if (!id) return res.status(200).json({ name: "xMODEL", symbol: "xMODEL", description: `${SUPPLY.toLocaleString("en-US")} robot heads from OFFMODEL, drawn from chests that cost burned $OFFMODEL. Legendary cards can also be bought directly. ${TIERS.map((t) => `${t.count} ${t.name}`).join(", ")}.`, image: `${SITE}/x/1.png`, external_link: `${SITE}/market` });
  const c = deck()[id];
  return res.status(200).json({ name: `${c.name} #${id}`, description: `${TIERS[tierOf(id)].name} xMODEL card, one of ${TIERS[tierOf(id)].count}. Staked on offmodel.si it gives free answers from OFFMODEL.`, image: `${SITE}/x/${id}.png`, external_url: `${SITE}/market#${id}`, attributes: traits(id).map(([trait_type, value]) => ({ trait_type, value })) });
}
