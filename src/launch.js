// The launchpad page. The server checks a draft and writes the transaction, the visitor's wallet signs and sends it,
// and the chain has the last word on whether the coin exists.
import { age, money, pct, usd } from "./world.js";
import { fillFooters, h } from "./links.js";
import { count, num } from "./days.js";
import { EXPLORER, explain, post, send } from "./wallet.js";
import { known, open, reach, short } from "./connect.js";

const $ = (s) => document.querySelector(s);
const plain = (text) => Object.assign(new Error(text), { plain: true });
const store = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { return null; } };
const button = (text, onclick, main = false, off = false) => h("button", { type: "button", textContent: text, onclick, className: main ? "main" : "", disabled: off });
const out = (href, text) => h("a", { href, target: "_blank", rel: "noopener", textContent: text });
const eth = (n) => `${n === 0 ? "0" : n < 0.000001 ? "under 0.000001" : n.toLocaleString("en-US", n < 0.001 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 6 })} ETH`;
const api = (body) => post({ ...body, wallet }, "/api/launch");
const PENDING = "offmodel-launch";
fillFooters();

let wallet = null, asked = false, mute = false; // who is signed in, and whether the server has said so yet
let ticket = null, stage = "draft", trouble = null, done = null; // stage: draft, checking, ready, wallet, sent
let shot = null, set = null, at = -1; // the picture (a data address, or the name of one the site has), the list behind a link, and the place in it
let job = 0, rate = null, shown = null; // shown: the launch the ticket is about, once the wallet has it
const form = $("#form"), field = (n) => form.elements[n];

/* ---------------- the draft ---------------- */
const draft = () => ({ name: field("name").value, symbol: field("symbol").value, about: field("about").value, logo: shot, site: field("site").value, x: field("x").value, telegram: field("telegram").value, buy: field("buy").value, tax: field("tax").value });
/** Any change makes the last answer of the server worthless. */
function changed(typed) {
  if (stage === "wallet") return; // the wallet is showing it already; that one stays what it is
  const face = $("#ticket .coin strong");
  if (typed === true && stage === "draft" && !trouble && !done && !shown && face) { job++; const d = draft(); face.textContent = ticker(d); face.nextSibling.textContent = d.name || "Name"; return; }
  job++;
  ticket = null; trouble = null; done = null; shown = null;
  stage = "draft";
  draw();
}
const canvas = $("#shot"), pen = canvas.getContext("2d", { willReadFrequently: true });
function show(img) {
  pen.clearRect(0, 0, 512, 512);
  if (!img) { $("#drop").classList.remove("full"); $("#dropText").textContent = "Choose a picture"; return; }
  const side = Math.min(img.width, img.height); // the middle square, as everybody will see it
  pen.imageSmoothingQuality = "high";
  pen.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 512, 512);
  $("#drop").classList.add("full");
  $("#dropText").textContent = "Change the picture";
}
let reading = null, turn = 0; // a picture that is still being read, and its number: only the last one chosen counts
function take(file) {
  if (!file || stage === "wallet" || stage === "checking") return;
  const mine = read(file, ++turn).finally(() => { if (reading === mine) reading = null; });
  reading = mine;
}
async function read(file, my) {
  try {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw 0;
    if (file.size > 20_000_000) throw 1;
    const img = await createImageBitmap(file);
    if (my !== turn) return;
    if (Math.min(img.width, img.height) < 64) throw 2;
    show(img);
    const px = pen.getImageData(0, 0, 512, 512).data;
    let clear = false;
    for (let i = 3; i < px.length && !clear; i += 4) clear = px[i] < 250;
    shot = canvas.toDataURL(clear ? "image/png" : "image/jpeg", 0.93);
    changed();
  } catch (why) {
    if (my !== turn) return;
    shot = null; show(null); changed();
    trouble = { text: why === 1 ? "That file is over 20 MB. Pick a smaller one." : why === 2 ? "That picture is too small. It needs at least 64 pixels on each side." : "This browser cannot read that file. Use a PNG, JPEG or WebP.", field: "logo" };
    draw();
  }
}
$("#file").addEventListener("change", (e) => { take(e.target.files[0]); e.target.value = ""; });
for (const type of ["dragover", "dragleave", "drop"]) $("#drop").addEventListener(type, (e) => { e.preventDefault(); $("#drop").classList.toggle("over", type === "dragover"); if (type === "drop") take(e.dataTransfer.files[0]); });
form.addEventListener("input", (e) => { if (e.target.id !== "file") changed(true); });
form.addEventListener("submit", (e) => { e.preventDefault(); if (stage === "draft") prepare(); });

