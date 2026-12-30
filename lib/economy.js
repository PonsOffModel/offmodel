// The economy of $OFFMODEL in numbers: our own books, the coin's own contract, and the fee rules of its pool.
// Anything that cannot be read comes back as null, and the page says so instead of guessing.
import { decodeFunctionResult, encodeFunctionData, parseAbi } from "viem";
import { DEAD } from "./burn.js";
import { FACTORY, poolsOf, read } from "./pons.js";
import { durable } from "./store.js";
import { DAILY, FREE, OPEN, OPUS, PER_BURN, PER_DAY, PRICE, TOKEN, books } from "./uses.js";
import { state as vault } from "./xmodel.js";

const MADE = 1_000_000_000; // every Pons launch makes this many, and the contract cannot make more
const abi = parseAbi([
  "function hookOf(address) view returns (address)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function launches(bytes32) view returns (bool registered, bool memecoinIsCurrency0, address memecoin, address quoteToken, address creator, address buybackCreatorRecipient, uint16 creatorTaxBps, uint16 protocolFeeShareBps, uint16 buybackBurnBps, uint16 hookFeeBps, uint16 maxInternalPriceImpactBps, bool buybackEnabled, uint64 buybackVestingSeconds)",
]);
const call = async (address, functionName, args = []) => {
  const data = await read(address, encodeFunctionData({ abi, functionName, args }));
  if (!data || data === "0x") throw new Error(`${functionName} gave no answer`);
  return decodeFunctionResult({ abi, functionName, data });
};
const whole = (raw) => Number(raw / 10n ** 18n);

/** Who gets which part of a trade, in percent. Before the launch these are the standard rules of Pons.
    Pons takes its share twice: once from the fee, and once more from the part that is set aside for buying back. */
function split({ fee = 100, pons = 3000, tax = 0, set = 0 } = {}, live = false) {
  const keep = (10_000 - pons) / 10_000, rest = fee * keep, aside = (rest * set) / 10_000, back = aside * keep;
  const part = (n) => Math.round(n * 10) / 1000;
  return { live, fee: part(fee + tax), pons: part(fee - rest + aside - back), buyback: part(back), ours: part(rest - aside + tax) };
}
/** The rules of the pool that Pons opened for our coin, and which pool that is. Anyone can open others, and those pay no fee. */
async function rules(pools) {
  const mine = pools.map((p) => p.pair).filter((id) => /^0x[0-9a-fA-F]{64}$/.test(id || "")).slice(0, 4); // the feed names a pool of this kind by its id
  if (!mine.length) return null;
  const hook = await call(FACTORY, "hookOf", [TOKEN]);
  for (const pair of mine) {
    const l = await call(hook, "launches", [pair]);
    if (l[0] && l[2].toLowerCase() === TOKEN.toLowerCase()) return { pair, split: split({ fee: l[9], pons: l[7], tax: l[6], set: l[11] ? l[8] : 0 }, true) };
  }
  return null;
}
async function supply() {
  const [now, dead] = await Promise.all([call(TOKEN, "totalSupply"), call(TOKEN, "balanceOf", [DEAD])]);
  const left = whole(now - dead);
  return { made: MADE, left, burned: Math.max(0, MADE - left) };
}
async function market() {
  const pools = await poolsOf(TOKEN);
  if (!pools.length) return null;
  const sum = (k) => Math.round(pools.reduce((n, p) => n + p[k], 0) * 100) / 100, r = await quiet("rules", rules(pools), 4500), paid = r && pools.find((p) => p.pair === r.pair);
  if (r) terms = r.split;
  return { price: pools[0].price, mc: pools[0].mc, cash: sum("cash"), vol24: sum("vol24"), taxed: paid ? paid.vol24 : null };
}

const FRESH = 30_000, SHORT = 6000, OLD = 600_000; // a complete copy, one with a hole in it, and the longest an old part may fill that hole
let kept = null, busy = null, terms = null; // `terms`: the coin's own split, once read; it is fixed at the launch
const good = {}; // the last good copy of each part
const soon = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(no, ms, new Error("too slow")))]);
const quiet = (what, p, ms = 9000) => soon(p, ms).catch((err) => { console.error(`Economy: ${what} failed`, err.message); return null; });
/** One copy for everyone. When a source is down its part comes from the last good copy, and is asked for again soon, but not by every visitor. */
export function getEconomy() {
  if (kept && Date.now() - kept.at < (kept.whole ? FRESH : SHORT)) return Promise.resolve(kept);
  return (busy ||= build().then((e) => (kept = e)).finally(() => { busy = null; }));
}
async function build() {
  const now = Date.now(), chests = quiet("chests", vault()), parts = { coin: TOKEN && market(), supply: TOKEN && supply(), book: durable && books() }, out = {};
  let since = now, full = true;
  await Promise.all(Object.entries(parts).map(async ([name, p]) => {
    out[name] = p ? await quiet(name, p) : null;
    if (out[name]) good[name] = { at: now, part: out[name] };
    else if (p) {
      full = false;
      if (good[name] && now - good[name].at < OLD) { out[name] = good[name].part; since = Math.min(since, good[name].at); }
    }
  }));
  const { coin, supply: chain, book } = out;
  const v = await chests, chest = v && { open: v.open, burn: v.price, count: v.chests, burned: v.burned, fee: v.fee };
  if (TOKEN && !terms) full = false;
  return {
    at: now, whole: full, since, // when the oldest part was read
    token: TOKEN, open: OPEN, offer: { chests: chest, burn: PRICE, answers: PER_BURN, opus: OPUS, free: FREE, daily: DAILY, pool: PER_DAY },
    split: TOKEN ? terms : split(), // never the standard rules for a coin that may have others
    supply: chain, coin, ledger: durable,
    book: book && { since: book.since, answers: book.answers, bought: book.bought, burns: book.burns, burned: book.burned, given: Math.min(book.given, PER_DAY), each: book.answers ? book.micros / book.answers / 1e6 : null, days: book.days, last: book.last },
  };
}
