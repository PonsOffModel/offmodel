// xMODEL on the chain: what Model NFT, the market and the staking pages show, and the transactions they ask a wallet
// to sign. Everything is read from the contract. Nothing here holds a key, and nothing here can mint, move or open anything.
import { decodeAbiParameters, decodeFunctionResult, encodeAbiParameters, encodeFunctionData, encodeEventTopics, keccak256, parseAbi, toFunctionSelector } from "viem";
import { SUPPLY, TIERS, tierOf } from "../src/card.js";
import { many } from "./agents.js";
import { ask, read } from "./pons.js";
import { durable, script } from "./store.js";
import { OPEN, TOKEN } from "./uses.js";

export const XMODEL = /^0x[0-9a-fA-F]{40}$/.test(process.env.XMODEL_ADDRESS || "") ? process.env.XMODEL_ADDRESS : null;
export const LIVE = Boolean(TOKEN && XMODEL);
export const PRICE = 100_000, CHESTS = 5; // what the site says before the contract is there to be asked
export const LEGENDARY = "2000000000000000000"; // wei for a Legendary straight out of the chests, until the contract can be asked
export const STAKE = 5, WEEK = 7 * 86_400; // answers for each staked card, and how often
const SURE = { sure: true, ms: 9000 };

export const abi = parseAbi([
  "struct Proof { uint64 round; uint256 x; uint256 y; }",
  "function pay(uint256 times, uint256 most, uint256 gone, Proof[] proofs) returns (uint256)",
  "function open(uint256 most, Proof[] proofs) returns (uint256)",
  "function luck(uint256 round) view returns (bytes32)",
  "function stake(uint256[] ids)", "function unstake(uint256[] ids)",
  "function sell(uint256 id, uint128 ask)", "function buy(uint256 id) payable",
  "function takeLegendary(uint256 id, Proof[] proofs) payable", "function treasury() view returns (address)",
  "function vault() view returns (uint256 price, uint256 sold, uint256 minted, uint256 head, uint256 orders, uint256 clock, uint256 taken, uint256 legendary)",
  "function coming() view returns (uint256 price, uint256 at)",
  "function left() view returns (uint256[5])", "function FEE() view returns (uint256)", "function burned() view returns (uint256)",
  "struct Row { address holder; uint128 ask; uint64 since; }",
  "function rows(uint256 from, uint256 to) view returns (Row[])",
  "function orders(uint256) view returns (address who, uint64 round, uint16 count, uint16 opened)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)", "function balanceOf(address) view returns (uint256)",
  "event Paid(address indexed who, uint256 indexed order, uint256 chests, uint256 burned, uint256 round)",
  "event Drawn(address indexed who, uint256 indexed id, uint256 indexed order, uint256 class)",
  "event Taken(address indexed who, uint256 indexed id, uint256 price)",
  "event Staked(address indexed who, uint256 indexed id)", "event Unstaked(address indexed who, uint256 indexed id)",
  "event Asked(address indexed who, uint256 indexed id, uint256 price)",
  "event Sold(address indexed from, address indexed to, uint256 indexed id, uint256 price)",
]);
const topic = (eventName) => encodeEventTopics({ abi, eventName })[0];
export const PAID = topic("Paid");
const DRAWN = topic("Drawn"), SOLD = topic("Sold"), TAKEN = topic("Taken"), ASKED = topic("Asked");
const pack = (functionName, args = []) => encodeFunctionData({ abi, functionName, args });
const open_ = (functionName, h) => { if (!h) throw new Error(`${functionName} gave no answer`); return decodeFunctionResult({ abi, functionName, data: `0x${h}` }); };
const hex = (n) => `0x${BigInt(n).toString(16)}`, addr = (t) => `0x${t.slice(26)}`.toLowerCase(), pad = (v) => `0x${BigInt(v).toString(16).padStart(64, "0")}`;
const no = (error) => Object.assign(new Error(error), { plain: true });
const pause = (ms) => new Promise((r) => { setTimeout(r, ms).unref?.(); });
const NOBODY = `0x${"0".repeat(40)}`;

