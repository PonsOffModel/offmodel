// Burns of $OFFMODEL, read from the chain. The visitor's own wallet signs and sends them; this only checks what happened.
import { PRICE, PER_BURN, TOKEN } from "./uses.js";
import { ask } from "./pons.js";
import { PAID, XMODEL, spentOnChests } from "./xmodel.js";

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
export const DEAD = "0x000000000000000000000000000000000000dead";
const GONE = new Set([`0x${"0".repeat(40)}`, DEAD]); // burn() sends to zero; coins without burn() go to the dead address
const UNIT = 10n ** 18n, STEP = BigInt(PRICE) * UNIT;
const CONFIRMATIONS = 20; // about three seconds
const who = (topic) => `0x${topic.slice(26)}`.toLowerCase();
const pad = (a) => `0x${a.slice(2).toLowerCase().padStart(64, "0")}`;

export const answersFor = (raw) => Number(raw / STEP) * PER_BURN;
/** What `wallet` burned in one transaction. Only the token's own Transfer events count, never the call data. */
export async function burnIn(hash, wallet, top) {
  const [r, head] = await Promise.all([ask("eth_getTransactionReceipt", [hash], { sure: true }), top || ask("eth_blockNumber", [], { sure: true })]);
  if (!r || !r.blockNumber || BigInt(head) - BigInt(r.blockNumber) < CONFIRMATIONS) return { state: "pending" };
  if (r.transactionHash.toLowerCase() !== hash.toLowerCase()) throw new Error("the node answered about another transaction");
  if (r.status !== "0x1") return { state: "failed" };
  const all = r.logs.filter((l) => l.address.toLowerCase() === TOKEN.toLowerCase() && l.topics.length === 3 && l.topics[0] === TRANSFER && who(l.topics[1]) === wallet && GONE.has(who(l.topics[2]))).reduce((n, l) => n + BigInt(l.data), 0n) - spentOnChests(r.logs, wallet), raw = all > 0n ? all : 0n; // what bought chests buys no answers
  // the day it burned, for the records; a burn whose day cannot be read still counts
  const at = raw >= STEP ? await ask("eth_getBlockByNumber", [r.blockNumber, false], { ms: 2500 }).then((b) => Number(b.timestamp) * 1000 || null).catch(() => null) : null;
  return { state: "done", hash: hash.toLowerCase(), tokens: Number(raw / UNIT), answers: answersFor(raw), at };
}
/** Transactions of the last two weeks in which `wallet` burned enough to count, for a page that closed too early.
    The node allows ten million blocks in one question, a little under two weeks, and only when no topic has alternatives. */
export async function pastBurns(wallet) {
  const top = Number(await ask("eth_blockNumber", [], { sure: true })), SPAN = 9_800_000;
  const spans = [[top - SPAN, "latest"], [top - 2 * SPAN, top - SPAN - 1]].filter(([, to]) => to === "latest" || to > 0).map(([from, to]) => ({ fromBlock: `0x${Math.max(1, from).toString(16)}`, toBlock: to === "latest" ? to : `0x${to.toString(16)}` }));
  const lists = await Promise.all([...GONE].flatMap((to) => spans.map((span) => ask("eth_getLogs", [{ address: TOKEN, topics: [TRANSFER, pad(wallet), pad(to)], ...span }], { sure: true, ms: 9000 }))));
  const sums = new Map();
  const chests = XMODEL ? (await Promise.all(spans.map((span) => ask("eth_getLogs", [{ address: XMODEL, topics: [PAID, pad(wallet)], ...span }], { sure: true, ms: 9000 })))).flat().filter(Boolean) : [];
  for (const l of lists.flat()) if (l) { const h = l.transactionHash.toLowerCase(), was = sums.get(h); sums.set(h, { raw: (was?.raw || 0n) + BigInt(l.data), at: Number(l.blockNumber) }); }
  for (const l of chests) { const s = sums.get(l.transactionHash.toLowerCase()); if (s) s.raw -= spentOnChests([l], wallet); }
  return { top, hashes: [...sums].filter(([, s]) => s.raw >= STEP).sort(([, x], [, y]) => y.at - x.at).slice(0, 40).map(([h]) => h) };
}
