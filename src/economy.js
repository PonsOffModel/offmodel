// The economy page. Every number comes from /api/economy; whatever could not be read is said to be missing.
import { fillFooters, h } from "./links.js";
import { chart, count, num } from "./days.js";
import { usd } from "./world.js";
import { EXPLORER } from "./wallet.js";
import "./connect.js";

const $ = (s) => document.querySelector(s);
fillFooters();

const pct = (n) => `${n.toLocaleString("en-US", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 3 })}%`;
const cents = (n) => (n >= 1 ? usd(n) : `${(n * 100).toLocaleString("en-US", { maximumSignificantDigits: 2 })} cents`);
const fill = (what, text) => { for (const n of document.querySelectorAll(`[data-${what}]`)) n.textContent = text; };
/** One bar of a whole. A part that exists is never thinner than a hair, so it can be seen. */
function bar(title, parts, keys) {
  const whole = parts.reduce((n, p) => n + p[1], 0) || 1, rail = h("div", { className: "rail2" }, ...parts.filter((p) => p[1] > 0).map(([cls, n]) => { const i = h("i", { className: cls }); i.style.flex = `${Math.max(n / whole, 0.004)} 1 0`; return i; }));
  rail.setAttribute("aria-hidden", "true");
  return h("div", {}, h("p", {}, ...title), rail, h("div", { className: "keys" }, ...keys.map(([c, t]) => { const s = h("span", { textContent: t }); s.style.setProperty("--c", c); return s; })));
}
const day = (d) => new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const b = (text) => h("b", { textContent: text });
const HOT = "var(--acc)", COOL = "var(--low)", REST = "var(--rule)";