/* ---------------- the state everybody sees ---------------- */
const whole = (wei) => Number((wei + 10n ** 18n - 1n) / 10n ** 18n); // a price is rounded up: nobody burns more than the page said
let last = null, asking = null;
/** Cards as [number, holder, asking price in wei or "", staked since in seconds], only the ones that left a chest. */
async function look() {
  const step = 250, parts = Array.from({ length: SUPPLY / step }, (_, i) => [i * step + 1, (i + 1) * step]);
  const calls = [["vault"], ["left"], ["FEE"], ["coming"], ["burned"], ["treasury"]].map(([f]) => [XMODEL, pack(f).slice(2)]);
  const [head, ...lists] = await Promise.all([many(calls, SURE), ...parts.map((p) => many([[XMODEL, pack("rows", p.map(BigInt)).slice(2)]], SURE))]);
  const v = open_("vault", head[0]), [price, sold, minted, at, orders, , taken, legendary] = v, left = open_("left", head[1]).map(Number), fee = Number(open_("FEE", head[2])) / 100, [next, when] = open_("coming", head[3]);
  const cards = lists.flatMap(([h], i) => open_("rows", h).map((r, k) => [parts[i][0] + k, r.holder.toLowerCase(), r.ask ? String(r.ask) : "", Number(r.since)])).filter((c) => c[1] !== NOBODY);
  const still = orders > at ? await Promise.race([free(v), pause(4000).then(() => { throw new Error("the beacon is slow"); })]).catch((err) => { console.error("xMODEL: odds without the ripe chests", err?.message); return left; }) : left;
  return { open: true, contract: XMODEL, token: TOKEN, price: whole(price), chests: CHESTS, supply: SUPPLY, sold: Number(sold), minted: Number(minted), taken: Number(taken), rest: SUPPLY - Number(sold + taken), waiting: Number(orders - at), left: still, legendary: String(legendary), treasury: open_("treasury", head[5]), burned: Number(open_("burned", head[4]) / 10n ** 18n), fee, coming: when ? { price: whole(next), at: Number(when) } : null, cards, at: Date.now() };
}
/** What is really still to be won. Chests whose number is out have their cards already, even while nobody has opened them:
    this draws them the way the contract will. When the number cannot be had, the contract's own count has to do. */
async function free(v) {
  const deck = {}, now = Date.now() / 1000, rows = (await line(v, deck)).filter((r, i, all) => all.slice(0, i + 1).every((q) => timeOf(q.round) + 1 < now)), n = deck.left;
  const said = new Map(await Promise.all([...new Set(rows.map((r) => r.round))].slice(0, 12).map(async (r) => { const p = await proof(r); return [r, keccak256(encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }], [p.x, p.y]))]; })));
  for (const r of rows) {
    if (!said.has(r.round)) break;
    for (let k = r.count - r.left; k < r.count; k++) {
      let x = BigInt(keccak256(encodeAbiParameters([{ type: "bytes32" }, { type: "address" }, { type: "uint256" }, { type: "uint256" }], [said.get(r.round), XMODEL, BigInt(r.order), BigInt(k)]))) % BigInt(n.reduce((a, b) => a + b, 0)), c = 0;
      while (x >= BigInt(n[c])) x -= BigInt(n[c++]);
      n[c]--;
    }
  }
  return n;
}
export async function state() {
  if (!LIVE) return { open: false, contract: null, token: TOKEN, price: PRICE, chests: CHESTS, supply: SUPPLY, sold: 0, minted: 0, taken: 0, rest: SUPPLY, waiting: 0, left: TIERS.map((t) => t.count), legendary: LEGENDARY, treasury: null, burned: 0, fee: null, coming: null, cards: [], at: Date.now() };
  if (last && Date.now() - last.at < 4000) return last;
  asking ||= look().then((s) => (last = s)).finally(() => { asking = null; });
  try { return await asking; } catch (err) { if (last && Date.now() - last.at < 120_000) return last; throw err; }
}

