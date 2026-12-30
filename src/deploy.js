// The owner's page for putting the xMODEL contract on Robinhood Chain. It is linked from nowhere; the wallet signs.
import { h, fillFooters } from "./links.js";
import { CHAIN, EXPLORER, explain, send } from "./wallet.js";
import { known, open, reach } from "./connect.js";

const $ = (s) => document.querySelector(s), form = $("#form"), field = (n) => form.elements[n], KEEP = "offmodel-deploy";
const word = (n) => BigInt(n).toString(16).padStart(64, "0"), isAddress = (a) => /^0x[0-9a-fA-F]{40}$/.test(a);
const say = (text, wrong = false) => { const n = $("#say"); n.replaceChildren(...[text].flat()); n.hidden = !text.length; n.classList.toggle("wrong", wrong); };
const plain = (m) => Object.assign(new Error(m), { plain: true }), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fillFooters();
let wallet = null, build = null, busy = false;

/** An amount of ETH as wei, or null when it is not one. */
const toWei = (t) => { const m = /^(\d{1,5})(?:[.,](\d{1,18}))?$/.exec(t); return m ? BigInt(m[1]) * 10n ** 18n + BigInt((m[2] || "").padEnd(18, "0")) : null; };
/** The constructor's eight values behind the code, as Solidity expects them. */
function creation(v) {
  const base = [...new TextEncoder().encode(v.base)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return build.code + word(v.token) + word(BigInt(v.price) * 10n ** 18n) + word(v.owner) + word(v.treasury) + word(v.fee) + word(v.legendary) + word(256) + build.art.slice(2) + word(base.length / 2) + base.padEnd(Math.ceil(base.length / 64) * 64, "0");
}
function values() {
  const v = Object.fromEntries(["token", "price", "owner", "treasury", "fee", "legendary", "base"].map((n) => [n, field(n).value.trim()]));
  if (!isAddress(v.token)) throw plain("Write the contract address of $OFFMODEL.");
  if (!/^\d{4,9}$/.test(v.price)) throw plain("The price is a whole number of coins, at least 1000.");
  if (!isAddress(v.owner)) throw plain("The owner has to be an address.");
  const pct = Number(v.fee || 0);
  if (!(pct >= 0 && pct <= 5)) throw plain("The market fee is between 0 and 5 percent.");
  if (!isAddress(v.treasury) || BigInt(v.treasury) === 0n) throw plain("The treasury has to be an address. It receives the ETH.");
  const legendary = toWei(v.legendary);
  if (!legendary || legendary < 10n ** 16n) throw plain("Write the price of a Legendary in ETH, such as 2. The least is 0.01.");
  if (!/^(https|ipfs):\/\/\S+\/$/.test(v.base)) throw plain("The address of the files starts with https:// or ipfs:// and ends with a slash.");
  return { ...v, fee: Math.round(pct * 100), legendary };
}
/** Reads from the public nodes of the chain. The wallet only signs: not every wallet passes such questions on. */
let nodes = [...CHAIN.rpcUrls]; // some networks block the official one; whichever answers comes first from then on
async function node(method, params) {
  let last;
  for (const url of [...nodes]) {
    try {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }), signal: AbortSignal.timeout(nodes[0] === url && nodes.length > 1 ? 6000 : 12_000) }), out = await r.json();
      nodes = [url, ...nodes.filter((u) => u !== url)];
      if (out.error) throw Object.assign(new Error(out.error.message), { refused: true });
      return out.result;
    } catch (err) { last = err; if (err.refused) break; }
  }
  throw last;
}
const text = (hex) => { const b = hex.slice(2), n = Number(BigInt(`0x${b.slice(64, 128)}`)); return new TextDecoder().decode(Uint8Array.from(b.slice(128, 128 + n * 2).match(/../g) || [], (x) => parseInt(x, 16))); };
/** Asks the new contract for its values, and compares them with what was asked for. */
async function check(address, v) {
  const ask = async (sig) => node("eth_call", [{ to: address, data: sig }, "latest"]);
  const [token, price, owner, fee, art, treasury, least, files] = await Promise.all(["0x82bfefc8", "0xa035b1fe", "0x8da5cb5b", "0xc57981b5", "0x9cb84a01", "0x61d027b3", "0x15f44251", "0xe8a3d485"].map(ask));
  return [["$OFFMODEL", token, v.token], ["Price of five chests", price, BigInt(v.price) * 10n ** 18n], ["Owner", owner, v.owner], ["Market fee", fee, v.fee], ["Treasury", treasury, v.treasury], ["Lowest price of a Legendary", least, v.legendary], ["Fingerprint of the art", art, build.art]].map(([name, got, want]) => [name, BigInt(got) === BigInt(want)]).concat([["Address of the files", text(files) === `${v.base}0`]]);
}
async function readBack(address, v) {
  for (let i = 0; i < 6; i++) { try { return await check(address, v); } catch (err) { console.warn(err); await sleep(1500); } }
  return null;
}
async function deploy() {
  if (!wallet) return open();
  const v = values();
  if (v.owner.toLowerCase() !== wallet.toLowerCase() && !confirm("The owner is not the wallet that signs. Only the owner can change prices or move the files later. Is that what you want?")) return;
  if (store() && !confirm("This browser has put one contract on the chain already. Really put up another one?")) return;
  const eth = String(field("legendary").value).trim();
  if (!confirm(`Please check two values that can never be changed.\n\nThe ETH goes to:\n${v.treasury}\n\nA Legendary never costs less than ${eth} ETH.\n\nIs that right?`)) return;
  const provider = await reach(wallet);
  if (!provider) { open(true); throw plain("This page has lost sight of your wallet. Connect it again."); }
  const data = creation(v);
  let gas;
  try { gas = await node("eth_estimateGas", [{ from: wallet, data }]); } catch (err) { console.warn(err); throw plain("The rehearsal failed, so nothing was sent. Check that the coin address is right, and that this wallet holds a little ETH on Robinhood Chain."); }
  say("Your wallet is asking you now. It creates a contract and moves no coins.");
  const hash = await send(provider, wallet, { data, gas: `0x${((BigInt(gas) * 12n) / 10n).toString(16)}` });
  say("Sent. Waiting for the chain.");
  for (let i = 0; i < 60; i++) {
    await sleep(1500);
    const r = await node("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (!r?.blockNumber) continue;
    if (r.status !== "0x1") throw plain("The chain refused it. Only the network fee is gone.");
    try { localStorage.setItem(KEEP, r.contractAddress); } catch { /* storage blocked */ }
    say("It is on the chain. Reading its values back.");
    return done(r.contractAddress, await readBack(r.contractAddress, v));
  }
  throw plain(`The chain has not confirmed it yet. Look for this transaction before you try again: ${hash}`);
}
const store = () => { try { const a = localStorage.getItem(KEEP); return isAddress(a) ? a : null; } catch { return null; } };
/** `list` is what was compared, null when the chain did not answer, and missing for a contract from an earlier visit. */
function done(address, list) {
  const wrong = (list || []).filter(([, ok]) => !ok);
  $("#done").hidden = false;
  $("#done").replaceChildren(h("h2", { textContent: "The contract is on the chain" }), h("p", { className: "addr" }, h("a", { href: `${EXPLORER}/address/${address}`, target: "_blank", rel: "noopener", textContent: address })),
    h("p", { textContent: wrong.length ? `These values are not what you asked for: ${wrong.map(([n]) => n).join(", ")}. Do not use this contract.` : list === null ? "The contract is there, but its values could not be read back. Compare them on the block explorer before you use it." : list ? `Read back and compared: ${list.map(([n]) => n).join(", ")}. All as you wrote them.` : "Give this address to whoever runs the site. It becomes the setting XMODEL_ADDRESS." }));
}
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (busy) return;
  busy = true; $("#go").disabled = true; say("");
  try { await loading; await deploy(); if ($("#done").hidden === false) say(""); } catch (err) { say(explain(err), true); }
  busy = false; $("#go").disabled = false;
});
let filled = ""; // the wallet this page wrote into the fields itself
function draw() {
  $("#go").textContent = wallet ? "Put the contract on the chain" : "Connect wallet";
  if (wallet) { if (!field("owner").value || field("owner").value === filled) field("owner").value = wallet; filled = wallet; }
}
addEventListener("offmodel:wallet", ({ detail }) => { wallet = detail; draw(); });
const loading = Promise.all([fetch("src/xmodel-code.json").then((r) => r.json()), fetch("/api/me").then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
const [code, me] = await loading;
build = code;
$("#art").textContent = build.art;
if (me) { known(me); wallet = me.wallet; if (me.offer?.token) field("token").value = me.offer.token; }
draw();
if (store()) done(store());