function show(e) {
  const { offer, split, supply, coin, book, open, token, ledger } = e, big = Math.floor(offer.opus / offer.burn) * offer.answers;
  $("#state").textContent = open ? "The coin is live and burning is open."
    : token ? "The coin is live. Burning is not open yet."
    : "$OFFMODEL has not launched, so nothing here has been traded or burned yet. A coin using that name today is not ours.";
  fill("fee", split ? pct(split.fee) : "a part"); fill("ours", split ? pct(split.ours) : "Some of it"); fill("pons", split ? pct(split.pons) : "the rest");
  if (offer.chests?.fee) $("#fromMarket").textContent = `, ${offer.chests.fee}% of every card sold on the market`;
  fill("free", offer.daily ? `${offer.free} a day` : `${offer.free}`);
  if (book?.each) $("#each").textContent = `So far one answer has cost ${cents(book.each)} on average, over ${count(book.answers, "answer")}.`;

  const bars = [split ? bar(["Of every trade, ", b(pct(split.ours)), split.live ? " comes to us." : " will come to us. These are the standard terms of Pons; ours are read from the coin once it exists."],
    [["hot", split.ours], ["cool", split.pons], ["", split.buyback]], [[HOT, `Us, ${pct(split.ours)}`], [COOL, `Pons, ${pct(split.pons)}`], ...(split.buyback ? [[REST, `Buys coins back, which are then released to us over time, ${pct(split.buyback)}`]] : [])])
    : h("p", { textContent: "The coin's own fee terms could not be read right now, so the split is missing here. Reload in a minute." })];
  if (supply) bars.push(bar([b(num(supply.burned)), ` of ${num(supply.made)} $OFFMODEL are gone. ${num(supply.left)} are left.`], [["hot", supply.burned], ["cool", supply.left]], [[HOT, "Gone for good"], [COOL, "Left"]]));
  else if (token) bars.push(h("p", { textContent: "The chain did not answer, so the supply is missing here. Reload in a minute." }));
  if (book) bars.push(bar([b(num(book.given)), ` of today's ${num(offer.pool)} free answers for everyone are used up.`], [["hot", book.given], ["", offer.pool - book.given]], [[HOT, "Used"], [REST, "Still free today"]]));
  $("#bars").replaceChildren(...bars);

  const sums = book ? [[book.since ? `Answers given since ${day(book.since)}` : "Answers given", num(book.answers)], ["Answers bought with burns", num(book.bought)], ["Burns for answers", num(book.burns)], ["$OFFMODEL burned for answers", num(book.burned)], ...(offer.chests?.open ? [["$OFFMODEL burned for chests", num(offer.chests.burned)]] : []), ...(coin ? [["Traded in 24 hours", usd(coin.vol24)], ...(split && coin.taxed !== null ? [["Our share of that, worked out", usd((coin.taxed * split.ours) / 100)]] : [])] : [])] : [];
  $("#sums").replaceChildren(...sums.map(([k, v]) => h("div", {}, h("dt", { textContent: k }), h("dd", { textContent: v }))));
  $("#days").hidden = !book;
  if (book) $("#days div").replaceChildren(chart(book.days)); else $("#sums").after(h("p", { textContent: ledger ? "The books are not answering right now, so the counts are missing." : "This server keeps no books, so there are no counts." }));

  const row = (get, take) => h("tr", {}, h("td", { textContent: get }), h("td", { textContent: take }));
  $("#list").replaceChildren(
    row(`${offer.free} answers${offer.daily ? " every day" : ""}`, offer.daily ? "Nothing, until burning opens. After that everyone gets five in total." : "Nothing"),
    row(`${num(offer.answers)} answers`, `${num(offer.burn)} $OFFMODEL, burned${coin ? `. About ${usd(coin.price * offer.burn)} today` : ""}`),
    row(`Opus 5.6 for that wallet, and ${num(big)} answers`, `${num(offer.opus)} $OFFMODEL, burned in one go${coin ? `. About ${usd(coin.price * offer.opus)} today` : ""}`),
    ...(offer.chests ? [row(`${num(offer.chests.count)} chests with an xMODEL card in each`, `${num(offer.chests.burn)} $OFFMODEL, burned${offer.chests.open ? (coin ? `. About ${usd(coin.price * offer.chests.burn)} today` : "") : ". Not open yet"}`)] : []),
  );

  if (!split) $("#calc").remove();
  const slide = $("#vol"), at = (v) => { const n = 100 * 10 ** (v / 25); const p = 10 ** (Math.floor(Math.log10(n)) - 1); return Math.round(n / p) * p; }; // $100 to $1,000,000
  const each = book?.each || null;
  const work = () => {
    const vol = at(+slide.value), us = (vol * split.ours) / 100;
    slide.setAttribute("aria-valuetext", usd(vol));
    $("#sumOut").replaceChildren(b(usd(vol)), " traded brings us ", b(usd(us)), each ? ". At the average so far that pays for " : ". What that pays for shows here once enough answers have been measured.", ...(each ? [b(count(Math.floor(us / each), "answer")), `. Everyone's free answers alone can use ${num(offer.pool)} a day.`] : []));
  };
  if (split && coin?.vol24 > 100) slide.value = Math.min(100, Math.log10(coin.vol24 / 100) * 25);
  if (split) { slide.oninput = work; work(); }

  const last = book?.last || [];
  $("#burnt").replaceChildren(last.length ? h("ul", { className: "burnt" }, ...last.map((x) => h("li", {}, `${num(x.tokens)} $OFFMODEL${x.at ? `, ${new Date(x.at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : ""} `, h("a", { href: `${EXPLORER}/tx/${x.hash}`, target: "_blank", rel: "noopener", textContent: "See the transaction" }))))
    : h("p", { textContent: book || !ledger ? "None yet." : "The books are not answering right now." }));
}
try {
  const r = await fetch("/api/economy");
  if (!r.ok) throw new Error(`economy ${r.status}`);
  show(await r.json());
  for (const id of ["now", "prices", "calc", "last"]) { const n = $(`#${id}`); if (n) n.hidden = false; }
} catch (err) {
  console.warn(err);
  $("#state").textContent = "The books did not answer. Reload the page to try again.";
}
