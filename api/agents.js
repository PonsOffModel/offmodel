import { getAgents } from "../lib/agents.js";

// Open to other sites, like the board.
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") return res.status(405).json({ error: "GET only" });
  try {
    const list = await getAgents();
    res.setHeader("Cache-Control", "public, max-age=30");
    res.setHeader("Vercel-CDN-Cache-Control", "max-age=120, stale-while-revalidate=600");
    return res.status(200).json(list);
  } catch (err) {
    console.error("Agents failed", err?.message);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "The chain or the price feed is not answering" });
  }
}