/* ---------------- the ticket ---------------- */
const row = (dl, k, v) => dl.append(h("dt", { textContent: k }), h("dd", {}, v));
function mark(name) {
  for (const n of ["name", "symbol", "about", "site", "x", "telegram", "buy", "tax"]) { if (n === name) field(n).setAttribute("aria-invalid", "true"); else field(n).removeAttribute("aria-invalid"); }
  $("#drop").classList.toggle("bad", name === "logo");
  if (name === "logo") $("#file").setAttribute("aria-invalid", "true"); else $("#file").removeAttribute("aria-invalid");
  if (["site", "x", "telegram", "buy", "tax"].includes(name)) $("#extra").open = true;
}
const paper = (name) => h("img", { src: name.startsWith("data:") ? name : `/coin/${name}`, alt: "", width: 104, height: 104 });
const ticker = (c) => (c.symbol ? `$${c.symbol.replace(/^\$/, "").toUpperCase()}` : "$TICKER");
const face = (c) => h("div", { className: "coin" }, c.logo ? paper(c.logo) : h("i"), h("div", {}, h("strong", { textContent: ticker(c) }), h("span", { textContent: c.name || "Name" })));

let lost = false; // the keyboard stood on something this page has just drawn again
/** Draws the ticket. The keyboard keeps its place, and one short line is read out instead of the whole ticket. */
function draw() {
  lost ||= form.contains(document.activeElement) || $("#ticket").contains(document.activeElement) || $("#tiles").contains(document.activeElement);
  paint();
  news();
  const line = trouble ? "" : done ? `$${done.sym} is live.` : stage === "checking" ? "Looking at the coin and rehearsing the launch." : stage === "wallet" ? "Look at your wallet. It asks you now." : stage === "sent" ? "Sent. Waiting for the chain." : ticket ? (ticket.enough ? `Ready. Together ${eth(ticket.cost.total)}.` : "There is not enough ETH in this wallet.") : "";
  if ($("#said").textContent !== line) $("#said").textContent = line;
  if (trouble?.field && trouble.field !== "logo" && !trouble.met) { trouble.met = true; lost = false; field(trouble.field).focus(); }
  else if (lost && document.activeElement !== document.body) lost = false;
  else if (lost) { const next = $("#ticket button.main:not(:disabled)") || $("#ticket button:not(:disabled)"); if (next) { next.focus({ preventScroll: true }); lost = false; } }
}
function paint() {
  const box = $("#ticket"), d = draft(), parts = [];
  const lock = stage === "wallet" || stage === "checking";
  for (const el of form.elements) el.disabled = lock;
  mark(trouble?.field);
  if (done) {
    box.replaceChildren(face({ logo: done.logo, symbol: done.sym, name: done.name }), h("p", { className: "yes", textContent: "It is live. Anybody can trade it now." }), h("p", { className: "addr", textContent: done.a }),
      h("div", { className: "go" }, out(`https://dexscreener.com/robinhood/${done.a}`, "Chart"), out(`${EXPLORER}/token/${done.a}`, "Contract"), button("Copy the address", async (e) => { const ok = await navigator.clipboard?.writeText(done.a).then(() => true, () => false); e.target.textContent = ok ? "Copied" : "This browser would not copy"; })),
      h("p", { className: "fine", textContent: "The address is the only thing that tells your coin from a copy with the same name. The chart shows up after the first trade." }),
      after());
    tiles();
    return;
  }
  parts.push(face(ticket ? { ...ticket.coin, logo: ticket.tx ? ticket.coin.logo : shot } : d)); // the site only has the picture once there is something to sign
  if (ticket?.coin.about) parts.push(h("p", { className: "fine", dir: "auto", textContent: ticket.coin.about })); // as it will stand in the contract
  if (trouble) parts.push(h("p", { className: "wrong", role: "alert", textContent: trouble.text }));
  if (stage === "sent") {
    const hash = trail.get(shown)?.hash;
    parts.push(h("p", { className: "wait", textContent: "Your wallet has sent it. Waiting for the chain." }), ...(hash ? [h("div", { className: "go" }, out(`${EXPLORER}/tx/${hash}`, "Follow it on the explorer"))] : []));
  } else if (ticket) {
    const c = ticket.cost, dl = h("dl"), about = (n) => h("span", {}, eth(n), ...(c.usd && n * c.usd >= 0.005 ? [h("small", { textContent: `$${(n * c.usd).toFixed(2)}` })] : []));
    row(dl, "Pons launch fee", about(c.fee));
    row(dl, "Network fee, about", about(c.network));
    if (c.buy) row(dl, `Your first buy, ${ticket.share < 0.001 ? "under 0.1" : (ticket.share * 100).toFixed(1)}% of all coins`, about(c.buy));
    row(dl, "Together", h("b", {}, about(c.total)));
    row(dl, "In your wallet", eth(ticket.balance));
    parts.push(dl);
    if (ticket.coin.tax) parts.push(h("p", { className: "fine", textContent: `Every trade pays ${1 + ticket.coin.tax}%: ${ticket.coin.tax}% creator tax to you and the 1% fee.` }));
    if (ticket.twin) parts.push(h("p", { className: "wrong" }, `A coin with this picture and the ticker $${ticket.coin.symbol} was launched here already: `, out(`${EXPLORER}/token/${ticket.twin}`, short(ticket.twin.toLowerCase())), ". This would be a second one."));
    if (ticket.again) parts.push(h("p", { className: "fine", textContent: "The last check was more than ten minutes old, so this is a new one." }));
    if (!ticket.enough) parts.push(h("p", { className: "wrong", textContent: "There is not enough ETH on Robinhood Chain in this wallet." }), h("div", { className: "go" }, button("Look again", prepare)));
    else if (stage === "wallet") parts.push(h("p", { className: "wait", textContent: "Look at your wallet. It asks you now." }), h("div", { className: "go" }, button("Stop waiting", () => { stage = "draft"; changed(); watch(); })));
    else parts.push(button(`Launch $${ticket.coin.symbol} for good`, launch, true), h("p", { className: "fine", textContent: "Your wallet asks once more. After that nobody can change or delete the coin." }));
  } else if (stage === "checking") parts.push(h("p", { className: "wait", textContent: "Looking at the coin and rehearsing the launch." }));
  else if (mute) parts.push(h("p", { className: "wrong", textContent: "The site did not answer, so it does not know your wallet." }), button("Try again", who, true));
  else if (asked && !wallet) parts.push(h("p", { textContent: "Your own wallet launches it and becomes its creator. Signing in is free." }), h("button", { type: "button", className: "main", onclick: () => open() }, "Connect a wallet"));
  else parts.push(button("Check the coin", prepare, true, !asked), h("p", { className: "fine", textContent: "Free. Shows the exact cost before anything is signed." }));
  box.replaceChildren(...parts);
  tiles();
}
function after() {
  const next = set ? set.list.findIndex((d, i) => i !== at && !d.token) : -1;
  if (next >= 0) return button(`Next: $${set.list[next].symbol}`, () => pick(next), true);
  return button("Launch another", () => { at = -1; turn++; form.reset(); shot = null; show(null); done = null; changed(); field("name").focus(); }, true);
}

