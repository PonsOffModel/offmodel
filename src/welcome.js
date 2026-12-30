// The two windows that greet a visitor on the front page: first the wallet, then the rare cards.
// Both can be waved away, and they come once per visit. src/app.js loads this when he has arrived.
import { TIERS, deck } from "./card.js";
import { cardEl } from "./foil.js";
import { num } from "./days.js";
import { h } from "./links.js";
import { open as plug } from "./connect.js";
import { pop, press } from "./pop.js";

const KEY = "offmodel-welcome", sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const seen = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
const get = (path) => fetch(path, { signal: AbortSignal.timeout(9000) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
let wallet = null;
addEventListener("offmodel:wallet", (e) => { wallet = e.detail; });

async function askWallet(launched) {
  const title = h("h2", { textContent: "Connect Robinhood Wallet" });
  const go = await pop("hello", title,
    h("div", { className: "link", ariaHidden: "true" }, h("img", { src: "src/icon-180.png", alt: "" }), h("i"), h("img", { src: "src/robinhood.png", alt: "" })),
    title,
    h("p", { textContent: launched ? "Connect, and he reads at once how much $OFFMODEL you hold." : "Sign in with your wallet. As soon as $OFFMODEL has launched, he reads how much of it you hold." }),
    h("p", { className: "fine", textContent: "It is a free signature. It moves nothing and gives no access to your coins." }),
    h("div", { className: "go" }, press("go", "Connect Robinhood Wallet", true), press("", "Not now")));
  if (go !== "go") return;
  const signed = new Promise((r) => addEventListener("offmodel:wallet", r, { once: true }));
  plug(true);
  const drawer = document.querySelector("#plug");
  // done when the wallet has signed, or when the drawer was closed without it
  await Promise.race([signed, new Promise((r) => drawer.addEventListener("close", () => setTimeout(r, 250), { once: true }))]);
}

async function showCards(launched) {
  const [state, me] = await Promise.all([get("/api/xmodel"), wallet ? get("/api/me?all=1") : null]);
  const price = state?.price || 100_000, own = me?.offer?.token && typeof me.own === "number" ? Math.floor(me.own) : null, rest = state?.open ? state.rest : 0;
  const chests = own === null ? 0 : own >= (price * rest) / 5 ? rest : Math.floor(own / price) * 5, gone = Boolean(state?.open && !rest), title = h("h2", { textContent: "Ten of a thousand are Legendary" }), words = [];
  if (own !== null) words.push(h("p", { className: "purse" }, "You hold ", h("b", { textContent: `${num(own)} $OFFMODEL` }), !state?.open || gone ? "." : chests ? `, enough for ${num(chests)} chests.` : `. Five chests cost ${num(price)}.`));
  // three different things: open, not open and why, and nobody could say
  words.push(h("p", { textContent: gone ? "1,000 xMODEL cards, from Common to Legendary. All chests are sold, so a card now comes from somebody who holds one." : state?.open ? `1,000 xMODEL cards, from Common to Legendary. Burning ${num(price)} $OFFMODEL opens five chests, and what comes out is chance.` : state ? `There will be 1,000 xMODEL cards, from Common to Legendary. Burning ${num(price)} $OFFMODEL will open five chests, and what comes out is chance.` : "xMODEL is a set of 1,000 cards, from Common to Legendary. They come out of chests, and which one is chance." }));
  if (state?.open && !gone) words.push(h("p", { className: "fine", textContent: `${num(state.left[4])} of ${TIERS[4].count} Legendary cards can still be won, or bought in the market from ${Number(BigInt(state.legendary) / 10n ** 14n) / 1e4} ETH.` }));
  if (state && !state.open) words.push(h("p", { className: "fine", textContent: `The chests are not open yet: ${launched ? "the contract with the cards is not on the chain" : "$OFFMODEL has to launch first"}. Practice chests work already, and they burn and win nothing.` }));
  const fan = h("div", { className: "trio", ariaHidden: "true" }, h("i", { className: "beams" }), ...[20, 1, 60].map((id) => cardEl(id, { now: true, far: 14 })));
  const go = await pop("cards", title, fan, title,
    h("ul", { className: "ranks" }, ...[4, 3, 2, 1, 0].map((t) => h("li", { className: `r${t}` }, h("b", { textContent: num(TIERS[t].count) }), ` ${TIERS[t].name}`))),
    ...words, h("p", { className: "next" }, h("b", { textContent: "Upcoming" }), " A listing of all 1,000 Model NFTs, planned for January 2027. It is not confirmed yet."), h("div", { className: "go" }, ...(gone ? [press("market", "Go to the market", true)] : [press("nft", state?.open ? "Open chests" : state ? "Try a practice chest" : "See Model NFT", true), press("market", "See all cards")]), press("", "Not now")));
  if (go) location.href = go === "nft" ? "nft.html" : "market.html";
}

/** `free` says whether he is alone with the visitor: nothing typed, nothing open, not in the terminal. */
export async function welcome(free) {
  if (seen()) return;
  const styles = ["card", "welcome"].map((n) => new Promise((r) => document.head.append(h("link", { rel: "stylesheet", href: `src/${n}.css`, onload: r, onerror: r }))));
  const [me] = await Promise.all([get("/api/me"), ...styles, sleep(500)]);
  const alone = () => free() && !document.querySelector("dialog[open]") && !document.hidden;
  for (let i = 0; i < 40 && !alone(); i++) await sleep(250);
  if (!alone()) return; // somebody who is busy already is left alone; the next visit asks again
  try { sessionStorage.setItem(KEY, "1"); } catch { /* storage blocked: it comes again after a reload */ }
  wallet ||= me?.wallet || null;
  deck();
  const launched = Boolean(me?.offer?.token);
  if (!wallet) { await askWallet(launched); await sleep(180); }
  if (!document.querySelector("dialog[open]")) await showCards(launched);
}
