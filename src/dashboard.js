// The dashboard: answers left, the wallet, burning, and the wallet's own record. Everything shown comes from /api/me.
import { logo, money, usd } from "./world.js";
import { fillFooters, h } from "./links.js";
import { chart, count, num } from "./days.js";
import { EXPLORER, burn, explain, post } from "./wallet.js";
import { known, leave, open, reach, short } from "./connect.js";
import { APP, onPhone } from "./phone.js";

const $ = (s) => document.querySelector(s);
const plain = (text) => Object.assign(new Error(text), { plain: true });
const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const PENDING = "offmodel-burn";
fillFooters();

let me = null, full = false, busy = false, sure = 0; // `sure` is the size of the burn waiting for a second press
let asked = 0, job = 0; // the newest question to the server and the newest piece of work; whatever is older no longer counts

const say = (text, wrong = false) => { const n = $("#say"); n.textContent = text; n.hidden = !text; n.classList.toggle("wrong", wrong); };
const button = (text, onclick, main = false) => h("button", { type: "button", textContent: text, onclick, className: main ? "main" : "", disabled: busy });
const row = (dl, k, v) => dl.append(h("dt", { textContent: k }), h("dd", {}, v));

/** Reads what this visitor has. False when something newer was asked meanwhile, and the answer was left alone. */
async function load(all) {
  const my = ++asked, res = await fetch(`/api/me${all ? "?all=1" : ""}`).catch(() => null), now = res?.ok ? await res.json().catch(() => null) : null;
  if (!now) throw plain("The site did not answer. Try again in a minute.");
  if (my !== asked) return false;
  if (now.wallet !== me?.wallet) sure = 0;
  me = now;
  full = Boolean(all);
  known(me);
  draw();
  return true;
}
async function refresh() {
  try { if ((await load(false)) && me.wallet) await load(true); } catch {
    if (me) return say("The site did not answer. Reload the page to try again.", true);
    $("#lead").textContent = "The site did not answer, so your answers could not be counted.";
    $("#purseHead").textContent = "Nothing to show yet";
    $("#fire").hidden = true;
    $("#plate").setAttribute("aria-label", $("#lead").textContent);
    $("#wallet").replaceChildren(h("div", { className: "go" }, h("button", { type: "button", className: "main", textContent: "Try again", onclick: async (e) => { e.target.disabled = true; $("#lead").textContent = "Counting your answers."; await refresh(); if (me) watch(); } })));
  }
}
/** One thing at a time: buttons rest while a wallet is thinking. */
async function during(work) {
  if (busy) return;
  const my = ++job;
  busy = true;
  say("");
  draw();
  let bad = null;
  try { await work(); } catch (err) { console.warn(err); bad = err; }
  if (my !== job) return draw(); // another wallet is in now, and this was about the last one
  if (bad) {
    if (bad.status === 401) await refresh(); // signed out or changed elsewhere, so show who it is now
    say(explain(bad), true);
  }
  busy = false;
  draw();
}

/* ---------------- the plate ---------------- */
function plate() {
  const { left, offer } = me, free = left ? left.free.left : 0;
  $("#plate").replaceChildren(
    ...[..."SPEAK"].map((c, i) => h("span", { className: i < 5 - free ? "eaten" : "", textContent: c })),
    ...(left?.paid ? [h("b", { textContent: `+${num(left.paid)}` })] : []),
  );
  let text;
  if (!left) text = "The counter is not answering right now. Nothing you own is lost. Try again in a minute.";
  else {
    text = left.why === "network" ? "Your network has used all its free answers for today" : left.why === "today" ? "The site has given away all its free answers for today" : `${free} of ${offer.free} free answers left${offer.daily ? " today" : ""}`;
    if (left.paid) text += left.why ? `. The ${num(left.paid)} in your wallet are still yours` : `, and ${num(left.paid)} more in your wallet`;
    text += ".";
    if (offer.daily || left.why) text += ` ${left.why && !offer.daily ? "Free ones are back" : "Five more"} at ${new Date(Math.ceil(Date.now() / 864e5) * 864e5).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} your time.`;
    else if (!free && !left.paid) text += ` ${offer.open ? `Burning ${num(offer.price)} $OFFMODEL gives you ${num(offer.answers)} more.` : ""}`;
  }
  $("#lead").textContent = text;
  $("#plate").setAttribute("aria-label", text);
}