/** Has the server look at the draft, rehearse it on the chain and work out the cost. Free. */
async function prepare(again) {
  if (!wallet) return open();
  if (reading) await reading;
  if (stage === "wallet" || stage === "checking") return;
  const my = ++job;
  ticket = null; trouble = null; done = null; shown = null;
  if (!shot) { trouble = { text: "The coin needs a picture.", field: "logo" }; stage = "draft"; return draw(); }
  stage = "checking";
  draw();
  try {
    const t = await api({ do: "prepare", draft: draft() });
    if (my !== job) return;
    if (over.get(t.token)) return live(over.get(t.token)); // it came to life while the server was looking
    ticket = { ...t, at: Date.now(), again: again === true }; stage = "ready";
    if (t.twin && set?.list[at]) set.list[at].token = t.twin;
  } catch (err) {
    if (my !== job) return;
    stage = "draft";
    if (err.coin) return live(err.coin);
    trouble = { text: explain(err), field: err.field };
    if (err.status === 401) who();
  }
  draw();
}

/* ---------------- the launch ---------------- */
// Launches that are on their way, kept in this browser until the chain has decided: { token, sym, wallet, at, hash }
function notes() {
  try { return [JSON.parse(store(PENDING))].flat().filter((n) => n?.token && Date.now() - n.at < 864e5); } catch { return []; }
}
const trail = new Map(), over = new Map(); // what this page follows, and what it has seen the end of: token → the coin that is live, hash → null when it was refused
const asks = new Set(); // requests of this page the wallet has not clearly answered. The note of one can go missing, this cannot
const strike = (gone) => { const left = notes().filter((n) => !gone(n)); store(PENDING, left.length ? JSON.stringify(left) : null); for (const [t, n] of trail) if (gone(n)) trail.delete(t); };
const drop = (token) => strike((n) => n.token === token);
/** The same coin can be asked for twice, when somebody stopped waiting. The attempt that may still go through keeps its note. */
function keep(note) {
  if (over.has(note.token) || (!note.hash && notes().some((n) => n.token === note.token))) return;
  store(PENDING, JSON.stringify([...notes().filter((n) => n.token !== note.token), note]));
  trail.set(note.token, note);
}
/** The launches of this wallet that have no end yet. One that was sent stays until this page has seen its end, whatever another tab does with the note. */
function follow() {
  const now = notes().filter((n) => n.wallet === wallet && !over.has(n.token) && !over.has(n.hash));
  for (const n of asks) if (n.wallet === wallet && !over.has(n.token) && !now.some((x) => x.token === n.token)) now.push(n);
  for (const [t, n] of trail) if (n.wallet !== wallet || (!n.hash && !now.some((x) => x.token === t))) trail.delete(t);
  for (const n of now) trail.set(n.token, n);
  return [...trail.values()];
}

