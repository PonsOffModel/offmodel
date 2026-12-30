import { getBoard } from "../lib/pons.js";
import { inspect } from "../lib/agents.js";

// GET /api/pons is the board; GET /api/pons?q=<ticker or address> looks one token up on the whole chain.
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*"); // public numbers, documented on the developers page
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  const q = new URL(req.url, "http://localhost").searchParams.get("q")?.trim().replace(/^\$/, "");
  // the edge keeps one copy for everyone, so visitors never multiply the upstream calls
  const keep = () => { res.setHeader("Cache-Control", "public, max-age=15"); res.setHeader("Vercel-CDN-Cache-Control", "max-age=45, stale-while-revalidate=120"); };
  try {
    if (q !== undefined) {
      if (!/^(0x[0-9a-fA-F]{40}|[\p{L}\p{N}._-]{1,20})$/u.test(q)) return res.status(400).json({ error: "Pass ?q=<ticker or token address>" });
      const token = await inspect(q);
      keep();
      return token ? res.status(200).json({ at: Date.now(), token }) : res.status(404).json({ error: "The price feed knows no trading pool for that on Robinhood Chain" });
    }
    const board = await getBoard();
    keep();
    return res.status(200).json(board);
  } catch (err) {
    console.error("Pons board failed", err?.message);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "The chain or the price feed did not answer" });
  }
}
