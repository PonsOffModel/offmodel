// "Connect wallet", the same button and the same drawer on every page. Robinhood Wallet comes first, whether it is
// this browser itself, an app on this phone, or an app on a phone lying next to the computer.
import { h, LINKS } from "./links.js";
import { ROBINHOOD, discover, explain, post, signIn } from "./wallet.js";
import { again, code, follow, onPhone, pair } from "./phone.js";

const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const LAST = "offmodel-wallet", SHOWN = "offmodel-shown", WEEK = 7 * 864e5;
export const short = (a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
/** The address to open inside a wallet's own browser. On the launch page that is this page, with the list somebody has open. */
function here() {
  if (!/^\/launch(\.html)?$/.test(location.pathname)) return `${location.host}/dashboard`;
  let key = null;
  try { key = sessionStorage.getItem("offmodel-list"); } catch { /* no list then */ }
  return `${location.host}/launch${key ? `#set=${key}` : ""}`;
}

let wallets = [], offer = null, address = null, live = null, turn = 0, wrong = "";
let era = 0; // goes up when somebody signs in or out here, so that an answer from before cannot undo it

/* ---------------- who is signed in ---------------- */
function label() {
  for (const b of document.querySelectorAll("[data-plug]")) {
    b.classList.toggle("in", Boolean(address));
    if (address) b.replaceChildren(address.slice(0, 6), h("span", { className: "more", textContent: `…${address.slice(-4)}` })); else b.replaceChildren("Connect", h("span", { className: "more", textContent: "\u00a0wallet" }));
    b.setAttribute("aria-label", address ? `Wallet ${short(address)}` : "Connect wallet");
  }
}
/** The glowing $OFFMODEL in every header. Until the coin is launched it explains the economy, afterwards it opens the coin. */
function coin() {
  if (!/^0x[0-9a-fA-F]{40}$/.test(offer.token || "")) return;
  for (const a of document.querySelectorAll("[data-coin]")) Object.assign(a, { href: LINKS.buy || `https://dexscreener.com/robinhood/${offer.token}`, target: "_blank", rel: "noopener" });
}
/** The server has the last word on who is signed in; pages pass on what it said. */
export function known(me) {
  if (me.offer) { offer = me.offer; coin(); }
  if (me.wallet === undefined || me.wallet === address) return;
  address = me.wallet;
  store(SHOWN, address ? JSON.stringify([address, Date.now()]) : null);
  if (!address) live = null;
  label();
  if (box?.open) draw();
}
const tell = () => dispatchEvent(new CustomEvent("offmodel:wallet", { detail: address }));
try { const [a, at] = JSON.parse(store(SHOWN) || "[]"); if (/^0x[0-9a-f]{40}$/.test(a) && Date.now() - at < WEEK) address = a; } catch { /* not ours */ }

let looking = null, looked = 0;
/** Asks the server who is signed in and what is on offer. Fails when it does not answer. */
const look = () => (looking ||= (async () => {
  const my = era, r = await fetch("/api/me");
  if (!r.ok) throw new Error(`me ${r.status}`);
  const me = await r.json();
  looked = Date.now();
  known(my === era ? me : { offer: me.offer });
})().finally(() => { looking = null; }));
/** This page may have slept while somebody signed in or out elsewhere. */
async function wake() {
  const was = address;
  await look().catch(() => {});
  if (address !== was) tell();
}
addEventListener("pageshow", (e) => { if (e.persisted) wake(); });
addEventListener("storage", (e) => { if (e.key === SHOWN) wake(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - looked > 30_000) wake(); });

/** The wallet that signed in, ready for another request, or null when this page cannot reach it any more. */
export async function reach(wallet) {
  if (live?.wallet === wallet && live.provider.alive?.() !== false) return live.provider;
  const last = store(LAST);
  if (last === "phone") return offer?.phone ? again(offer.phone, wallet).catch(() => null) : null;
  return (wallets.find((w) => (w.rdns || w.name) === last) || (wallets.length === 1 ? wallets[0] : null))?.provider || null;
}
export async function leave() {
  await post({ do: "leave" });
  era++;
  reach(address).then((old) => old?.close?.(), () => {}); // the phone is told in the background
  follow(false);
  store(LAST, null);
  known({ wallet: null });
  tell();
}

/* ---------------- the drawer ---------------- */
let box = null, room = null;
const button = (text, onclick, main = false) => h("button", { type: "button", textContent: text, onclick, className: main ? "main" : "" });
const status = (text) => h("p", { className: "wait", role: "status", textContent: text });
const robinIcon = () => h("img", { src: "src/robinhood.png", alt: "", width: 40, height: 40 });

function make() {
  room = h("div");
  box = h("dialog", { id: "plug" }, h("div", { className: "top" }, h("h2", { id: "plugHead", tabIndex: -1, textContent: "Connect a wallet" }), button("Close", () => box.close())), room);
  box.setAttribute("aria-labelledby", "plugHead");
  // the empty part of the drawer belongs to the dialog too, so only the place of the press tells inside from outside
  const outside = (e) => { const b = box.getBoundingClientRect(); return e.target === box && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom); };
  let away = false;
  box.addEventListener("pointerdown", (e) => { away = outside(e); });
  box.addEventListener("click", (e) => { if (away && outside(e)) box.close(); });
  box.addEventListener("close", () => { turn++; wrong = ""; });
  document.body.append(box);
}
/** New content for the drawer. Whoever pressed something in the old one is not left on nothing. */
function fill(...nodes) {
  const was = room.contains(document.activeElement) ? document.activeElement.textContent : null;
  room.replaceChildren(...nodes);
  if (was !== null) ([...room.querySelectorAll("button,a")].find((b) => b.textContent === was) || room.querySelector("h3") || box.querySelector("h2")).focus();
}
/** Opens the drawer. `straight` goes to Robinhood Wallet at once. */
export async function open(straight = false) {
  if (!box) make();
  document.querySelector("dialog[open]")?.close();
  wrong = "";
  draw();
  box.showModal();
  if (!offer) {
    const my = turn;
    await look().catch(() => {}); // the drawer still works without the phone line
    if (my !== turn || !box.open) return;
    draw();
  }
  if (straight && !address) robinhood();
}
function draw() {
  box.querySelector("h2").textContent = address ? "Your wallet" : "Connect a wallet";
  if (address) {
    fill(h("p", { className: "addr", textContent: address }), h("div", { className: "go" },
      h("a", { href: "dashboard.html", textContent: "Open the dashboard" }),
      button("Sign out", async (e) => { e.target.disabled = true; try { await leave(); } catch (err) { e.target.disabled = false; e.target.textContent = explain(err); } })));
    return;
  }
  const own = ours(), others = wallets.filter((w) => w !== own);
  const line = (icon, name, note, onclick) => h("li", {}, h("button", { type: "button", onclick }, icon, h("span", {}, name, h("small", { textContent: note }))));
  fill(
    ...(wrong ? [h("p", { className: "wrong", role: "alert", textContent: wrong })] : []),
    h("ul", { className: "wallets" },
      line(robinIcon(), "Robinhood Wallet", own ? "Found in this browser" : !onPhone ? "The app on your phone" : offer?.phone ? "Opens the app on this phone" : "Open this site inside the app", robinhood),
      ...others.map((w) => line(w.icon ? h("img", { src: w.icon, alt: "", width: 40, height: 40 }) : h("i"), w.name, "Found in this browser", () => enter(w.provider, w.rdns || w.name, w.name))),
      ...(offer?.phone ? [line(h("i"), "Another phone wallet", onPhone ? "Copy a link into it" : "Scan a code with it", () => phone(false))] : []),
    ),
    h("p", { className: "fine", textContent: "Signing in is free. It is a message, not a transaction, and gives no access to your coins. We never ask for a seed phrase or a private key." }),
  );
}
const back = () => button("Other wallets", () => { turn++; draw(); });