async function launch() {
  if (stage !== "ready" || !ticket?.tx) return;
  if (Date.now() - ticket.at > 600_000) return prepare(true); // fees change, and a picture does not wait for ever
  const my = ++job, t = ticket, w = wallet, still = () => my === job && w === wallet;
  stage = "wallet"; trouble = null;
  draw();
  const note = { token: t.token, sym: t.coin.symbol, wallet: w, at: Date.now() };
  try {
    const provider = await reach(w);
    if (!provider) throw plain("This page has lost the line to your wallet. Sign out, connect again and press the button once more.");
    note.hash = await send(provider, w, t.tx, () => { if (!still()) throw plain("Nothing was launched."); asks.add(note); keep(note); watch(); }, "The wallet gave no clear answer. If the coin was launched after all, it shows up here by itself. Check it again before you retry: the same coin cannot be made twice.");
    asks.delete(note);
    keep(note);
  } catch (err) {
    console.warn(err);
    if (!err.unsure) {
      asks.delete(note);
      strike((n) => n.token === note.token && n.at === note.at && !n.hash);
      for (const n of asks) if (n.token === note.token) keep(n); // another request for the same coin is still open
    }
    if (still() && trail.get(note.token)?.hash) { stage = "sent"; shown = note.token; draw(); } // this one was refused, but an earlier one is on its way
    else if (still()) {
      trouble = { text: explain(err) };
      stage = "ready";
      if (err.unsure) { stage = "draft"; ticket = null; shown = note.token; } // a new check says whether it exists, and what it costs now
      draw();
    }
    watch();
    return;
  }
  if (over.get(note.token)) { if (still()) live(over.get(note.token)); return; } // the chain was faster than the wallet
  if (still() || (w === wallet && stage === "ready" && ticket?.token === note.token)) { stage = "sent"; shown = note.token; trouble = null; draw(); }
  watch();
}

