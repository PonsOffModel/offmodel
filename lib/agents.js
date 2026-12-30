// Agent coins: tokens that Pons' own factories say they launched, and that call themselves an
// agent in their name, ticker or on-chain description. The word is all that is checked; nothing
// here proves that a working agent stands behind a coin.
import { PONS_TOKEN, getBoard, lookup, pool, read, score, search, squash, whole } from "./pons.js";

// docs.ponsfamily.com/developers/contracts and /v3/contracts, newest first
const FACTORIES = [
  "0x134216dE473810945cD63d6c874e7a5c42E64ced", "0x7eD598BcEf8bd9Edd8C97A195C6d13f40801EC7e", "0x7E1EAbd52Ae29598e6483F72dCf1a70b14284dB8",
  "0xD3C2280f23d813BE8F9A6B5452753efFF7799fd7", "0x050e5C224466e2d377a7E555E139D51268239b39", "0xF72c4Be7C8D3071537436c37ee8f84E9F61227d1",
  "0x22E9504714C7cdFb464863D3c7Df61b27B05ef79", "0xF4fC0CD27fC8EcF17E55eE4c3f7201897dF3eb75", "0xA5aAb3F0c6EeadF30Ef1D3Eb997108E976351feB",
  "0x0c37a24F5D23A486FA692d1500881d698B1F77a4",
];
const MULTICALL = "0xcA11bde05977b3631167028862bE2a173976CA11";
const LAUNCHED = "3cf28b5a", ABOUT = "7284e416", INFO = "abb1dc44"; // getLaunchedToken(address), description(), getTokenInfo()
const WORDS = ["agent", "ai agent", "agents", "agentic", "robinhood agent", "pons agent", "hood agent", "agent ai", "autonomous agent", "agent bot"];
const AGENT = /(^|[^\p{L}])agent(s|ic)?($|[^\p{L}])|智能体/iu;

const word = (n) => BigInt(n).toString(16).padStart(64, "0");
const at = (h, i) => Number(BigInt(`0x${h.slice(i * 2, i * 2 + 64) || 0}`));
/** Many contract reads in one request. A read that reverts comes back as "". */
export async function many(calls, how) {
  const tails = calls.map(([to, data]) => {
    const size = data.length / 2;
    return word(to) + word(1) + word(96) + word(size) + data.padEnd(Math.ceil(size / 32) * 64, "0");
  });
  let off = calls.length * 32;
  const heads = tails.map((t) => { const w = word(off); off += t.length / 2; return w; });
  const out = await read(MULTICALL, `0x82ad56cb${word(32)}${word(calls.length)}${heads.join("")}${tails.join("")}`, undefined, how);
  if (!out || out.length < 130) throw new Error("the multicall contract did not answer");
  const h = out.slice(2), base = at(h, 0) + 32;
  return calls.map((_, i) => {
    const p = base + at(h, base + i * 32), d = p + at(h, p + 32);
    return at(h, p) ? h.slice((d + 32) * 2, (d + 32 + at(h, d)) * 2) : "";
  });
}
/** A string whose offset sits in word `i` of an ABI answer. */
function text(h, i = 0) {
  if (h.length < 128) return "";
  const p = at(h, i * 32), n = at(h, p);
  return p + 32 <= h.length / 2 ? Buffer.from(h.slice((p + 32) * 2, (p + 32 + n) * 2), "hex").toString("utf8") : "";
}

