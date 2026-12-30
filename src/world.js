// The terminal in the open world: live Pons launches, two charts, one token, one command line.
import { h } from "./links.js";

const $ = (s) => document.querySelector(s);
const SVG = "http://www.w3.org/2000/svg";
const s = (tag, attrs, text) => {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};

/* ---------------- numbers ---------------- */
export function usd(n) {
  if (!n) return "$0";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e4) return `$${Math.round(n / 1e3)}K`;
  if (n >= 1) return `$${Math.round(n).toLocaleString("en-US")}`;
  if (n >= 0.01) return `$${n.toFixed(3)}`;
  return `$${n.toFixed(Math.min(14, 2 - Math.floor(Math.log10(n))))}`;
}
export const age = (min) => (min == null ? "–" : min < 60 ? `${Math.max(0, Math.round(min))}m` : min < 1440 ? `${Math.floor(min / 60)}h${Math.round(min % 60) ? ` ${Math.round(min % 60)}m` : ""}` : `${Math.floor(min / 1440)}d`);
/** pool money, in whole dollars */
export const money = (n) => usd(Math.round(n));
const count = (n, word) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;
/** share prices keep their cents */
const usd2 = (n) => (n >= 1 && n < 1e4 ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : usd(n));
export const pct = (v) => (Math.abs(v) >= 0.05 ? `${v > 0 ? "+" : "−"}${Math.abs(v) >= 100 ? Math.round(Math.abs(v)).toLocaleString("en-US") : Math.abs(v).toFixed(1)}%` : "0%");
const same = (a, b) => a && b && a.toLowerCase() === b.toLowerCase();
const HEADS = {
  launch: ["#", "Token", "Score", "Pool", "Buys/sells", "1 hour", "Age"],
  stock: ["#", "Stock", "Price", "Pool", "Volume", "24 hours", "Paired"],
};
const THIN = 2000; // dollars in the pool below which a stock's price here means little
/** The token's own logo. A token without one simply has none. */
export function logo(r) {
  const i = h("img", { className: "logo", alt: "", width: 26, height: 26, decoding: "async" });
  i.addEventListener("error", () => i.classList.add("none"));
  i.src = `/api/logo?a=${r.a}`;
  return i;
}
/** Two scores: one for launches of the last day, one for tokens that have been around. */
export const PARTS = {
  early: { cash: ["Money", 30], trades: ["Trades", 25], balance: ["Balance", 20], turnover: ["Turnover", 15], age: ["Age", 10] },
  steady: { cash: ["Money", 30], trades: ["Trades", 25], balance: ["Balance", 15], backing: ["Backing", 15], age: ["Age", 15] },
};
export const upper = (f) => f[0].toUpperCase() + f.slice(1);
export function bars(r) {
  return Object.entries(PARTS[r.kind || "early"]).map(([k, [name, max]]) => {
    const bar = h("i");
    bar.style.setProperty("--v", `${(r.parts[k] / max) * 100}%`);
    return h("div", { className: "part" }, h("span", { textContent: name }), bar, h("span", { textContent: `${r.parts[k]}/${max}` }));
  });
}
export const links = (r) => [["Chart", `https://dexscreener.com/robinhood/${encodeURIComponent(r.pair)}`], ["Contract", `https://robinhoodchain.blockscout.com/token/${encodeURIComponent(r.a)}`]].map(([textContent, href]) => h("a", { href, target: "_blank", rel: "noopener", textContent }));

