// The footer. An icon appears only once its address is filled in, so nothing points nowhere.
export const LINKS = {
  x: "", // https://x.com/…
  github: "https://github.com/PonsOffModel",
};
const ICONS = {
  x: ["OFFMODEL on X", "M1 1h4l3 4 4-4h2L9 7l6 8h-4L7.500 10.500 3.500 15h-2L6.500 9z"],
  github: ["OFFMODEL on GitHub", "M3 1h2l2 2h2l2-2h2v4l1 1v4l-2 2h-2v3H6v-1H3v-1L2 12h2l1 1h1v-1H4l-2-2V6l1-1z"],
};
const icon = (k) => {
  const [name, d] = ICONS[k], a = document.createElement("a");
  a.href = LINKS[k];
  a.target = "_blank";
  a.rel = "noopener";
  a.className = `at-${k}`;
  a.setAttribute("aria-label", name);
  a.innerHTML = `<svg viewBox="0 0 16 16" width="20" height="20" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`;
  return a;
};
/** The code is public, so its button stands at the top of every page, next to the coin. */
function top() {
  const coin = document.querySelector("header [data-coin]");
  if (coin && LINKS.github && !document.querySelector("header .at-github")) coin.before(icon("github"));
}
export function fillFooters() {
  top();
  for (const foot of document.querySelectorAll(".foot")) {
    const text = document.createElement("span");
    text.textContent = "© 2026 Gitwork Offmodel Collaboration";
    foot.replaceChildren(text);
    for (const k of Object.keys(ICONS)) if (LINKS[k].startsWith("https://")) foot.append(icon(k));
  }
}

/** A small way to build elements: h("a", { href }, "text", child). */
export const h = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
