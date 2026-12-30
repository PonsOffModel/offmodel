// One window in the middle of the page. The greeting on the front page and the rules before a chest use it; src/welcome.css dresses it.
import { h } from "./links.js";

/** Resolves with what was pressed: a button's value, or "" when it was waved away. */
export function pop(name, title, ...kids) {
  return new Promise((done) => {
    const box = h("dialog", { className: `pop ${name}` }, h("form", { method: "dialog" }, ...kids));
    box.setAttribute("aria-labelledby", `pop-${name}`);
    title.id = `pop-${name}`;
    let out = false; // a press that starts inside and ends outside is no wish to close
    box.addEventListener("pointerdown", (e) => { out = e.target === box; });
    box.addEventListener("click", (e) => { if (out && e.target === box) box.close(""); });
    box.addEventListener("close", () => { const v = box.returnValue; box.remove(); done(v); });
    document.body.append(box);
    box.showModal();
    box.querySelector(".main")?.focus({ focusVisible: false });
  });
}
export const press = (value, text, main = false) => h("button", { value, textContent: text, className: main ? "main" : "" });

const HEAT = [[0, 0, 0, 0], [42, 12, 60, 255], [96, 20, 58, 255], [168, 38, 34, 255], [222, 84, 18, 255], [255, 140, 16, 255], [255, 190, 30, 255], [255, 225, 74, 255], [255, 248, 214, 255]];
/** Pixel fire on a canvas: every spot takes the heat of the one below it, a little cooler. Stops by itself once it has left the page. */
export function fire(canvas, wide = 132, high = 40) {
  const g = canvas.getContext("2d"), heat = new Float32Array(wide * (high + 1)), img = new ImageData(wide, high), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  canvas.width = wide; canvas.height = high;
  const burn = () => {
    for (let x = 0; x < wide; x++) heat[high * wide + x] = Math.min(1, Math.min(x, wide - x) / 14) * (0.78 + 0.22 * Math.random());
    for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) heat[y * wide + x] = Math.max(0, heat[(y + 1) * wide + Math.min(wide - 1, Math.max(0, x + Math.floor(Math.random() * 3) - 1))] - Math.random() * (2.1 / high));
  };
  const show = () => { for (let i = 0; i < wide * high; i++) img.data.set(HEAT[Math.min(8, Math.floor(heat[i] * 9))], i * 4); g.putImageData(img, 0, 0); };
  for (let i = 0; i < 70; i++) burn();
  show();
  let last = 0;
  const tick = (t) => { if (!canvas.isConnected) return; if (t - last > 55) { last = t; burn(); show(); } requestAnimationFrame(tick); };
  if (!calm) setTimeout(() => requestAnimationFrame(tick), 60);
  return canvas;
}
