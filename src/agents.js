// The page of ten: every sentence below is worked out from the numbers in /api/agents.
import { PARTS, age, bars, line, links, logo, money, pct, upper, usd } from "./world.js";
import { fillFooters, h } from "./links.js";
import "./connect.js";

const $ = (s) => document.querySelector(s);
const SVG = "http://www.w3.org/2000/svg";
const el = (tag, attrs, text) => {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
fillFooters();

/** What speaks for a coin and what speaks against it. */
function weigh(r, rows) {
  const n = r.b24 + r.s24, days = Math.floor((r.ageMin ?? 0) / 1440), backing = r.mc ? r.cash / r.mc : 0, good = [], bad = r.flags.map(upper);
  const most = rows.every((o) => o.cash <= r.cash), busiest = rows.every((o) => o.b24 + o.s24 <= n);
  if (most || r.cash >= 5000) good.push(`${money(r.cash)} of real money in its pools${most ? `, the most of these ${rows.length}` : ""}.`);
  if (n >= 30) good.push(`${n} trades in 24 hours, ${r.b24} of them buys${busiest ? ". Nobody here is busier" : ""}.`);
  if (backing >= 0.05) good.push(`The pools hold ${(backing * 100).toFixed(1)}% of the market cap, so the cap is more than paper.`);
  if (days >= 30) good.push(`Still being traded after ${days} days.`);
  if (r.cash >= 2000 && r.cash < 5000) bad.push(`Only ${money(r.cash)} in its pools.`);
  if (n >= 10 && r.s24 > r.b24 && r.b24 / n >= 0.35) bad.push("More sells than buys in the last day.");
  if (r.ch[3] <= -10 && r.ch[3] >= -30) bad.push(`Down ${Math.abs(r.ch[3]).toFixed(1)}% in 24 hours.`);
  if (!r.about) bad.push("Its maker wrote no description into the contract.");
  if (!bad.length) bad.push("Nothing in these numbers stands out. That is not the same as safe.");
  return [good, bad.map((t) => (/[.!]$/.test(t) ? t : `${t}.`))];
}
function extremes(r) {
  const list = Object.entries(PARTS.steady).map(([k, [name, max]]) => [name.toLowerCase(), r.parts[k] / max]).sort((a, b) => b[1] - a[1]);
  return `Strongest on ${list[0][0]}, weakest on ${list.at(-1)[0]}.`;
}
const list = (title, items) => h("div", {}, h("h3", { textContent: title }), h("ul", {}, ...items.map((textContent) => h("li", { textContent }))));

function dossier(r, rows) {
  const [good, bad] = weigh(r, rows), dl = h("dl"), chart = line(r);
  for (const [k, v] of [["Price", usd(r.price)], ["24 hours", pct(r.ch[3])], ["Market cap", usd(r.mc)], ["Money in pools", money(r.cash)], ["Volume, 24h", usd(r.vol24)], ["Buys and sells", `${r.b24} and ${r.s24}`]]) dl.append(h("dt", { textContent: k }), h("dd", { textContent: v }));
  const li = h("li", { id: r.a, className: "dossier" });
  li.append(
    h("span", { className: "num", textContent: r.rank }),
    h("div", { className: "case" },
      h("h2", {}, logo(r), h("span", { textContent: r.sym }), h("b", { textContent: `${r.score}/100` })),
      h("p", { className: "sub", textContent: `${r.name}, ${age(r.ageMin)} old, main pool against ${r.quote}. ${extremes(r)}` }),
      ...(r.about ? [h("p", { className: "words", textContent: `In its own words: “${r.about}”` })] : []),
      h("div", { className: "sides" }, ...(good.length ? [list("What holds it up", good)] : []), list("What could break it", bad)),
      h("p", { className: "addr", textContent: r.a }),
      h("div", { className: "go" }, h("a", { href: `./#pons=${r.a}`, textContent: "Open in the terminal" }), ...links(r)),
    ),
    h("div", { className: "facts" }, ...(chart ? [chart] : []), dl, ...bars(r)),
  );
  return li;
}

/* ---------------- the curve ---------------- */
function curve(rows) {
  const fig = $("#curve"), box = fig.querySelector("div");
  fig.hidden = false;
  const W = box.clientWidth, small = W < 640, H = small ? 250 : 330, P = small ? 22 : 40, size = small ? 28 : 44, gap = small ? 31 : 78;
  const sig = (v) => 1 / (1 + Math.exp(-(v - 50) / 11)), X = (v) => P + (v / 100) * (W - 2 * P), Y = (v) => H - 74 - sig(v) * (H - 148);
  const g = el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "group", "aria-label": "Scores of the ten on a curve from 0 to 100" });
  g.append(el("path", { class: "sig", d: `M${Array.from({ length: 101 }, (_, i) => `${X(i).toFixed(1)} ${Y(i).toFixed(1)}`).join("L")}` }), el("text", { x: X(0), y: H - 8 }, "0"), el("text", { x: X(100), y: H - 8, "text-anchor": "end" }, "100"));
  // logos alternate above and below the line and step aside for each other; the lead shows the true spot
  const sorted = [...rows].sort((a, b) => a.score - b.score);
  for (const up of [true, false]) {
    const side = sorted.filter((_, i) => (i % 2 === 0) === up), xs = side.map((r) => X(r.score));
    for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + gap);
    let edge = W - size / 2 - 2;
    for (let i = xs.length - 1; i >= 0; i--) { xs[i] = Math.min(xs[i], edge); edge = xs[i] - gap; }
    side.forEach((r, i) => {
      const x = X(r.score), y = Y(r.score), lx = xs[i], ly = Math.max(size / 2 + 20, Math.min(H - size / 2 - 26, y + (up ? -1 : 1) * (small ? 46 : 62)));
      const a = el("a", { href: `#${r.a}`, "aria-label": `${r.sym}, number ${r.rank}, ${r.score} of 100` });
      const img = el("image", { href: `/api/logo?a=${r.a}`, x: lx - size / 2, y: ly - size / 2, width: size, height: size });
      img.addEventListener("error", () => img.remove());
      a.append(el("line", { class: "lead", x1: x, y1: y, x2: lx, y2: ly }), el("rect", { class: "bg", x: lx - size / 2, y: ly - size / 2, width: size, height: size }), img, el("rect", { class: "dot", x: x - 4, y: y - 4, width: 8, height: 8 }),
        el("text", { x: lx, y: up ? ly - size / 2 - 6 : ly + size / 2 + 16, "text-anchor": "middle" }, small ? String(r.rank) : r.sym.slice(0, 10)));
      g.append(a);
    });
  }
  box.replaceChildren(g);
}

