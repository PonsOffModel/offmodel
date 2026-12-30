// Runs before anything is drawn. Works out which way a page turns, and lets the main page skip its start-up
// when the visitor only came back from another page. Browsers without page transitions just load the page.
// A wrist gets the page made for it, unless it asked for the whole site. A folded phone is as narrow, but taller.
if (screen.width < 290 && screen.height < 340 && /^\/(index(\.html)?)?$/.test(location.pathname)) {
  let full = /[?&]full\b/.test(location.search);
  try { if (full) sessionStorage.setItem("offmodel-full", "1"); full ||= sessionStorage.getItem("offmodel-full") === "1"; } catch { /* storage blocked */ }
  if (!full) location.replace("watch.html");
}
(() => {
  const ORDER = ["", "launch", "agents", "nft", "market", "economy", "dashboard", "docs", "developers"];
  const place = (url) => ORDER.indexOf(new URL(url).pathname.replace(/^\/|(index)?(\.html)?$/g, ""));
  const from = window.navigation?.activation?.from?.url, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const known = Boolean(from && from.startsWith(`${location.origin}/`)), type = performance.getEntriesByType("navigation")[0]?.type;
  if (known && type !== "reload" && "onpagereveal" in window && !calm) document.documentElement.classList.add("turned");
  addEventListener("pagereveal", (e) => {
    const was = window.navigation?.activation?.from?.url; // asked again: a page that slept in the cache comes back from somewhere else
    if (e.viewTransition && was?.startsWith(`${location.origin}/`) && place(was) > place(location.href)) e.viewTransition.types.add("back");
  });
  if (HTMLScriptElement.supports?.("speculationrules")) {
    const s = document.createElement("script");
    s.type = "speculationrules";
    s.textContent = '{"prefetch":[{"where":{"selector_matches":"header a, nav a"},"eagerness":"moderate"}]}';
    document.head.append(s);
  }
})();
// The line that runs along the top of every page. Its words stand here and nowhere else.
customElements.define("news-band", class extends HTMLElement {
  connectedCallback() {
    if (this.firstChild) return;
    const SECS = 44, CARDS = ["Model NFT", "1,000 cards, 10 of them Legendary"], a = document.createElement("a"), run = document.createElement("span");
    a.href = "market.html";
    run.className = "run";
    run.ariaHidden = "true";
    // the same words twice over, each half wider than any screen; where it stands follows the clock, so it runs on from page to page
    run.style.animationDelay = `-${((Date.now() / 1000) % SECS).toFixed(2)}s`;
    const tell = (open) => {
      const news = open ? [["Live", "NFT Market live now"], CARDS] : [["NFT Market", "See every card before the first chest opens"], CARDS];
      a.setAttribute("aria-label", news.map((n) => n.join(": ")).join(". "));
      run.replaceChildren();
      for (let i = 0; i < 8; i++) for (const [tag, text] of news) { const b = document.createElement("b"); b.textContent = tag; run.append(b, text); }
    };
    // it says "live" from the moment the contract is on the chain, and not before
    let open = false;
    try { open = localStorage.getItem("market") === "open"; } catch { /* private window */ }
    tell(open);
    fetch("/api/xmodel").then((r) => (r.ok ? r.json() : null)).then((x) => {
      if (!x || Boolean(x.open) === open) return;
      tell(Boolean(x.open));
      try { localStorage.setItem("market", x.open ? "open" : "shut"); } catch { /* private window */ }
    }).catch(() => {});
    a.append(run);
    this.append(a);
  }
});
