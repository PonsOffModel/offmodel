// Small square-wave sounds for the chests, made on the spot. Nothing plays before somebody has pressed something.
let ctx = null, on = true;
try { on = localStorage.getItem("offmodel-sfx") !== "off"; } catch { /* storage blocked */ }
export const loud = () => on;
export function flip() { on = !on; try { localStorage.setItem("offmodel-sfx", on ? "on" : "off"); } catch { /* storage blocked */ } return on; }
function note(f, at, len, { type = "square", vol = 0.05, to = f } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
}
function hiss(at, len, vol = 0.09) {
  const n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), s = ctx.createBufferSource(), g = ctx.createGain();
  for (let i = 0, v = 0; i < n; i++) { if (i % 9 === 0) v = Math.random() * 2 - 1; d[i] = v * (1 - i / n) ** 2; }
  s.buffer = b; g.gain.value = vol; s.connect(g).connect(ctx.destination); s.start(ctx.currentTime + at);
}
export function sfx(what, tier = 0) {
  if (!on) return;
  try {
    ctx ||= new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    if (what === "fall") { hiss(0.34, 0.22, 0.12); note(90, 0.34, 0.2, { to: 38, vol: 0.12, type: "triangle" }); }
    if (what === "charge") { const len = [0.6, 0.7, 0.93, 1.45, 2.25][tier]; note(60, 0, len, { to: 220 + tier * 130, vol: 0.05, type: "sawtooth" }); for (let k = 0; k * 0.09 < len; k++) note(180 + k * 26, k * 0.09, 0.05, { vol: 0.025 }); }
    if (what === "burst") { hiss(0, 0.35); const up = [[392, 523], [392, 523, 659], [392, 523, 659, 784], [523, 659, 784, 1047, 1319], [523, 659, 784, 1047, 784, 1047, 1319, 1568, 2093]][tier]; up.forEach((f, i) => { note(f, 0.05 + i * 0.075, 0.2, { vol: 0.05 }); note(f / 2, 0.05 + i * 0.075, 0.2, { vol: 0.04, type: "triangle" }); }); }
    if (what === "tick") note(880, 0, 0.05, { vol: 0.03 });
  } catch { /* no sound on this machine */ }
}
