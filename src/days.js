// Fourteen days of answers as bars, for the dashboard and the economy page.
import { h } from "./links.js";

const SVG = "http://www.w3.org/2000/svg";
export const num = (n, digits = 0) => n.toLocaleString("en-US", { maximumFractionDigits: digits });
export const count = (n, one) => `${num(n)} ${one}${n === 1 ? "" : "s"}`;

/** The small label that follows the pointer. */
export function tip(t, e) {
  const hint = document.querySelector("#hint");
  hint.hidden = !t;
  if (!t) return;
  hint.textContent = t;
  hint.style.translate = `${Math.min(innerWidth - hint.offsetWidth - 8, e.clientX + 14)}px ${Math.max(8, e.clientY - hint.offsetHeight - 12)}px`;
}
/** `days` is a list of [YYYYMMDD, answers], oldest first. Null means nobody was counting yet. */
export function chart(days) {
  if (!days.some((d) => d[1])) return h("p", { textContent: "None yet." });
  const W = 420, H = 130, step = W / days.length, most = Math.max(...days.map((d) => d[1])), svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `0 -18 ${W} ${H + 42}`);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${count(days.reduce((n, d) => n + d[1], 0), "answer")} in ${days.filter((d) => d[1] !== null).length} days`);
  const add = (tag, attrs, text) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text != null) n.textContent = text; svg.append(n); return n; };
  add("path", { class: "ax", d: `M0 ${H}H${W}` });
  days.forEach(([d, n], i) => {
    const tall = (n / most) * (H - 8), label = new Date(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    if (n) { add("rect", { class: "mk", x: i * step + 3, y: H - tall, width: step - 6, height: tall }); if (n === most) add("text", { x: i * step + step / 2, y: H - tall - 6, "text-anchor": "middle" }, num(n)); }
    if (i === 0 || i === days.length - 1) add("text", { x: i ? W : 0, y: H + 20, "text-anchor": i ? "end" : "start" }, i ? "Today" : label);
    const hit = add("rect", { class: "hit", x: i * step, y: 0, width: step, height: H });
    hit.addEventListener("pointermove", (e) => tip(`${label}: ${n === null ? "not counted yet" : count(n, "answer")}`, e));
    hit.addEventListener("pointerleave", () => tip(""));
  });
  return svg;
}
