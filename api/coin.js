import { NAME, picture } from "../lib/picture.js";
import { limiter } from "../lib/limit.js";
import { network } from "../lib/session.js";

const limited = limiter(300, 60_000);
const near = new Map(); // pictures this instance has read already, the latest last

// GET /coin/<name>: the picture of a coin launched here. The address stands in the coin's contract, so it must keep working.
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).json({ error: "GET only" });
  const url = new URL(req.url, "http://localhost"), name = url.searchParams.get("name") || url.pathname.split("/").pop();
  const none = () => { res.setHeader("Cache-Control", "public, max-age=30"); res.setHeader("Vercel-CDN-Cache-Control", "max-age=30"); return res.status(404).json({ error: "No such picture" }); };
  if (!NAME.test(name)) return none();
  if ([...url.searchParams.keys()].some((k) => k !== "name") || new Set(url.searchParams.getAll("name")).size > 1) { // every other spelling of the address would be read and kept once more
    res.setHeader("Location", `/coin/${name}`);
    return res.status(308).end();
  }
  try {
    let p = near.get(name);
    if (!p || Date.now() > p.until) {
      near.delete(name);
      if (limited(network(req))) { res.setHeader("Cache-Control", "no-store"); return res.status(429).json({ error: "Too many pictures at once. Wait a minute." }); }
      p = await picture(name);
      if (!p) return none();
      p.until = Date.now() + p.fresh * 1000;
      near.set(name, p);
      if (near.size > 100) near.delete(near.keys().next().value);
    }
    res.setHeader("Content-Type", p.type);
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    const left = Math.max(1, Math.round((p.until - Date.now()) / 1000)); // it never changes, but it can be taken down
    res.setHeader("Cache-Control", `public, max-age=${left}`);
    res.setHeader("Vercel-CDN-Cache-Control", `max-age=${left}`);
    res.status(200);
    return res.end(req.method === "HEAD" ? undefined : p.data);
  } catch (err) {
    console.error("Picture failed", err?.message);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "The picture shelf did not answer" });
  }
}
