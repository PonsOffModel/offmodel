// What Model NFT and the market share: the state of the contract, the wallet, and one way to send a transaction.
import { h } from "./links.js";
import { post, send, explain, EXPLORER } from "./wallet.js";
import { known, open, reach } from "./connect.js";

export { EXPLORER, explain, h };
export const plain = (text) => Object.assign(new Error(text), { plain: true });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const button = (text, onclick, main = false, off = false) => h("button", { type: "button", textContent: text, onclick, className: main ? "main" : "", disabled: off });
/** Wei as ETH, without rounding a price to nothing. */
export const eth = (wei) => { const n = Number(BigInt(wei || 0) / 10n ** 10n) / 1e8; return `${n === 0 ? "0" : n.toLocaleString("en-US", n < 0.01 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 4 })} ETH`; };
/** To the last digit, for what somebody signs. */
export const exact = (wei) => { const s = BigInt(wei || 0).toString().padStart(19, "0"), f = s.slice(-18).replace(/0+$/, ""); return `${Number(s.slice(0, -18)).toLocaleString("en-US")}${f ? `.${f}` : ""} ETH`; };
export const say = (text, wrong = false) => { const n = document.querySelector("#say"); n.textContent = text; n.hidden = !text; n.classList.toggle("wrong", wrong); };

/** Everything the page knows. `state` is what everybody sees, `mine` what the signed-in wallet has.
    `asked` turns true once the chain had its first chance to answer, `unsure` when the site could not say who is signed in. */
export const x = { state: null, mine: null, wallet: null, busy: false, asked: false, unsure: false };
export const api = (body) => post({ ...body, wallet: x.wallet }, "/api/xmodel");
let turn = 0;
export async function refresh(own = true) {
  const my = ++turn;
  const res = await fetch("/api/xmodel").catch(() => null), s = res?.ok ? await res.json().catch(() => null) : null;
  if (my !== turn) return;
  x.asked = true;
  if (s) x.state = s;
  if (own && x.wallet && x.state?.open) { const w = x.wallet, m = await api({ do: "me" }).catch(() => null); if (my === turn && w === x.wallet && m) x.mine = m; }
}
/** Finds out who is signed in, and keeps listening. `draw` runs after every change. */
export async function begin(draw) {
  const who = () => fetch("/api/me").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const learn = (me) => { x.unsure = !me; if (me) { known(me); x.wallet = me.wallet; } };
  addEventListener("offmodel:wallet", async ({ detail }) => { x.wallet = detail; x.mine = null; x.unsure = false; say(""); draw(); await refresh(); draw(); });
  x.again = async () => { const [me] = await Promise.all([x.unsure ? who() : null, refresh()]); if (x.unsure) { learn(me); await refresh(); } draw(); };
  const [me] = await Promise.all([who(), refresh(false)]);
  learn(me);
  draw();
  if (x.wallet && x.state?.open) { await refresh(); draw(); }
  setInterval(async () => { if (document.hidden || x.busy || (x.state && !x.state.open)) return; await (x.unsure ? x.again() : refresh()); draw(); }, 20_000);
}
/** Has the wallet sign one thing and waits until the chain has it. `ask` is the request to the server that writes it.
    `sent` hears the transaction's number as soon as there is one, for a page that may be closed while it waits. */
export async function sign(ask, waiting, sent) {
  if (!x.wallet) { open(true); throw plain("Connect a wallet first."); }
  const w = x.wallet, provider = await reach(w);
  if (!provider) { open(true); throw plain("This page has lost sight of your wallet. Connect it again."); }
  const { tx } = await api({ do: "tx", ...ask });
  if (w !== x.wallet) throw plain("Another wallet is signed in now. Nothing was sent.");
  say("Your wallet is asking you now. Read what it says before you agree.");
  const hash = await send(provider, w, tx);
  sent?.(hash);
  say(waiting || "Sent. Waiting for the chain.");
  for (let i = 0; i < 90; i++) {
    await sleep(i < 10 ? 700 : 2000);
    const r = await api({ do: "check", hash }).catch(() => null);
    if (r?.state === "done") return { ...r, hash };
    if (r?.state === "failed") throw plain("The chain refused it. Nothing changed, only the network fee is gone.");
  }
  throw plain("The chain has not confirmed it yet. Look in your wallet, and reload this page in a minute.");
}
/** One thing at a time. */
export async function during(draw, work) {
  if (x.busy) return;
  x.busy = true; say(""); draw();
  try { await work(); } catch (err) { if (!err?.plain) console.warn(err); say(explain(err), true); }
  x.busy = false;
  await refresh();
  draw();
}
