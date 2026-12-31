// Live Pons data. Launches are read from the official v3 factory on Robinhood Chain,
// prices and trades from DexScreener. No key is needed for either.
export const FACTORY = "0x134216dE473810945cD63d6c874e7a5c42E64ced"; // docs.ponsfamily.com/v3/contracts
const LAUNCHED = "0x842c5bda411a0e2bd89d5c6ff6127908991b5ace838b8ffea29341800846f331"; // TokenLaunchedInstant
export const PONS_TOKEN = "0x39dBED3a2bd333467115dE45665cC57F813C4571";
const DEX = "https://api.dexscreener.com";
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

// The official node serves a whole day in one call; the fallback only 2,000 blocks at a time.
const NODES = [
  ...(process.env.ROBINHOOD_RPC ? [{ url: process.env.ROBINHOOD_RPC, step: Number(process.env.ROBINHOOD_RPC_STEP) || 1_000_000, hours: 24 }] : []),
  { url: "https://rpc.mainnet.chain.robinhood.com", step: 1_000_000, hours: 24 },
  { url: "https://robinhood.daybreak-rpc.network", step: 2000, hours: 2, lanes: 4, stranger: true },
];
const MAX_PRICED = 1500;
const TTL = 45_000;

const hex = (n) => `0x${n.toString(16)}`;
const num = (v) => (Number.isFinite(+v) ? +v : 0);
const addr = (topic) => `0x${topic.slice(26)}`;
/** Token names are written by strangers: keep letters and digits, drop everything that could pose as markup or instructions. */
export const tame = (s, n = 24) => [...String(s ?? "").normalize("NFKC").replace(/[^\p{L}\p{N}$ ._-]/gu, "").replace(/\s+/g, " ").trim()].slice(0, n).join("") || "unnamed";