/* ---------------- the wallet ---------------- */
function purse() {
  const box = $("#wallet");
  $("#purseHead").textContent = me.wallet ? "Your wallet" : "Connect a wallet";
  if (!me.wallet) {
    box.replaceChildren(
      h("p", { textContent: me.offer.open ? "Only burning needs one. Signing in is free and gives no access to your coins." : "Optional for now. It lists the Pons coins you hold. Signing in is free and gives no access to your coins." }),
      h("button", { type: "button", className: "main", onclick: () => open(true) }, h("img", { src: "src/robinhood.png", alt: "" }), "Connect Robinhood Wallet"),
      h("div", { className: "go" }, button("Use another wallet", () => open())),
    );
    return;
  }
  const dl = h("dl");
  if (me.offer.token) row(dl, "$OFFMODEL", full ? (me.own == null ? "no answer" : num(me.own)) : "…");
  row(dl, "ETH for network fees", full ? (me.eth == null ? "no answer" : num(me.eth, 5)) : "…");
  box.replaceChildren(
    h("p", { className: "addr", textContent: me.wallet }), dl,
    h("div", { className: "go" },
      h("a", { href: `${EXPLORER}/address/${me.wallet}`, target: "_blank", rel: "noopener", textContent: "On the explorer" }),
      button("Sign out", () => during(leave)),
    ),
  );
}