/* ---------------- what happened lately ---------------- */
let news = null, telling = null, sore = 0;
const SPAN = 9_800_000; // blocks; the node allows ten million in one question, a little under two weeks
export async function activity() {
  if (!LIVE) return { rows: [], day: "0", since: null };
  if (news && Date.now() - news.at < 15_000) return news;
  // one question to the chain at a time, however many ask here, and a few seconds of rest after it failed
  if (!telling && Date.now() > sore) telling = tell().then((n) => (news = n)).catch((err) => { sore = Date.now() + 5000; throw err; }).finally(() => { telling = null; });
  try { if (!telling) throw new Error("the chain did not answer a moment ago"); return await telling; } catch (err) { if (news && Date.now() - news.at < 600_000) return news; throw err; }
}
async function tell() {
  const top = Number(await ask("eth_blockNumber", [], { sure: true })), from = Math.max(1, top - SPAN);
  const logs = (t) => ask("eth_getLogs", [{ address: XMODEL, topics: [t], fromBlock: hex(from), toBlock: "latest" }], SURE);
  const [now, then, ...lists] = await Promise.all([...[top, from].map((n) => ask("eth_getBlockByNumber", [hex(n), false], SURE).then((b) => Number(b.timestamp))), logs(SOLD), logs(DRAWN), logs(ASKED), logs(TAKEN)]);
  const pace = (now - then) / Math.max(1, top - from), when = (l) => Math.round(now - (top - Number(l.blockNumber)) * pace); // close enough to say how long ago
  const [sold, drawn, asked, taken] = lists.map((l) => l || []);
  const rows = [
    ...sold.map((l) => ({ what: "sold", id: Number(BigInt(l.topics[3])), who: addr(l.topics[1]), to: addr(l.topics[2]), wei: String(BigInt(l.data)), l })),
    ...drawn.map((l) => ({ what: "drawn", id: Number(BigInt(l.topics[2])), who: addr(l.topics[1]), l })),
    ...taken.map((l) => ({ what: "taken", id: Number(BigInt(l.topics[2])), who: addr(l.topics[1]), wei: String(BigInt(l.data)), l })),
    ...asked.filter((l) => BigInt(l.data)).map((l) => ({ what: "listed", id: Number(BigInt(l.topics[2])), who: addr(l.topics[1]), wei: String(BigInt(l.data)), l })),
  ].map(({ l, ...r }) => ({ ...r, at: when(l), hash: l.transactionHash, n: Number(l.blockNumber) * 1e4 + Number(l.logIndex) })).sort((a, b) => b.n - a.n);
  const day = rows.filter((r) => r.what === "sold" && r.at > now - 86_400).reduce((n, r) => n + BigInt(r.wei), 0n);
  return { rows: rows.slice(0, 200).map(({ n, ...r }) => r), day: String(day), since: then, at: Date.now() };
}

/** Every card that left a chest since block `from`, in order. Without `from`, the last `back` blocks. The newest two seconds wait. */
export async function drawnSince(from, back) {
  const top = Number(await ask("eth_blockNumber", [], { sure: true })) - 20, start = Math.max(1, from || top - back, top - SPAN);
  if (start > top) return { rows: [], top: start - 1 };
  const logs = (await ask("eth_getLogs", [{ address: XMODEL, topics: [DRAWN], fromBlock: hex(start), toBlock: hex(top) }], SURE)) || [];
  return { top, rows: logs.map((l) => ({ id: Number(BigInt(l.topics[2])), who: addr(l.topics[1]), block: Number(l.blockNumber), n: Number(l.logIndex) })).sort((a, b) => a.block - b.block || a.n - b.n) };
}

