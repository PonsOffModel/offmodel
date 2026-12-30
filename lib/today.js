// Posts whose numbers are read at the moment they go out. Each returns the text, or null when there is nothing true to say.
import { getBoard } from "./pons.js";
import { state } from "./xmodel.js";

const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`, pct = (a, b) => Math.round((a / b) * 100), n = (x) => Number(x).toLocaleString("en-US");
const total = (a, k) => a.slice(0, k).reduce((x, y) => x + y, 0);
async function board() {
  const b = await getBoard();
  if (!b || b.missed || b.priced < b.launches || b.launches < 50 || !b.cash) throw new Error("the board is not whole right now");
  return { ...b, never: b.launches - b.traded, tops: b.rows.map((r) => r.cash || 0).sort((x, y) => y - x) };
}

export const TODAY = {
  pulse: async () => { const b = await board(); return `Pons, last 24 hours:\n\n${n(b.launches)} coins launched\n${n(b.traded)} ever traded\n${usd(b.cash)} of real money in all their pools together\n\nCounted from the chain just now.`; },
  never: async () => { const b = await board(); return `${n(b.never)} of the coins launched on Pons in the last 24 hours have never been traded. Not once.\n\nThat is ${pct(b.never, b.launches)}% of them. The robot counts them so you don't have to.`; },
  biggest: async () => { const b = await board(); return `The fullest pool among the last 24 hours of Pons launches holds ${usd(b.tops[0])}.\n\nThat is ${pct(b.tops[0], b.cash)}% of all the real money in ${n(b.launches)} coins.`; },
  thousand: async () => { const b = await board(), k = b.tops.filter((x) => x >= 1000).length; return `${n(b.launches)} coins launched on Pons in the last 24 hours.\n\nWith at least $1,000 of real money in the pool right now: ${k}.`; },
  waves: async () => { const b = await board(), r = b.rate; return r?.length ? `Launches on Pons come in waves.\n\nBusiest hour of the last 24: ${Math.max(...r)} new coins\nQuietest: ${Math.min(...r)}\n\nThe robot was awake for both.` : null; },
  minutes: async () => { const b = await board(); return `Over the last 24 hours, a new coin was launched on Pons every ${(1440 / b.launches).toFixed(1).replace(/\.0$/, "")} minutes on average.\n\nBy the time you have read its name, the next one is on its way.`; },
  ten: async () => { const b = await board(); return `Take every coin launched on Pons in the last 24 hours and add up the real money in the pools.\n\nThe ten fullest hold ${pct(total(b.tops, 10), b.cash)}% of it. The other ${n(b.launches - 10)} share the rest.`; },
  each: async () => { const b = await board(); return `If you split today's real money on Pons evenly between the ${n(b.traded)} new coins that found a buyer, each would hold ${usd(b.cash / b.traded)}.\n\nIt is never split evenly.`; },
  deck: async () => {
    const s = await state();
    if (!s?.open) return null;
    const gold = s.left?.at?.(-1);
    if (s.rest === 1000) return "All 1,000 cards are still inside the chests, all ten Legendary ones included.\n\nNobody has drawn the first one yet. The odds are exactly what they were in the first minute.";
    return `${n(1000 - s.rest)} of 1,000 xMODEL cards are out. ${n(s.rest)} are still inside${Number.isInteger(gold) ? `, ${gold} of them Legendary` : ""}.\n\nRead from the contract just now, like everything on the page.`;
  },
};
