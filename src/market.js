// MODEL Marketplace: the thousand cards, who holds them, what they cost. Before the chests open it is a gallery.
import { SUPPLY, TIERS, deck, tierOf, traits } from "./card.js";
import { cardEl, drop } from "./foil.js";
import { count, num } from "./days.js";
import { fillFooters } from "./links.js";
import { open as plug, short } from "./connect.js";
import { EXPLORER, api, begin, button, during, eth, exact, h, plain, say, sign, x } from "./xchain.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
fillFooters();
const FACES = { 4: [1, 2, 7], 3: [20, 33, 12], 2: [60, 70, 140], 1: [300, 200, 190], 0: [500, 900, 620] }, BITE = 40;
const pick = { tier: null, show: "all", sort: "rare", text: "", traits: {} };
let limit = BITE, news = null, tab = "cards";
const of = (id) => (x.state?.cards || []).find((c) => c[0] === id) || null; // [number, holder, price, staked since]
/** What an unopened Legendary costs, in wei. No other card can be bought from the house. */
const house = (id) => (x.state?.legendary && tierOf(id) === 4 && !of(id) ? x.state.legendary : null);
const isMine = (c) => Boolean(c && x.wallet && c[1] === x.wallet.toLowerCase());
const ago = (s) => { const d = Math.max(0, Date.now() / 1000 - s); return d < 90 ? "just now" : d < 5400 ? `${Math.round(d / 60)} minutes ago` : d < 129_600 ? `${Math.round(d / 3600)} hours ago` : `${Math.round(d / 86_400)} days ago`; };
const until = (s) => (s < 5400 ? `${Math.max(1, Math.round(s / 60))} min` : s < 129_600 ? `${Math.round(s / 3600)} hours` : `${Math.round(s / 86_400)} days`);
const least = (list) => list.reduce((a, c) => (c[2] && (a === null || BigInt(c[2]) < a) ? BigInt(c[2]) : a), null);
const person = (a) => (x.wallet && a === x.wallet.toLowerCase() ? "you" : short(a));

/* ---------------- tiers on top ---------------- */
function tiers() {
  const at = $("#tiers"), s = x.state;
  if (!at.childElementCount) at.replaceChildren(...[4, 3, 2, 1, 0].map((t) => {
    const b = h("button", { type: "button", className: `tier t${t}`, onclick: () => { pick.tier = pick.tier === t ? null : t; limit = BITE; if (tab !== "cards") turn("cards"); tiers(); grid(); } },
      h("span", { className: "rays", ariaHidden: "true" }), h("span", { className: "hold", ariaHidden: "true" }, ...FACES[t].map((id) => cardEl(id))), h("b", { textContent: TIERS[t].name }), h("small"), h("em"));
    b.dataset.tier = t;
    return b;
  }));
  for (const b of at.children) {
    const t = Number(b.dataset.tier), cards = (s?.cards || []).filter((c) => tierOf(c[0]) === t), direct = t === 4 && s?.legendary && s.left[4] ? s.legendary : null, resale = least(cards), floor = direct && (resale === null || BigInt(direct) < resale) ? BigInt(direct) : resale, listed = cards.filter((c) => c[2]).length + (direct ? s.left[4] : 0);
    b.setAttribute("aria-pressed", String(pick.tier === t));
    b.querySelector("small").textContent = `${TIERS[t].count} cards`;
    b.querySelector("em").textContent = !s && x.asked ? "" : !s?.open ? direct ? `from ${eth(direct)}` : `${((TIERS[t].count / SUPPLY) * 100).toLocaleString("en-US")}% of all` : floor === null ? `${cards.length} out, none for sale` : `from ${eth(floor)}, ${listed} for sale`;
  }
}
function sums() {
  const s = x.state, cards = s?.cards || [], resale = least(cards), low = (a, b) => (a === null ? b : b === null || a < b ? a : b), direct = s?.open && s.left[4] ? BigInt(s.legendary) : null, floor = low(resale, direct), gold = low(least(cards.filter((c) => tierOf(c[0]) === 4)), direct), rows = !s
    ? [["Cards", num(SUPPLY)], ["Tiers", "5"], ["Everything else", x.asked ? "The chain did not answer" : "Reading the chain"]] : !s.open
    ? [["Cards", num(SUPPLY)], ["Tiers", "5"], ["Legendary floor", eth(s.legendary)], ["Opened", "0"], ["Trading", "Not open yet"]]
    : [["Floor price", floor === null ? "None" : eth(floor)], ["Legendary floor", gold === null ? "None" : eth(gold)], ["For sale", num(cards.filter((c) => c[2]).length + s.left[4])], ["Holders", num(new Set(cards.map((c) => c[1])).size)], ["Out", `${num(cards.length)} of ${num(SUPPLY)}`], ["Staked", num(cards.filter((c) => c[3]).length)], ["Traded in 24 hours", news ? eth(news.day) : "…"]];
  $("#sums").replaceChildren(...rows.map(([k, v]) => h("div", {}, h("dt", { textContent: k }), h("dd", { textContent: v }))));
}

