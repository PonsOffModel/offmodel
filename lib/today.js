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
  half: async () => { const b = await board(); let sum = 0, k = 0; while (k < b.tops.length && sum < b.cash / 2) sum += b.tops[k++]; return k > 20 ? null : `Half of all the real money in the last 24 hours of Pons launches sits in ${k === 1 ? "one single coin" : `${k} coins`}.\n\n${n(b.launches)} were launched.`; },
  hour: async () => {
    const b = await board(), k = b.rate?.at(-1);
    if (!k || b.hours !== 24) return null;
    return k > 12 ? `In the last hour, ${k} new coins were launched on Pons.\n\nFive minutes of reading for each of them would take you ${k * 5} minutes. The next hour has already started.` : `Only ${k} new ${k === 1 ? "coin was" : "coins were"} launched on Pons in the last hour.\n\nFor once you could read about every single one and still have time for tea.`;
  },
  shares: async () => { const b = await board(), k = (b.stocks || []).reduce((x, s) => x + (s.paired || 0), 0); return k < 5 ? null : `${k} of the ${n(b.launches)} coins launched on Pons in the last 24 hours are traded against a tokenized stock.\n\nThat gives you two charts to worry about for the price of one.`; },
  // the last hour of 31 December and the first day of the new year, both in UTC
  eve: async () => { const m = Math.round((Date.UTC(new Date().getUTCFullYear() + 1, 0, 1) - Date.now()) / 60_000); if (m > 60 || m < 2) return null; const b = await board(); return `The last ${m} minutes of ${new Date().getUTCFullYear()}, UTC.\n\nPons over the past 24 hours: ${n(b.launches)} coins launched, ${n(b.traded)} of them found a buyer, ${usd(b.cash)} of real money in all their pools.\n\nThe robot keeps counting through the fireworks.`; },
  year: async () => {
    const b = await board(), y = new Date().getUTCFullYear(), h = Math.round((Date.now() - Date.UTC(y, 0, 1)) / 3_600_000);
    if (!b.year || h < 1 || !b.year.traded) return null;
    return `${y} is ${h === 1 ? "one hour" : `${h} hours`} old, by UTC.\n\nCoins launched on Pons this year: ${n(b.year.launches)}\nTraded at least once: ${n(b.year.traded)}\nReal money in their pools: ${usd(b.year.cash)}\n\nWe start counting at zero like everybody else.`;
  },
  deck: async () => {
    const s = await state();
    if (!s?.open) return null;
    const gold = s.left?.at?.(-1);
    if (s.rest === 1000) return "All 1,000 cards are still inside the chests, all ten Legendary ones included.\n\nNobody has drawn the first one yet. The odds are exactly what they were in the first minute.";
    return `${n(1000 - s.rest)} of 1,000 xMODEL cards are out. ${n(s.rest)} are still inside${Number.isInteger(gold) ? `, ${gold} of them Legendary` : ""}.\n\nRead from the contract just now, like everything on the page.`;
  },
};