const known = new Map(); // address -> { pons, about }; neither can change after launch
/** Whether Pons launched each token, and what its maker wrote about it. */
export async function origins(addresses) {
  const todo = [...new Set(addresses.map((a) => a.toLowerCase()))].filter((a) => !known.has(a));
  const step = FACTORIES.length + 2;
  for (let i = 0; i < todo.length; i += 12) {
    const some = todo.slice(i, i + 12);
    const out = await many(some.flatMap((a) => [...FACTORIES.map((f) => [f, LAUNCHED + word(a)]), [a, ABOUT], [a, INFO]]));
    some.forEach((a, k) => {
      const mine = out.slice(k * step, (k + 1) * step);
      // a factory that knows the token repeats its address in the record
      const pons = mine.slice(0, FACTORIES.length).some((h) => h.toLowerCase().includes(a.slice(2)));
      const info = mine.at(-1);
      known.set(a, { pons, about: clean(text(mine.at(-2)) || (info && text(at(info, 0) === 32 ? info.slice(64) : info, 2)) || "") });
    });
    if (known.size > 5000) known.delete(known.keys().next().value);
  }
  return new Map(addresses.map((a) => [a.toLowerCase(), known.get(a.toLowerCase())]));
}
const clean = (s) => [...s.normalize("NFKC").replace(/https?:\/\/\S+/g, "").replace(/[^\p{L}\p{N}\p{P}$+ ]/gu, " ").replace(/[<>`{}\[\]\\]/g, "").replace(/\s+/g, " ").trim()].slice(0, 280).join("");

const PARTS = { cash: 30, trades: 25, balance: 15, backing: 15, age: 15 };
/** For tokens that have been around: a day of trading instead of an hour. Arithmetic, not a forecast. */
export function steady(r) {
  const n = r.b24 + r.s24, buys = n ? r.b24 / n : 0, days = (r.ageMin ?? 0) / 1440, backing = r.mc > 0 ? r.cash / r.mc : 0;
  const parts = {
    cash: PARTS.cash * squash(r.cash, 5000, 6),
    trades: PARTS.trades * squash(n, 40, 6),
    balance: n >= 5 ? PARTS.balance * Math.max(0, 1 - Math.abs(buys - 0.55) / 0.45) : 0,
    backing: PARTS.backing * squash(Math.min(backing, 0.5), 0.05, 4),
    age: PARTS.age * squash(days, 14, 4),
  };
  const flags = [];
  if (r.cash < 100) flags.push("almost no money in the pool");
  else if (r.cash < 2000) flags.push("under $2,000 in the pool, so a small sale moves the price a lot");
  if (n < 10) flags.push(`only ${n} trade${n === 1 ? "" : "s"} in 24 hours`);
  if (r.cash > 0 && r.vol24 / r.cash > 25) flags.push("volume is over 25 times the pool, which one wallet trading with itself can do");
  if (n >= 10 && buys > 0.93) flags.push("almost nobody has sold");
  if (n >= 10 && buys < 0.35) flags.push("far more sells than buys");
  if (backing > 0 && backing < 0.02) flags.push("the pool holds under 2% of the market cap, so most holders could not sell at this price");
  if (r.ch[3] < -30) flags.push(`down ${Math.round(-r.ch[3])}% in 24 hours`);
  if (r.ch[3] > 100) flags.push(`up ${Math.round(r.ch[3])}% in 24 hours, a jump that can reverse as fast`);
  if (r.ageMin != null && days < 3) flags.push("under 3 days old");
  let total = Object.values(parts).reduce((a, b) => a + b, 0);
  if (r.cash < 100 || r.vol24 / Math.max(1, r.cash) > 25) total *= 0.35;
  for (const k of Object.keys(parts)) parts[k] = Math.round(parts[k]);
  return { kind: "steady", score: Math.round(total), parts, flags };
}

/** One token, wherever it was launched, with its score, its origin and its own words. */
export async function inspect(what) {
  const r = await lookup(what);
  if (!r) return null;
  const o = await origins([r.a]).then((m) => m.get(r.a.toLowerCase()), () => null);
  return { ...r, ...(r.ageMin != null && r.ageMin < 1440 ? score(r) : steady(r)), pons: o ? o.pons : null, about: o?.about || "" };
}

const says = (t, about) => AGENT.test(t.name) || /agent/i.test(t.symbol) || AGENT.test(about);
async function build() {
  const [board, finds] = await Promise.all([getBoard().catch(() => null), Promise.allSettled(WORDS.map(search))]);
  if (finds.every((f) => f.status === "rejected")) throw finds[0].reason;
  const names = new Map(finds.flatMap((f) => f.value || []).map((p) => [p.baseToken.address.toLowerCase(), p.baseToken.address]));
  // today's launches can call themselves an agent in the description alone
  for (const r of (board?.rows || []).slice(0, 60)) names.set(r.a.toLowerCase(), r.a);
  names.delete(PONS_TOKEN.toLowerCase());
  const mine = (process.env.OFFMODEL_TOKEN || "").toLowerCase();
  names.delete(mine);
  const from = await origins([...names.values()]);
  const pairs = [...finds.flatMap((f) => f.value || []), ...(board?.rows || []).map((r) => ({ baseToken: { address: r.a, symbol: r.sym, name: r.name } }))];
  const called = new Map(pairs.map((p) => [p.baseToken.address.toLowerCase(), p.baseToken]));
  const own = [...names.keys()].filter((a) => from.get(a)?.pons && says(called.get(a), from.get(a).about) && !/^\$?offmodel$/i.test(called.get(a).symbol));
  let lost = 0;
  const all = (await pool(own, 6, async (a) => {
    const r = await whole(a).catch(() => { lost++; return null; });
    return r && { ...r, ...steady(r), about: from.get(a).about };
  })).filter(Boolean);
  if (own.length && lost === own.length) throw new Error("DexScreener did not answer");
  const fit = all.filter((r) => r.cash >= 500 && r.b24 + r.s24 >= 2).sort((x, y) => y.score - x.score || y.cash - x.cash);
  const rows = fit.slice(0, 10).map((r, i) => ({ ...r, rank: i + 1 }));
  for (const r of rows) if (all.filter((o) => o.sym.toLowerCase() === r.sym.toLowerCase()).length > 1) r.flags.push("another Pons agent coin uses the same ticker, so check the address");
  return { at: Date.now(), found: all.length, qualified: fit.length, searched: WORDS.length, missed: lost, rows, ours: board?.ours || { sym: "OFFMODEL", token: process.env.OFFMODEL_TOKEN || null } };
}
let memo = null, busy = null;
/** The ten best scored agent coins, at most two minutes old, or up to thirty when the sources fail. */
export async function getAgents() {
  if (memo && Date.now() - memo.at < 120_000) return memo;
  busy ||= build().then((b) => (memo = b)).finally(() => { busy = null; });
  return busy.catch((err) => { if (memo && Date.now() - memo.at < 1_800_000) return memo; throw err; });
}