/* ---------------- filters ---------------- */
const names = traits(1).map(([k]) => k).slice(1), table = Array.from({ length: SUPPLY + 1 }, (_, id) => (id ? Object.fromEntries(traits(id)) : null));
const share = {}; // how many of the thousand carry a feature
for (const t of table.slice(1)) for (const [k, v] of Object.entries(t)) { share[k] ||= {}; share[k][v] = (share[k][v] || 0) + 1; }
$("#fields").replaceChildren(...names.map((k) => {
  const s = h("select", { onchange: (e) => { if (e.target.value) pick.traits[k] = e.target.value; else delete pick.traits[k]; limit = BITE; grid(); } }, h("option", { value: "", textContent: "Any" }), ...Object.entries(share[k]).sort((a, b) => a[1] - b[1]).map(([v, n]) => h("option", { value: v, textContent: `${v} (${n})` })));
  return h("label", { className: "field" }, k, s);
}), button("Clear filters", () => { pick.traits = {}; pick.tier = null; pick.text = $("#seek").value = ""; pick.show = $("#show").value = "all"; for (const s of $$("#fields select")) s.value = ""; limit = BITE; tiers(); grid(); }));
const roomy = matchMedia("(min-width:1000px)");
const fold = () => { $("#sieve").open = roomy.matches; };
fold(); roomy.addEventListener("change", fold);
$("#seek").addEventListener("input", (e) => { pick.text = e.target.value.trim().toLowerCase(); limit = BITE; grid(); });
for (const k of ["show", "sort"]) $(`#${k}`).addEventListener("change", (e) => { pick[k] = e.target.value; limit = BITE; grid(); });