function path(r) {
  // five known points: the price now, and the change over 5 minutes, 1, 6 and 24 hours
  const pts = [[1440, r.ch[3]], [360, r.ch[2]], [60, r.ch[1]], [5, r.ch[0]], [0, 0]];
  const kept = pts.filter(([m]) => m < (r.ageMin ?? Infinity));
  const birth = pts.filter(([m]) => m >= (r.ageMin ?? Infinity)).at(-1);
  if (birth) kept.unshift([r.ageMin, birth[1]]);
  return kept.map(([m, c]) => ({ m, p: r.price / (1 + c / 100) })).filter((q) => Number.isFinite(q.p) && q.p > 0);
}
/** The price at the few moments the feed knows, as a line. */
export function line(r) {
  const pts = path(r);
  if (pts.length < 2 || r.b24 + r.s24 === 0) return null;
  const W = 280, H = 96, lo = Math.min(...pts.map((q) => q.p)), hi = Math.max(...pts.map((q) => q.p)), flat = hi / lo < 1.0005;
  const x = (i) => 8 + (i / (pts.length - 1)) * (W - 16), y = (p) => (flat ? H / 2 : 12 + (1 - (p - lo) / (hi - lo)) * (H - 42));
  const g = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Price from ${usd(pts[0].p)} to ${usd(r.price)}` });
  g.append(s("polyline", { class: "ln", points: pts.map((q, i) => `${x(i)},${y(q.p)}`).join(" ") }));
  pts.forEach((q, i) => {
    const lab = q.m === 0 ? "now" : `${age(q.m)}`;
    const hit = s("rect", { class: "hit", x: x(i) - 22, y: 0, width: 44, height: H, "data-tip": `${q.m ? `${age(q.m)} ago` : "Now"}\n${usd(q.p)}` });
    g.append(hit, s("rect", { class: "mk", x: x(i) - 4, y: y(q.p) - 4, width: 8, height: 8 }), s("text", { x: x(i), y: H - 4, "text-anchor": i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle" }, lab));
  });
  return g;
}
export function createWorld({ onAsk, onClose }) {
  const node = $("#world"), out = $("#out"), cmd = $("#cmd"), hint = $("#hint"), scroll = $(".scroll");
  let board = null, view = "top", find = "", picked = null, extra = null, held = null, loading = null, timer = 0, error = "", shown = [];
  const past = [];
  let at = 0;

  /* ---------------- data ---------------- */
  function load() {
    loading ||= fetch("/api/pons", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`pons ${r.status}`))))
      .then((b) => { if (!Array.isArray(b.rows)) throw new Error("bad board"); board = b; error = ""; return b; })
      .catch((err) => { error = "The chain or the price feed is not answering."; throw err; })
      .finally(() => { loading = null; });
    return loading;
  }
  const refresh = () => load().then(render, render);
  const all = () => (board ? [...(board.ours.a ? [board.ours] : []), ...board.rows, ...(board.pons ? [board.pons] : []), ...(board.stocks || []), ...(extra ? [extra] : [])] : []);

  /* ---------------- sentence on top ---------------- */
  function sum() {
    const p = $("#sum");
    if (!board) { p.textContent = error ? `${error} Trying again in a minute.` : "Reading the chain."; return; }
    const b = (t) => h("b", { textContent: t });
    p.replaceChildren(
      b(board.launches.toLocaleString("en-US")), ` ${board.launches === 1 ? "launch" : "launches"} in the last ${board.hours} hours. `, b(board.traded.toLocaleString("en-US")), " of them found a buyer. ",
      b(usd(board.cash)), " of real money sits in their pools.",
    );
    when();
  }
  function when() {
    const w = $("#when");
    if (!board) return;
    const sec = Math.max(0, Math.round((Date.now() - board.at) / 1000));
    const text = [`Read ${sec < 90 ? `${sec} seconds` : `${Math.round(sec / 60)} minutes`} ago`];
    if (board.pons) text.push(`PONS ${usd(board.pons.price)}, ${pct(board.pons.ch[3])} in 24 hours`);
    if (board.missed) text.push(`prices missing for up to ${board.missed} launches`);
    if (error) text.push("the last refresh failed");
    w.textContent = `${text.join(". ")}.`;
  }

  /* ---------------- table ---------------- */
  function cells(r, first) {
    const tr = h("tr");
    tr.dataset.a = r.a;
    tr.setAttribute("aria-selected", same(r.a, picked));
    const trades = r.b1 + r.s1;
    tr.append(
      h("td", { textContent: first }), h("td", {}, h("div", { className: "who" }, logo(r), h("button", { type: "button", textContent: r.sym, title: r.name }))),
      ...(r.stock ? [usd2(r.price), money(r.cash), usd(r.vol24), pct(r.ch[3]), String(r.paired)] : [String(r.score ?? "–"), money(r.cash), trades ? `${r.b1}/${r.s1}` : "none", trades ? pct(r.ch[1]) : "–", age(r.ageMin)]).map((t) => h("td", { textContent: t })),
    );
    return tr;
  }
  /** Redraws without dropping the keyboard focus. */
  function hold(draw) {
    const f = document.activeElement, a = f?.closest?.("#ours,#rows") && f.closest("tr").dataset.a, i = f?.closest?.("#one .go") ? [...f.parentNode.children].indexOf(f) : -1;
    draw();
    if (a) [...node.querySelectorAll("#ours tr,#rows tr")].find((t) => t.dataset.a === a)?.querySelector("button")?.focus({ preventScroll: true });
    if (i >= 0) $("#one .go")?.children[i]?.focus({ preventScroll: true });
  }
  function table() {
    if (!board) return;
    const own = board.ours, tb = $("#ours"), stock = view === "stock";
    $("#heads").replaceChildren(...HEADS[stock ? "stock" : "launch"].map((t) => h("th", { scope: "col", textContent: t })));
    tb.hidden = stock;
    if (own.a) {
      const tr = cells(own, "");
      tr.children[1].firstChild.append(h("small", { textContent: "our token" }));
      tb.replaceChildren(tr);
    } else {
      const tr = h("tr");
      tr.dataset.a = "ours";
      tr.setAttribute("aria-selected", picked === "ours");
      const note = h("td", { textContent: own.token ? "no trades seen yet" : "no contract yet" });
      note.colSpan = 5;
      tr.append(h("td"), h("td", {}, h("button", { type: "button", textContent: "$OFFMODEL" }), h("small", { textContent: "our token" })), note);
      tb.replaceChildren(tr);
    }
    const q = find.trim().replace(/^\$/, "").toLowerCase();
    let list = [...(stock ? board.stocks || [] : board.rows)];
    if (q) list = list.filter((r) => r.sym.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.a.toLowerCase() === q);
    else if (view === "top") list.sort((a, b) => (a.rank || 99) - (b.rank || 99));
    if (view === "new") list.sort((a, b) => b.born - a.born);
    if (view === "vol") list.sort((a, b) => b.vol1 - a.vol1 || b.vol24 - a.vol24);
    shown = list.slice(0, stock || q ? 30 : view === "top" ? 10 : 25);
    const top = view === "top" && !q;
    $("#rows").replaceChildren(...shown.map((r, i) => {
      const tr = cells(r, top ? String(r.rank || "–") : String(i + 1));
      if (top ? !r.rank : stock && r.cash < THIN) tr.className = "out";
      return tr;
    }));
    const none = $("#none"), n = top ? shown.filter((r) => r.rank).length : shown.length;
    none.hidden = !(n === 0 || stock || (top && n < 10));
    none.textContent = stock ? (!board.stocks ? "Pons' list of stocks or the price feed is not answering." : n === 0 ? "No stock here matches that." : `${q ? "Tokenized" : `The ${n} busiest of ${board.stocks.length} tokenized`} stocks and funds that a Pons launch can be paired with. Find a ticker to see the others. These are prices of the tokens on this chain, not of the shares on an exchange. Paired counts the launches in this window. Grey rows have too little in the pool for the price to mean much.`)
      : q ? "No traded launch here matches that."
      : n ? `Only ${n} of ${board.launches} launches qualif${n === 1 ? "ies" : "y"} for a rank: 5 trades in the last hour and $100 in the pool. The others are shown unranked.`
        : view === "top" ? "Nothing qualifies for a rank right now: that takes 5 trades in the last hour and $100 in the pool." : "No launch has traded yet.";
    if (!stock && q && n === 0 && /^(0x[0-9a-f]{40}|[\p{L}\p{N}._-]{1,20})$/u.test(q)) {
      const go = h("button", { type: "button", textContent: "Search the whole chain" });
      go.addEventListener("click", () => run(`open ${find.trim()}`));
      none.append(" ", go);
    }
    for (const b of document.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === view);
  }

  /* ---------------- one token ---------------- */
  const address = (a) => h("p", { className: "addr", textContent: a });
  function detail() {
    const box = $("#one");
    if (!board) { box.replaceChildren(); return; }
    if (picked === "ours") {
      box.replaceChildren(h("h3", { textContent: "$OFFMODEL" }), h("p", { textContent: "This is our own token, so it always sits on top. That is placement, not a score." }),
        ...(board.ours.token ? [h("p", { textContent: "Its contract is below. The price feed shows no trades for it right now. A token with this name at any other address is not ours." }), address(board.ours.token)]
          : [h("p", { textContent: "It has no contract address yet, so there is nothing to measure. Any token using this name today belongs to someone else." })]));
      return;
    }
    const now = all().find((q) => same(q.a, picked)), gone = picked && !now && held && same(held.a, picked);
    const r = now || (gone ? held : shown[0] || board.pons);
    if (picked && now) held = now;
    if (!r) { box.replaceChildren(h("p", { textContent: "Pick a launch to look inside it." })); return; }
    const mine = same(r.a, board.ours.a), isPons = r === board.pons;
    const kids = [h("h3", {}, logo(r), r.sym), h("p", { textContent: r.stock ? `${r.name}, a tokenized stock or fund, priced in ${r.quote}` : `${r.name}, ${isPons ? "the launchpad's own token" : `${age(r.ageMin)} old`}, priced in ${r.quote}` })];
    if (gone) kids.push(h("p", { className: "warn", textContent: "No longer on the board. These are the last numbers we read." }));
    if (r.pons === false) kids.push(h("p", { className: "warn", textContent: "Not launched through Pons." }));
    if (r.twins) kids.push(h("p", { className: "warn", textContent: `${count(r.twins, "other token")} on this chain ${r.twins === 1 ? "uses" : "use"} the same ticker. Check the address.` }));
    if (r.about) kids.push(h("p", { textContent: `In its own words: ${r.about}` }));
    if (mine) kids.push(h("p", { textContent: "Our own token. It is pinned here; its score is worked out like any other." }));
    const chart = line(r);
    if (chart) kids.push(chart);
    const dl = h("dl");
    if (r.stock && r.cash < THIN) kids.push(h("p", { className: "warn", textContent: "Almost no money in this pool, so the price can be far from the real share." }));
    for (const [k, v] of [["Price", r.stock ? usd2(r.price) : usd(r.price)], r.stock ? ["Launches paired", String(r.paired)] : ["Market cap", usd(r.mc)], ["Money in the pool", money(r.cash)], ["Volume, 1h", usd(r.vol1)], ["Volume, 24h", usd(r.vol24)], ["Buys and sells, 24h", `${r.b24} and ${r.s24}`]]) dl.append(h("dt", { textContent: k }), h("dd", { textContent: v }));
    kids.push(dl);
    if (r.parts) {
      kids.push(...bars(r));
      if (r.flags.length) kids.push(h("p", { textContent: "" }), ...r.flags.map((f) => h("p", { className: "warn", textContent: upper(f) })));
    }
    const ask = h("button", { type: "button", textContent: "Ask him about it" });
    ask.addEventListener("click", () => run(`What does the data say about $${r.sym} ${r.a}?`));
    kids.push(address(r.a), h("div", { className: "go" }, ask, ...links(r)));
    box.replaceChildren(...kids);
  }

  /* ---------------- charts ---------------- */
  function rate() {
    const W = 400, H = 190, top = 20, base = H - 26, n = board.rate.length, max = Math.max(1, ...board.rate), w = W / n;
    const mins = (board.hours * 60) / n, peak = board.rate.indexOf(max);
    $("#rateCap").textContent = `Launches every ${mins >= 60 ? `${mins / 60 === 1 ? "hour" : `${mins / 60} hours`}` : `${mins} minutes`}, last ${board.hours} hours`;
    const g = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${board.launches} launches, at most ${max} in one step` });
    board.rate.forEach((v, i) => {
      const bh = (v / max) * (base - top), ago = (n - i) * mins;
      g.append(s("rect", { class: "hit", x: i * w, y: 0, width: w, height: base, "data-tip": `${v} launch${v === 1 ? "" : "es"}\n${age(ago)} to ${age(ago - mins)} ago` }), s("rect", { class: "mk", x: i * w + 1, y: base - bh, width: w - 2, height: bh }));
    });
    g.append(s("line", { class: "ax", x1: 0, x2: W, y1: base + 1, y2: base + 1 }), s("text", { x: 0, y: H - 6 }, `${board.hours}h ago`), s("text", { x: W, y: H - 6, "text-anchor": "end" }, "now"),
      s("text", { x: Math.min(W - 14, Math.max(10, (peak + 0.5) * w)), y: top - 6, "text-anchor": "middle" }, String(max)));
    $("#rate").replaceChildren(g);
  }
  function map() {
    const W = 400, H = 190, L = 44, B = H - 26, T = 10, R = W - 10;
    const span = board.hours * 60, lx = (m) => Math.log(1 + Math.max(0, m)) / Math.log(1 + span), top = Math.max(1e4, ...board.rows.map((r) => r.cash));
    const ly = (c) => Math.log10(Math.max(1, c)) / Math.log10(top);
    const g = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Traded launches by age and money in the pool" });
    $("#mapCap").textContent = `Age against money in the pool${board.rows.length < board.traded ? `, ${board.rows.length} of ${board.traded} traded launches` : ""}. Numbers are the early ten.`;
    for (const c of [1, 100, 1e4, 1e6].filter((c) => c <= top)) {
      const y = B - ly(c) * (B - T);
      g.append(s("line", { class: "ax", x1: L, x2: R, y1: y, y2: y }), s("text", { x: L - 8, y: y + 5, "text-anchor": "end" }, c === 1 ? "$0" : usd(c)));
    }
    for (const m of [5, 30, 120, 720].filter((m) => m <= span)) g.append(s("text", { x: L + lx(m) * (R - L), y: H - 6, "text-anchor": m === span ? "end" : "middle" }, age(m).replace(" 0m", "")));
    for (const r of [...board.rows].sort((a, b) => (b.rank || 99) - (a.rank || 99))) {
      const x = L + lx(r.ageMin) * (R - L), y = B - ly(r.cash) * (B - T), z = r.rank ? 9 : 8;
      g.append(s("rect", { class: "hit", x: x - 11, y: y - 11, width: 22, height: 22, "data-a": r.a, "data-tip": `${r.sym}\n${money(r.cash)} in the pool\n${age(r.ageMin)} old` }),
        s("rect", { class: `mk${r.rank ? " hot" : ""}`, x: x - z / 2, y: y - z / 2, width: z, height: z, stroke: "var(--panel)", "stroke-width": 2, "paint-order": "stroke", "pointer-events": "none" }));
      if (r.rank) g.append(s("text", { x: x + 9, y: y - 5, "pointer-events": "none" }, String(r.rank)));
    }
    $("#map").replaceChildren(g);
  }
  function render() {
    sum();
    if (!board) return;
    hold(() => { table(); detail(); });
    rate();
    map();
  }
  function pick(a) {
    picked = a;
    held = null;
    for (const tr of node.querySelectorAll("#ours tr,#rows tr")) tr.setAttribute("aria-selected", tr.dataset.a === a || same(tr.dataset.a, a));
    detail();
    const r = all().find((q) => same(q.a, a));
    if (r) $("#live").textContent = `${r.sym}, ${usd(r.price)}, ${money(r.cash)} in the pool.`;
  }

  node.addEventListener("pointermove", (e) => {
    const t = e.target.dataset?.tip;
    hint.hidden = !t;
    if (!t) return;
    hint.textContent = t;
    hint.style.translate = `${Math.min(innerWidth - hint.offsetWidth - 8, e.clientX + 14)}px ${Math.max(8, e.clientY - hint.offsetHeight - 12)}px`;
  });
  node.addEventListener("pointerleave", () => { hint.hidden = true; });
  node.addEventListener("click", (e) => {
    const v = e.target.closest("[data-view]"), a = e.target.closest("[data-a]");
    if (v) { view = v.dataset.view; $("#find").value = find = ""; picked = null; table(); detail(); } else if (a) {
      pick(a.dataset.a);
      const one = $("#one"), row = e.target.closest("tr");
      if (row && one.offsetTop > row.closest(".pane").offsetTop + 40) one.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); // the panes are stacked
    }
  });
  $("#find").addEventListener("input", (e) => { find = e.target.value; table(); });
  $("#back").addEventListener("click", () => onClose());

  /* ---------------- command line ---------------- */
  function print(text, cls = "") {
    const d = h("div", { className: cls, textContent: text });
    d.lang = (text.match(/[\u3400-\u9fff]/g) || []).length > text.length * 0.25 ? "zh-CN" : "en";
    out.append(d);
    while (out.children.length > 80) out.firstChild.remove();
    out.scrollTop = out.scrollHeight;
    return d;
  }
  const brief = (r, i) => r.stock ? `${i + 1}. ${r.sym}  ${usd2(r.price)}  ${pct(r.ch[3])} in 24 hours  ${usd(r.vol24)} traded` : `${view === "top" ? r.rank || "–" : i + 1}. ${r.sym}  ${r.score ?? "–"}/100  ${money(r.cash)} in the pool  ${count(r.b1 + r.s1, "trade")}  ${age(r.ageMin)}`;
  const COMMANDS = {
    help: () => print("top            the early ten\nnew            newest launches with a trade\nbusy           most volume in the last hour\nopen <name>    look inside any token on the chain, by ticker or address\nstocks         tokenized stocks a launch can pair with\nagents         ten agent coins, scored\npons           the PONS token itself\noffmodel       our own token\nrefresh        read the chain again\nclear          empty this terminal\nback           return to the glass\nAnything else goes to him, in English or 中文."),
    top: () => show("top"), new: () => show("new"), busy: () => show("vol"), stocks: () => show("stock"),
    pons: () => { if (board?.pons) { pick(board.pons.a); print(`PONS ${usd(board.pons.price)}, cap ${usd(board.pons.mc)}, ${pct(board.pons.ch[3])} in 24 hours.`); } else print("No price for PONS yet."); },
    offmodel: () => { pick(board?.ours.a || "ours"); print(board?.ours.a ? `$OFFMODEL ${usd(board.ours.price)}, score ${board.ours.score}/100. It is our own token.` : board?.ours.token ? `$OFFMODEL is our own token, at ${board.ours.token}. No trades seen yet.` : "$OFFMODEL is our own token. It has no contract address yet."); },
    agents: async () => {
      const d = print("Asking the Pons contracts who calls itself an agent.");
      try {
        const { rows } = await (await fetch("/api/agents")).json();
        d.textContent = `${rows.map((r) => `${r.rank}. ${r.sym}  ${r.score}/100  ${money(r.cash)} in the pool  ${count(r.b24 + r.s24, "trade")} in 24 hours  ${age(r.ageMin)}`).join("\n")}\n`;
        d.append(h("a", { href: "agents.html", textContent: "Read the full analysis" }));
      } catch { d.textContent = "The chain or the price feed is not answering. Try again in a minute."; }
      out.scrollTop = out.scrollHeight;
    },
    refresh: async () => { const d = print("Reading the chain."); await refresh(); d.textContent = error || `${board.launches} launches in the last ${board.hours} hours.`; },
    clear: () => out.replaceChildren(),
    back: () => onClose(),
  };
  function show(v) {
    view = v;
    $("#find").value = find = "";
    picked = null;
    table();
    detail();
    print(shown.length ? shown.slice(0, 10).map(brief).join("\n") : board ? $("#none").textContent : error || "Still reading the chain.");
  }
  /** Not on the board: look it up on the whole chain. */
  async function seek(what) {
    const d = print("Searching the whole chain.");
    try {
      const res = await fetch(`/api/pons?q=${encodeURIComponent(what)}`);
      if (res.status === 404 || res.status === 400) { d.textContent = `The price feed knows no trading pool for ${what} on Robinhood Chain.`; return; }
      if (!res.ok) throw new Error(`pons ${res.status}`);
      extra = (await res.json()).token;
      if (!board) await load().catch(() => {});
      pick(extra.a);
      $("#one").scrollIntoView({ block: "nearest" });
      d.textContent = `${extra.sym}  ${extra.score}/100  ${usd(extra.price)}  ${money(extra.cash)} in the pool  ${age(extra.ageMin)}`;
    } catch { d.textContent = "The price feed is not answering. Try again in a minute."; }
  }
  function run(raw) {
    const text = raw.trim();
    if (!text) return;
    past.push(text);
    at = past.length;
    print(text, "you");
    const [word, ...rest] = text.split(/\s+/), key = word.toLowerCase(), arg = rest.join(" ").replace(/^\$/, "");
    if (!arg && Object.hasOwn(COMMANDS, key)) return COMMANDS[key]();
    if (key === "open" && arg && rest.length === 1) {
      const n = Number(arg), r = (Number.isInteger(n) && shown[n - 1]) || all().find((q) => same(q.a, arg) || q.sym.toLowerCase() === arg.toLowerCase());
      if (!r) return seek(arg);
      pick(r.a);
      return print(brief(r, Math.max(0, shown.indexOf(r))));
    }
    return onAsk(text, print);
  }
  $("#console").addEventListener("submit", (e) => { e.preventDefault(); const t = cmd.value; cmd.value = ""; run(t); });
  cmd.addEventListener("keydown", (e) => {
    if (e.isComposing || (e.key !== "ArrowUp" && e.key !== "ArrowDown") || !past.length) return;
    e.preventDefault();
    at = Math.max(0, Math.min(past.length, at + (e.key === "ArrowUp" ? -1 : 1)));
    cmd.value = past[at] || "";
  });

  function tick() {
    when();
    if (!document.hidden && !loading && (!board || Date.now() - board.at > 60_000) && Date.now() - tick.last > 30_000) { tick.last = Date.now(); refresh(); }
  }
  tick.last = 0;
  return {
    node, load, scroll, print, out, input: cmd, run,
    /** Leaves nothing of the last chat behind, here or in the command history. */
    forget() { out.replaceChildren(); cmd.value = ""; past.length = at = 0; if (!node.hidden) print("Type help for commands, or just ask."); },
    get board() { return board; },
    show() {
      node.hidden = false;
      render();
      if (!out.childElementCount) print("Type help for commands, or just ask.");
      tick.last = 0;
      clearInterval(timer);
      timer = setInterval(tick, 1000);
      tick();
    },
    hide() { clearInterval(timer); hint.hidden = true; node.classList.remove("on"); },
  };
}