/* ---------------- the fire ---------------- */
function fire() {
  const box = $("#burn"), { offer } = me, N = num(offer.price), M = num(offer.answers), big = Math.floor(offer.opus / offer.price) * offer.answers;
  const deals = h("ul", { className: "deals" },
    h("li", { className: "deal" }, h("b", { textContent: N }), " $OFFMODEL in, ", h("b", { textContent: M }), " answers out."),
    h("li", { className: "deal" }, h("b", { textContent: num(offer.opus) }), " in at once, and ", h("b", { textContent: "Opus\u00a05.6" }), ` opens for this wallet, for as long as this site runs. ${num(big)} answers come with it.`));
  const opus = me.left?.opus ? h("p", { className: "has", textContent: "Opus 5.6 is open for this wallet. Choose it next to the question box." }) : "";
  if (!offer.open) {
    box.replaceChildren(deals, opus, h("p", { textContent: offer.token
      ? `Not open yet. The coin exists, but the counter that keeps bought answers is not running. Until it is, everyone gets up to ${offer.free} free answers a day.`
      : `Not open yet: $OFFMODEL has no contract address, so there is nothing to burn. A coin using that name today is not ours. Until burning opens, everyone gets up to ${offer.free} free answers a day from Sonnet or Haiku.` }));
    return;
  }
  const why = h("p", { textContent: `${me.burnable === false ? "The coins go to an address nobody can open." : "The coins leave the supply for good."} Nobody can bring them back, us included, and answers cannot be turned back into coins or money. Answers and Opus live on our server, so they last as long as this site does.` });
  if (!me.wallet) { box.replaceChildren(deals, why, h("p", { className: "soft", textContent: "Connect a wallet first." })); return; }
  const parts = [deals, opus, why], pending = waiting(), can = [offer.price, ...(me.left && !me.left.opus ? [offer.opus] : [])];
  if (!can.includes(sure) || !(me.own >= sure)) sure = 0; // the offer, the wallet or its balance has changed since the first press
  if (pending?.ask) parts.push(pending.id === asking ? h("p", { className: "soft", textContent: "Your wallet is asking you now." }) : h("div", {},
    h("p", { className: "soft", textContent: `A burn of ${num(pending.amount)} may still be open in your wallet, or already sent. Look there first.` }),
    h("div", { className: "go" }, button("Nothing was sent", () => { drop(pending.id); say(""); draw(); }))));
  else if (pending && !pending.tired) parts.push(h("p", { className: "soft" }, "Your last burn is being checked. ", pending.hash ? tx(pending.hash) : ""));
  else if (!full) parts.push(h("p", { className: "soft", textContent: "Reading your balance." }));
  else if (!me.left) parts.push(h("p", { className: "soft", textContent: "The counter is not answering, so nothing can be burned right now. Reload in a minute." }));
  else if (me.own == null || me.burnable == null) parts.push(h("p", { className: "soft", textContent: "The chain did not answer, so nothing can be burned right now. Reload in a minute." }));
  else if (me.own < offer.price) parts.push(h("p", { className: "soft", textContent: `You hold ${num(Math.floor(me.own))}. You need ${N}.` }));
  else if (sure) parts.push(h("div", { className: "go" }, button(`Yes, burn ${num(sure)} for good`, start, true), button("Keep them", () => { sure = 0; draw(); })));
  else {
    parts.push(button(`Burn ${N} $OFFMODEL`, () => { sure = offer.price; draw(); }, true));
    if (!me.left.opus) parts.push(me.own >= offer.opus ? h("div", { className: "go" }, button(`Burn ${num(offer.opus)} and open Opus`, () => { sure = offer.opus; draw(); })) : h("p", { className: "soft", textContent: `You hold ${num(Math.floor(me.own))}. Opus takes ${num(offer.opus)}.` }));
  }
  parts.push(h("div", { className: "go" }, button("Burned already, but no answers?", () => during(async () => {
    say("Looking through the last two weeks on the chain.");
    const r = await post({ do: "find", wallet: me.wallet });
    for (const p of burns().filter((b) => b.wallet === me.wallet && match(b, r.list))) drop(p.id);
    say(r.state === "done" ? `Found it. ${gained(r)}` : r.state === "pending" ? "Found one, but the chain has not confirmed it yet. Try again in a minute." : r.counted ? `Every burn of ${N} or more in the last two weeks is already counted.` : `No burn of ${N} or more from this wallet in the last two weeks.`);
    await refresh();
  }))));
  box.replaceChildren(...parts);
}
const gained = (r) => `${count(r.answers, "answer")} added${r.opus ? ", and Opus 5.6 is open for this wallet" : ""}.`;
const tx = (hash) => h("a", { href: `${EXPLORER}/tx/${hash}`, target: "_blank", rel: "noopener", textContent: "See the transaction" });
// Burns on their way, each { id, wallet, amount, at, hash }. `ask`: the wallet was asked and has not said yet what it did.
// `tired`: the chain has not shown it for a long time. The list is kept here too, because some wallet browsers do not let a page store anything.
let mine = [], blocked = false;
const gone = new Set(); // those this page is done with
function burns() {
  let list = null;
  try { list = [JSON.parse(store(PENDING) || "[]")].flat(); } catch { /* not ours */ }
  return (blocked ? mine : list || []).filter((p) => p?.wallet && Date.now() - p.at < (p.ask ? 1 : 14) * 864e5);
}
function save(list) {
  mine = list;
  const text = JSON.stringify(list);
  store(PENDING, list.length ? text : null);
  blocked = (store(PENDING) || "[]") !== text;
}
const put = (p) => save([...burns().filter((b) => b.id !== p.id), p]);
function drop(id) { gone.add(id); save(burns().filter((b) => b.id !== id)); }
/** The burn of this wallet that matters most now. */
function waiting() {
  const list = burns().filter((p) => p.wallet === me?.wallet);
  return list.find((p) => !p.ask && !p.tired) || list.find((p) => p.ask) || list[0] || null;
}
async function start() {
  const amount = sure;
  sure = 0;
  await during(async () => {
    const { wallet, offer: { price, answers, token, opus } } = me, my = job, note = { id: `${Date.now()}-${Math.random()}`, wallet, amount, hash: "", at: Date.now(), since: 0 };
    const provider = await reach(wallet);
    if (!provider) throw plain("This page lost touch with your wallet. Sign out, connect again, then burn.");
    const fresh = await load(true); // the page may have been open for hours
    if (me.wallet !== wallet) throw plain(me.wallet ? "This browser is signed in with another wallet now. Nothing was burned." : "You are signed out. Sign in again before you burn. Nothing was burned.");
    if (!fresh || !me.offer.open || me.offer.price !== price || me.offer.answers !== answers || me.offer.opus !== opus || me.offer.token !== token || me.burnable == null) throw plain("Something changed while this page was open. Look at the offer again before you burn.");
    if (!me.left) throw plain("The counter is not answering, so we could not add your answers right now. Nothing was burned. Try again in a minute.");
    if (amount === opus && me.left.opus) throw plain("Opus 5.6 is already open for this wallet. Nothing was burned.");
    if (!(me.own >= amount)) throw plain(`This wallet holds ${num(Math.floor(me.own || 0))} $OFFMODEL. Nothing was burned.`);
    note.since = me.now; // the server's clock, because a visitor's may be wrong
    note.known = (me.book?.burns || []).slice(0, 10).map((b) => b.hash); // counted already, so none of them can be this one
    const before = waiting();
    if (before && !before.tired) throw plain("Another burn from this wallet is still on its way. Nothing new was burned.");
    say(`${provider.phone ? provider.name : "Your wallet"} is asking you to confirm the burn of ${num(amount)} $OFFMODEL.`);
    if (provider.robinhood && onPhone) $("#say").append(" ", h("a", { href: APP, textContent: "Open Robinhood Wallet" }));
    let hash;
    try { hash = await burn(provider, { wallet, token, amount, burnable: me.burnable, dead: me.offer.dead }, () => {
      if (my !== job) throw plain("Nothing was burned."); // signed out, or left the page, before the wallet was asked
      asking = note.id;
      put({ ...note, ask: true });
      draw();
    }); } catch (err) {
      if (!err.unsure) drop(note.id);
      throw err;
    } finally { asking = ""; }
    put({ ...note, at: Date.now(), hash: /^0x[0-9a-f]{64}$/i.test(hash) ? hash : "" });
    if (me.wallet !== wallet) say(`The burn from ${short(wallet)} is sent. Sign in with that wallet again and its answers are added.`);
  });
  watch();
}
let watching = false, poke = () => {}, asking = ""; // `asking`: the burn this page has put before the wallet
/** The burn this note is about, among those a search found. An older one that nobody had claimed must not pass for it. */
const match = (p, list = []) => list.find((b) => b.hash === p.hash?.toLowerCase()) || list.find((b) => !p.known?.includes(b.hash) && Math.abs(b.tokens - p.amount) < 1 && (b.at ? b.at > p.since - 60_000 : b.fresh));
/** Follows a burn until the chain has it. Closing the page is harmless: it carries on at the next visit. */
async function watch() {
  const p = waiting();
  if (watching || !p || p.id === asking) return;
  watching = true;
  try { await chase(p); } catch (err) { console.warn(err); } finally { watching = false; draw(); }
  const next = waiting(); // a second one, or the same one, now that its wallet has answered
  if (next && !next.tired && !next.ask && (next.id !== p.id || p.ask)) watch();
}
async function chase({ id, wallet, ask, tired }) {
  const tries = ask ? 6 : tired ? 3 : 90, loud = !ask && !tired;
  if (loud) say("Sent. Waiting for the chain to confirm. You can close this page: it carries on when you come back.");
  draw();
  for (let i = 0; i < tries; i++) {
    const p = burns().find((b) => b.id === id);
    if (me.wallet !== wallet || (p && ask && !p.ask)) return;
    if (!p) {
      if (gone.has(id)) return;
      await refresh();
      return ask ? undefined : say("Another tab took care of that burn.");
    }
    let r = { state: "pending" };
    try {
      if (p.hash) r = await post({ do: "redeem", hash: p.hash, wallet });
      // a wallet that sped the burn up sent it again under another number, and some give no number at all
      if (r.state === "pending" && (ask || tired || i % (p.hash ? 10 : 4) === 3)) {
        const found = await post({ do: "find", wallet });
        if (match(p, found.list)) r = found;
        else if (found.state === "done" && me.wallet === wallet) { await refresh(); say(`Found an older burn of yours. ${gained(found)} The new one is still being looked for.`); }
      }
    } catch (err) {
      if (err.status === 401) {
        await refresh();
        return say(`Sign in with ${short(wallet)} again. Your answers are added right after.`, true);
      }
    }
    if (me.wallet !== wallet) return;
    if (r.state !== "pending") {
      drop(id);
      if (r.state === "done") say(`Burned. ${gained(r)}`);
      else if (r.state === "counted") say("That burn was already counted.");
      else if (r.state === "failed") say("The chain refused that transaction, so nothing was burned.", true);
      else if (r.state === "small") say(`That transaction burned ${num(r.small)} $OFFMODEL. It takes ${num(me.offer.price)} at once, so nothing was added.`, true);
      else say("That transaction burned no $OFFMODEL from this wallet, so nothing was added.", true);
      return refresh();
    }
    await new Promise((ok) => { poke = ok; setTimeout(ok, ask ? 8000 : i < 20 ? 2500 : 6000); });
  }
  const p = burns().find((b) => b.id === id);
  if (!p || ask) return;
  if (Date.now() - p.at > 864e5) drop(id); else if (!p.tired) put({ ...p, tired: true });
  if (loud) say("The chain has not confirmed your burn. Your wallet shows whether it went through. If it did, press \"Burned already, but no answers?\" in a while.", true);
}