async function enter(provider, key, name, note) {
  const my = ++turn;
  fill(note || status(`Look at ${name}. It asks twice: to show your address, then to sign.`), h("div", { className: "go" }, back()));
  try {
    const w = await signIn(provider);
    era++;
    store(LAST, key);
    known({ wallet: w });
    live = { wallet: w, provider };
    if (my === turn) box.close();
    tell();
  } catch (err) {
    console.warn(err);
    if (provider.phone) provider.close();
    if (my !== turn) return;
    wrong = explain(err);
    draw();
  }
}

const copy = (text, name) => { const b = button(name, async () => { const ok = await navigator.clipboard?.writeText(text).then(() => true, () => false); b.textContent = ok ? "Copied" : "This browser would not copy"; setTimeout(() => { b.textContent = name; }, 2500); }); return b; };
const steps = (...list) => h("ol", { className: "steps" }, ...list.map((s) => h("li", {}, ...[s].flat())));
const ours = () => wallets.find((w) => w.rdns === ROBINHOOD);
const title = (robin) => h("h3", { tabIndex: -1 }, robin ? robinIcon() : "", robin ? "Robinhood Wallet" : "Phone wallet");
async function robinhood() {
  const own = ours();
  if (own) return enter(own.provider, own.rdns, own.name);
  if (!offer) { // whether there is a phone line is something only the server knows
    const my = ++turn;
    fill(title(true), status("One moment."), h("div", { className: "go" }, back()));
    await look().catch(() => {});
    if (my !== turn || address) return;
  }
  return offer?.phone ? phone(true) : inside();
}
/** Without the phone line there is still one way in: the browser inside the app. */
function inside() {
  turn++;
  const why = offer?.phone ? "The app has a browser of its own. Open this site there:" : offer ? "It is a phone app without a browser extension, and this site cannot show it a code to scan yet. Until then, open the site inside the app:" : "The site did not answer, so there is no code to scan right now. You can open the site inside the app:";
  fill(
    title(true),
    h("p", { textContent: onPhone && offer ? "Open this site inside the app:" : why }),
    steps("Open Robinhood Wallet on your phone.", "Tap the globe to open its browser.", ["Go to ", h("strong", { textContent: here() }), "."], "Press Connect wallet there."),
    h("p", { className: "fine", textContent: "We have seen the globe on iPhone only. If your app shows none, use another wallet." }),
    h("div", { className: "go" }, copy(`${location.protocol}//${here()}`, "Copy the address"), ...(offer ? [] : [button("Try again", robinhood)]), back()),
  );
}
async function phone(robin) {
  const my = ++turn, name = robin ? "Robinhood Wallet" : "your wallet app", head = title(robin);
  fill(head, status("Opening a line to your phone."), h("div", { className: "go" }, back()));
  const again2 = (err) => {
    console.warn(err);
    if (my === turn) fill(head, h("p", { className: "wrong", role: "alert", textContent: err.code ? explain(err) : err.plain ? err.message : "The phone did not answer. Try again." }), h("div", { className: "go" }, button("Try again", () => phone(robin)), ...(robin ? [button("Use the app's own browser", inside)] : []), back()));
  };
  let line;
  try { line = await pair(offer.phone); } catch (err) { return again2(err); }
  line.done.catch(() => {}); // it is awaited below, or nobody cares any more
  if (my !== turn) { line.done.then((p) => p.close(), () => {}); return; }
  const wait = status(`Waiting for ${name}.`), app = () => h("a", { className: "main", href: line.link, textContent: "Open Robinhood Wallet" });
  if (onPhone) fill(head, h("p", { textContent: robin ? "The app opens and asks you to connect. Come back here afterwards: it asks once more, to sign in." : "Copy the link, then paste it where your wallet app scans codes." }), ...(robin ? [app()] : []), wait, h("div", { className: "go" }, copy(line.uri, "Copy the link"), ...(robin ? [button("Use the app's own browser", inside)] : []), back()));
  else {
    const qr = h("div", { className: "qr", role: "img" });
    qr.setAttribute("aria-label", `Code to scan with ${name}`);
    qr.innerHTML = code(line.uri); // drawn by our own library from a link we made ourselves
    fill(head, qr, steps(robin ? "Open Robinhood Wallet on your phone." : "Open your wallet app.", "Tap its scan icon and point it at the code.", "Accept the connection, then sign the message."), wait, h("div", { className: "go" }, copy(line.uri, "Copy the link"), back()));
  }
  let p;
  try { p = await line.done; } catch (err) { return again2(err); }
  if (my !== turn) { p.close(); return; }
  follow(robin);
  const note = h("div", {}, head, status(`Connected. ${p.name} now shows a message. Sign it to finish.`), h("p", { className: "fine", textContent: "No message there after a minute? Press Other wallets and connect once more." }), ...(onPhone && robin ? [h("a", { className: "main", href: "robinhood-wallet://", textContent: "Open Robinhood Wallet" })] : []));
  await enter(p, "phone", p.name, note);
}

discover((list) => { wallets = list; if (box?.open && !address && room.querySelector(".wallets")) draw(); });
label();
addEventListener("click", (e) => { if (e.target.closest?.("[data-plug]")) open(); });