let elsewhere = false; // another tab has just changed the notes, so the coin on this ticket may exist by now
let timer = 0, rounds = 0, told = []; // told: { token, text }, what became of launches the ticket is not about
/** Asks about every launch that is on its way until the chain has decided about it. */
function watch() {
  clearTimeout(timer);
  rounds = 0;
  if (wallet && (follow().length || elsewhere)) timer = setTimeout(round, 1200);
  news();
}
async function round() {
  const w = wallet, list = follow().slice(-40);
  if (elsewhere && stage === "ready" && ticket && !list.some((n) => n.token === ticket.token)) list.push({ token: ticket.token, sym: ticket.coin.symbol });
  elsewhere = false;
  if (!w || !list.length) return news();
  const r = await api({ do: "check", list: list.map(({ token, hash }) => ({ token, hash })) }).catch(() => null);
  if (w !== wallet) return;
  let up = false;
  for (const a of r?.list || []) {
    const note = list.find((n) => n.token === a.token);
    if (!note || a.state === "waiting" || over.has(a.token)) continue; // another round may have said it already
    if (a.state === "live") {
      up = true;
      if (shown === a.token || ticket?.token === a.token) live(a.coin); else { settled(a.coin); told.push({ token: a.token, text: `$${a.coin.sym} is live.` }); }
      continue;
    }
    if (trail.get(a.token)?.hash !== note.hash) continue; // that was an earlier attempt
    over.set(note.hash || note.token, null);
    strike((n) => n.token === a.token && n.hash === note.hash);
    for (const n of asks) if (n.token === a.token) keep(n);
    if (shown === a.token) {
      stage = "draft"; ticket = null; shown = null;
      trouble = { text: "The chain refused that transaction, so there is no coin. Only the network fee is gone. Check the coin again before you retry." };
      draw();
    } else told.push({ token: a.token, text: `The chain refused $${note.sym}, so there is no such coin. Only the network fee is gone.` });
  }
  if (up) { tiles(); ours(); board(); }
  news();
  clearTimeout(timer);
  if (++rounds < 60) { if (trail.size) timer = setTimeout(round, rounds < 10 ? 1500 : 4000); return; }
  if (stage === "sent") {
    stage = "draft"; ticket = null; shown = null;
    trouble = { text: "The chain still does not show it. Look in your wallet whether it was sent. If it goes through later, it appears under your coins, and the same coin cannot be made twice." };
    draw();
  }
}
/** One line for every launch that is not the one on the ticket. */
function news() {
  const lines = told.slice(-4).map((t) => h("p", { textContent: t.text }));
  for (const n of trail.values()) {
    if (n.wallet !== wallet || n.token === shown || (stage === "wallet" && !n.hash && n.token === ticket?.token)) continue;
    lines.push(n.hash ? h("p", {}, `$${n.sym} is sent. `, out(`${EXPLORER}/tx/${n.hash}`, "Waiting for the chain"), ".") : h("p", {}, `$${n.sym} may still be open in your wallet, or already sent. `, button("Nothing was sent", () => { for (const a of asks) if (a.token === n.token) asks.delete(a); drop(n.token); news(); })));
  }
  const box = $("#news");
  if (box.textContent !== lines.map((l) => l.textContent).join("")) box.replaceChildren(...lines);
}
/** A coin exists: nothing about it is open any more, and its draft in the prepared list is marked. */
function settled(coin) {
  const token = coin.a.toLowerCase();
  over.set(token, coin);
  for (const n of asks) if (n.token === token) asks.delete(n);
  drop(token);
  told = told.filter((t) => t.token !== token);
  if (set) for (const d of set.list) if (d.logo === coin.logo && d.symbol === coin.sym) d.token = coin.a;
}
function live(coin) {
  job++;
  done = coin; ticket = null; trouble = null; shown = null; stage = "draft";
  settled(coin);
  draw();
  news();
}

