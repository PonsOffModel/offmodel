// Model NFT: pay, wait for the number, open. The chest shows what the contract has already decided, and nothing else.
import { TIERS, SUPPLY, deck, tierOf } from "./card.js";
import { cardEl } from "./foil.js";
import { chest } from "./chest.js";
import { flip, loud, sfx } from "./sfx.js";
import { count, num } from "./days.js";
import { fillFooters, shop } from "./links.js";
import { open as plug } from "./connect.js";
import { fire, pop, press } from "./pop.js";
import { api, begin, button, during, h, plain, say, sign, sleep, x } from "./xchain.js";

const $ = (s) => document.querySelector(s);
const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const UNSEEN = "offmodel-chests", SENT = "offmodel-burnt"; // orders this wallet has not seen open yet; a payment that was on its way when the page was closed
fillFooters();

let times = 1, line = [], shown = [], real = false, playing = false, rush = false; // line: cards still to come out, shown: cards that did
const box = chest($("#chest"));

/** The way to the coin, for somebody who does not have enough of it. */
const get = (main) => { const to = shop(); return to ? [h("a", { className: main ? "main" : "", href: to, target: "_blank", rel: "noopener", textContent: "Get $OFFMODEL" })] : []; };
/** The chance that at least one of five chests holds one of these tiers, with what is inside right now. */
const luck = (left, tiers) => { const all = left.reduce((a, b) => a + b, 0), good = tiers.reduce((a, t) => a + left[t], 0); return all < 5 ? (all ? good / all : 0) : 1 - Array.from({ length: 5 }, (_, k) => Math.max(0, all - good - k) / (all - k)).reduce((a, b) => a * b, 1); };