async function getJson(url, init, ms) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return res.json();
}
async function rpc(url, method, params, ms = 8000, blank = false) {
  const j = await getJson(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }, ms);
  if (j.error || (j.result == null && !blank)) throw Object.assign(new Error(`${method}: ${j.error?.message || "empty"}`), { data: j.error?.data });
  return j.result;
}
export async function pool(items, size, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function logsBetween(url, a, b) {
  const ask = () => rpc(url, "eth_getLogs", [{ address: FACTORY, topics: [LAUNCHED], fromBlock: hex(a), toBlock: hex(b) }]);
  for (const pause of [700, 1800]) {
    try { return await ask(); } catch (err) { if (!/ 429$/.test(err.message)) throw err; }
    await wait(pause + Math.random() * 400);
  }
  return ask();
}
let seen = { url: "", top: 0, list: [] }; // launches already read, so a refresh only asks for new blocks
async function launchesFrom({ url, step, hours, lanes = 6 }) {
  const head = await rpc(url, "eth_getBlockByNumber", ["latest", false], 3500);
  const top = parseInt(head.number, 16), now = parseInt(head.timestamp, 16);
  const past = await rpc(url, "eth_getBlockByNumber", [hex(top - 100_000), false]);
  const pace = (now - parseInt(past.timestamp, 16)) / 100_000; // seconds per block
  // blocks do not come evenly over a day, so a long window starts a little early; the times below trim it
  const floor = top - Math.floor((hours * 3600 * (hours > 2 ? 1.15 : 1)) / pace), known = seen.url === url && seen.top > floor;
  const from = known ? seen.top + 1 : floor, ranges = [];
  for (let to = top; to >= from; to -= step) ranges.push([Math.max(to - step + 1, from), to]);
  const logs = (await pool(ranges, lanes, ([a, b]) => logsBetween(url, a, b))).flat();
  const fresh = logs.map((l) => {
    const block = parseInt(l.blockNumber, 16);
    return { a: addr(l.topics[1]), born: (l.blockTimestamp ? parseInt(l.blockTimestamp, 16) : Math.round(now - (top - block) * pace)) * 1000 };
  });
  const list = [...fresh, ...(known ? seen.list : [])].filter((l) => l.born >= (now - hours * 3600) * 1000).sort((x, y) => y.born - x.born);
  seen = { url, top: Math.max(top, known ? seen.top : 0), list };
  return { list, hours, now: now * 1000 };
}
const failedAt = new Map();
/** The best node first. One that just failed waits five minutes, then gets its place back. */
function nodes() {
  const rest = NODES.filter((n) => Date.now() - (failedAt.get(n) || 0) < 300_000);
  return [...NODES.filter((n) => !rest.includes(n)), ...rest];
}
async function launches() {
  let last;
  for (const node of nodes()) {
    try {
      const out = await launchesFrom(node);
      failedAt.delete(node);
      return out;
    } catch (err) { last = err; failedAt.set(node, Date.now()); }
  }
  throw last;
}

const sig = (x) => 1 / (1 + Math.exp(-x));
/** value squashed through a sigmoid on a log scale: half marks at `mid`, about 90% at mid x `spread` */
export const squash = (v, mid, spread) => (v > 0 ? sig((Math.log(v / mid) / Math.log(spread)) * 2.2) : 0);

/** Arithmetic on public numbers. It describes the last hour; it does not predict the next one. */
export function score(r) {
  const h1 = r.b1 + r.s1, turnover = r.cash > 0 ? r.vol1 / r.cash : 0, buys = h1 ? r.b1 / h1 : 0;
  const parts = {
    cash: 30 * squash(r.cash, 1500, 6),
    trades: 25 * squash(h1, 40, 5),
    balance: h1 >= 5 ? 20 * Math.max(0, 1 - Math.abs(buys - 0.6) / 0.4) : 0,
    turnover: 15 * squash(turnover, 1, 4) * (turnover > 25 ? 0.3 : 1),
    age: 10 * squash(r.ageMin, 30, 4),
  };
  const flags = [];
  if (r.cash < 100) flags.push(r.vol24 > 1000 ? "the money has left the pool" : "almost no money in the pool");
  else if (r.cash < 500) flags.push("under $500 in the pool");
  if (h1 >= 10 && Math.abs(r.b1 - r.s1) <= Math.max(1, h1 * 0.04) && (Math.abs(r.ch[1]) < 3 || r.cash < 50)) flags.push("trades cancel out, likely one bot");
  if (h1 >= 8 && (buys > 0.93 || buys < 0.15)) flags.push(buys > 0.5 ? "almost nobody has sold" : "almost everyone is selling");
  if (r.ageMin < 10) flags.push("under 10 minutes old");
  if (r.ch[1] < -40) flags.push("down over 40% in an hour");
  let total = Object.values(parts).reduce((a, b) => a + b, 0);
  if (flags.some((f) => f.startsWith("trades cancel"))) total *= 0.35;
  if (r.cash < 100) total *= 0.35;
  for (const k of Object.keys(parts)) parts[k] = Math.round(parts[k]);
  return { score: Math.round(total), parts, flags };
}

function row(p, born) {
  const native = num(p.priceNative), usd = num(p.priceUsd), t = p.txns || {}, ch = p.priceChange || {};
  const quoteUsd = native > 0 ? usd / native : 0;
  const at = born || num(p.pairCreatedAt) || null; // the feed does not always know when a pool opened
  return {
    a: p.baseToken.address, pair: p.pairAddress, sym: tame(p.baseToken.symbol, 14), name: tame(p.baseToken.name, 32), quote: tame(p.quoteToken?.symbol, 10),
    price: usd, mc: num(p.marketCap ?? p.fdv),
    // The quote side only. A new Pons pool opens with about $7,500 of "liquidity" that is all token and no money.
    cash: Math.round(num(p.liquidity?.quote) * quoteUsd * 100) / 100,
    vol1: num(p.volume?.h1), vol24: num(p.volume?.h24), b1: num(t.h1?.buys), s1: num(t.h1?.sells), b24: num(t.h24?.buys), s24: num(t.h24?.sells),
    ch: [num(ch.m5), num(ch.h1), num(ch.h6), num(ch.h24)], born: at, ageMin: at && Math.max(0, Math.round((Date.now() - at) / 60_000)),
  };
}
const best = (pairs) => pairs.reduce((a, b) => (num(b.liquidity?.usd) + num(b.volume?.h24) > num(a?.liquidity?.usd) + num(a?.volume?.h24) || !a ? b : a), null);
async function pairsOf(addresses) {
  const groups = [];
  for (let i = 0; i < addresses.length; i += 30) groups.push(addresses.slice(i, i + 30));
  let failed = 0;
  const lists = await pool(groups, 8, (g) => getJson(`${DEX}/tokens/v1/robinhood/${g.join(",")}`, {}, 8000).catch(() => { failed++; return []; }));
  if (groups.length && failed === groups.length) throw new Error("DexScreener did not answer");
  const by = new Map();
  for (const p of lists.flat()) {
    if (p?.chainId !== "robinhood" || !ADDRESS.test(p.baseToken?.address || "")) continue;
    const k = p.baseToken.address.toLowerCase();
    by.set(k, [...(by.get(k) || []), p]);
  }
  return { by, failed: failed * 30 };
}

/** What the price feed says about each of these tokens. One that nobody has traded yet is missing. */
export async function quotes(addresses) {
  const { by } = await pairsOf(addresses);
  return new Map([...by].map(([a, pairs]) => [a, row(best(pairs))]));
}

/** Pairs on this chain whose name or ticker matches. The feed returns at most 30 per search, over all chains. */
export async function search(what) {
  const j = await getJson(`${DEX}/latest/dex/search?q=${encodeURIComponent(what)}`, {}, 6000);
  return (j.pairs || []).filter((p) => p.chainId === "robinhood" && ADDRESS.test(p.baseToken?.address || ""));
}
const ETH = "0x0000000000000000000000000000000000000000", WETH = "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73", USDG = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168";
/** Every pool of one token against money we trust, the richest first. */
export async function poolsOf(address) {
  const [list, ok] = await Promise.all([getJson(`${DEX}/token-pairs/v1/robinhood/${address}`, {}, 8000), quoteAssets().catch(() => [])]);
  const real = new Set([ETH, WETH, USDG, ...ok.map((q) => q.pair_token)].map((a) => a.toLowerCase()));
  return list.filter((p) => p.chainId === "robinhood" && p.baseToken?.address?.toLowerCase() === address.toLowerCase() && real.has(p.quoteToken?.address?.toLowerCase())).map((p) => row(p)).sort((x, y) => y.cash - x.cash);
}
/** One token with its pools added up. The batch call above names a single pool per token, and not always
    the busiest. Only pools against ETH, USDG and Pons' approved assets count: a made-up partner token
    can show any amount of "money". Price and price changes come from the pool with the most in it. */
export async function whole(address) {
  const pools = await poolsOf(address);
  if (!pools.length) return null;
  const r = { ...pools[0], pools: pools.length };
  for (const k of ["cash", "vol1", "vol24", "b1", "s1", "b24", "s24"]) r[k] = Math.round(pools.reduce((n, p) => n + p[k], 0) * 100) / 100;
  const born = pools.map((p) => p.born).filter(Boolean);
  if (born.length) { r.born = Math.min(...born); r.ageMin = Math.max(0, Math.round((Date.now() - r.born) / 60_000)); }
  return r;
}
/** One token by address or ticker, wherever it was launched on the chain. */
export async function lookup(what) {
  if (ADDRESS.test(what)) return whole(what);
  const hits = (await search(what)).filter((p) => p.baseToken.symbol?.toLowerCase() === what.toLowerCase());
  const p = best(hits);
  if (!p) return null;
  const r = (await whole(p.baseToken.address)) || row(p);
  return { ...r, twins: new Set(hits.map((h) => h.baseToken.address)).size - 1 };
}

const ASSETS = "https://launchapi.ponsfamily.com/v1/quote-assets";
let assets = null, assetsTill = 0;
/** Every asset Pons lets a launch pair with, from its own public list. */
async function quoteAssets() {
  if (assets && Date.now() < assetsTill) return assets;
  try {
    const { quote_assets: all } = await getJson(ASSETS, {}, 6000);
    const list = all.filter((q) => ADDRESS.test(q.pair_token));
    if (!list.length) throw new Error("the asset list is empty");
    assets = list;
    assetsTill = Date.now() + 3_600_000;
  } catch (err) {
    if (!assets) throw err;
    assetsTill = Date.now() + 300_000;
  }
  return assets;
}
/** The tokenized stocks and funds among them. */
export async function stockList() {
  return (await quoteAssets()).filter((q) => /• Robi/.test(q.name)).map((q) => ({ a: q.pair_token, sym: tame(q.symbol, 10), name: q.name.split("•")[0].replace(/,? (Class|American|Common) .*$/, "").replace(/[<>"`]/g, "").trim().slice(0, 48) }));
}
async function stocks() {
  const list = await stockList(), { by } = await pairsOf(list.map((s) => s.a));
  return list.flatMap((s) => {
    const p = best(by.get(s.a.toLowerCase()) || []);
    return p ? [{ ...row(p), ...s, stock: true, paired: 0 }] : [];
  }).sort((x, y) => y.vol24 - x.vol24);
}

async function build() {
  const mine = ADDRESS.test(process.env.OFFMODEL_TOKEN || "") ? process.env.OFFMODEL_TOKEN : null;
  const { list, hours, now } = await launches();
  const born = new Map(list.map((l) => [l.a.toLowerCase(), l.born]));
  const priced = list.slice(0, MAX_PRICED);
  const side = stocks().catch((err) => { console.error("Stocks failed", err.message); return null; });
  // these two trade in many pools, so they get the full count
  const full = Promise.all([PONS_TOKEN, mine].map((a) => a && whole(a).catch(() => null)));
  const { by, failed } = await pairsOf([...new Set([PONS_TOKEN, ...(mine ? [mine] : []), ...priced.map((l) => l.a)])]);
  const get = (a) => { const p = best(by.get(a.toLowerCase()) || []); return p ? row(p, born.get(a.toLowerCase())) : null; };

  const rows = priced.map((l) => get(l.a)).filter((r) => r && r.b24 + r.s24 > 0 && r.a.toLowerCase() !== mine?.toLowerCase());
  for (const r of rows) {
    Object.assign(r, score(r));
    if (/^\$?offmodel$/i.test(r.sym)) { r.flags.unshift("copies our name, not our token"); r.score = 0; }
  }
  rows.sort((x, y) => y.score - x.score || y.vol1 - x.vol1);
  rows.filter((r) => r.b1 + r.s1 >= 5 && r.cash >= 100 && r.score > 0).slice(0, 10).forEach((r, i) => { r.rank = i + 1; });

  const bins = 24, size = (hours * 3_600_000) / bins, rate = Array(bins).fill(0);
  for (const l of list) { const k = bins - 1 - Math.floor((now - l.born) / size); if (k >= 0 && k < bins) rate[k]++; }
  const keep = new Set([...rows.slice(0, 100), ...[...rows].sort((x, y) => y.born - x.born).slice(0, 60), ...[...rows].sort((x, y) => y.vol1 - x.vol1).slice(0, 60), ...[...rows].sort((x, y) => y.cash - x.cash).slice(0, 20)]);
  const [ponsAll, ownAll] = await full, own = ownAll || (mine ? get(mine) : null);
  const shares = await side, tally = new Map();
  for (const l of priced) {
    const q = best(by.get(l.a.toLowerCase()) || [])?.quoteToken?.address?.toLowerCase();
    if (q) tally.set(q, (tally.get(q) || 0) + 1);
  }
  for (const s of shares || []) s.paired = tally.get(s.a.toLowerCase()) || 0;
  // the coins of this year, as long as the whole year lies inside the window: only on its first day
  const jan1 = Date.UTC(new Date(now).getUTCFullYear(), 0, 1), fresh = now - jan1 < hours * 3_600_000 ? rows.filter((r) => r.born >= jan1) : null;
  return {
    ...(fresh ? { year: { launches: list.filter((l) => l.born >= jan1).length, traded: fresh.length, cash: Math.round(fresh.reduce((s, r) => s + r.cash, 0)) } } : {}),
    at: Date.now(), hours, launches: list.length, rate, priced: priced.length, missed: Math.min(failed, priced.length), traded: rows.length,
    cash: Math.round(rows.reduce((s, r) => s + r.cash, 0)), vol1: Math.round(rows.reduce((s, r) => s + r.vol1, 0)),
    pons: ponsAll || get(PONS_TOKEN),
    ours: { sym: "OFFMODEL", token: mine, ...(own ? { ...own, ...score(own), sym: "OFFMODEL" } : {}) },
    rows: rows.filter((r) => keep.has(r)), // the best 100, the newest 60, the busiest 60 and the 20 with the most money
    stocks: shares, // null when Pons or the price feed did not answer
  };
}

let memo = null, busy = null;
export async function getBoard() {
  if (memo && Date.now() - memo.at < TTL) return memo;
  busy ||= build().then((b) => (memo = b)).finally(() => { busy = null; });
  // a stale board beats no board, for ten minutes
  return busy.catch((err) => { if (memo && Date.now() - memo.at < 600_000) return memo; throw err; });
}

/** Any question to the chain, moving to the next node when one fails. null means the chain has no answer yet.
    `sure` leaves out the node run by a third party, for answers that are worth something. */
export async function ask(method, params, { ms = 5000, sure = false } = {}) {
  let last;
  for (const node of nodes().filter((n) => !sure || !n.stranger)) {
    for (const pause of [0, 600, 1500]) {
      if (pause) await wait(pause + Math.random() * 500);
      try {
        return await rpc(node.url, method, params, ms, true);
      } catch (err) {
        last = err;
        if (/revert/i.test(err.message)) throw err;
        if (!/ 429$/.test(err.message)) { failedAt.set(node, Date.now()); break; }
      }
    }
  }
  throw last;
}
/** One contract read, or null when the contract refuses it. `from` matters to functions that look at who is asking. */
export async function read(to, data, from, how) {
  try { return await ask("eth_call", [{ to, data, ...(from ? { from } : {}) }, "latest"], how); } catch (err) { if (/revert/i.test(err.message)) return null; throw err; }
}