/* ---------------- a prepared list ---------------- */
function pick(i) {
  if (stage === "wallet" || stage === "checking") return;
  const d = set.list[i];
  at = i;
  form.reset();
  for (const k of ["name", "symbol", "about", "site", "x", "telegram", "buy", "tax"]) if (d[k]) field(k).value = d[k];
  turn++;
  shot = d.logo;
  const img = new Image();
  img.onload = () => { if (shot === d.logo) show(img); };
  img.src = `/coin/${d.logo}`;
  changed();
  if (d.token) return;
  if (wallet) prepare();
  $("#new").scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
let tiled = "";
function tiles() {
  if (!set) return;
  const look = JSON.stringify([key, at, stage === "wallet" || stage === "checking", set.list.map((d) => d.token || 0)]);
  if (look === tiled) return;
  tiled = look;
  const left = set.list.filter((d) => !d.token).length;
  $("#setNote").textContent = left ? `${count(set.list.length, "draft")}, ${left === set.list.length ? "none launched yet" : `${set.list.length - left} launched, ${left} to go`}. Pick one, look at the cost, then sign it in your wallet. Each is a launch of its own.` : `All ${set.list.length} are launched.`;
  $("#tiles").replaceChildren(...set.list.map((d, i) => h("li", {}, (() => {
    const b = h("button", { type: "button", className: d.token ? "up" : "", disabled: stage === "wallet" || stage === "checking", onclick: () => (d.token ? open2(d.token) : pick(i)) }, h("img", { src: `/coin/${d.logo}`, alt: "", width: 84, height: 84, loading: "lazy" }), h("span", { textContent: d.symbol }), h("small", { textContent: d.token ? "live" : i === at ? "chosen" : "draft" }));
    b.setAttribute("aria-pressed", String(i === at));
    return b;
  })())));
}
const open2 = (a) => window.open(`${EXPLORER}/token/${a}`, "_blank", "noopener");
const LIST = "offmodel-list";
let key = null; // the list that is open
async function list() {
  const named = new URLSearchParams(location.hash.slice(1)).get("set");
  let old = null;
  try { if (named) sessionStorage.setItem(LIST, named); else old = sessionStorage.getItem(LIST); } catch { /* then a reload forgets it */ }
  if (!(named || old) || (named || old) === key) return;
  key = named || old;
  $("#set").hidden = false;
  $("#setNote").textContent = "Opening the list.";
  at = -1;
  try { set = await post({ do: "drafts", key }, "/api/launch"); } catch (err) {
    set = null; key = null; tiled = "";
    $("#tiles").replaceChildren();
    if (err.status !== 404) return $("#setNote").replaceChildren(explain(err), " ", button("Try again", list)); // the list is still there, only the answer is not
    $("#setNote").textContent = explain(err);
    try { sessionStorage.removeItem(LIST); } catch { /* fine */ }
    return;
  }
  $("#setHead").textContent = set.title;
  tiles();
}

/** Another tab or another wallet may have launched some of them. */
async function relist() {
  const was = set;
  if (!was || !key) return;
  const now = await post({ do: "drafts", key }, "/api/launch").catch(() => null);
  if (!now || set !== was) return;
  now.list.forEach((d, i) => { if (d.token && was.list[i]?.symbol === d.symbol) was.list[i].token = d.token; });
  tiles();
}

/* ---------------- the boards ---------------- */
const HEAD = ["Coin", "All coins", "In its pool", "Traded, 24h", "Buys, sells", "24 hours", "Age"];
function table(rows, own) {
  const line = (r) => {
    const cells = r.price == null ? [r.quiet === null ? "no answer" : "–", "–", "–", r.quiet ? "no trades yet" : "–", "–"] : [usd(r.mc), money(r.cash), usd(r.vol24), `${num(r.b24)}, ${num(r.s24)}`, pct(r.ch)];
    const note = [own ? "" : `by\u00a0${short(r.by)}`, r.tax ? `${r.tax}%\u00a0creator\u00a0tax` : "", ...(r.flags || []).slice(0, 1).map((f) => f.split(",")[0])].filter(Boolean).join(", ");
    return h("tr", {}, h("td", {}, h("div", { className: "who" }, h("img", { src: `/coin/${r.logo}`, alt: "", width: 44, height: 44, loading: "lazy" }), h("span", {}, h("a", { href: `https://dexscreener.com/robinhood/${r.a}`, target: "_blank", rel: "noopener", textContent: `$${r.sym}` }), h("small", { textContent: r.name }), ...(note ? [h("small", { textContent: note })] : [])))),
      ...cells.map((t) => h("td", { textContent: t })), h("td", {}, h("a", { href: `${EXPLORER}/token/${r.a}`, target: "_blank", rel: "noopener", textContent: age(r.ageMin), title: r.a })));
  };
  return h("table", { className: "coins" }, h("thead", {}, h("tr", {}, ...HEAD.map((t) => h("th", { scope: "col", textContent: t })))), h("tbody", {}, ...rows.map(line)));
}
async function board() {
  if ($("#all").contains(document.activeElement)) return; // somebody is walking through it with the keyboard
  const b = await fetch("/api/launch").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!b) { if (!$("#all").firstChild) $("#state").textContent = "The list did not answer. Reload in a minute."; return; }
  if (!b.open) { $("#state").textContent = "The launchpad is closed on this copy of the site."; $("#new").hidden = true; return; }
  rate = b.usd;
  if (b.fee !== null) $("#ruleFee").textContent = `, ${eth(b.fee)} right now${rate ? ` (about $${(b.fee * rate).toFixed(2)})` : ""},`;
  if (b.pons?.whole) $("#odds").textContent = `In the last ${b.pons.hours} hours ${num(b.pons.launches)} coins were launched on Pons, and ${num(b.pons.traded)} of them saw a trade. Most of those fall to almost nothing.`;
  $("#state").textContent = !b.total ? "None yet. The first one could be yours." : b.rows.length < b.total ? `${count(b.total, "coin")} so far. These are the newest ${b.rows.length}. Prices come from DexScreener.` : `${count(b.total, "coin")} so far. Prices come from DexScreener.`;
  const sums = $("#sums");
  sums.hidden = !b.total || !b.sum;
  if (b.sum) sums.replaceChildren(...[["coins launched here", num(b.total)], ["traded in the last day", num(b.sum.traded)], ["of real money in their pools", money(b.sum.cash)], ["traded in 24 hours", usd(b.sum.vol24)]].map(([k, v]) => h("div", {}, h("dt", { textContent: k }), h("dd", { textContent: v }))));
  $("#all").replaceChildren(...(b.rows.length ? [table(b.rows)] : []));
}
/** The visitor's own coins, and what Pons owes them. */
async function ours() {
  const w = wallet, box = $("#mine");
  if (!w) { box.hidden = true; return; }
  const m = await api({ do: "mine" }).catch(() => null);
  if (w !== wallet || !m) return;
  if (m.coins.length || m.fees) box.hidden = false; // once shown it stays, so a claim does not make it vanish
  $("#mineTable").replaceChildren(...(m.coins.length ? [table(m.coins, true)] : []));
  fees(m.fees);
}
function fees(owed, note = "", busy = false) {
  $("#fees").replaceChildren(
    h("p", {}, owed === null ? "Pons did not say what it holds for you." : owed ? h("b", { textContent: `${eth(owed)}${rate ? ` ($${(owed * rate).toFixed(2)})` : ""}` }) : "", owed === null ? "" : owed ? " of creator fees wait for you at Pons, from all your Pons coins in ETH." : "No creator fees are credited to you yet. Pons moves them on its own schedule, so they follow the trades with a delay."),
    ...(note ? [h("p", { className: "wait", role: "status", textContent: note })] : []),
    ...(owed ? [button("Claim them", () => collect(owed), true, busy)] : []));
}
async function collect(owed) {
  const w = wallet;
  fees(owed, "Look at your wallet. It asks you now.", true);
  try {
    const provider = await reach(w), t = await api({ do: "claim" });
    if (!provider) throw plain("This page has lost the line to your wallet. Sign out, connect again and press the button once more.");
    await send(provider, w, t.tx, () => { if (w !== wallet) throw plain("Nothing was claimed."); });
    if (w !== wallet) return;
    fees(owed, "Sent. Waiting for the chain.", true);
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const m = await api({ do: "mine" }).catch(() => null);
      if (w !== wallet) return;
      if (m && m.fees !== null && m.fees < owed) return fees(m.fees, "Done. They are in your wallet.");
    }
    fees(owed, "The chain does not show it yet. Look in your wallet whether it went through before you claim again.");
  } catch (err) { console.warn(err); if (w === wallet) fees(owed, explain(err)); }
}