/* ---------------- the numbers that decide ---------------- */
// drand's "evmnet" beacon. Its nodes all give the same signature, and the contract checks it, so any of them will do.
const DRAND = "04f1e9062b8a81f848fded9c12306733282b2727ecced50032187751166ec8c3", BEACONS = (process.env.DRAND_URLS || "https://api.drand.sh,https://api2.drand.sh,https://api3.drand.sh").split(",");
const timeOf = (round) => 1_727_521_075 + (round - 1) * 3, heard = new Map();
async function proof(round) {
  if (heard.has(round)) return heard.get(round);
  let last_;
  for (const base of BEACONS) {
    try {
      const r = await fetch(`${base}/${DRAND}/public/${round}`, { signal: AbortSignal.timeout(3500) }), j = r.ok ? await r.json() : null;
      if (j?.round !== round || !/^[0-9a-f]{128}$/.test(j.signature)) throw new Error(`the beacon answered ${r.status}`);
      const p = { round: BigInt(round), x: BigInt(`0x${j.signature.slice(0, 64)}`), y: BigInt(`0x${j.signature.slice(64)}`) };
      heard.set(round, p);
      if (heard.size > 500) heard.delete(heard.keys().next().value);
      return p;
    } catch (err) { last_ = err; }
  }
  throw last_;
}
/** The orders from the front of the line that can be opened by now, up to `most` chests, with the proofs the contract has not seen. */
async function ripe(rows, most) {
  const now = Date.now() / 1000, go = [];
  let chests = 0;
  for (const r of rows) { if (chests >= most || timeOf(r.round) + 1 > now) break; go.push(r); chests += r.left; }
  const rounds = [...new Set(go.map((r) => r.round))].slice(0, 10), said = rounds.length ? await many(rounds.map((r) => [XMODEL, pack("luck", [BigInt(r)]).slice(2)]), SURE) : [];
  const last_ = rounds.length ? rounds.at(-1) : 0;
  return { chests: Math.min(most, go.filter((r) => r.round <= last_).reduce((n, r) => n + r.left, 0)), proofs: await Promise.all(rounds.filter((_, i) => !/[1-9a-f]/.test(said[i])).map(proof)) };
}

/* ---------------- one wallet ---------------- */
const coins = (h, unit = 10n ** 18n) => Number(BigInt(`0x${h || 0}`) / unit);
/** The orders that are not fully opened, the oldest first. The line is short: every newcomer opens some of it. */
async function line(v, deck) {
  const [, , , head, orders] = v, ids = Array.from({ length: Math.min(200, Number(orders - head)) }, (_, i) => head + BigInt(i));
  if (!ids.length) return [];
  const got = await many([...ids.map((i) => [XMODEL, pack("orders", [i]).slice(2)]), ...(deck ? [[XMODEL, pack("left").slice(2)]] : [])], SURE);
  if (deck) deck.left = open_("left", got.pop()).map(Number); // from the same moment as the line, or an opened chest would count twice
  return got.map((h, i) => { const [who, round, count, opened] = open_("orders", h); return { order: Number(ids[i]), who: who.toLowerCase(), round: Number(round), left: count - opened, count }; });
}
/** Nobody can buy while chests older than a day wait, except those that a purchase opens on its way. */
const jammed = (queue) => { let n = 0; for (const r of queue) { n += r.left; if (n > 20) return timeOf(r.round) + 86_000 < Date.now() / 1000; } return false; };
export async function me(w) {
  if (!LIVE) return { open: false };
  const [bal, allowed, v] = await many([[TOKEN, pack("balanceOf", [w]).slice(2)], [TOKEN, pack("allowance", [w, XMODEL]).slice(2)], [XMODEL, pack("vault").slice(2)]], SURE);
  const vault = open_("vault", v), [eth, queue, s] = await Promise.all([ask("eth_getBalance", [w, "latest"]).then((h) => coins(BigInt(h).toString(16)) + Number((BigInt(h) % 10n ** 18n) / 10n ** 12n) / 1e6), line(vault), state()]);
  const cards = s.cards.filter((c) => c[1] === w), staked = cards.filter((c) => c[3]).map((c) => c[0]);
  return { open: true, own: coins(bal), allowed: coins(allowed), eth, orders: queue.filter((r) => r.who === w).map(({ who, ...r }) => ({ ...r, at: (timeOf(r.round) + 1) * 1000 })), ahead: queue.slice(0, queue.findLastIndex((r) => r.who === w) + 1).reduce((n, r) => n + r.left, 0), stuck: jammed(queue), head: Number(vault[3]), now: Date.now(), cards, next: durable && staked.length ? await waits(staked).catch(() => null) : {} };
}