function chosen() {
  const held = new Map((x.state?.cards || []).map((c) => [c[0], c])), out = [], t = pick.text.replace(/^#/, "");
  for (let id = 1; id <= SUPPLY; id++) {
    const c = held.get(id);
    if (pick.tier !== null && tierOf(id) !== pick.tier) continue;
    if (pick.show === "sale" && !c?.[2] && !(x.state?.open && house(id))) continue;
    if (pick.show === "out" && !c) continue;
    if (pick.show === "staked" && !c?.[3]) continue;
    if (pick.show === "in" && c) continue;
    if (t && !(/^\d+$/.test(t) ? String(id) === t : deck()[id].name.toLowerCase().includes(t))) continue;
    if (Object.entries(pick.traits).some(([k, v]) => table[id][k] !== v)) continue;
    out.push(id);
  }
  const ask = (id) => { const v = held.get(id)?.[2] || (held.has(id) ? "" : house(id)); return v ? BigInt(v) : null; };
  if (pick.sort === "id") out.reverse();
  if (pick.sort === "low" || pick.sort === "high") out.sort((a, b) => { const p = ask(a), q = ask(b); return p === null || q === null ? (p === null) - (q === null) || a - b : p === q ? a - b : (p < q ? -1 : 1) * (pick.sort === "low" ? 1 : -1); });
  return out;
}
/** One card in a list. The whole tile opens the card. */
function tile(id) {
  const c = of(id), t = tierOf(id), direct = house(id);
  const status = direct ? eth(direct) : !x.state?.open ? "" : !c ? "Not opened yet" : c[2] ? eth(c[2]) : c[3] ? "Staked" : "Not for sale";
  return h("li", { className: `lot t${t}` }, h("a", { href: `#${id}` }, cardEl(id), h("b", { textContent: deck()[id].name }), h("span", {}, h("i", { textContent: TIERS[t].name }), ` #${id}`), ...(status ? [h("em", { className: c?.[2] || direct ? "ask" : "", textContent: status })] : [])));
}
let drawn = "";
function grid() {
  const list = chosen(), at = $("#grid"), show = list.slice(0, limit), key = JSON.stringify([show, show.map((id) => of(id)?.slice(1)), Boolean(x.state?.open), x.state?.legendary]);
  $("#found").textContent = `${count(list.length, "card")}${x.state && !x.state.open ? ". None of them has been opened yet." : ""}`;
  $("#more2").hidden = list.length <= limit;
  $("#more2").textContent = `Show ${Math.min(BITE, list.length - limit)} more`;
  if (key === drawn) return;
  // the same cards with new prices only change their words; anything else is laid out again
  const was = drawn ? JSON.parse(drawn)[0] : [], keep = was.length <= show.length && was.every((id, i) => id === show[i]);
  if (keep) { show.slice(0, was.length).forEach((id, i) => { const n = tile(id), old = at.children[i], a = old.querySelector("a"); drop(n); const fresh = [...n.querySelector("a").childNodes].slice(1); while (a.childNodes.length > 1) a.lastChild.remove(); a.append(...fresh); }); at.append(...show.slice(was.length).map((id, i) => enter(tile(id), i))); }
  else { drop(at); at.replaceChildren(...show.map((id, i) => enter(tile(id), i))); }
  drawn = key;
  if (!list.length) $("#found").textContent = "No card fits that. Clear a filter.";
}
const enter = (li, i) => { li.style.setProperty("--i", Math.min(i, 16)); return li; };
$("#more2").addEventListener("click", () => { limit += BITE; grid(); });

/* ---------------- one card, large ---------------- */
const look = $("#look");
let shownId = 0;
function detail(id) {
  const same = shownId === id && look.open, past = (news?.rows || []).filter((r) => r.id === id), key = JSON.stringify([id, of(id), s_(), x.busy, x.wallet, past.length, resting[id]]);
  if (same && key === laidCard) return; // nothing new: leave a half-written price alone
  const at = same && look.contains(document.activeElement) ? document.activeElement : null, focus = at && { text: at.textContent, input: at.matches("input"), span: at.matches("input") ? [at.selectionStart, at.selectionEnd] : null };
  shownId = id; laidCard = key;
  const t = tierOf(id), c = of(id), s = x.state, card = deck()[id], act = h("div", { className: "go" }), mine = isMine(c), direct = house(id), words = [];
  if (!s) words.push(x.asked ? "The chain did not answer, so this page cannot say who holds it." : "Reading the chain.");
  else if (!s.open) {
    words.push(direct ? `Nobody owns it yet. Once the chests are open you can buy it directly for ${exact(direct)}, or win it from a chest.` : "Nobody owns it yet. Once the chests are open it can be won, and then traded. It cannot be bought directly: only Legendary cards can.");
    if (direct) act.append(button(`Buy for ${exact(direct)}`, () => {}, true, true), h("span", { className: "wait", textContent: "Not open yet" }));
  }
  else if (direct) { words.push("Nobody owns it yet. Buy it directly, or try to win it from a chest."); act.append(button(`Buy for ${exact(direct)}`, () => take(id, direct), true, x.busy), h("a", { href: "nft.html", textContent: "Open chests" })); }
  else if (!c) { words.push("Still in a chest, and only a chest can give it away. Nobody owns it yet."); act.append(h("a", { className: "main", href: "nft.html", textContent: "Open chests" })); }
  else if (mine) words.push(c[3] ? `Yours, staked since ${new Date(c[3] * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" })}. A staked card cannot be sold.` : c[2] ? `Yours, for sale at ${exact(c[2])}.` : "Yours.");
  else words.push(h("span", {}, "Held by ", h("a", { href: `${EXPLORER}/address/${c[1]}`, target: "_blank", rel: "noopener", textContent: short(c[1]) }), c[3] ? ". Staked, so it is not for sale." : c[2] ? "." : ". Not for sale."));
  if (c?.[2] && !mine) act.append(button(`Buy for ${exact(c[2])}`, () => buy(id, c[2]), true, x.busy));
  if (mine) {
    if (c[3]) act.append(button("Unstake", () => stake([id], false), true, x.busy));
    else { act.append(button("Stake for free answers", () => stake([id], true), true, x.busy)); if (c[2]) act.append(button("Take it off the market", () => sell(id, ""), false, x.busy)); }
  }
  const price = h("input", { type: "text", inputMode: "decimal", placeholder: "for example 0.05", autocomplete: "off", ariaLabel: "Price in ETH" }), gets = h("small", { textContent: s?.fee ? `${s.fee}% goes to the house.` : "You get all of it." });
  price.addEventListener("input", () => { const v = Number(price.value.replace(",", ".")); gets.textContent = v > 0 ? `You get ${(v * (1 - (s.fee || 0) / 100)).toLocaleString("en-US", { maximumFractionDigits: 6 })} ETH when it sells.` : s.fee ? `${s.fee}% goes to the house.` : "You get all of it."; });
  const form = mine && !c[3] ? h("form", { className: "asking", onsubmit: (e) => { e.preventDefault(); if (!price.value.trim()) { gets.textContent = "Write a price first."; return price.focus(); } sell(id, price.value); } }, h("label", { className: "field" }, c[2] ? "New price in ETH" : "Sell it for, in ETH", price), gets, h("button", { type: "submit", disabled: x.busy, textContent: c[2] ? "Change the price" : "Put it up for sale" })) : null;
  const old = look.querySelector(".xcard");
  const big = old && Number(old.dataset.card) === id ? old : cardEl(id, { now: true, far: 22 });
  const typed = same ? look.querySelector(".asking input")?.value : ""; // never carry a price over to another card
  look.className = `t${t}`;
  look.replaceChildren(h("div", { className: "top" }, h("span", { textContent: `#${id}` }), h("button", { type: "button", textContent: "Close", onclick: () => look.close() })),
    h("div", { className: "open" }, h("div", { className: "hero1" }, h("i", { className: "rays", ariaHidden: "true" }), big),
      h("div", {}, h("p", { className: `rank t${t}`, textContent: `${TIERS[t].name}, one of ${TIERS[t].count}` }), h("h2", { id: "lookName", textContent: card.name }), h("p", {}, ...words), ...(c ? [h("p", { className: "fine", textContent: gives(id, c) })] : []), act, ...(direct && s.open ? [h("p", { className: "fine" }, "The ETH goes to ", h("a", { href: `${EXPLORER}/address/${s.treasury}`, target: "_blank", rel: "noopener", textContent: "our treasury" }), ", and the card leaves the chests in the same transaction.")] : []), ...(form ? [form] : []), h("p", { id: "say2", role: "status", hidden: true }),
        h("dl", { className: "parts" }, ...traits(id).slice(1).map(([k, v]) => h("div", {}, h("dt", { textContent: k }), h("dd", {}, v, h("small", { textContent: `${((share[k][v] / SUPPLY) * 100).toLocaleString("en-US", { maximumFractionDigits: 1 })}% have it` }))))),
        ...(past.length ? [h("h3", { textContent: "What happened to it" }), h("ul", { className: "past" }, ...past.map(line))] : []))));
  if (typed && form) { price.value = typed; price.dispatchEvent(new Event("input")); }
  if (!look.open) look.showModal();
  if (focus) { const n = focus.input ? form && price : [...look.querySelectorAll("button,a")].find((b) => b.textContent === focus.text); if (n) { n.focus({ preventScroll: true }); if (focus.span) n.setSelectionRange(...focus.span); } }
  if (c && resting[id] === undefined) { resting[id] = null; fetch(`/api/xmodel?rest=${id}`).then((r) => r.json()).then((r) => { resting[id] = r.next ?? null; if (shownId === id && look.open) { detail(id); tell(); } }).catch(() => {}); }
}
const resting = {}; // seconds until a card gives answers again
let laidCard = "";
const s_ = () => (x.state ? [x.state.open, x.state.fee, x.state.legendary] : x.asked);
const gives = (id, c) => { const n = isMine(c) ? x.mine?.next?.[id] ?? resting[id] : resting[id]; return n === undefined || n === null ? "Staked, it gives five free answers once every seven days." : n > 0 ? `It gave answers lately. Staked, it gives the next five in ${until(n)}.` : c[3] ? "Five free answers are ready in it." : "Staked, it gives five free answers right away."; };
look.addEventListener("close", () => { shownId = 0; laidCard = ""; if (/^#\d+$/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search); });
look.addEventListener("click", (e) => { if (e.target === look) look.close(); });
const tell = () => { const from = $("#say"), to = $("#say2"); if (to) { to.textContent = from.textContent; to.hidden = from.hidden; to.classList.toggle("wrong", from.classList.contains("wrong")); } };
new MutationObserver(tell).observe($("#say"), { childList: true, attributes: true, characterData: true, subtree: true });

/* ---------------- signing ---------------- */
const buy = (id, wei) => { if (!x.wallet) return connect(); return during(draw, async () => { await sign({ what: "buy", id, wei }, "Paying. The card changes hands in the same moment."); news = null; say(`${deck()[id].name} is yours.`); lately(); }); };
const take = (id, wei) => { if (!x.wallet) return connect(); return during(draw, async () => { await sign({ what: "take", id, wei }, "Paying. The card changes hands in the same moment."); news = null; say(`${deck()[id].name} is yours.`); lately(); }); };
const sell = (id, ask) => during(draw, async () => { await sign({ what: "sell", id, ask }); const typed = look.querySelector(".asking input"); if (typed) typed.value = ""; say(ask === "" ? "It is off the market." : "It is for sale now."); });
const stake = (ids, on) => during(draw, async () => { await sign({ what: on ? "stake" : "unstake", ids }); say(on ? "Staked. Its answers are collected under Yours." : "Unstaked. You can sell it again."); });
const collect = () => during(draw, async () => { const r = await api({ do: "claim" }); for (const k of Object.keys(resting)) delete resting[k]; if (!r.answers) throw plain("Nothing to collect yet. Every card gives once in seven days."); say(`${count(r.answers, "answer")} added. You have ${num(r.paid)} to use.`); });
const connect = () => { if (look.open) look.close(); plug(); };

/* ---------------- yours ---------------- */
let laid = "";
function mine() {
  const at = $("#mine"), s = x.state, key = JSON.stringify([x.wallet, x.busy, x.unsure, s ? s.open : x.asked, x.mine?.cards, x.mine?.orders?.length, Object.values(x.mine?.next || {}).map((v) => Math.ceil(v / 60))]);
  if (key === laid) return;
  laid = key;
  drop(at);
  if (!s) return at.replaceChildren(h("p", { className: "lead", textContent: x.asked ? "The chain did not answer, so your cards cannot be shown. They are still yours." : "Reading the chain." }), ...(x.asked ? [h("div", { className: "go" }, button("Try again", () => x.again?.(), true))] : []));
  if (!s.open) return at.replaceChildren(h("p", { className: "lead", textContent: "Your cards will be here once the chests are open." }), h("div", { className: "go" }, h("a", { className: "main", href: "nft.html", textContent: "See Model NFT" })));
  if (x.unsure) return at.replaceChildren(h("p", { className: "lead", textContent: "The site could not say whether you are signed in." }), h("div", { className: "go" }, button("Try again", () => x.again?.(), true)));
  if (!x.wallet) return at.replaceChildren(h("p", { className: "lead", textContent: "Connect your wallet to see your cards, stake them and collect answers." }), h("div", { className: "go" }, button("Connect wallet", () => plug(), true)));
  if (!x.mine) return at.replaceChildren(h("p", { textContent: "Reading your wallet." }));
  const { cards, orders } = x.mine, next = x.mine.next || {}, free = cards.filter((c) => !c[3]), staked = cards.filter((c) => c[3]), ready = staked.filter((c) => next[c[0]] === 0).length, soon = Math.min(...staked.map((c) => next[c[0]] ?? Infinity));
  if (!cards.length) return at.replaceChildren(h("p", { className: "lead", textContent: orders.length ? "Your chests are paid for, but not open yet." : "This wallet holds no card yet." }), h("div", { className: "go" }, h("a", { className: "main", href: "nft.html", textContent: orders.length ? "Open your chests" : "Go to Model NFT" })));
  at.replaceChildren(h("p", { className: "lead", textContent: `${count(cards.length, "card")}, ${num(staked.length)} staked.` }),
    h("p", { textContent: ready ? `${count(ready * 5, "free answer")} ready to collect.` : staked.length ? (Number.isFinite(soon) ? `The next five free answers come in ${until(soon)}. Weeks you skip do not add up.` : "The answers cannot be collected right now.") : "A staked card gives five free answers once every seven days. Weeks you skip do not add up." }),
    h("div", { className: "go" }, ...(ready ? [button(`Collect ${ready * 5} answers`, collect, true, x.busy)] : []), ...(free.length ? [button(free.length === 1 ? "Stake it" : `Stake all ${Math.min(50, free.length)}`, () => stake(free.slice(0, 50).map((c) => c[0]), true), !ready, x.busy)] : [])),
    h("ul", { className: "lots" }, ...cards.map((c, i) => enter(tile(c[0]), i))));
}

/* ---------------- activity ---------------- */
const line = (r) => h("li", {}, h("a", { href: `#${r.id}`, textContent: `${deck()[r.id].name} #${r.id}` }), h("span", { textContent: r.what === "sold" ? ` sold for ${eth(r.wei)}, ${person(r.who)} to ${person(r.to)}` : r.what === "taken" ? ` bought directly for ${eth(r.wei)} by ${person(r.who)}` : r.what === "drawn" ? ` came out of a chest for ${person(r.who)}` : ` put up for ${eth(r.wei)} by ${person(r.who)}` }), h("small", {}, h("a", { href: `${EXPLORER}/tx/${r.hash}`, target: "_blank", rel: "noopener", textContent: ago(r.at) })));
async function lately() {
  if (!x.state?.open) return;
  const res = await fetch("/api/xmodel?events=1").catch(() => null), out = res?.ok ? await res.json().catch(() => null) : null;
  if (out) { news = out; sums(); feed(); if (shownId && look.open) detail(shownId); }
}
function feed() {
  const at = $("#news");
  if (!x.state) return at.replaceChildren(h("p", { className: "lead", textContent: x.asked ? "The chain did not answer. Try again in a minute." : "Reading the chain." }));
  if (!x.state.open) return at.replaceChildren(h("p", { className: "lead", textContent: "Nothing has happened yet. Sales, new listings and cards from the chests will be listed here." }));
  at.replaceChildren(news?.rows.length ? h("ul", { className: "past" }, ...news.rows.map(line)) : h("p", { className: "lead", textContent: news ? "Nothing in the last days." : "Reading the chain." }));
}

/* ---------------- the page ---------------- */
function turn(to) {
  tab = to;
  for (const b of $$("#tabs button")) b.setAttribute("aria-pressed", String(b.dataset.tab === to));
  for (const k of ["cards", "mine", "news"]) $(`#${k}`).hidden = k !== to;
  if (to === "news") feed();
  if (to === "mine") mine();
}
for (const b of $$("#tabs button")) b.addEventListener("click", () => turn(b.dataset.tab));
function route() {
  const m = /^#(\d{1,4})$/.exec(location.hash), id = Number(m?.[1]);
  if (id >= 1 && id <= SUPPLY) detail(id);
  else if (location.hash === "#mine") turn("mine");
}
addEventListener("hashchange", route);
let first = true;
function draw() {
  tiers(); sums(); grid(); mine();
  if (tab === "news") feed();
  if (shownId && look.open) { detail(shownId); tell(); }
  if (first && x.state) { first = false; lately(); setInterval(() => { if (!document.hidden) lately(); }, 30_000); }
}
draw();
route();
begin(draw);
