// The coins this site lists that sit in one wallet, dearest first.
import { getAgents, many } from "./agents.js";
import { getBoard } from "./pons.js";
import { TOKEN } from "./uses.js";

const word = (a) => a.slice(2).toLowerCase().padStart(64, "0");
/** Raw units to coins. Every coin Pons launches has 18 decimals. */
export const coins = (hex) => (hex && hex !== "0x" ? Number(BigInt(hex.startsWith("0x") ? hex : `0x${hex}`) / 10n ** 12n) / 1e6 : 0);
export async function holdings(w) {
  const [board, agents] = await Promise.all([getBoard().catch(() => null), getAgents().catch(() => null)]);
  if (!board && !agents) return null;
  const list = new Map([...(board?.rows || []), ...(agents?.rows || []), ...(board?.pons ? [board.pons] : [])].map((r) => [r.a.toLowerCase(), r]));
  if (TOKEN) list.delete(TOKEN.toLowerCase());
  const all = [...list.values()], out = [];
  for (let i = 0; i < all.length; i += 120) {
    const some = all.slice(i, i + 120), sums = await many(some.map((r) => [r.a, `70a08231${word(w)}`]));
    some.forEach((r, k) => { const n = coins(sums[k]); if (n > 0) out.push({ a: r.a, sym: r.sym, amount: n, value: n * r.price, cash: r.cash }); });
  }
  return out.sort((x, y) => y.value - x.value).slice(0, 50);
}