/* ---------------- who is here ---------------- */
async function who() {
  for (const pause of [0, 700, 2500]) {
    if (pause) await new Promise((r) => setTimeout(r, pause));
    const me = await fetch("/api/me").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!me) continue;
    mute = false;
    known(me);
    return meet(me.wallet);
  }
  if (!wallet) { asked = mute = true; draw(); }
}
function meet(w) {
  const first = !asked || mute;
  asked = true; mute = false;
  if (w === wallet && !first) return;
  if (w !== wallet) { wallet = w; $("#mine").hidden = true; told = []; job++; ticket = null; trouble = null; done = null; shown = null; stage = "draft"; }
  draw();
  watch();
  ours();
  relist();
  if (wallet && shot && at >= 0 && !set?.list[at]?.token) prepare(); // the draft was chosen before the wallet was there
}
addEventListener("offmodel:wallet", (e) => meet(e.detail ?? null));
addEventListener("hashchange", list);
addEventListener("storage", (e) => { if (e.key === PENDING) { elsewhere = true; watch(); relist(); ours(); } });
document.addEventListener("visibilitychange", () => { if (!document.hidden) { board(); relist(); if (follow().length) watch(); } });
draw();
who();
list();
board();
setInterval(() => { if (!document.hidden) board(); }, 45_000);