function show(d) {
  const n = d.rows.length;
  document.title = "Ten agent coins | OFFMODEL";
  $("#lead").textContent = n
    ? `${d.found} coins launched through Pons call themselves an agent. ${d.qualified} have enough money and trades to be scored, and ${n === 1 ? "this is the best" : `these are the best ${n}`}.${d.missed ? ` Prices for ${d.missed} more are missing right now.` : ""} Read ${ago(d.at)}.`
    : `${d.found} coins launched through Pons call themselves an agent, but none has enough money and trades to be scored right now.`;
  const own = $("#own"), t = d.ours?.token;
  own.hidden = false;
  own.replaceChildren(h("b", { textContent: "$OFFMODEL" }), ` is our own agent. It stands here because it is ours, without a rank. ${t ? "Its contract is " : "It has no contract yet, so there is nothing to score."}`, ...(t ? [h("code", { textContent: t })] : []));
  $("#ten").replaceChildren(...d.rows.map((r) => dossier(r, d.rows)));
  if (n) curve(d.rows);
  let w = innerWidth;
  addEventListener("resize", () => { if (n && innerWidth !== w) { w = innerWidth; curve(d.rows); } });
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
const ago = (at) => { const s = Math.max(0, Math.round((Date.now() - at) / 1000)); return s < 5 ? "just now" : s < 90 ? `${s} seconds ago` : `${Math.round(s / 60)} minutes ago`; };

const hint = $("#hint");
addEventListener("pointermove", (e) => {
  const t = e.target.dataset?.tip;
  hint.hidden = !t;
  if (!t) return;
  hint.textContent = t;
  hint.style.translate = `${Math.min(innerWidth - hint.offsetWidth - 8, e.clientX + 14)}px ${Math.max(8, e.clientY - hint.offsetHeight - 12)}px`;
});
document.addEventListener("click", (e) => {
  const a = e.target.closest('#curve a'), to = a && document.getElementById(a.getAttribute("href").slice(1));
  if (!to) return;
  e.preventDefault();
  to.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  history.replaceState(null, "", a.getAttribute("href"));
});

try {
  const r = await fetch("/api/agents");
  if (!r.ok) throw new Error();
  show(await r.json());
} catch {
  $("#lead").textContent = "The chain or the price feed is not answering, so there is nothing to show. We do not fill the gap with old or invented numbers. ";
  const again = h("button", { type: "button", textContent: "Try again" });
  again.addEventListener("click", () => location.reload());
  $("#lead").append(again);
}
