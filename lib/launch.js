// The launchpad. A visitor describes a coin, this file writes the one transaction that launches it on Pons, and the
// visitor's own wallet signs it, pays for it and sends it. Nothing here holds a key, so nothing here can launch anything.
import { createHash, createHmac } from "node:crypto";
import { decodeFunctionResult, encodeFunctionData, formatEther, getAddress, parseAbi, parseEther } from "viem";
import { FACTORY, ask, getBoard, quotes, read, score, stockList, whole } from "./pons.js";
import { many, steady } from "./agents.js";
import { fits } from "./fits.js";
import { look, shelve } from "./picture.js";
import { durable, redis, script } from "./store.js";

export const ready = durable && Boolean(process.env.SESSION_SECRET) && Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
export const SITE = "https://offmodel.si"; // the address that goes into a coin for good, so never one of a copy or a preview
const LIMIT = 1200; // coins this site keeps a picture for; the same database holds bought answers, and those come first
const ETH = `0x${"0".repeat(40)}`, WETH = "0x0Bd7D308f8E1639FAb988df18A8011f41EAcAD73";
const SECRET = process.env.SESSION_SECRET || "";
const TAXES = new Set([0, 1, 2, 3, 5, 10]); // percent; Pons allows ten at most

const abi = parseAbi([
  "struct Socials { string twitter; string telegram; string discord; string website; string farcaster; }",
  "struct TokenParams { string name; string symbol; string logo; string description; Socials socials; address creatorFeeRecipient; uint16 creatorTaxBps; bool buybackEnabled; bytes32 expectedEconomics; bytes32 salt; }",
  "struct LaunchConfig { uint256 supply; uint24 poolFee; int24 tickSpacing; int24 openingTick; bool enabled; }",
  "struct LaunchedToken { address token; address curve; address deployer; address creatorFeeRecipient; address pairToken; uint256 graduationThreshold; uint24 poolFee; int24 tickSpacing; uint16 creatorTaxBps; bool buybackEnabled; uint8 phase; uint256 sweptQuote; uint256 sweptTokens; uint256 sweptAt; bool exists; }",
  "function launchTokenInstant(TokenParams params, uint256 launchConfigId, address pairToken, uint256 devBuyQuote, uint256 minDevBuyOut) payable returns (address token, uint256 positionId)",
  "function previewLaunchEconomics(uint256 launchConfigId, address pairToken) view returns (bytes32)",
  "function getLaunchConfig(uint256 id) view returns (LaunchConfig)",
  "function getLaunchedToken(address token) view returns (LaunchedToken)",
  "function launchFee() view returns (uint256)",
  "function canLaunch(address launcher) view returns (bool)",
  "function feeEscrow() view returns (address)",
  "function balanceOf(address recipient) view returns (uint256)",
  "function claim()",
]);
const pack = (functionName, args = []) => encodeFunctionData({ abi, functionName, args });
const SURE = { sure: true }; // answers that decide about money or about what exists do not come from a stranger's node
const call = async (to, functionName, args = []) => {
  const data = await read(to, pack(functionName, args), undefined, SURE);
  if (!data || data === "0x") throw new Error(`${functionName} gave no answer`);
  return decodeFunctionResult({ abi, functionName, data });
};
const hex = (n) => `0x${n.toString(16)}`;
/** A refusal the visitor can act on. `field` names the part of the form it is about. */
const no = (error, field) => Object.assign(new Error(error), { plain: true, field });

