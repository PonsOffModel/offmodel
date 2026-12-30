// A card you can hold: three sheets at three depths, gold that catches the light, and a back. src/card.js draws the
// pixels; this file only puts them on the page, a few at a time, and lets go of them when they are far away.
import { H, TIERS, W, deck, layers, rear, tierOf } from "./card.js";
import { h } from "./links.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const put = (canvas, px) => { canvas.width = W; canvas.height = H; canvas.getContext("2d").putImageData(new ImageData(px, W, H), 0, 0); return canvas; };
let back = null;
const backside = () => (back ||= put(document.createElement("canvas"), rear().px).toDataURL());
/** The gold of a card as a stencil for the light. */
function stencil(sheets) {
  const px = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++) { let on = 0; for (const s of sheets) if (s.px[i * 4 + 3]) on = s.gold[i]; if (on) px[i * 4 + 3] = 255; }
  return `url(${put(document.createElement("canvas"), px).toDataURL()})`;
}
const SPARKS = [0, 2, 4, 9, 16];

function draw(el) {
  const id = Number(el.dataset.card), l = layers(id), face = el.querySelector(".xface"), sheets = [l.world, l.frame, l.head], tier = tierOf(id);
  const parts = sheets.map((s, i) => { const c = put(document.createElement("canvas"), s.px); c.className = ["xworld", "xframe", "xhead"][i]; return c; });
  const foil = h("i", { className: "xfoil" }, h("b")), sparks = [];
  if (tier) {
    const mask = stencil(sheets);
    foil.style.maskImage = foil.style.webkitMaskImage = mask;
    const gold = sheets[1].gold, head = sheets[2], spots = [];
    for (let k = id * 7919, n = 0; spots.length < SPARKS[tier] && n < 4000; n++) { k = (Math.imul(k, 1103515245) + 12345) >>> 0; const i = (k >>> 8) % (W * H); if (gold[i] || (head.px[i * 4 + 3] && head.gold[i])) spots.push(i); }
    spots.forEach((i, n) => { const s = h("s"); s.style.cssText = `left:${(((i % W) + 0.5) / W) * 100}%;top:${((Math.floor(i / W) + 0.5) / H) * 100}%;animation-delay:${((n * 0.73) % 4.2).toFixed(2)}s`; sparks.push(s); });
  }
  face.replaceChildren(...parts, foil, h("i", { className: "xglare" }), ...sparks);
  el.classList.add("on");
}
/* drawing takes a few milliseconds a card, so it happens in small bites between frames */
const queue = new Set();
let busy = false;
function work() {
  const t0 = performance.now();
  for (const el of queue) { queue.delete(el); if (el.isConnected) draw(el); if (performance.now() - t0 > 7) break; }
  if (queue.size) requestAnimationFrame(work); else busy = false;
}
const want = (el) => { queue.add(el); if (!busy) { busy = true; requestAnimationFrame(work); } };
const near = new IntersectionObserver((list) => { for (const { target: el, isIntersecting } of list) { if (isIntersecting) { if (!el.classList.contains("on")) want(el); } else { queue.delete(el); el.classList.remove("on"); el.querySelector(".xface").replaceChildren(); } } }, { rootMargin: "600px" });
const seen = new IntersectionObserver((list) => { for (const { target: el, isIntersecting } of list) el.classList.toggle("live", isIntersecting); });

/** Turns with the pointer. `far` is how many degrees at the edge. */
function tilt(el, far) {
  let frame = 0, at = null;
  const set = () => { frame = 0; const b = el.getBoundingClientRect(), x = Math.min(1, Math.max(0, (at[0] - b.left) / b.width)), y = Math.min(1, Math.max(0, (at[1] - b.top) / b.height)); el.style.setProperty("--ry", `${((x - 0.5) * 2 * far).toFixed(2)}deg`); el.style.setProperty("--rx", `${((0.5 - y) * 2 * far).toFixed(2)}deg`); el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`); el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`); };
  el.addEventListener("pointermove", (e) => { if (calm.matches || (e.pointerType !== "mouse" && !e.buttons && e.pressure === 0)) return; at = [e.clientX, e.clientY]; el.classList.add("held"); frame ||= requestAnimationFrame(set); });
  const free = () => { if (frame) cancelAnimationFrame(frame); frame = 0; el.classList.remove("held"); for (const p of ["--rx", "--ry", "--mx", "--my"]) el.style.removeProperty(p); };
  el.addEventListener("pointerleave", free); el.addEventListener("pointercancel", free);
}
/** One card. With `now` it is drawn at once and stays drawn; otherwise it comes and goes with the scrolling. */
export function cardEl(id, { now = false, far = 11, turned = false } = {}) {
  const t = deck()[id], el = h("div", { className: `xcard t${t.tier}`, role: "img" }, h("div", { className: "xturn" }, h("div", { className: "xface" }), h("div", { className: "xrear" })));
  el.dataset.card = id;
  el.setAttribute("aria-label", `${t.name}, number ${id}, ${TIERS[t.tier].name}`);
  if (turned) { el.classList.add("turned"); el.querySelector(".xrear").style.backgroundImage = `url(${backside()})`; }
  tilt(el, far);
  if (now) { draw(el); el.classList.add("live"); } else { near.observe(el); seen.observe(el); }
  return el;
}
/** Lets go of cards that leave the page for good. */
export const drop = (root) => { for (const el of root.querySelectorAll(".xcard")) { near.unobserve(el); seen.unobserve(el); queue.delete(el); } };
