// Start-up sequence. The checks are real: they report what this browser and server actually have.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param node   the full-screen overlay
 * @param facts  { glass: string, voice: boolean, ears: boolean, brain: Promise<boolean>, pons: Promise<string> }
 * @param short  only switch the display on, without the checks
 * @param beep   (frequency, seconds) => void
 * @param eat    (element) => void, called with the finished text just before the dark parts
 * @param open   (skipped) => void, called in the moment the dark parts; `skipped` is the key that ended it, "tap", or ""
 */
/** Ends a start-up that is still running, for a visitor who has already chosen something. */
export let hurry = () => {};
export async function boot({ node, facts, short, calm, beep, eat, open }) {
  const out = node.querySelector("pre");
  const hint = node.querySelector("p");
  let skipped = short || calm, hurried = "", go;
  const gone = new Promise((r) => { go = r; }); // resolves when the visitor has seen enough
  const began = Date.now(), soon = () => sleep(Math.max(300, 2600 - (Date.now() - began))); // nobody waits long for a line of text
  const skip = (e) => { if (!skipped) hurried = e?.key || "tap"; skipped = true; go(); };
  hurry = skip;
  addEventListener("pointerdown", skip, { capture: true });
  addEventListener("keydown", skip, { capture: true });
  const wait = async (ms) => { for (let t = 0; t < ms && !skipped; t += 20) await sleep(20); };

  node.hidden = false;
  node.className = "";
  out.replaceChildren();
  hint.hidden = skipped;

  const line = (cls = "") => { const d = document.createElement("div"); d.className = cls; out.append(d); return d; };
  const type = async (d, text, ms = 12) => { for (const ch of text) { if (skipped) break; d.append(ch); await sleep(ms); } };
  const check = async (name, value, cls) => {
    if (skipped) return;
    const d = line();
    await type(d, `${name} ${".".repeat(Math.max(2, 14 - name.length))} `, 4);
    const v = document.createElement("b");
    if (cls) v.className = cls;
    d.append(v);
    if (typeof value === "function") await value(v);
    else { await wait(60); v.textContent = value; }
    beep(cls ? 180 : 640, 0.04);
    await wait(60);
  };

  if (!skipped) {
    await wait(200);
    await type(line("big"), "OFFMODEL", 30);
    beep(880, 0.12);
    await wait(180);
    await check("Memory", async (v) => {
      for (let k = 0; k <= 65536 && !skipped; k += 4096) { v.textContent = `${k} KB`; await sleep(14); }
    });
    await check("Glass", facts.glass);
    await check("Voice", facts.voice ? "found" : "none");
    await check("Ears", facts.ears ? "found" : "none");
    await check("Keyboard", "edible");
    await check("Brain", async (v) => {
      v.textContent = "listening";
      const ready = await Promise.race([facts.brain, soon().then(() => false), gone]);
      v.textContent = ready ? "Claude is connected" : "not connected, reflexes only";
    });
    await check("Pons", async (v) => {
      v.textContent = "counting launches";
      v.textContent = await Promise.race([facts.pons, soon().then(() => "still counting"), gone]) || "";
    });
    await check("Model", "expected an assistant");
    await check("Model", "found something else", "bad");
    await wait(280);
    await type(line(), "Starting anyway.", 14);
    await wait(320);
    if (!skipped) { eat(out); out.replaceChildren(); await wait(620); }
  }
  out.replaceChildren();
  hint.hidden = true;
  const opened = () => {
    removeEventListener("pointerdown", skip, { capture: true });
    removeEventListener("keydown", skip, { capture: true });
    hurry = () => {};
    open?.(hurried);
  };
  if (!calm) await part(node, beep, opened, () => short || Boolean(hurried), gone);
  else opened();
  node.hidden = true;
}

/** The dark tears along the site's own curve, in steps, and both halves leave. */
async function part(node, beep, open, quick, gone) {
  const ROWS = 14, [left, right] = node.querySelectorAll(".half"), seam = node.querySelector(".seam");
  const at = (i) => 50 + 17 * (2 / (1 + Math.exp(-9 * (i / (ROWS - 1) - 0.5))) - 1);
  const edge = (dx = "0px", dy = "0px") => Array.from({ length: ROWS }, (_, i) => [i, i + 1].map((j) => `calc(${at(i).toFixed(2)}% + ${dx}) calc(${j === 0 ? -5 : j === ROWS ? 105 : ((j / ROWS) * 100).toFixed(2)}% + ${dy})`)).flat();
  for (const [half, side, d] of [[left, "-10%", "-5px"], [right, "110%", "5px"]]) for (const [name, path] of [["--cut", edge()], ["--dark", edge(d, d === "5px" ? "-5px" : "5px")]]) half.style.setProperty(name, `polygon(${side} -5%,${path.join()},${side} 105%)`); // the dark ends a little before the cut, so a bright rim is left
  seam.style.clipPath = `polygon(${[...edge("5px", "-5px"), ...edge("-5px", "5px").reverse()].join()})`;
  node.className = "seam";
  beep(140, 0.25);
  const drawn = seam.animate({ backgroundSize: ["100% 0%", "100% 100%"] }, { duration: quick() ? 130 : 240, easing: "steps(14)", fill: "forwards" });
  gone.then(() => drawn.playState === "running" && drawn.finish());
  await drawn.finished.catch(() => {});
  node.className = "parting";
  beep(60, 0.4);
  open();
  const time = { duration: quick() ? 420 : 620, easing: "cubic-bezier(.66,0,.2,1)", fill: "forwards" };
  const going = [left.animate({ transform: ["none", "translate(-72vw,0)"] }, time), right.animate({ transform: ["none", "translate(72vw,0)"] }, time)];
  await Promise.all(going.map((a) => a.finished.catch(() => {})));
  node.hidden = true;
  for (const a of [...going, ...seam.getAnimations()]) a.cancel();
}
