// Who is asking. Two signed cookies and nothing else: a random visitor number, and the wallet that signed in.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createPublicClient, custom, getAddress, isAddress, verifyMessage } from "viem";
import { createSiweMessage } from "viem/siwe";
import { ask } from "./pons.js";

export const CHAIN = 4663;
const SECRET = process.env.SESSION_SECRET || randomBytes(32).toString("hex"); // without the variable, a restart forgets everyone
const WEEK = 7 * 86_400, YEAR = 365 * 86_400, NONCE_MS = 10 * 60_000;

const sign = (kind, text) => createHmac("sha256", SECRET).update(`${kind}|${text}`).digest("base64url");
export const blur = (text) => sign("blur", text).slice(0, 22); // a network address is only ever stored like this
const seal = (kind, text) => `${text}.${sign(kind, text)}`;
function unseal(kind, value) {
  const cut = String(value || "").lastIndexOf("."), text = String(value || "").slice(0, cut);
  if (cut < 1) return null;
  const a = Buffer.from(sign(kind, text)), b = Buffer.from(String(value).slice(cut + 1));
  return a.length === b.length && timingSafeEqual(a, b) ? text : null;
}

const cookies = (req) => Object.fromEntries(String(req.headers.cookie || "").split(/;\s*/).map((c) => { const i = c.indexOf("="); return [c.slice(0, i), c.slice(i + 1)]; }));
const secure = (req) => String(req.headers["x-forwarded-proto"] || "").startsWith("https");
function put(req, res, name, value, age) {
  const old = [res.getHeader("Set-Cookie") || []].flat().filter((c) => !c.startsWith(`${name}=`));
  res.setHeader("Set-Cookie", [...old, `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure(req) ? "; Secure" : ""}`]);
}

/** The visitor behind this request; a new one gets a cookie. `day` and `used` are the fallback count. */
export function visitor(req, res) {
  const m = /^([\w-]{16,32})\.(\w+)\.(\d{1,4})$/.exec(unseal("visitor", cookies(req).om_v) || "");
  const v = m ? { id: m[1], day: m[2], used: Number(m[3]), fresh: false } : { id: randomBytes(15).toString("base64url"), day: "0", used: 0, fresh: true };
  if (!m) remember(req, res, v);
  return v;
}
export const remember = (req, res, v) => put(req, res, "om_v", seal("visitor", `${v.id}.${v.day}.${v.used}`), YEAR);

/** The wallet that signed in on this browser, or null. */
export function wallet(req) {
  const m = /^(0x[0-9a-f]{40})\.(\d+)$/.exec(unseal("wallet", cookies(req).om_w) || "");
  return m && Number(m[2]) > Date.now() ? m[1] : null;
}
export const leave = (req, res) => put(req, res, "om_w", "", 0);

/** The text a wallet signs. It is rebuilt here from the address and the time, so nothing a page sends is trusted. */
function letter(req, id, address, at) {
  const host = String(req.headers.host || "localhost"); // never a forwarded name, which a stranger could write
  return createSiweMessage({
    domain: host, address: getAddress(address), uri: `${secure(req) ? "https" : "http"}://${host}`, version: "1", chainId: CHAIN,
    statement: "Sign in to OFFMODEL. This is free, sends no transaction and gives no access to your coins.",
    // tied to this browser and this minute, so a signature taken elsewhere opens nothing
    nonce: createHmac("sha256", SECRET).update(`nonce|${id}|${address.toLowerCase()}|${at}`).digest("hex").slice(0, 32),
    issuedAt: new Date(at), expirationTime: new Date(at + NONCE_MS),
  });
}
export function invite(req, res, address) {
  if (!isAddress(address, { strict: false })) return null;
  const at = Date.now();
  return { at, message: letter(req, visitor(req, res).id, address, at) };
}
/** Checks the signature and signs the wallet in. Plain wallets are checked here, smart ones by asking their contract. */
export async function enter(req, res, { address, at, signature }) {
  const now = Date.now(), v = visitor(req, res);
  if (v.fresh || !isAddress(address, { strict: false }) || !Number.isInteger(at) || at > now + 5000 || now - at > NONCE_MS) return null;
  if (typeof signature !== "string" || !/^0x[0-9a-fA-F]{2,20000}$/.test(signature)) return null;
  const message = letter(req, v.id, address, at);
  if (!(await verifyMessage({ address, message, signature }).catch(() => false))) {
    let down = null;
    const request = ({ method, params }) => ask(method, params, { sure: true }).catch((err) => { if (!/revert/i.test(err.message)) down = err; throw err; });
    const ok = await createPublicClient({ transport: custom({ request }, { retryCount: 0 }) }).verifyMessage({ address, message, signature });
    if (!ok && down) throw down; // a silent node is not a wrong signature
    if (!ok) return null;
  }
  const a = address.toLowerCase();
  put(req, res, "om_w", seal("wallet", `${a}.${now + WEEK * 1000}`), WEEK);
  return a;
}

/** The network a request comes from. IPv6 hands every home a whole block, so only its first half counts. */
export function network(req) {
  const ip = String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
  if (!ip.includes(":") || /^::ffff:\d+\./i.test(ip)) return ip;
  const [head, tail] = ip.split("::"), a = head ? head.split(":") : [], b = tail ? tail.split(":") : [];
  return [...a, ...Array(ip.includes("::") ? Math.max(0, 8 - a.length - b.length) : 0).fill("0"), ...b].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}
/** Requests that change something must come from this page itself. */
export const foreign = (req) => { const site = req.headers["sec-fetch-site"]; return Boolean(site && site !== "same-origin"); };