/* ---------------- what the visitor wrote ---------------- */
const TAKEN = new Set(["OFFMODEL", "PONS", "ETH", "WETH", "USDG", "USDC", "USDT", "DAI", "BTC", "WBTC", "CBBTC", "HOOD", "SOL", "XRP", "BNB", "DOGE", "ADA", "TRX", "SHIB", "PEPE", "AVAX", "LINK", "TON", "SUI", "HYPE"]);
const JOINED = /[\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}]/u;
/** Takes out what nobody can see. Two invisible signs stay between letters that are spelled with them, as in Persian and Hindi. */
const bare = (text, stays) => text.replace(/[\p{Cf}\p{Default_Ignorable_Code_Point}]/gu, (c, i, s) => (stays(c, s[i - 1] || "", s[i + 1] || "") ? c : "")).replace(/[\p{Cc}\p{Co}\p{Cn}\u2800]/gu, " ").replace(/\s+/g, " ").trim();
const raw = (v) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
const tidy = (v) => bare(raw(v).replace(/[^\u3131-\u318e]+/gu, (s) => s.normalize("NFKC")), (c, before, next) => /[\u200c\u200d]/.test(c) && JOINED.test(before) && JOINED.test(next));
const prose = (v) => bare(raw(v).normalize("NFC"), (c) => /[\u200c\u200d\ufe00-\ufe0f]/.test(c)); // the joined emoji of a description stay whole
const TWINS = { "0": "O", "1": "L", I: "L", "|": "L", "3": "E", "4": "A", "5": "S", "7": "T", "8": "B", "\u0410": "A", "\u0412": "B", "\u0415": "E", "\u0406": "L", "\u041a": "K", "\u041c": "M", "\u041d": "H", "\u041e": "O", "\u0420": "P", "\u0421": "C", "\u0422": "T", "\u0425": "X", "\u0405": "S", "\u0391": "A", "\u0392": "B", "\u0395": "E", "\u0399": "L", "\u039a": "K", "\u039c": "M", "\u039d": "N", "\u039f": "O", "\u03a1": "P", "\u03a4": "T", "\u03a7": "X", "\u00d8": "O", "\u0110": "D", "\u0141": "L", "\u00d0": "D", "\u0189": "D", "\u0191": "F", "\u019f": "O", "\u0246": "E", "\u023d": "L", "\u2c60": "L", "\u3007": "O", "\u53e3": "O", "\u30ed": "O", "\u110b": "O", "\u11bc": "O", "\u4e05": "T", "\u4e5a": "L", "\u1102": "L", "\u11ab": "L", "\u5de5": "L", "\u30a8": "L", "\u5344": "H", "\u531a": "C" };
[..."\ua4d0\ua4d1\ua4d3\ua4d4\ua4d6\ua4d7\ua4d9\ua4da\ua4dc\ua4dd\ua4df\ua4e0\ua4e1\ua4e2\ua4e3\ua4e6\ua4e7\ua4ea\ua4eb\ua4ec\ua4ee\ua4f0\ua4f3\ua4f4\ua4f2"].forEach((c, i) => { TWINS[c] = "BPDTGKJCZFMNLSRVHWXYAEOUL"[i]; }); // Lisu letters look just like Latin capitals
[..."\u1d00\u0299\u1d04\u1d05\u1d07\ua730\u0262\u029c\u026a\u1d0a\u1d0b\u029f\u1d0d\u0274\u1d0f\u1d18\u0280\ua731\u1d1b\u1d1c\u1d20\u1d21\u028f\u1d22"].forEach((c, i) => { TWINS[c] = TWINS[c.toUpperCase()] = "ABCDEFGHLJKLMNOPRSTUVWYZ"[i]; }); // small capitals
const MIXED = /(?=\p{L}*\p{Script=Latin})\p{L}*[^\P{L}\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Common}]/u; // one word in two alphabets
/** What a hurried reader sees: letters only, with lookalikes taken for the letter they imitate. */
const glance = (v) => [...v.normalize("NFKD").toUpperCase()].map((c) => TWINS[c] || c).join("").replace(/[^\p{L}]/gu, "");
function link(v, field, hosts) {
  const text = tidy(v);
  if (!text) return "";
  let u = null;
  try { u = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`); } catch { /* said below */ }
  if (!u || u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".") || u.href.length > 160) throw no("That is not a full https address.", field);
  if (hosts && !hosts.includes(u.hostname.replace(/^www\./, ""))) throw no(`That has to be an address on ${hosts[0]}.`, field);
  return u.href;
}
function amount(v) {
  const text = tidy(v).replace(",", ".");
  if (!text) return 0n;
  if (!/^\d{1,3}(\.\d{1,18})?$/.test(text)) throw no("Write the amount in ETH, such as 0.01.", "buy");
  return parseEther(text);
}
/** Reads like the coin of this site. "rn" passes for m and "cl" for d; a German Stoffmodell is only a model. */
const ours = (v) => { const g = glance(v); return [g, g.replace(/RN/g, "M").replace(/CL/g, "D")].some((s) => /(?<!ST)OFFMODEL/.test(s)); };
const DIGITS = { 0: "O", 3: "E", 4: "A", 5: "S", 7: "T", 8: "B" };
/** A ticker that is one of the big ones, or only differs from it by digits that look like letters. */
const taken = (s) => ["I", "L"].some((one) => TAKEN.has(s.replace(/\d/g, (n) => (n === "1" ? one : DIGITS[n] || n))));
let filed = 0;
/** The tickers of the real shares on this chain. When Pons does not say, the last list it gave counts. */
async function shares() {
  try {
    const list = (await stockList()).map((s) => s.sym.toUpperCase());
    if (!list.length) throw new Error("an empty list of shares");
    if (Date.now() - filed > 3_600_000) { filed = Date.now(); await redis("SET", "shares", JSON.stringify(list)); }
    return list;
  } catch (err) {
    const old = parse([await redis("GET", "shares")])[0];
    if (old?.length) return old;
    throw err;
  }
}
/** The contract counts bytes, people count characters. */
const fitted = (text, bytes) => { const n = Buffer.byteLength(text); return n > bytes ? Math.floor((bytes * [...text].length) / n) : 0; };
/** The draft as it will stand in the contract, or a refusal that says what to change. */
async function clean(d) {
  const name = tidy(d.name), symbol = tidy(d.symbol).replace(/^\$/, "").toUpperCase(), about = prose(d.about);
  if (!name) throw no("The coin needs a name.", "name");
  if ([...name].length > 32) throw no("A name has room for 32 characters.", "name");
  if (fitted(name, 64)) throw no(`The contract has no room for that name. Try about ${fitted(name, 64)} characters.`, "name");
  if (!/^[\p{L}\p{N}\p{M} '’!?¡¿.,·・&+\u200c\u200d-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) throw no("Use letters, digits, spaces and simple punctuation in the name.", "name");
  if (MIXED.test(name.replace(/[\u200c\u200d]/g, ""))) throw no("One word of the name mixes two alphabets. Buyers would misread it.", "name");
  if (!/^(?:[A-Z0-9]{1,10}|\p{Script=Han}{1,5})$/u.test(symbol) || fitted(symbol, 16)) throw no("A ticker is 1 to 10 letters or digits without spaces, or up to 5 Chinese characters.", "symbol");
  if ([...about].length > 280) throw no("The description has room for 280 characters.", "about");
  const inName = ours(name), inTicker = taken(symbol) || ours(symbol);
  if (inName || inTicker) throw no("That name belongs to another coin. Buyers would take yours for it.", inTicker ? "symbol" : "name");
  if ((await shares()).includes(symbol)) throw no(`${symbol} is a real share on this chain. Pick a ticker nobody can mistake for it.`, "symbol");
  const tax = Number(d.tax || 0);
  if (!TAXES.has(tax)) throw no("Pick one of the creator taxes in the list.", "tax");
  return { name, symbol, about, tax, buy: amount(d.buy), site: link(d.site, "site"), x: link(d.x, "x", ["x.com", "twitter.com"]), telegram: link(d.telegram, "telegram", ["t.me", "telegram.me"]) };
}

/* ---------------- the terms ---------------- */
let rate = null; // dollars for one ETH, so the page can say what things cost
async function dollars() {
  if (rate && Date.now() - rate.at < 300_000) return rate.usd;
  const usd = await whole(WETH).then((r) => r?.price || null).catch(() => null);
  if (usd) rate = { at: Date.now(), usd };
  return usd || (rate && Date.now() - rate.at < 3_600_000 ? rate.usd : null);
}
let fee = null;
async function launchFee() {
  if (!fee || Date.now() - fee.at > 60_000) fee = { at: Date.now(), wei: await call(FACTORY, "launchFee") };
  return fee.wei;
}
/** The errors of the launch contract that a person can do something about. Found by asking the contract, December 2026. */
const REVERTS = { "0xecb27319": "Pons changed its terms this very minute. Press the button again.", "0x7e6d78a5": "Pons changed its launch fee this very minute. Press the button again.", "0x9ad465dc": "Pons does not allow that creator tax any more. Pick a lower one.", "0x85b8e2f4": "The contract has no room for that much text. Make the name, the ticker or the description shorter." };
const TWICE = "0xb06ebf3d"; // a coin with this address exists already

/** The same draft from the same wallet always gets the same address, so pressing twice can never make two coins. */
const saltOf = (w, d, logo) => `0x${createHmac("sha256", SECRET).update(JSON.stringify(["launch", w, d.name, d.symbol, d.about, logo, d.site, d.x, d.telegram])).digest("hex")}`;

/** Everything the wallet needs to launch this draft, checked against the chain first. Nothing is sent. */
export async function prepare(w, draft, spend) {
  const d = await clean(draft);
  await spend("try");
  if (Number(await redis("ZCARD", "launches")) >= LIMIT) throw no("The launchpad is full: it has room for the pictures of a fixed number of coins. You can still launch on ponsfamily.com.");
  const pic = await look(draft.logo);
  if (!pic) throw no("The coin needs a picture: a PNG, JPEG or WebP.", "logo");

  const [price, terms, may, gasPrice, balance, config, usd] = await Promise.all([
    call(FACTORY, "launchFee"), call(FACTORY, "previewLaunchEconomics", [0n, ETH]), call(FACTORY, "canLaunch", [w]),
    ask("eth_gasPrice", []).then(BigInt), ask("eth_getBalance", [w, "latest"]).then(BigInt), call(FACTORY, "getLaunchConfig", [0n]), dollars(),
  ]);
  if (!may || !config.enabled) throw no("Pons is not taking new coins right now. Try again later.");
  if (!BigInt(terms)) throw new Error("the factory named no terms"); // the contract would skip its own check of them
  const cap = Number(config.supply / 10n ** 18n) * 1.0001 ** config.openingTick, first = Number(formatEther(d.buy));
  const share = first ? first / (first + cap) : 0; // of the supply, from the curve every new pool starts on
  const file = `${pic.id}.${pic.kind}`, salt = saltOf(w, d, pic.id), value = price + d.buy;
  const data = pack("launchTokenInstant", [{
    name: d.name, symbol: d.symbol, logo: `${SITE}/coin/${file}`, description: d.about,
    socials: { twitter: d.x, telegram: d.telegram, discord: "", website: d.site, farcaster: "" },
    creatorFeeRecipient: getAddress(w), creatorTaxBps: d.tax * 100, buybackEnabled: false, expectedEconomics: terms, salt,
  }, 0n, ETH, d.buy, (config.supply * BigInt(Math.floor(share * 0.99 * 1e12))) / 10n ** 12n]); // the contract itself makes sure the first buy brings what the page says
  // a rehearsal with a full purse, so an empty one is told apart from a real refusal
  const tx = { from: w, to: FACTORY, data, value: hex(value) }, purse = { [w]: { balance: hex(value + 10n ** 18n) } };
  const rehearse = async (method) => { try { return await ask(method, [tx, "latest", purse], SURE); } catch (err) { if (err.data || /revert/i.test(err.message)) throw err; return ask(method, [tx, "latest", purse]); } }; // not every node knows how to pretend
  let token, gas;
  try {
    [token, gas] = await Promise.all([rehearse("eth_call").then((r) => decodeFunctionResult({ abi, functionName: "launchTokenInstant", data: r })[0]), rehearse("eth_estimateGas").then(BigInt)]);
  } catch (err) {
    const why = String(err.data || "").slice(0, 10);
    if (why === TWICE) {
      const old = (await opened(w)).find((o) => o.salt === salt)?.token || (await redis("HGET", "salts", salt));
      const coin = old && (await settle([old]))[0];
      throw Object.assign(no("You have launched this one already."), { coin: coin || null });
    }
    if (REVERTS[why]) throw no(REVERTS[why]);
    throw err;
  }
  token = token.toLowerCase();
  const network = gas * gasPrice, enough = balance >= value + (network * 13n) / 10n;
  const ticket = {
    token, coin: { name: d.name, symbol: d.symbol, about: d.about, logo: file, tax: d.tax, site: d.site, x: d.x, telegram: d.telegram },
    cost: { fee: Number(formatEther(price)), network: Number(formatEther(network)), buy: first, total: Number(formatEther(value + network)), usd },
    share, opens: cap, // opens: what the whole supply is worth at the first price, in ETH
    balance: Number(formatEther(balance)), enough,
  };
  if (!enough) return ticket; // a wallet that cannot launch costs nobody a look or a place on the shelf
  await fits({ ...d, pic }, () => spend("look"));
  await shelve(pic, () => spend("picture"));
  const draftRow = { token, salt, wallet: w, name: d.name, symbol: d.symbol, about: d.about, logo: file, tax: d.tax, at: Date.now() };
  await script(OPEN, [`draft:${token}`, "waiting", `wait:${w}`], [JSON.stringify(draftRow), token, Date.now(), WAIT]);
  const twin = await redis("HGET", "made", `${file}:${d.symbol}`); // the same picture and ticker, from another wallet or with another text
  return { ...ticket, tx: { to: FACTORY, data, value: hex(value) }, ...(twin && twin !== token ? { twin: getAddress(twin) } : {}) };
}

/* ---------------- what became of them ---------------- */
const WAIT = 3 * 86_400; // seconds a draft is remembered, so a coin is found even when its page never reports back
// KEYS: draft:<token>, waiting, wait:<wallet>  ARGV: record, token, now, seconds
const OPEN = `
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[4])
redis.call('ZADD', KEYS[2], ARGV[3] + 20000, ARGV[2])
redis.call('ZADD', KEYS[3], ARGV[3], ARGV[2])
redis.call('ZREMRANGEBYRANK', KEYS[3], 0, -61)
redis.call('EXPIRE', KEYS[3], ARGV[4])
return 1`;
// KEYS: draft:<token>, coins, launches, by:<wallet>, made, logo:<id>, salts, waiting, wait:<wallet>, shelf
// ARGV: token, record, time, "<logo>:<symbol>", salt, id of the picture
const RECORD = `
if redis.call('HSETNX', KEYS[2], ARGV[1], ARGV[2]) == 1 then
  redis.call('ZADD', KEYS[3], ARGV[3], ARGV[1])
  redis.call('ZADD', KEYS[4], ARGV[3], ARGV[1])
  redis.call('HSETNX', KEYS[5], ARGV[4], ARGV[1])
  redis.call('HSET', KEYS[7], ARGV[5], ARGV[1])
end
redis.call('PERSIST', KEYS[6])
redis.call('ZREM', KEYS[10], ARGV[6])
redis.call('DEL', KEYS[1])
redis.call('ZREM', KEYS[8], ARGV[1])
redis.call('ZREM', KEYS[9], ARGV[1])
return {redis.call('HGET', KEYS[2], ARGV[1]), redis.call('EXISTS', KEYS[6])}`;
const DAY = 86_400_000;
const parse = (list) => (list || []).map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter(Boolean);
const rows = async (tokens) => (tokens.length ? parse(await redis("MGET", ...tokens.map((t) => `draft:${t}`))) : []);
const opened = async (w) => rows(await redis("ZREVRANGE", `wait:${w}`, 0, 59));

/** Asks Pons' factory which of these drafts exist by now, and writes those down. The chain decides, never the page. */
export async function settle(tokens) {
  const list = await rows(tokens), found = [];
  if (list.length) {
    const seen = await many(list.map((o) => [FACTORY, pack("getLaunchedToken", [o.token]).slice(2)]), SURE);
    for (const [i, o] of list.entries()) {
      if (!seen[i]) continue;
      const l = decodeFunctionResult({ abi, functionName: "getLaunchedToken", data: `0x${seen[i]}` });
      if (!l.exists || l.token.toLowerCase() !== o.token || l.deployer.toLowerCase() !== o.wallet) continue;
      const coin = { a: getAddress(o.token), name: o.name, sym: o.symbol, about: o.about, logo: o.logo, by: o.wallet, at: Number(l.sweptAt) * 1000, tax: l.creatorTaxBps / 100 };
      const id = o.logo.split(".")[0], mine = `by:${o.wallet}`;
      const [kept, face] = await script(RECORD, [`draft:${o.token}`, "coins", "launches", mine, "made", `logo:${id}`, "salts", "waiting", `wait:${o.wallet}`, "shelf"], [o.token, JSON.stringify(coin), coin.at, `${o.logo}:${o.symbol}`, o.salt, id]);
      if (!face) console.error("Launchpad: a coin has lost its picture", coin.a, o.logo);
      found.push(JSON.parse(kept));
    }
  }
  const have = new Set(found.map((c) => c.a.toLowerCase())), rest = tokens.filter((t) => !have.has(t));
  return rest.length ? [...found, ...parse(await redis("HMGET", "coins", ...rest))] : found;
}
/** Drafts whose page was closed before it could report back: a handful at a time, the older the rarer, and after three days never again. */
let swept = 0;
async function sweep() {
  const now = Date.now();
  if (now - swept < 15_000) return;
  swept = now;
  const due = await redis("ZRANGEBYSCORE", "waiting", "-inf", now, "LIMIT", 0, 100);
  if (!due.length) return;
  const made = new Set((await settle(due)).map((c) => c.a.toLowerCase())), still = new Map((await rows(due)).map((o) => [o.token, o.at])), again = [], gone = [];
  for (const t of due) if (still.has(t)) again.push(now + Math.min(3_600_000, Math.max(20_000, (now - still.get(t)) / 2)), t); else gone.push(t);
  if (again.length) await redis("ZADD", "waiting", "XX", ...again);
  if (gone.length) await redis("ZREM", "waiting", ...gone);
  if (made.size) kept = null;
}
/** Which of these drafts are on the chain? A hash lets a refused transaction be told from a slow one. */
export async function check(w, asked) {
  const by = new Map((await settle(asked.map((a) => a.token))).map((c) => [c.a.toLowerCase(), c])), failed = new Set();
  await Promise.all(asked.filter((a) => a.hash && !by.has(a.token)).slice(-6).map(async ({ token, hash }) => { // the newest stand last
    if ((await ask("eth_getTransactionReceipt", [hash], SURE).catch(() => null))?.status === "0x0") failed.add(token);
  }));
  if (failed.size) for (const c of await settle([...failed])) by.set(c.a.toLowerCase(), c); // refused because an earlier attempt went through a moment ago?
  return { list: asked.map(({ token }) => {
    const coin = by.get(token);
    return coin ? (coin.by === w ? { token, state: "live", coin } : { token, state: "none" }) : { token, state: failed.has(token) ? "failed" : "waiting" };
  }) };
}

/* ---------------- the board ---------------- */
const YOUNG = 1440;
async function priced(coins) {
  const by = await quotes(coins.map((c) => c.a)).catch(() => null); // null: the price feed is silent
  return coins.map((c) => {
    const r = by?.get(c.a.toLowerCase()), min = Math.max(0, Math.round((Date.now() - c.at) / 60_000)), full = r && { ...r, ageMin: min };
    return { ...c, ageMin: min, ...(r ? { price: r.price, mc: r.mc, cash: r.cash, vol24: r.vol24, b24: r.b24, s24: r.s24, ch: r.ch[3], flags: (min < YOUNG ? score(full) : steady(full)).flags } : { quiet: by ? true : null }) };
  });
}
const picked = async (key, n) => { const list = await redis("ZREVRANGE", key, 0, n - 1); return list.length ? parse(await redis("HMGET", "coins", ...list)) : []; };
const soon = (p, ms) => Promise.race([p, new Promise((_, stop) => setTimeout(stop, ms, new Error("too slow")))]);
let kept = null, busy = null;
/** The newest coins launched here, with prices, at most twenty seconds old. */
export function board() {
  if (kept && Date.now() - kept.at < 20_000) return Promise.resolve(kept);
  return (busy ||= build().then((b) => (kept = b)).finally(() => { busy = null; }));
}
async function build() {
  await soon(sweep(), 5000).catch((err) => console.error("Launchpad: sweep failed", err.message));
  const [total, coins, wei, usd, pons] = await Promise.all([redis("ZCARD", "launches"), picked("launches", 90), launchFee().catch(() => null), dollars(), soon(getBoard(), 4000).catch(() => null)]);
  const rows = await priced(coins), sum = (k) => Math.round(rows.reduce((n, r) => n + (r[k] || 0), 0));
  return {
    at: Date.now(), open: true, total: Number(total), fee: wei === null ? null : Number(formatEther(wei)), usd, rows,
    sum: rows.some((r) => r.quiet === null) ? null : { traded: rows.filter((r) => r.b24 + r.s24 > 0).length, cash: sum("cash"), vol24: sum("vol24") },
    pons: pons && { hours: pons.hours, launches: pons.launches, traded: pons.traded, whole: pons.priced >= pons.launches && !pons.missed },
  };
}
/** The coins of one wallet, and the fees Pons holds for it. */
export async function mine(w) {
  const open = (await opened(w)).map((o) => o.token);
  if (open.length) await settle(open).catch((err) => console.error("Launchpad: settling failed", err.message));
  const [coins, fees] = await Promise.all([picked(`by:${w}`, 60).then(priced), escrow().then((e) => call(e, "balanceOf", [w])).then((n) => Number(formatEther(n))).catch(() => null)]);
  return { coins, fees };
}
let vault = null;
const escrow = async () => (vault ||= await call(FACTORY, "feeEscrow"));
/** Moves all ETH that Pons holds for this wallet into it. Again: only the wallet can send this. */
export async function claim(w) {
  const e = await escrow(), owed = await call(e, "balanceOf", [w]);
  if (!owed) throw no("There are no fees waiting for this wallet.");
  return { tx: { to: e, data: pack("claim"), value: "0x0" }, fees: Number(formatEther(owed)) };
}

/* ---------------- prepared lists ---------------- */
const KEY = /^[A-Za-z0-9_-]{22,64}$/;
const shelf = (key) => `set:${createHash("sha256").update(key).digest("hex").slice(0, 40)}`; // the link opens the list, the database alone does not
/** A list of drafts behind a link nobody can guess, and which of them are on the chain already. */
export async function drafts(key) {
  if (!KEY.test(key || "")) return null;
  const set = parse([await redis("GET", shelf(key))])[0];
  if (!set?.list?.length) return null;
  const made = await redis("HMGET", "made", ...set.list.map((d) => `${d.logo}:${d.symbol}`));
  return { title: set.title, list: set.list.map((d, i) => ({ ...d, token: made[i] || null })) };
}
export const saveDrafts = (key, set) => redis("SET", shelf(key), JSON.stringify(set));