/* ---------------- the show ---------------- */
const pips = () => { const all = shown.length + line.length; $("#pips").replaceChildren(...shown.map((id) => h("li", { className: `t${tierOf(id)}` })), ...line.map(() => h("li"))); $("#pips").hidden = all < 2; };
const wait = (ms) => (rush || calm ? sleep(Math.min(ms, 90)) : sleep(ms));
async function next() {
  if (playing || !line.length) return;
  playing = true; stage();
  const id = line.shift(), tier = tierOf(id), t = deck()[id], slot = $("#slot");
  $("#shout").textContent = "";
  const old = slot.firstElementChild;
  if (old?.classList.contains("idle")) { old.classList.add("gone"); await wait(220); }
  else if (old) { old.classList.add("gone"); await wait(220); await box.shut(); await box.fall(); sfx("fall"); await wait(260); }
  slot.replaceChildren();
  sfx("charge", tier);
  await box.charge(tier);
  sfx("burst", tier);
  await box.burst();
  $("#stage").dataset.tier = tier;
  const card = h("div", { className: `rise r${tier}` }, cardEl(id, { now: true, far: 16, turned: true }));
  slot.replaceChildren(card);
  await wait([900, 1000, 1150, 1500, 2000][tier]);
  card.classList.add("landed");
  $("#shout").replaceChildren(h("b", { className: `t${tier}`, textContent: TIERS[tier].name }), h("span", { textContent: `${t.name} #${id}` }));
  shown.push(id);
  pips();
  playing = false; stage();
  if (rush && line.length) { await wait(200); return next(); }
  if (!line.length) finish();
}
async function finish() {
  rush = false;
  await wait(500);
  const keys = document.activeElement?.id === "next";
  const hand = $("#hand"), best = [...shown].sort((a, b) => a - b);
  hand.hidden = false;
  hand.replaceChildren(h("h2", { tabIndex: -1, textContent: real ? `${count(shown.length, "card")} for you` : x.state?.open ? "What these chests could have given" : "What you would have drawn" }),
    h("ul", { className: "fan" }, ...best.map((id) => h("li", {}, h("a", { href: `market.html#${id}` }, cardEl(id), h("span", { textContent: deck()[id].name }), h("small", { textContent: TIERS[tierOf(id)].name }))))),
    h("p", { className: real ? "" : "soft", textContent: real ? "They are in your wallet. Stake them for free answers, or put them up for sale." : "This was practice, with all 1,000 cards inside. Nothing was burned, none of these cards is yours, and the real odds are further down." }),
    ...(real ? [h("div", { className: "go" }, h("a", { className: "main", href: "market.html#mine", textContent: "See your cards" }))] : x.state?.open && x.state.rest > 0 ? [h("div", { className: "go" }, button(`Open real ones for ${num(cost(1))}`, () => { $("#bench").scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" }); $("#bench .main")?.focus({ preventScroll: true }); }, true))] : []));
  stage(); bench();
  if (keys) hand.querySelector("h2").focus({ preventScroll: true }); // the button that had the focus is gone
}
function show(ids, isReal) {
  line = [...ids].sort((a, b) => b - a); // the best one comes last
  shown = []; real = isReal; rush = false;
  $("#shout").textContent = ""; $("#hand").hidden = true; delete $("#stage").dataset.tier;
  pips(); stage();
  $("#stage").scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
}
/** Five cards from the full set, with the odds of the full set. */
function practice() {
  const ids = new Set();
  while (ids.size < 5) ids.add(1 + Math.floor(Math.random() * SUPPLY));
  show(ids, false); bench();
  (async () => { next(); })();
}
function stage() {
  const n = line.length;
  $("#hit").disabled = !n; $("#hit").setAttribute("aria-disabled", String(playing || !n)); // not `disabled` in between: that would take the focus away
  $("#mode").textContent = (shown.length || n) && !real ? "Practice: nothing is burned, nothing is won" : "";
  const b = $("#next"); if (b) { b.setAttribute("aria-disabled", String(playing || !n)); b.textContent = n ? (shown.length ? `Next chest, ${n} left` : "Open the first chest") : "All open"; }
}
$("#hit").addEventListener("click", next);
$("#mute").textContent = loud() ? "Sound on" : "Sound off";
$("#mute").setAttribute("aria-pressed", String(loud()));
$("#mute").addEventListener("click", (e) => { const on = flip(); e.target.textContent = on ? "Sound on" : "Sound off"; e.target.setAttribute("aria-pressed", String(on)); if (on) sfx("tick"); });

/* ---------------- the rules, before anything else ---------------- */
const TERMS = "offmodel-terms"; // "seen" once per visit, "yes" when somebody pressed the button that says so
let terms = null, told = "";
try { told = sessionStorage.getItem(TERMS) || ""; } catch { /* storage blocked: they come again after a reload */ }
const tell = (v) => { told = v; try { sessionStorage.setItem(TERMS, v); } catch { /* storage blocked */ } };
/** What a chest costs and that the coins burn. Resolves with true when the visitor said yes to it. */
/** `n` times five chests, or the few that are left, and what they burn. */
const lot = (n) => Math.min(n * 5, Math.max(0, x.state.rest)), cost = (n) => Math.ceil((x.state.price * lot(n)) / 5);
function rules() {
  return (terms ||= (async () => {
    const s = x.state, each = cost(1), own = x.mine ? Math.floor(x.mine.own) : null, title = h("h2", {}, "You need ", h("b", { textContent: `${num(each)} $OFFMODEL` }), lot(1) === 5 ? " to open five chests" : ` to open the last ${count(lot(1), "chest")}`);
    if (!told) tell("seen");
    const go = await pop("terms", title,
      h("div", { className: "pyre", ariaHidden: "true" }, h("b", { textContent: num(each) }), fire(h("canvas"))),
      title,
      h("ul", {},
        h("li", {}, h("b", { textContent: `${lot(1) === 1 ? "One chest, one card" : `${lot(1)} chests, ${lot(1)} cards`}.` }), ` No chest is empty. Every card is an NFT you keep, sell or stake for free answers.`),
        h("li", {}, h("b", { textContent: "Hold them first." }), ` Your wallet must hold ${num(each)} $OFFMODEL, and a little ETH for the network fee.`),
        h("li", {}, h("b", { textContent: "They will be burned." }), " The coins are gone for good. Nobody can give them back."),
        h("li", {}, h("b", { textContent: "The card is chance." }), " Each chest holds one Model NFT, and most of them are Common.")),
      ...(own === null ? [] : [h("p", { className: "purse" }, "You hold ", h("b", { textContent: `${num(own)} $OFFMODEL` }), own >= each ? "." : `. ${num(each - own)} are missing.`)]),
      ...(s.open ? [] : [h("p", { className: "fine", textContent: "The chests are not open yet, so nobody can burn anything today. Practice chests are free." })]),
      h("div", { className: "go" }, ...(s.open ? [press("yes", "I understand", true), press("try", "Practise first"), ...(own !== null && own < each ? get() : [])] : [press("try", "Try a practice chest", true), press("", "Close")])));
    terms = null;
    if (go === "yes") tell("yes");
    if (go === "try") practice();
    return go === "yes";
  })());
}
/** Once per visit, by itself. Whoever has chests on the way knows the rules already. */
const greet = () => { if (!told && x.state && x.state.rest > 0 && (!x.wallet || !x.state.open || x.mine) && !x.busy && !playing && !line.length && !x.mine?.orders.length && !kept().length && !sent() && !document.querySelector("dialog[open]")) rules(); };
const after = (work) => async () => { if (told === "yes" || (await rules())) work(); };

/* ---------------- paying and opening ---------------- */
const drawer = (name) => { // what this browser remembers for this wallet and this contract
  const key = () => `${x.wallet}@${(x.state?.contract || "").slice(2, 10)}`, all = () => { try { return JSON.parse(store(name) || "{}") || {}; } catch { return {}; } };
  return [() => all()[key()] || null, (v) => { const a = all(); if (v) a[key()] = v; else delete a[key()]; store(name, Object.keys(a).length ? JSON.stringify(a) : null); }];
};
const [orders_, setOrders] = drawer(UNSEEN), [sent, setSent] = drawer(SENT);
const kept = () => orders_() || [], keep = (list) => { const l = [...new Set(list)].slice(-12); setOrders(l.length ? l : null); };
const clock = () => Date.now() + (x.mine?.now ? x.mine.now - x.mine.seen : 0);
const allow = () => during(draw, async () => { await sign({ what: "approve", times }, "Sent. Waiting until the contract may burn that much."); say("Done. Now you can burn them."); });
const pay = () => { const n = times, { price, taken } = x.state, burned = cost(n), got = lot(n); return during(draw, async () => {
  const r = await sign({ what: "pay", times: n, price, taken }, "Burning. The chests are on their way.", (hash) => setSent({ hash, at: Date.now() }));
  if (r.order !== null) keep([...kept(), r.order]);
  setSent(null);
  say(`${num(burned)} $OFFMODEL burned. ${count(got, "chest")} ${got === 1 ? "is" : "are"} yours.`);
}); };
/** A payment that was sent just before the page was closed: its chests must not be forgotten. */
async function recall() {
  const s = sent();
  if (!s || x.busy) return;
  const r = await api({ do: "check", hash: s.hash }).catch(() => null);
  if (r?.state === "done" && r.order !== null) keep([...kept(), r.order]);
  if (r?.state === "done" || r?.state === "failed" || Date.now() - s.at > 86_400_000) { setSent(null); draw(); }
}
const open = () => during(draw, async () => {
  const orders = x.mine.orders.map((o) => o.order), r = await sign({ what: "open", most: Math.min(BIG, x.mine.ahead) }, "Opening. The chain is turning the keys.");
  await reveal([...new Set([...kept(), ...orders])], r.cards);
});
const BIG = 40; // chests one signature can open
/** Shows the cards of these orders. Somebody else may have opened them already; that changes nothing about what is inside. */
async function reveal(orders, sure = []) {
  const [out, m] = await Promise.all(["drawn", "me"].map((what) => api({ do: what, orders }).catch(() => null))), ids = [...new Set([...(out?.cards || []), ...sure])];
  const still = m ? orders.filter((o) => m.orders.some((q) => q.order === o)) : orders;
  if (!ids.length) {
    if (!out || !m) throw plain("The chain did not say which cards came out. Nothing is lost. Try again in a minute.");
    keep(still);
    throw plain(still.length ? `That opened chests of other people who paid before you. ${count(m.ahead, "chest")} to go until all of yours are open: press once more.` : "These chests were opened a while ago. Their cards are in the market, under Yours.");
  }
  keep(still);
  say("");
  show(ids, true);
}
let tick = 0;
function bench() {
  clearTimeout(tick);
  const s = x.state, m = x.mine, at = $("#bench"), rows = [], go = h("div", { className: "go" }), waiting = line.length > 0 || playing;
  const again = () => button(shown.length && !real ? "Practise again" : "Practise first", practice);
  if (waiting) {
    go.append(Object.assign(button("Open the first chest", next, true), { id: "next" }), button("Open all", () => { rush = true; next(); }));
  } else if (!s) {
    rows.push(h("p", { textContent: x.asked ? "The chain did not answer, so this page cannot say which cards are still inside." : "Reading the contract." }));
    if (x.asked) go.append(button("Try again", () => x.again?.(), true));
  }
  else if (!s.open) {
    rows.push(h("p", { className: "big", textContent: `Have ${num(s.price || 100_000)} $OFFMODEL ready.` }), h("p", { textContent: "That opens the first five chests as soon as $OFFMODEL has launched on Pons and the card contract is live. The chests are still shut until then, and practice is free." }));
    go.append(button(shown.length ? "Practise again" : "Try a practice chest", practice, true), ...get());
  } else if (x.unsure) {
    rows.push(h("p", { textContent: "The site could not say whether you are signed in." }));
    go.append(button("Try again", () => x.again?.(), true));
  } else if (!x.wallet) {
    rows.push(h("p", { textContent: "Connect Robinhood Wallet and this page reads how much $OFFMODEL you hold." }));
    go.append(button("Connect wallet", () => plug(), true), again());
  } else if (!m) rows.push(h("p", { textContent: "Reading your wallet." }));
  else {
    m.seen ||= Date.now();
    const each = cost(1), can = [4, 3, 2, 1].find((n) => (n - 1) * 5 < s.rest && m.own >= cost(n)) || 0, unseen = kept().filter((o) => o < m.head), coming = Boolean(sent()) || kept().some((o) => o >= m.head && !m.orders.some((q) => q.order === o));
    if (m.orders.length) keep([...kept(), ...m.orders.map((o) => o.order)]);
    times = Math.max(1, Math.min(times, Math.max(1, can)));
    if (m.orders.length) {
      const n = m.orders.reduce((a, o) => a + o.left, 0), secs = Math.ceil((Math.max(...m.orders.map((o) => o.at)) - clock()) / 1000), others = m.ahead - n;
      rows.push(h("p", { className: "big", textContent: `${count(n, "chest")} waiting for you.` }), h("p", { textContent: secs > 0 ? `The number that decides is drawn in ${count(secs, "second")}.` : `The number is out.${others > 0 ? ` ${count(others, "chest")} of other people come first, and you open them on the way. ${m.ahead > BIG ? `That takes ${Math.ceil(m.ahead / BIG)} signatures, or a little patience: every new buyer opens some too.` : "It costs only a little more network fee."}` : ""}` }));
      go.append(button(secs > 0 ? `Wait ${secs} s` : "Open them", open, true, x.busy || secs > 0));
      if (secs > 0) tick = setTimeout(bench, 500);
    } else if (m.stuck) {
      rows.push(h("p", { className: "big", textContent: "The line has to move first." }), h("p", { textContent: "Chests of other people have waited for more than a day. Anyone can open them for their owners, and until then nobody can buy new ones." }));
      go.append(button("Open them for their owners", () => during(draw, async () => { await sign({ what: "open", most: BIG }, "Opening."); say("Done. Thank you."); }), true, x.busy));
    } else if (unseen.length) {
      rows.push(h("p", { className: "big", textContent: "Your chests are open." }), h("p", { textContent: "What is inside was decided when the number came out, whoever turned the key." }));
      go.append(button("See what was inside", () => during(draw, () => reveal(unseen)), true, x.busy));
    } else if (coming) {
      rows.push(h("p", { className: "big", textContent: "Your payment is on its way." }), h("p", { textContent: "Waiting until the chain shows it." }));
      tick = setTimeout(async () => { await recall(); if (!x.busy) await x.again?.(); }, 3000);
    } else if (s.rest <= 0) rows.push(h("p", { className: "big", textContent: "All chests are gone." }), h("p", {}, "The cards live on in the ", h("a", { href: "market.html", textContent: "market" }), "."));
    else {
      rows.push(h("p", { className: "purse" }, "You hold ", h("b", { textContent: `${num(Math.floor(m.own))} $OFFMODEL` }), can ? `, enough for ${count(lot(can), "chest")}${can === 4 ? " at a time" : ""}.` : lot(1) === 5 ? `. Five chests cost ${num(each)}.` : `. The last ${count(lot(1), "chest")} cost ${num(each)}.`));
      const bar = h("i"); bar.style.width = `${Math.min(100, (m.own / each) * 100)}%`;
      if (!can) rows.push(h("div", { className: "meter", role: "img", ariaLabel: `${Math.floor((m.own / each) * 100)}% of the price` }, bar)), go.append(...get(true));
      else {
        if (can > 1) rows.push(h("div", { className: "steps", role: "group", ariaLabel: "How many chests" }, ...Array.from({ length: can }, (_, i) => { const b = button(`${lot(i + 1)}`, () => { times = i + 1; bench(); }, false, x.busy); b.setAttribute("aria-pressed", String(times === i + 1)); b.setAttribute("aria-label", `${lot(i + 1)} chests`); return b; })));
        const enough = m.allowed >= cost(times);
        go.append(button(enough ? `Burn ${num(cost(times))} for ${count(lot(times), "chest")}` : `Allow the contract to burn ${num(cost(times))}`, after(enough ? pay : allow), true, x.busy));
        rows.push(h("p", { className: "fine", textContent: enough ? "This burns the coins for good. A few seconds later you open the chests with one more signature." : "Three signatures in all: allow this exact amount, burn it, open the chests. The first one moves nothing." }));
      }
      go.append(again());
    }
    if (s.coming) rows.push(h("p", { className: "fine", textContent: `The price falls to ${num(s.coming.price)} on ${new Date(s.coming.at * 1000).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.` }));
  }
  at.replaceChildren(...rows, ...(go.childElementCount ? [go] : []));
  stage();
}

/* ---------------- the odds ---------------- */
const FACES = [[1, 2, 7], [20, 33, 12], [60, 70, 140], [300, 200, 190], [500, 900, 620]];
function ladder() {
  const s = x.state, lost = !s && x.asked, left = s?.left || TIERS.map((t) => t.count), all = left.reduce((a, b) => a + b, 0), out = SUPPLY - all, unopened = s ? s.sold - s.minted : 0;
  $("#oddsNote").textContent = lost ? "The chain did not answer. These are the odds with every card still inside, not the ones right now." : `${out ? `${num(all)} of ${num(SUPPLY)} cards can still be won.` : `All ${num(SUPPLY)} cards can still be won.`} Every one of them is equally likely.${unopened ? ` ${count(unopened, "chest")} ${unopened === 1 ? "is" : "are"} paid for and not opened yet.` : ""}${left[4] ? " A Legendary can also be bought in the market. It leaves the chests then, and the chance of one falls." : ""}`;
  $("[data-price]").textContent = num(s?.price || 100_000);
  $("[data-luck]").textContent = `${Math.floor(luck(left, [2, 3, 4]) * 100)}%`;
  $("#deal").hidden = Boolean(s?.open && s.rest < 5);
  if (s?.open && s.rest <= 0) $(".vault .lead").textContent = "All chests are sold. Each one held one of a thousand xMODEL cards.";
  const at = $("#ladder");
  if (!at.childElementCount) at.replaceChildren(...[4, 3, 2, 1, 0].map((t, i) => h("div", { className: `rung t${t}` }, h("div", { className: "faces" }, ...FACES[i].map((id) => cardEl(id))), h("h3", { textContent: TIERS[t].name }), h("p", { className: "chance" }), h("p", { className: "soft" }))));
  [4, 3, 2, 1, 0].forEach((t, i) => {
    const p = all ? left[t] / all : 0, five = luck(left, [t]), pct = (v) => `${(v * 100).toLocaleString("en-US", v < 0.1 ? { maximumFractionDigits: 1 } : { maximumFractionDigits: 0 })}%`;
    at.children[i].querySelector(".chance").replaceChildren(h("b", { textContent: pct(p) }), " a chest");
    at.children[i].querySelector(".soft").textContent = `${left[t]} of ${TIERS[t].count} left. Chance of at least one when you open five: ${pct(five)}.`;
  });
}
function draw() { bench(); ladder(); }
const idle = () => $("#slot").replaceChildren(h("div", { className: "idle" }, cardEl([1, 4, 7, 9][Math.floor(Math.random() * 4)], { now: true, turned: true })));
addEventListener("offmodel:wallet", () => { if (real) { line = []; shown = []; real = false; $("#hand").hidden = true; $("#shout").textContent = ""; delete $("#stage").dataset.tier; idle(); pips(); } }); // another wallet does not hold these
idle();
draw();
begin(() => { draw(); setTimeout(greet, 700); }).then(recall);
