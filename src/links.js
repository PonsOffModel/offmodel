// The footer. An icon appears only once its address is filled in, so nothing points nowhere.
export const LINKS = {
  x: "https://x.com/PonsOffModel",
  github: "https://github.com/PonsOffModel",
  buy: "https://ponsfamily.com/launchpad/0x4ea2c904e21b06149a81613ecb750074a327befb", // where $OFFMODEL is sold; without it the button opens its chart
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
const PAGES = [["./", "Home", "Ask him anything"], ["./#pons", "Pons terminal", "New coins, live"], ["launch.html", "Launch", "Make a coin"], ["agents.html", "Agents", "Ten early coins"], ["nft.html", "Model NFT", "1,000 cards"], ["market.html", "Market", "Trade the cards"], ["economy.html", "Economy", "What an answer costs"], ["dashboard.html", "Dashboard", "Your answers"], ["docs.html", "Docs", "How it works"], ["developers.html", "Developers", "Run him yourself"]];
/** On a phone the header has no room for ten links: one button opens them all, each as tall as a thumb. */
function pages() {
  const bar = document.querySelector("header .tools");
  if (!bar || document.querySelector("#pages")) return;
  const here = document.querySelector("header [data-links] [aria-current]")?.getAttribute("href") || (document.querySelector("#portal") ? "./" : ""), portal = document.querySelector("#portal");
  const open = h("button", { type: "button", className: "all" }), box = h("dialog", { id: "pages" }), shut = h("button", { type: "button", textContent: "Close" });
  open.innerHTML = '<svg viewBox="0 0 8 7" width="16" height="14" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M0 0h8v1H0zM0 3h8v1H0zM0 6h8v1H0z"/></svg>Menu';
  open.setAttribute("aria-haspopup", "dialog");
  box.setAttribute("aria-label", "All pages");
  const list = h("nav", {}, ...PAGES.map(([href, name, what]) => {
    const a = h("a", { href }, h("b", {}, name), h("span", {}, what));
    if (href === here) a.setAttribute("aria-current", "page");
    if (portal && href.startsWith("./")) a.addEventListener("click", (e) => { e.preventDefault(); box.close(); if (href !== "./") portal.click(); });
    return a;
  }));
  box.append(h("div", { className: "top" }, h("strong", {}, "OFFMODEL"), shut), list);
  open.addEventListener("click", () => box.showModal());
  shut.addEventListener("click", () => box.close());
  box.addEventListener("click", (e) => { if (e.target === box) box.close(); });
  bar.append(open);
  document.body.append(box);
}
export function fillFooters() {
  top();
  pages();
  for (const foot of document.querySelectorAll(".foot")) {
    const text = document.createElement("span");
    text.textContent = "© 2026 Gitwork Offmodel Collaboration";
    foot.replaceChildren(text);
    for (const k of Object.keys(ICONS)) if (LINKS[k].startsWith("https://")) foot.append(icon(k));
  }
}

/** Where the coin is sold. Null until it is on the chain. */
export const shop = () => { const a = document.querySelector("header [data-coin]"); return LINKS.buy || (a?.target === "_blank" ? a.href : null); };

/** A small way to build elements: h("a", { href }, "text", child). */
export const h = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