/* ---------------- answers from the board alone, for when Claude is not connected ---------------- */
export const ON_TOPIC = /pons|token|coin|launch|stock|\$[a-z]|0x[0-9a-f]{40}|代币|币|发射|股票/i;
export function ponsReply(q, board) {
  const zh = /[\u3400-\u9fff]/.test(q), t = q.toLowerCase();
  const say = (en, cn, mood) => ({ reply: zh ? cn : en, mood });
  if (!ON_TOPIC.test(q)) return null;
  if (/what (is|are|does) pons|how (does |do )?pons|(explain|about) pons|pons (是什么|怎么)|什么是 ?pons/.test(t)) return say("Pons is a token launchpad on Robinhood Chain. One transaction makes the token, locks its liquidity in a Uniswap pool and opens trading. Every trade pays one percent.", "Pons 是 Robinhood Chain 上的代币发射台。一笔交易就能创建代币、把流动性永久锁进 Uniswap 池并开始交易。每笔交易收取百分之一。", "neutral");
  if (!board) return say("I cannot see the chain right now, and I will not invent numbers. Try again in a minute.", "我现在看不到链上数据，也不会编造数字。请过一分钟再试。", "suspicious");
  if (/offmodel/i.test(q) && board.ours.token && !board.ours.a) return say(`OFFMODEL is our own token. Its contract is ${board.ours.token}, and I see no trades for it yet.`, `OFFMODEL 是我们自己的代币。合约地址是 ${board.ours.token}，目前还没有看到交易。`, "amused");
  if (/offmodel/i.test(q)) return board.ours.a ? say(`OFFMODEL is our own token. It trades at ${usd(board.ours.price)} with ${usd(board.ours.cash)} in the pool.`, `OFFMODEL 是我们自己的代币。现价 ${usd(board.ours.price)}，池中有 ${usd(board.ours.cash)}。`, "amused") : say("OFFMODEL is our own token, and it has no contract yet. Anything using that name today is someone else.", "OFFMODEL 是我们自己的代币，目前还没有合约。现在用这个名字的都是别人的。", "suspicious");
  const known = [...board.rows, ...(board.pons ? [board.pons] : [])];
  const hit = known.find((r) => q.toLowerCase().includes(r.a.toLowerCase())) || known.find((r) => (q.match(/\$([\p{L}\p{N}]+)/gu) || []).some((m) => m.slice(1).toLowerCase() === r.sym.toLowerCase()));
  const share = (board.stocks || []).find((r) => q.toLowerCase().includes(r.a.toLowerCase()) || new RegExp(`(^|[^\\p{L}\\p{N}])\\$?${r.sym}($|[^\\p{L}\\p{N}])`, "u").test(q));
  if (!hit && share) return say(`${share.sym} trades at ${usd2(share.price)} on this chain, ${pct(share.ch[3])} in 24 hours. That is the token, not the share on an exchange.`, `${share.sym} 在这条链上的价格是 ${usd2(share.price)}，24 小时 ${pct(share.ch[3])}。这是代币，不是交易所里的股票。`, "curious");
  if (hit) return say(`${hit.sym} is ${age(hit.ageMin)} old with ${money(hit.cash)} of real money in the pool and ${hit.b1 + hit.s1} trades in the last hour.${hit.flags?.[0] ? ` Warning: ${hit.flags[0]}.` : ""}`, `${hit.sym} 已上线 ${age(hit.ageMin)}，池中真实资金 ${money(hit.cash)}，过去一小时 ${hit.b1 + hit.s1} 笔交易。`, hit.flags?.length ? "suspicious" : "curious");
  const top = board.rows.filter((r) => r.rank).slice(0, 3);
  if (/best|top|early|which|rank|predict|money|最好|排名|哪些|预测/.test(t)) return top.length ? say(`By the last hour: ${top.map((r) => `${r.sym} with ${money(r.cash)} in the pool`).join(", ")}. That is arithmetic, not a forecast. Most launches go to zero.`, `按过去一小时计算：${top.map((r) => `${r.sym}，池中 ${money(r.cash)}`).join("；")}。这是算术，不是预测。大多数代币最终归零。`, "suspicious") : say("Nothing qualifies right now. Hundreds are born, almost none are bought.", "现在没有一个够格。诞生的很多，有人买的几乎没有。", "bored");
  return say(`${board.launches} launches in the last ${board.hours} hours, and only ${board.traded} ever found a buyer.`, `过去 ${board.hours} 小时有 ${board.launches} 次发射，只有 ${board.traded} 个有人买过。`, "amused");
}