/* ---------------- free answers for staked cards ---------------- */
const slot = (id) => `stake:${XMODEL.slice(2, 10).toLowerCase()}:${id}`;
// KEYS: paid:<wallet>, then one key per card. A card gives once a week, whoever holds it, so selling it on or staking it again brings nothing extra.
const CLAIM = `
local got = {}
for i = 2, #KEYS do if redis.call('SET', KEYS[i], '1', 'NX', 'EX', ARGV[2]) then got[#got + 1] = i - 1 end end
if #got > 0 then redis.call('INCRBY', KEYS[1], #got * tonumber(ARGV[1])); redis.call('HINCRBY', 'ledger', 'staked', #got * tonumber(ARGV[1])) end
return {tonumber(redis.call('GET', KEYS[1]) or '0'), unpack(got)}`;
const WAITS = `local out = {} for i, k in ipairs(KEYS) do out[i] = redis.call('TTL', k) end return out`;
/** When each staked card gives again, in seconds from now; 0 means now. */
const waits = async (ids) => { const t = await script(WAITS, ids.map(slot), []); return Object.fromEntries(ids.map((id, i) => [id, Math.max(0, Number(t[i]))])); };
/** When one card gives again, for somebody who thinks about buying it. */
export async function rests(id) {
  if (!LIVE || !durable || !Number.isInteger(id) || id < 1 || id > SUPPLY) return { next: null };
  return { next: (await waits([id]))[id] };
}
export async function claim(w) {
  if (!LIVE || !OPEN) throw no("Staking is not open yet.");
  const [held] = await many([[XMODEL, pack("balanceOf", [w]).slice(2)]], SURE);
  if (!coins(held, 1n)) throw no("None of your cards is staked.");
  const s = await look(), ids = s.cards.filter((c) => c[1] === w && c[3]).map((c) => c[0]); // read afresh: it is worth money
  if (!ids.length) throw no("None of your cards is staked.");
  const [paid, ...got] = await script(CLAIM, [`paid:${w}`, ...ids.map(slot)], [STAKE, WEEK]).catch((err) => { console.error("claim", err?.message); throw no("The counter did not answer. Your answers may have been added already: look at your dashboard before you try again."); });
  return { answers: got.length * STAKE, cards: got.length, paid: Number(paid), next: await waits(ids).catch(() => null) };
}