/* ---------------- coins and record ---------------- */
function coins() {
  const box = $("#coins"), held = me.held;
  box.hidden = !me.wallet || !full;
  if (box.hidden) return;
  const body = box.querySelector("tbody");
  if (!held?.length) { body.replaceChildren(h("tr", {}, h("td", { colSpan: 4, textContent: held ? "None of the coins this site lists are in this wallet." : "The chain did not answer in time. Reload to try again." }))); return; }
  body.replaceChildren(...held.map((r) => h("tr", {},
    h("td", {}, h("a", { className: "who", href: `./#pons=${r.a}` }, logo(r), h("span", { textContent: r.sym }))),
    h("td", { textContent: num(r.amount, r.amount < 1 ? 6 : 0) }), h("td", { textContent: usd(r.value) }), h("td", { textContent: money(r.cash) }))));
}
function past() {
  const box = $("#past"), book = me.book;
  box.hidden = !book;
  if (!book) return;
  $("#days div").replaceChildren(chart(book.days));
  const list = book.burns.map((b) => h("li", {}, h("span", { textContent: `${num(b.tokens)} burned, ${count(b.answers, "answer")}, ${b.at ? new Date(b.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "day unknown"}` }), " ", tx(b.hash)));
  $("#burns").replaceChildren(
    h("p", { className: "cap", textContent: book.all ? `Everyone together has burned ${num(book.all)} $OFFMODEL for answers.` : "Nobody has burned $OFFMODEL for answers yet." }),
    ...(list.length ? [h("ul", {}, ...list)] : [h("p", { textContent: "No burns from this wallet." })]),
  );
}
function draw() {
  if (!me) return;
  $("#fire").hidden = false;
  plate();
  if (!busy || me.wallet) purse(); else for (const b of $("#wallet").querySelectorAll("button")) b.disabled = true;
  fire();
  coins();
  past();
}

addEventListener("offmodel:wallet", async () => { asked++; job++; busy = false; sure = 0; say(""); await refresh(); if (me) watch(); });
addEventListener("storage", (e) => { if (e.key === PENDING && me) { draw(); poke(); watch(); } });
// the page may have slept while this wallet was used somewhere else
async function wake() {
  if (!me || busy || watching) return;
  try { if ((await load(Boolean(me.wallet))) && me.wallet && !full) await load(true); } catch { return; }
  watch();
}
addEventListener("pageshow", (e) => {
  if (!e.persisted) return;
  if (busy) { job++; busy = false; asking = ""; say(""); draw(); } // what the wallet answered meanwhile may never have arrived
  wake();
});
let hiddenAt = 0;
document.addEventListener("visibilitychange", () => { if (document.hidden) hiddenAt = Date.now(); else if (Date.now() - hiddenAt > 30_000) wake(); });
await refresh();
if (me) watch();