/* ---------------- transactions ---------------- */
const MOVED = "Somebody has just bought a Legendary directly, so the odds changed. Nothing was burned. Reload the page and look at them again.";
const WHY = Object.fromEntries(Object.entries({
  "SoldOut()": "The chests are sold out, or fewer are left than you asked for.", "BadAmount()": "The price of the chests changed. Reload the page.", "TooEarly()": "There is nothing to open yet. Wait a few seconds.", "BadProof(uint64)": "The random number did not pass the check. Try again.", "Stuck()": "Chests of other people have waited for more than a day. They have to be opened first. Reload the page.",
  "NotYours(uint256)": "That card is not in this wallet.", "IsStaked(uint256)": "That card is staked. Unstake it first.", "NotStaked(uint256)": "That card is not staked.", "NotForSale(uint256)": "That card is not for sale any more.",
  "PriceMoved()": "The seller changed the price. Reload the page.", "OddsMoved()": MOVED, "NotPaid()": "The payment did not go through as it should. Nothing was bought.", "ChestsFirst()": "Chests that are paid for are opened first, and one is still shut. Try again in a few seconds, or open it on the Model NFT page.",
  "ERC20InsufficientBalance(address,uint256,uint256)": "This wallet does not hold enough $OFFMODEL.", "ERC20InsufficientAllowance(address,uint256,uint256)": "Allow the contract to burn your coins first.",
}).map(([k, v]) => [toFunctionSelector(`function ${k}`), v]));
const ids = (v) => { const l = [...new Set((Array.isArray(v) ? v : []).map(Number))]; if (!l.length || l.length > 50 || l.some((n) => !Number.isInteger(n) || n < 1 || n > SUPPLY)) throw no("Pick between 1 and 50 cards."); return l.map(BigInt); };
function wei(v) {
  const m = /^(\d{1,6})(?:[.,](\d{1,18}))?$/.exec(String(v ?? "").trim());
  const n = m ? BigInt(m[1]) * 10n ** 18n + BigInt((m[2] || "").padEnd(18, "0")) : 0n;
  if (n < 10n ** 12n) throw no("Write the price in ETH, such as 0.05. The least is 0.000001.");
  return n;
}
/** The one transaction the wallet is asked to sign, rehearsed on the chain first. */
export async function prepare(w, b) {
  if (!LIVE) throw no("The chests are not open yet.");
  const s = ["approve", "pay", "open", "take"].includes(b.what) ? await many([[XMODEL, pack("vault").slice(2)]], SURE).then(([h]) => open_("vault", h)) : null;
  const times = Number(b.times || 1);
  if (s && !(Number.isInteger(times) && times >= 1 && times <= 4)) throw no("One transaction takes one to four burns.");
  let tx, limit = 0n; // a fixed amount of gas where others can add work while the wallet is asking; what is not used is not paid
  if (b.what === "approve") tx = { to: TOKEN, data: pack("approve", [XMODEL, BigInt(whole((s[0] * BigInt(Math.min(times * CHESTS, Math.max(1, SUPPLY - Number(s[1] + s[6]))))) / BigInt(CHESTS))) * 10n ** 18n]) }; // the last chests may be fewer than five; in whole coins, as the page counts
  else if (b.what === "pay") {
    if (b.price !== undefined && BigInt(Math.trunc(Number(b.price))) * 10n ** 18n < s[0]) throw no("The price of the chests changed. Reload the page.");
    if (Number(s[6]) > Number(b.taken ?? s[6])) throw no(MOVED); // the odds are the ones this page has shown, or nothing is burned
    const { proofs } = await ripe(await line(s), 20).catch(() => ({ proofs: [] })); // it opens older chests for others on the way
    tx = { to: XMODEL, data: pack("pay", [BigInt(times), s[0], s[6], proofs]) };
    limit = 2_100_000n + BigInt(proofs.length) * 170_000n;
  } else if (b.what === "open") {
    const { chests, proofs } = await ripe(await line(s), Math.min(40, Math.max(1, Math.trunc(Number(b.most) || 5))));
    if (!chests) throw no(WHY[toFunctionSelector("function TooEarly()")]);
    tx = { to: XMODEL, data: pack("open", [BigInt(chests), proofs]) };
    limit = 250_000n + BigInt(chests) * 100_000n + BigInt(proofs.length) * 170_000n;
  }
  else if (b.what === "take") {
    const [id] = ids([b.id]);
    if (tierOf(Number(id)) !== 4) throw no("Only Legendary cards can be bought straight out of the chests.");
    if (String(s[7]) !== String(b.wei)) throw no("The price of a Legendary changed. Reload the page.");
    // the contract opens what is paid for before it sells one, so that nobody can take a card out of a draw
    const rows = await line(s), { chests, proofs } = await ripe(rows, 20);
    if (chests < rows.reduce((n, r) => n + r.left, 0)) throw no(WHY[toFunctionSelector("function ChestsFirst()")]);
    tx = { to: XMODEL, data: pack("takeLegendary", [id, proofs]), value: hex(s[7]) };
    limit = 2_400_000n + BigInt(proofs.length) * 170_000n; // room for twenty chests that are paid for while the wallet is asking
  }
  else if (b.what === "stake" || b.what === "unstake") tx = { to: XMODEL, data: pack(b.what, [ids(b.ids)]) };
  else if (b.what === "sell") tx = { to: XMODEL, data: pack("sell", [ids([b.id])[0], b.ask === "" || b.ask === null ? 0n : wei(b.ask)]) };
  else if (b.what === "buy") {
    const [id] = ids([b.id]), [h] = await many([[XMODEL, pack("rows", [id, id]).slice(2)]], SURE), [row] = open_("rows", h);
    if (!row.ask) throw no("That card is not for sale any more.");
    if (String(row.ask) !== String(b.wei)) throw no("The seller changed the price. Reload the page.");
    if (row.holder.toLowerCase() === w) throw no("That card is yours already.");
    tx = { to: XMODEL, data: pack("buy", [id]), value: hex(row.ask) };
  } else throw no("Unknown request");
  const [price, purse] = await Promise.all([ask("eth_gasPrice", []).then(BigInt), ask("eth_getBalance", [w, "latest"], SURE).then(BigInt)]);
  let gas;
  try {
    gas = BigInt(await ask("eth_estimateGas", [{ from: w, ...tx }, "latest"], SURE));
  } catch (err) {
    const why = WHY[String(err.data || "").slice(0, 10)];
    if (why) throw no(why);
    if (/insufficient funds|exceeds balance/i.test(err.message) || purse < BigInt(tx.value || 0)) throw no("There is not enough ETH in this wallet for this.");
    throw err;
  }
  gas = limit > gas ? limit : (gas * 13n) / 10n;
  if (b.what === "buy") gas += 150_000n; // a seller's contract may burn all it is handed with the money, and the sale must still go through
  if (purse < BigInt(tx.value || 0) + gas * price) throw no("There is not enough ETH in this wallet to pay for this and the network fee.");
  return { tx: { ...tx, gas: hex(gas) }, network: Number(gas * price) / 1e18 };
}
/** What became of a transaction: the chests it bought and the cards that came out for this wallet. */
export async function outcome(w, hash) {
  const r = await ask("eth_getTransactionReceipt", [hash], { sure: true });
  if (!r?.blockNumber) return { state: "pending" };
  if (r.status !== "0x1") return { state: "failed" };
  last = null; news = null;
  const own = r.logs.filter((l) => XMODEL && l.address.toLowerCase() === XMODEL.toLowerCase() && addr(l.topics[1] || pad(0)) === w);
  const paid = own.find((l) => l.topics[0] === PAID);
  return { state: "done", order: paid ? Number(BigInt(paid.topics[2])) : null, cards: own.filter((l) => l.topics[0] === DRAWN).map((l) => Number(BigInt(l.topics[2]))) };
}
/** The cards that came out of these orders, whoever opened them. */
export async function drawn(w, orders) {
  if (!LIVE) return { cards: [] };
  const top = Number(await ask("eth_blockNumber", [], { sure: true })), list = orders.map(Number).filter((n) => Number.isInteger(n) && n >= 0).slice(0, 12);
  const logs = await Promise.all(list.map((o) => ask("eth_getLogs", [{ address: XMODEL, topics: [DRAWN, pad(w), null, pad(o)], fromBlock: hex(Math.max(1, top - SPAN)), toBlock: "latest" }], SURE)));
  return { cards: logs.flat().filter(Boolean).map((l) => Number(BigInt(l.topics[2]))) };
}
/** $OFFMODEL that went into chests in these logs. It bought cards, so it buys no answers as well. Whichever contract says so:
    it still counts after XMODEL_ADDRESS was changed or removed, and a stranger's contract can only take away from its own caller. */
export const spentOnChests = (logs, w) => logs.filter((l) => l.topics[0] === PAID && l.data.length >= 194 && addr(l.topics[1]) === w).reduce((n, l) => n + decodeAbiParameters([{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }], l.data)[1], 0n);
