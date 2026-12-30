import { createScene, palette, CAM } from "./scene.js";
import { offlineReply, ZH } from "./offline.js";
import { boot, hurry } from "./boot.js";
import { refusal } from "./refusal.js";
import { canHear, createEars, tongueName, tongues } from "./ears.js";
import { loadChats, saveChat, dropChat, dropAll, mask } from "./store.js";
import { readFile, MAX_FILES, BUDGET } from "./files.js";
import { createWorld, ponsReply, ON_TOPIC } from "./world.js";
import { fillFooters } from "./links.js";
import { createVoice } from "./voice.js";
import "./connect.js";

const $ = (s) => document.querySelector(s);
const body = document.body;
const el = {
  gl: $("#gl"), under: $("#under"), over: $("#over"), title: $("#title"), reply: $("#reply"), live: $("#live"),
  dock: $("#dock"), q: $("#q"), act: $("#act"), actName: $("#actName"), chips: $("#chips"),
  words: $(".words"), more: $("#more"), refill: $("#refill"), left: $("#left"), model: $("#model"), keep: $("#keep"), menu: $("#menu"),
  log: $("#log"), logBtn: $("#logBtn"), fresh: $("#fresh"), sound: $("#sound"), dial: $(".dial svg"),
};
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let calm = motion.matches;
motion.addEventListener("change", () => { calm = motion.matches; });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

/* ---------------- faces ---------------- */
// tint is [r,g,b,amount]
const FACE = {
  neutral:    { brow: 0.25, lidL: 0.85, lidR: 0.7,  smile: 0,    tilt: 0,     tint: [0, 0, 0, 0], },
  amused:     { brow: -0.3, lidL: 0.62, lidR: 0.45, smile: 1,    tilt: 0.1,   tint: [1, 0.8, 0.3, 0.12], },
  angry:      { brow: 1.1,  lidL: 0.85, lidR: 1,    smile: -0.9, tilt: 0,     tint: [1, 0.05, 0.1, 0.42], },
  suspicious: { brow: 0.6,  lidL: 0.38, lidR: 0.2,  smile: -0.3, tilt: -0.15, tint: [0.2, 0.8, 0.3, 0.3], },
  curious:    { brow: -0.6, lidL: 1,    lidR: 1,    smile: 0.3,  tilt: 0.17,  tint: [0.3, 0.9, 1, 0.18], },
  bored:      { brow: -0.1, lidL: 0.42, lidR: 0.15, smile: -0.3, tilt: -0.05, tint: [0.1, 0.1, 0.15, 0.3], },
  thinking:   { brow: 0.35, lidL: 0.55, lidR: 0.35, smile: 0,    tilt: 0.06,  tint: [0, 0, 0, 0.12], },
};

/* ---------------- state ---------------- */
const S = {
  uT: 0, e: 0, ev: 0, eT: 0.12, g1: 0, g2: 0, uM: 0, uS: 0.6, uSt: 0.6, cx: 0, cy: 0, cxT: 0, cyT: 0,
  uCr: 0, crT: 0, uTitleA: 1, titleT: 1, uFlash: 0, uAct: 0.5, uTilt: 0, uBrow: 0, uSmile: 0,
  lookX: 0, lookY: 0, mx: 0, my: 0, eyeX: 0, eyeY: 0, lidL: 0.8, lidR: 0.7, tint: [0, 0, 0, 0], knock: [0, 0, 9, 0],
  uOpen: 0, uSplit: 0, splitT: 1, kick: 0, shake: 0, blink: 0,
};
let mode = "idle"; // idle | wait | talk
let mood = "neutral";
let pointerAt = -1e9;
let W = innerWidth, H = innerHeight;
const HEAD_Z = 0.85; // how far the face sits off the glass, in head units

let scene = null;
try { scene = createScene(el.gl); } catch (err) { console.error("Scene failed, using the plain page", err); }
if (scene) document.documentElement.classList.add("gl");

/* ---------------- layout: one screen, two poses ---------------- */
const titleCanvas = document.createElement("canvas");
function drawTitle(pal) {
  if (!scene) return;
  const k = Math.min(1, 2048 / W);
  titleCanvas.width = Math.ceil(W * k);
  titleCanvas.height = Math.ceil(H * k);
  const c = titleCanvas.getContext("2d");
  c.scale(k, k);
  c.font = `900 ${getComputedStyle(el.title).fontSize} "Tektur", "Chakra Petch", sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const css = (v) => `rgb(${v.map((n) => Math.round(n * 255))})`;
  for (const span of el.title.children) {
    const r = span.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    c.fillStyle = css(pal.near);
    for (let i = 5; i > 0; i--) c.fillText(span.textContent, x, y + i);
    c.fillStyle = css(pal.hl);
    c.fillText(span.textContent, x, y);
  }
  scene.setTitle(titleCanvas);
}

const toClip = (x, y) => [((x / W) * 2 - 1) * (W / H), 1 - (y / H) * 2];
function fitHead(top, bottom, scale) {
  const mid = toClip(W / 2, (top + bottom) / 2)[1];
  const tall = ((bottom - top) / H) * 2;
  S.uSt = Math.min((tall / 2.35) * scale, (W / H) * 0.62);
  // perspective pushes a raised face away from the centre of the screen; pull it back
  S.cyT = mid * (1 - (S.uSt * HEAD_Z) / CAM);
}
/** Two heads, one on each side of the terminal; above it when the screen is narrow. */
function placeTwins() {
  const a = W / H;
  if (W >= 1000) {
    const deck = Math.min(900, W - 380), half = deck / H, free = a - half;
    document.documentElement.style.setProperty("--deck", `${deck}px`);
    S.uSt = clamp(free / 1.62, 0.2, 0.62);
    S.splitT = (half + free * 0.5) * (1 - (S.uSt * HEAD_Z) / CAM);
    S.cyT = 0.03;
  } else {
    S.uSt = clamp(((92 / H) * 2) / 1.9, 0.05, a * 0.4);
    S.splitT = a * 0.5;
    S.cyT = toClip(0, 100)[1] * (1 - (S.uSt * HEAD_Z) / CAM);
  }
}
function layout() {
  const vv = window.visualViewport;
  W = innerWidth;
  H = innerHeight;
  const low = vv ? Math.min(H, vv.height + vv.offsetTop) : H; // stay above a phone keyboard
  body.classList.toggle("short", low < 560);
  body.classList.toggle("flat", low < 430); // a phone on its side, or with its keyboard up
  const head = 58 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--band")) || 0); // the menu, and the news above it
  const dockH = el.dock.offsetHeight;
  if (mode === "idle") {
    const chipsH = el.chips.offsetHeight, titleH = el.title.offsetHeight;
    const footH = low < 560 ? 12 : 48;
    const free = low - head - titleH - dockH - chipsH - footH - 18;
    const eyes = clamp(free * 0.62, 24, 260); // the slot between headline and box where his eyes show
    const top = head + clamp((free - eyes) * 0.45, 0, 90);
    el.title.style.top = `${top}px`;
    const dockY = Math.min(top + titleH + eyes, low - footH - chipsH - 18 - dockH);
    el.dock.style.top = `${dockY}px`;
    el.chips.style.top = `${dockY + dockH + 18}px`;
    const slot = (top + titleH + dockY) / 2;
    S.uSt = Math.min(0.66, (W / H) * 0.62);
    S.cyT = toClip(0, slot)[1] - 0.11 * S.uSt;
  } else {
    const dockY = low - dockH - 14;
    el.dock.style.top = `${dockY}px`;
    const replyY = dockY - el.reply.offsetHeight - 12;
    el.reply.style.top = `${replyY}px`;
    fitHead(head - 6, replyY + 10, 1);
  }
  S.uSt = Math.max(S.uSt, 0.2);
  if (inWorld) placeTwins();
}
function resizeAll() {
  layout();
  for (const c of [el.under, el.over]) {
    const d = Math.min(devicePixelRatio || 1, 2);
    c.width = Math.round(W * d);
    c.height = Math.round(H * d);
    c.getContext("2d").setTransform(d, 0, 0, d, 0, 0);
  }
  scene?.resize(W, H);
  drawTitle(pal);
}

/* ---------------- the dial ---------------- */
let pal = palette(0.5);
const sig = (x) => 1 / (1 + Math.exp(-10 * (x - 0.5)));
const point = (x) => [5 + x * 110, 34 - sig(x) * 28];
const curve = (to) => Array.from({ length: 41 }, (_, i) => point((i / 40) * to)).map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("");
el.dial.querySelector(".rail").setAttribute("d", curve(1));
const level = () => (el.act.value < 34 ? "cold" : el.act.value > 66 ? "saturated" : "lucid");
const LEVEL_TEXT = { cold: "Cold, brief and literal", lucid: "Lucid, clear with some wit", saturated: "Saturated, theatrical and argues back" };
function setDial(v) {
  el.act.value = clamp(v, 0, 100);
  const x = el.act.value / 100, name = level(), [kx, ky] = point(x);
  el.dial.querySelector(".run").setAttribute("d", curve(Math.max(x, 0.001)));
  const knob = el.dial.querySelector(".knob");
  knob.setAttribute("x", kx - 5);
  knob.setAttribute("y", ky - 5);
  if (el.actName.textContent.toLowerCase() !== name) {
    el.actName.textContent = name[0].toUpperCase() + name.slice(1);
    tone(name === "cold" ? 220 : name === "lucid" ? 330 : 520, 0.06, 0.03);
  }
  el.act.setAttribute("aria-valuetext", LEVEL_TEXT[name]);
}
let palAt = -1;
function applyPalette() {
  const key = Math.round(S.uAct * 60);
  pal = palette(S.uAct);
  if (key === palAt) return;
  palAt = key;
  const hex = (v, m = 1) => `#${v.map((n) => Math.round(clamp(n * m, 0, 1) * 255).toString(16).padStart(2, "0")).join("")}`;
  const st = document.documentElement.style;
  st.setProperty("--acc", hex(pal.acc));
  st.setProperty("--near", hex(pal.near));
  st.setProperty("--low", hex(pal.low));
  st.setProperty("--hl", hex(pal.hl));
  st.setProperty("--panel", hex(pal.near, 0.75));
  $("meta[name=theme-color]").content = hex(pal.near);
  drawTitle(pal);
}

/* ---------------- sound ---------------- */
let ac = null, soundOn = true;
function unlock(e) {
  if (!soundOn) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state !== "running") ac.resume().catch(() => {});
  } catch { ac = null; }
  if (e?.type !== "pointerdown") voice.prime();
}
// a finger going down does not count as a gesture yet, so the end of the tap is needed too
for (const t of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) addEventListener(t, unlock, { capture: true, passive: true });
function tone(f, dur = 0.05, vol = 0.03, type = "square", to = f) {
  if (!soundOn || ac?.state !== "running") return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur);
}
function crash(vol) {
  if (!soundOn || ac?.state !== "running") return;
  const n = Math.floor(ac.sampleRate * 0.7), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4 * (Math.random() < 0.3 ? 1 : 0.35);
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf;
  f.type = "highpass";
  f.frequency.value = 1400;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(ac.destination);
  s.start();
  tone(90, 0.4, vol * 1.4, "sawtooth", 30);
}
function showSound() {
  el.sound.setAttribute("aria-pressed", soundOn);
  label(el.sound, soundOn ? "Sound on" : "Sound off");
  $("#menuSound").textContent = soundOn ? "Sound on" : "Sound off";
}

/* ---------------- things in the air: letters, words, splinters ---------------- */
let flying = [];
let pulse = 0; // mouth
function mouth(side = 0) {
  const z = 0.55 * S.e * S.uS * 1.15, k = CAM / (CAM - z);
  const x = (S.cx + side * S.uSplit + (S.lookX * 0.4 - side * 0.62 * S.uOpen) * z * 0.55 - S.lookX * 0.22 * (z / CAM)) * k;
  const y = (S.cy - 0.5 * S.uS + S.lookY * 0.28 * z * 0.55 - S.lookY * 0.14 * (z / CAM)) * k;
  return [(x / (W / H) + 1) * 0.5 * W, (1 - y) * 0.5 * H];
}
const mirror = document.createElement("div");
mirror.setAttribute("aria-hidden", "true");
Object.assign(mirror.style, { position: "fixed", visibility: "hidden", pointerEvents: "none", whiteSpace: "pre-wrap", overflowWrap: "break-word", zIndex: -1 });
body.append(mirror);
/** Screen position of each character currently in the box. */
function letterSpots(text) {
  const r = el.q.getBoundingClientRect(), cs = getComputedStyle(el.q);
  Object.assign(mirror.style, { left: `${r.left}px`, top: `${r.top - el.q.scrollTop}px`, width: `${r.width}px`, font: cs.font, lineHeight: cs.lineHeight });
  mirror.replaceChildren(...[...text].map((ch) => { const s = document.createElement("span"); s.textContent = ch; return s; }));
  const spots = [...mirror.children].map((s) => {
    const b = s.getBoundingClientRect();
    return { ch: s.textContent, x: b.left + b.width / 2, y: clamp(b.top + b.height / 2, r.top, r.bottom) };
  });
  mirror.replaceChildren();
  return spots;
}
function feed(spots, stagger) {
  if (calm) return;
  const size = parseFloat(getComputedStyle(el.q).fontSize);
  spots.filter((s) => s.ch.trim()).forEach((s, i) => flying.push({
    kind: "in", text: s.ch, x: s.x, y: s.y, size, t: -i * stagger, dur: rand(0.42, 0.6), bend: rand(-90, 90), spin: rand(-5, 5),
  }));
}
function splinters(n) {
  if (calm) return;
  const [cx, cy] = [W / 2, ((1 - S.cyT) / 2) * H];
  for (let i = 0; i < n; i++) {
    const a = rand(Math.PI * 2), v = rand(200, 900), s = rand(5, 26);
    flying.push({
      kind: "shard", x: cx + Math.cos(a) * S.uS * H * 0.35, y: cy + Math.sin(a) * S.uS * H * 0.45, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 250,
      a: rand(6), va: rand(-9, 9), z: 1, vz: rand(0.2, 2.6), t: 0, dur: rand(0.7, 1.3), light: Math.random() < 0.6,
      pts: [0, 1, 2].map((k) => { const b = (k / 3) * Math.PI * 2 + rand(-0.5, 0.5); return [Math.cos(b) * s, Math.sin(b) * s * rand(0.4, 1)]; }),
    });
  }
}
const css = (v) => `rgb(${Math.round(v[0] * 255)},${Math.round(v[1] * 255)},${Math.round(v[2] * 255)})`;
function drawFlying(dt) {
  const c = el.over.getContext("2d");
  c.clearRect(0, 0, W, H);
  if (!flying.length) return;
  const hl = css(pal.hl), dark = css(pal.near), acc = css(pal.acc);
  const M = [mouth(-1), mouth(0), mouth(1)];
  c.textAlign = "center";
  c.textBaseline = "middle";
  flying = flying.filter((f) => {
    f.t += dt;
    const [mx, my] = M[(f.side || 0) + 1];
    if (f.t < 0) {
      if (f.kind === "in") put(c, f.text, f.x, f.y, f.size, 0, 0, hl, dark, f.font);
      return true;
    }
    const u = f.t / f.dur;
    if (u >= 1) {
      if (f.kind === "in") { pulse = 1; tone(rand(90, 130), 0.05, 0.025); }
      if (f.kind === "out") f.land();
      return false;
    }
    if (f.kind === "in") {
      const k = u * u, lift = Math.sin(u * Math.PI);
      const x = mix(f.x, mx, k) + f.bend * lift, y = mix(f.y, my, k) - 50 * Math.sin(Math.min(1, u * 2) * Math.PI) * (1 - u);
      put(c, f.text, x, y, f.size * mix(1.5, 0.5, k) * mix(1, 1.1, lift), f.spin * k, 3, u > 0.7 ? acc : hl, dark, f.font);
    } else if (f.kind === "out") {
      const v = 1 - (1 - u) ** 2.2, r = f.to();
      const cx = mix(mx, r.x, 0.5) + f.bend, cy = my + f.drop;
      const x = (1 - v) ** 2 * mx + 2 * v * (1 - v) * cx + v * v * r.x;
      const y = (1 - v) ** 2 * my + 2 * v * (1 - v) * cy + v * v * r.y;
      const s = mix(0.35, 1, v) + f.near * Math.sin(Math.min(1, v * 1.02) * Math.PI) ** 1.4;
      put(c, f.text, x, y, r.size * s, f.spin * (1 - v), Math.round(7 * (s - 0.9)), hl, dark, r.font);
    } else {
      f.vy += 1500 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.a += f.va * dt;
      f.z += f.vz * dt;
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.a);
      c.scale(f.z * Math.cos(f.a * 1.7), f.z);
      c.fillStyle = f.light ? css(pal.low) : hl;
      c.globalAlpha = u > 0.7 ? 0.5 : 0.95;
      c.beginPath();
      f.pts.forEach((p, i) => c[i ? "lineTo" : "moveTo"](p[0], p[1]));
      c.fill();
      c.restore();
    }
    return true;
  });
}
function put(c, text, x, y, size, rot, depth, color, shade, font) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.font = `500 ${size}px ${font || '"Chakra Petch","PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif'}`;
  // extrusion, falling away from the middle of the screen
  const dx = Math.sign(x - W / 2) * Math.min(1, Math.abs(x - W / 2) / 200);
  c.fillStyle = shade;
  for (let i = Math.min(12, depth); i > 0; i--) c.fillText(text, -dx * i, i);
  c.fillStyle = color;
  c.fillText(text, 0, 0);
  c.restore();
}

/* ---------------- glass panels that break under the text ---------------- */
const panels = [{ node: el.dock }, { node: el.reply }];
function shatterPlan(p, w, h) {
  if (p.w === w && p.h === h) return;
  const nx = Math.max(3, Math.round(w / 95)), ny = Math.max(2, Math.round(h / 62));
  const v = [];
  // keep the same random numbers while the box grows with the text, so the cracks do not jump
  p.seed ||= Array.from({ length: 900 }, () => Math.random());
  const rnd = (i) => p.seed[i % 900];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const n = j * 41 + i;
    const jx = i && i < nx ? (rnd(n * 2) - 0.5) * 0.75 : 0, jy = j && j < ny ? (rnd(n * 2 + 1) - 0.5) * 0.75 : 0;
    v.push([((i + jx) / nx) * w, ((j + jy) / ny) * h]);
  }
  p.tris = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = v[j * (nx + 1) + i], b = v[j * (nx + 1) + i + 1], c = v[(j + 1) * (nx + 1) + i], d = v[(j + 1) * (nx + 1) + i + 1];
    const k = j * 41 + i;
    for (const [m, t] of (rnd(k * 3) < 0.5 ? [[a, b, c], [b, d, c]] : [[a, b, d], [a, d, c]]).entries()) {
      const s = k * 6 + m * 3;
      p.tris.push({ pts: t, cx: (t[0][0] + t[1][0] + t[2][0]) / 3, cy: (t[0][1] + t[1][1] + t[2][1]) / 3, r: [rnd(s + 5) - 0.5, rnd(s + 6) - 0.5, rnd(s + 7) - 0.5] });
    }
  }
  p.w = w;
  p.h = h;
}
function drawPanels() {
  const c = el.under.getContext("2d");
  c.clearRect(0, 0, W, H);
  c.globalAlpha = clamp(1 - S.uOpen * 3.2, 0, 1);
  if (c.globalAlpha === 0) return;
  const base = pal.near.map((v) => v * 0.75), hx = W / 2, hy = ((1 - S.cy) / 2) * H;
  for (const p of panels) {
    if (p.node.hidden) { p.w = 0; continue; }
    const r = p.node.getBoundingClientRect();
    shatterPlan(p, r.width, r.height);
    const loose = S.uCr * 7 + S.kick * 70;
    if (loose < 0.05) {
      c.fillStyle = css(base);
      c.fillRect(r.left, r.top, r.width, r.height);
      continue;
    }
    for (const t of p.tris) {
      const x = r.left + t.cx, y = r.top + t.cy, dx = x - hx, dy = y - hy, l = Math.hypot(dx, dy) || 1;
      const near = Math.exp(-l / (H * 0.55)), push = loose * (0.25 + near);
      const lum = 1 + t.r[0] * Math.min(0.9, loose * 0.11);
      c.save();
      c.translate(x + (dx / l) * push * (0.4 + t.r[0]) + t.r[1] * loose * 0.5, y + (dy / l) * push * (0.4 + t.r[1]) + t.r[2] * loose * 0.4);
      c.rotate(t.r[2] * loose * 0.012);
      c.beginPath();
      t.pts.forEach((q, i) => c[i ? "lineTo" : "moveTo"](q[0] - t.cx, q[1] - t.cy));
      c.closePath();
      c.fillStyle = css(base.map((v) => clamp((v + 0.02) * lum + (lum - 1) * 0.05, 0, 1)));
      c.fill();
      c.lineWidth = 1;
      c.strokeStyle = c.fillStyle;
      c.stroke();
      c.restore();
    }
  }
}

/* ---------------- header letters get shoved aside ---------------- */
let shoved = [];
function label(node, text) {
  node.setAttribute("aria-label", text);
  node.replaceChildren(...[...text].map((ch) => {
    const i = document.createElement("i");
    i.textContent = ch;
    i.setAttribute("aria-hidden", "true");
    i.seed = [rand(-1, 1), rand(-1, 1), rand(-1, 1)];
    return i;
  }));
  shoved = [...document.querySelectorAll("[data-shove] i")];
}
let shoveWas = 0;
function shoveHeader() {
  const f = calm ? 0 : clamp(S.uCr * 0.13 + S.kick, 0, 1.4);
  if (f < 0.004 && shoveWas < 0.004) return;
  shoveWas = f;
  for (const i of shoved) {
    const [a, b, r] = i.seed;
    i.style.transform = f < 0.004 ? "" : `translate(${(a * 9 * f).toFixed(1)}px,${((b * 8 - S.kick * 14) * f).toFixed(1)}px) rotate(${(r * 26 * f).toFixed(1)}deg)`;
  }
}

/* ---------------- impact ---------------- */
function impact(power) {
  S.crT = 1;
  S.titleT = 0;
  if (calm) return;
  S.kick = Math.max(S.kick, power);
  S.shake = 0.05 * power;
  S.uFlash = 0.5 * power;
  splinters(Math.round(46 * power));
  crash(0.22 * power);
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(40);
}

/* ---------------- conversation ---------------- */
const newChat = () => ({ id: crypto.randomUUID?.() || String(Math.random()).slice(2), title: "", msgs: [] });
let chat = newChat();
let wanted = el.keep.value; // the visitor's own choice, which opening an old chat must not change
let turn = 0, abort = null, settleT = 0, words = null, impactPending = 0;
const zhOf = (t) => (ZH.test(t) ? "zh-CN" : "en");
const KEEP = {
  saved: "Saved in this browser only.",
  temporary: "Not saved. Gone when you close this tab.",
  private: "Not saved. Emails, phone numbers, cards and common key formats are hidden before sending. Claude still reads the rest.",
};

/** The last few turns, with files attached newest first until the size budget runs out. */
function outgoing() {
  let list = chat.msgs.slice(-9), room = BUDGET, files = MAX_FILES;
  if (list[0]?.role !== "user") list = list.slice(1);
  return [...list].reverse().map((m) => {
    const o = { role: m.role, content: m.role === "user" ? m.sent || m.text : [m.text, m.more].filter(Boolean).join("\n\n") };
    const fit = (m.files || []).filter((f) => f.data && files > 0 && (room -= f.data.length) >= 0 && files-- > 0).map(({ kind, name, data }) => ({ kind, name, data }));
    if (fit.length) o.files = fit;
    return o;
  }).reverse();
}
async function askClaude(signal, inside) {
  const model = el.model.value, who = signed; // both may change while he thinks
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: outgoing(), level: level(), model, world: inside }),
    signal,
  });
  const j = await res.json().catch(() => ({}));
  if (who === signed) { counting++; showLeft(j.uses); } else recount();
  if (j.unsure) tip("It could not be looked up just now whether Opus is open for you, so Sonnet answered. That used one answer; Opus itself is not lost.");
  else if (j.model && model === "opus" && j.model !== "opus") { if (who === signed) lockOpus(true); tip("Opus is not open for this wallet, so Sonnet answered."); }
  else if (j.other) tip(`${j.model === "opus" ? "Opus" : "Sonnet"} passed on that one, so another Claude model answered.`);
  if (!res.ok) throw Object.assign(new Error(`chat ${res.status}`), { status: res.status, uses: j.uses });
  if (typeof j.reply !== "string" || !j.reply.trim()) throw new Error("empty reply");
  return { reply: j.reply.trim(), more: typeof j.more === "string" ? j.more.trim() : "", mood: FACE[j.mood] ? j.mood : "neutral", note: "", drop: j.drop === true };
}
/** The free answers and the bought ones, next to the button that spends them. */
function showLeft(uses) {
  if (!uses) return;
  if (typeof uses.opus === "boolean") lockOpus(!uses.opus);
  const { free, paid } = uses, n = free.left + (paid || 0);
  el.left.textContent = `${n.toLocaleString("en-US")} left`;
  el.left.title = `${free.left} of ${free.of} free answers left${free.daily ? " today" : ""}${paid ? `, and ${paid.toLocaleString("en-US")} more in your wallet` : ""}`;
  el.left.setAttribute("aria-label", `${el.left.title}. Open the dashboard.`);
  el.left.classList.toggle("none", !n);
  el.left.hidden = false;
  grow(); // the row may need a second line now
}
/** Asks again what is left and whether Opus is open. An answer older than the last question to him is ignored. */
let counting = 0, counted = 0, signed = 0; // `signed` goes up when a wallet comes or goes
async function recount() {
  const my = ++counting, j = await fetch("/api/chat").then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  if (my !== counting) return j;
  counted = Date.now();
  if (j.offer) offer = j.offer;
  showLeft(j.uses);
  return j;
}
/** Opus belongs to wallets that burned for it. The server decides; this only shows what it said. */
let locked = true, offer = null;
function lockOpus(yes) {
  locked = yes;
  el.model.querySelector("[value=opus]").textContent = yes ? "Opus 5.6, locked" : "Opus 5.6";
  if (yes && el.model.value === "opus") el.model.value = "sonnet";
  else if (!yes && remember("model") === "opus") el.model.value = "opus";
}
function chooseModel() {
  if (el.model.value !== "opus" || !locked) return keep("model", el.model.value);
  el.model.value = remember("model") === "haiku" ? "haiku" : "sonnet";
  const n = offer?.opus.toLocaleString("en-US");
  tip(!n ? "Opus is locked. The dashboard shows what opens it." : offer.open ? `Opus opens for a wallet that burns ${n} $OFFMODEL in one go.` : `Opus is locked. Burning ${n} $OFFMODEL in one go will open it, once burning is open.`, "Open the dashboard");
}
/** No answers left. He says why, and nothing is kept: the question goes back where it came from. */
const refused = (uses, zh) => ({ reply: refusal(uses, zh), more: "", mood: "bored", note: "", refused: true });
async function reflex(text, status, files) {
  const zh = ZH.test(text);
  const why = status === 429 ? ["too many questions for now, offline reply", "提问太多，离线回复"] : ["offline reply", "离线回复"];
  let out = null;
  if (files) out = { reply: zh ? "我现在离线，读不了文件。等我连上再试。" : "I am offline, so I cannot read files. Try again once I am connected.", mood: "bored" };
  else if (ON_TOPIC.test(text)) {
    if (!world.board) await Promise.race([world.load().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]);
    out = ponsReply(text, world.board);
  }
  return { ...(out || offlineReply(text)), more: "", note: why[zh ? 1 : 0] };
}

function silence() {
  abort?.abort();
  abort = null;
  clearTimeout(settleT);
  words?.stop();
  words = null;
  voice.stop();
  flying = flying.filter((f) => f.kind !== "out");
}

/** Sends one question and stores both sides. Resolves to null when a newer question replaced it. */
async function converse(text, { files = [], inside = false } = {}) {
  const me = turn, home = chat, hide = el.keep.value === "private";
  const sent = hide ? mask(text) : text;
  if (hide) files = files.map((f) => ({ ...f, name: mask(f.name), ...(f.kind === "text" ? { data: mask(f.data) } : {}) }));
  home.msgs.push({ role: "user", text, ...(sent !== text ? { sent } : {}), ...(files.length ? { files } : {}) });
  home.title ||= text.slice(0, 80);
  el.keep.disabled = true;
  if (sent !== text) tip("Hidden before sending. Open the log to see what he received.");
  const ctl = (abort = new AbortController());
  const timer = setTimeout(() => ctl.abort(), 55_000), started = performance.now();
  let out;
  try { out = await askClaude(ctl.signal, inside); } catch (err) { out = me !== turn ? null : err.status === 402 && err.uses ? refused(err.uses, ZH.test(text)) : await reflex(text, err.status, files.length > 0); }
  clearTimeout(timer);
  await new Promise((r) => setTimeout(r, Math.max(0, (calm ? 250 : 1250) - (performance.now() - started))));
  if (me !== turn) {
    // an unanswered question would break the order of turns
    if (home.msgs.at(-1)?.role === "user" && home !== chat) home.msgs.pop();
    return null;
  }
  if (out.refused) {
    home.msgs.pop();
    if (!home.msgs.length) { home.title = ""; el.keep.disabled = false; el.logBtn.hidden = true; }
    return out;
  }
  if (out.drop) for (const m of home.msgs) for (const f of m.files || []) if (f.kind !== "image") delete f.data; // too long to send again
  home.msgs.push({ role: "assistant", text: out.reply, mood: out.mood, ...(out.more ? { more: out.more } : {}), ...(out.note ? { note: out.note } : {}) });
  if (el.keep.value === "saved") {
    // file contents stay out of the browser's storage, only their names are kept
    const ok = saveChat({ ...home, msgs: home.msgs.map(({ files: f, ...m }) => (f ? { ...m, files: f.map(({ kind, name }) => ({ kind, name })) } : m)) });
    if (!ok) tip("This browser would not save the chat.");
  }
  if (el.log.open) renderLog();
  return out;
}
function begin() {
  ears.drop();
  silence();
  if (chat.msgs.at(-1)?.role === "user") chat.msgs.pop();
  turn++;
  el.fresh.hidden = el.logBtn.hidden = false;
}

async function ask(raw) {
  const files = tray;
  const text = raw.trim().slice(0, 4000) || (files.length ? "What is in this?" : "");
  if (booting) hurry(); // asked by someone who does not see the start-up
  if (!text) { el.q.focus(); S.kick = Math.max(S.kick, calm ? 0 : 0.12); return; }
  begin();
  const first = mode === "idle", me = turn;
  if (el.q.value.trim() === "") el.q.value = text;
  const spots = letterSpots(el.q.value.slice(0, 400));
  el.q.value = before = "";
  tray = [];
  showTray();
  grow();
  feed(spots, Math.min(0.03, 0.9 / Math.max(1, spots.length)));

  mode = "wait";
  mood = "thinking";
  body.classList.add("talk");
  el.reply.hidden = false;
  el.reply.className = "wait";
  el.reply.lang = zhOf(text);
  el.more.hidden = el.refill.hidden = true;
  el.q.placeholder = "Ask another.";
  el.words.replaceChildren();
  layout();
  S.eT = 1;
  if (first) impactPending = me; else impact(0.35);
  const out = await converse(text, { files });
  if (out?.refused && !el.q.value.trim()) {
    ears.drop(); // the question goes back into the box, and spoken words would push it out
    el.q.value = before = text;
    tray = files;
    showTray();
    grow();
  }
  if (out) say(out, me);
}

const NEAR = { cold: 0.7, lucid: 1.7, saturated: 3 }, SLOW = { cold: 1.3, lucid: 1, saturated: 1 };
/** Throws a reply out of his mouth word by word; every word lands in its own place inside `box`. */
function utter(text, note, box, scroller, m, sides, done) {
  const zh = ZH.test(text);
  // English flies out word by word, Chinese two characters at a time
  const parts = zh ? text.match(/[\u3400-\u9fff]{1,2}[，。！？、；：”’）]*|[^\u3400-\u9fff]+/g) : text.split(/(\s+)/);
  const spans = [];
  box.lang = zhOf(text);
  box.replaceChildren(...parts.map((t) => {
    if (!t.trim()) return document.createTextNode(" ");
    const s = document.createElement("span");
    s.className = "fly";
    s.textContent = t;
    spans.push(s);
    return s;
  }));
  if (note) { const s = document.createElement("small"); s.textContent = zh ? ` （${note}）` : ` (${note})`; box.append(s); }
  scroller.scrollTop = sides ? scroller.scrollHeight : 0;
  layout();
  speakAloud(text, m, zh);
  if (calm) { spans.forEach((s) => s.classList.add("in")); done(); return; }
  let i = 0, landed = 0, timer = 0;
  const near = sides ? 0.5 : NEAR[level()];
  const land = (s) => { if (!s.classList.contains("in")) { s.classList.add("in"); if (++landed === spans.length) done(); } };
  const next = () => {
    const s = spans[i++];
    if (!s) return;
    const st = getComputedStyle(s), size = parseFloat(st.fontSize), low = s.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom + 4;
    if (low > 0) scroller.scrollTop += low;
    pulse = 1;
    if (!ears.on) tone(m === "angry" ? rand(38, 52) : rand(48, 70), 0.05, 0.03, "sawtooth");
    flying.push({
      kind: "out", side: sides ? (i % 2 ? -1 : 1) : 0, text: s.textContent, t: 0, dur: 0.62, bend: rand(-150, 150) * (sides ? 0.3 : 1), drop: rand(-30, 70), spin: rand(-0.7, 0.7), near: near * rand(0.6, 1),
      to: () => { const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, size, font: st.fontFamily }; },
      land: () => land(s),
    });
    timer = setTimeout(next, clamp(40 + s.textContent.length * 14, 60, 150) / SLOW[level()]);
  };
  words = {
    stop: () => { clearTimeout(timer); spans.forEach((s) => s.classList.add("in")); },
    skip: () => { clearTimeout(timer); flying = flying.filter((f) => f.kind !== "out"); spans.forEach(land); },
  };
  next();
}
function say({ reply, more, mood: m, note, refused }, me) {
  mode = "talk";
  mood = m;
  el.live.textContent = reply;
  el.reply.lang = zhOf(reply);
  el.reply.className = "";
  el.more.hidden = !more;
  el.refill.hidden = !refused;
  el.refill.textContent = ZH.test(reply) ? "打开仪表盘" : "Open the dashboard";
  if (inWorld) { // he left for the terminal while this was cooking, so it is said there
    showLast({ reply, refused });
    return utter(reply, note, world.print(""), world.out, m, true, () => { if (more) world.print(more); finish(me); });
  }
  utter(reply, note, el.words, el.words, m, false, () => finish(me));
  if (m === "angry") impact(0.45);
}
/** The same conversation, held in the terminal: both heads throw words into the output. */
async function askInside(text, print) {
  begin();
  const me = turn;
  let wait = print("He is chewing.");
  mood = "thinking";
  if (mode === "idle") { body.classList.add("talk"); el.reply.hidden = false; el.q.placeholder = "Ask another."; }
  mode = "talk";
  if (!chat.msgs.some((m) => m.role === "assistant")) { el.reply.className = "wait"; el.words.replaceChildren(); }
  const out = await converse(text, { inside: true });
  if (!out) { wait.remove(); return; }
  if (!inWorld) { wait.textContent = out.reply; say(out, me); return; }
  if (!wait.isConnected) wait = print("");
  mood = out.mood;
  el.live.textContent = out.reply;
  showLast(out);
  utter(out.reply, out.note, wait, world.out, out.mood, true, () => { if (out.more) print(out.more); finish(me); });
}
function finish(me) {
  words = null;
  el.reply.classList.add("done");
  clearTimeout(settleT);
  settleT = setTimeout(function settle() {
    if (me !== turn || mode !== "talk") return;
    if (voice.on) { settleT = setTimeout(settle, 1500); return; }
    settled = true; // the page starts to heal, never quite
    pose();
    mood = "neutral";
    settleT = setTimeout(() => { if (me === turn && mode === "talk") mood = "bored"; }, 25_000);
  }, 5000);
}
const voice = createVoice({ audio: () => (ac?.state === "running" ? ac : null), onWord: () => { if (!words) pulse = 1; } });
// private chats are only read out by voices that live on the device
const speakAloud = (text, m, zh) => { if (soundOn && !ears.on) voice.speak(text, m, zh, el.keep.value === "private"); };

/** Puts the head and the glass where the current mode wants them. */
let settled = false;
function pose() {
  if (inWorld) { S.eT = 1; S.crT = 1; S.titleT = 0; return; }
  if (mode === "idle") { S.eT = el.q.value ? 0.3 : 0.12; S.crT = 0; S.titleT = 1; return; }
  S.eT = settled ? 0.86 : 1;
  S.crT = settled ? 0.45 : 1;
  S.titleT = 0;
}
/** Shows the newest answer without the flying words. A first question that was refused has none, so the refusal stays. */
function showLast(out) {
  const m = chat.msgs.findLast((x) => x.role === "assistant") || (out?.refused ? { text: out.reply, refused: true } : null);
  if (!m) return;
  el.reply.className = "done";
  el.reply.lang = zhOf(m.text);
  el.words.textContent = m.text;
  if (m.note) { const s = document.createElement("small"); s.textContent = ` (${m.note})`; el.words.append(s); }
  el.more.hidden = !m.more;
  el.refill.hidden = !m.refused;
  el.refill.textContent = ZH.test(m.text) ? "打开仪表盘" : "Open the dashboard";
}
function reset() {
  ears.drop();
  silence();
  turn++;
  chat = newChat();
  world.forget();
  el.keep.value = wanted;
  el.keep.disabled = false;
  impactPending = 0;
  settled = false;
  mode = "idle";
  mood = "neutral";
  body.classList.remove("talk");
  el.reply.hidden = el.fresh.hidden = el.logBtn.hidden = true;
  el.words.replaceChildren();
  el.live.textContent = "";
  el.q.placeholder = LINES[0];
  tray = [];
  showTray();
  pose();
  layout();
  drawTitle(pal);
  if (!inWorld) el.q.focus({ preventScroll: true });
}
function openChat(c) {
  silence();
  turn++;
  chat = { id: c.id, title: c.title, msgs: c.msgs.filter((m) => m && typeof m.text === "string") };
  while (chat.msgs.length && chat.msgs.at(-1).role === "user") chat.msgs.pop();
  if (!chat.msgs.length) return reset();
  world.forget();
  el.keep.value = "saved";
  el.keep.disabled = true;
  mode = "talk";
  mood = "neutral";
  settled = true;
  body.classList.add("talk");
  el.reply.hidden = el.fresh.hidden = el.logBtn.hidden = false;
  el.q.placeholder = "Ask another.";
  showLast();
  pose();
  layout();
}

/* ---------------- drawers ---------------- */
function renderLog() {
  $("#log ol").replaceChildren(...chat.msgs.map((m) => {
    const li = document.createElement("li"), add = (tag, text, cls = "") => { const n = document.createElement(tag); n.textContent = text; n.className = cls; li.append(n); };
    li.className = m.role === "user" ? "you" : "him";
    li.lang = zhOf(m.text);
    add("p", m.text);
    if (m.files?.length) add("small", `With ${m.files.map((f) => f.name).join(", ")}`);
    if (m.sent) add("small", `He received: ${m.sent}`);
    if (m.more) add("p", m.more, "full");
    if (m.note) add("small", m.note);
    return li;
  }));
}
function openLog() {
  renderLog();
  el.log.showModal();
  el.log.scrollTop = el.log.scrollHeight;
}
function renderChats() {
  const list = loadChats();
  $("#noChats").hidden = list.length > 0;
  $("#wipe").hidden = list.length === 0;
  $("#wipe").textContent = "Delete all chats";
  delete $("#wipe").dataset.sure;
  $("#chats").replaceChildren(...list.map((c) => {
    const li = document.createElement("li"), go = document.createElement("button"), del = document.createElement("button"), when = document.createElement("small");
    go.type = del.type = "button";
    go.textContent = c.title || "Untitled";
    when.textContent = new Date(c.at).toLocaleString("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    go.append(when);
    go.addEventListener("click", () => { el.menu.close(); if (inWorld) closeWorld(); openChat(c); });
    del.textContent = "Delete";
    del.setAttribute("aria-label", `Delete ${c.title || "chat"}`);
    del.addEventListener("click", () => { dropChat(c.id); if (c.id === chat.id) reset(); renderChats(); $("#menuNew").focus(); });
    li.append(go, del);
    return li;
  }));
}
$("#menuBtn").addEventListener("click", () => { renderChats(); el.menu.showModal(); });
$("#menuNew").addEventListener("click", () => { el.menu.close(); if (inWorld) closeWorld(); reset(); });
$("#wipe").addEventListener("click", (e) => {
  // a second press on the same button confirms; there is no undo
  if (e.target.dataset.sure !== "yes") { e.target.dataset.sure = "yes"; e.target.textContent = "Press again to delete every chat for good"; return; }
  delete e.target.dataset.sure;
  dropAll();
  if (el.keep.value === "saved") reset();
  renderChats();
});
el.menu.addEventListener("close", () => { delete $("#wipe").dataset.sure; });
for (const d of [el.menu, el.log, $("#carry")]) d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-close]")) d.close(); });
$("#copyLog").addEventListener("click", async (e) => {
  const text = chat.msgs.map((m) => `${m.role === "user" ? "You" : "OFFMODEL"}: ${m.text}${m.more ? `\n\n${m.more}` : ""}`).join("\n\n");
  try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied"; } catch { e.target.textContent = "Copy was blocked"; }
  setTimeout(() => { e.target.textContent = "Copy all"; }, 1800);
});
el.logBtn.addEventListener("click", openLog);
el.refill.addEventListener("click", (e) => e.stopPropagation());
el.more.addEventListener("click", (e) => { e.stopPropagation(); openLog(); });

/* ---------------- files ---------------- */
let tray = [], tipT = 0;
function tip(text, more) {
  clearTimeout(tipT);
  const n = $("#tip");
  n.textContent = text;
  if (more) { const a = document.createElement("a"); a.href = "dashboard.html"; a.textContent = more; n.append(" ", a); }
  n.hidden = !text;
  grow();
  if (text) tipT = setTimeout(() => tip(""), 7000);
}
function showTray() {
  const ul = $("#tray");
  ul.hidden = tray.length === 0;
  ul.replaceChildren(...tray.map((f) => {
    const li = document.createElement("li"), name = document.createElement("span"), x = document.createElement("button");
    if (f.thumb) li.append(f.thumb);
    name.textContent = f.name;
    x.type = "button";
    x.textContent = "×";
    x.setAttribute("aria-label", `Remove ${f.name}`);
    x.addEventListener("click", () => { tray = tray.filter((g) => g !== f); showTray(); el.q.focus(); });
    li.append(name, x);
    return li;
  }));
  grow();
}
async function take(list) {
  for (const file of list) {
    if (tray.length >= MAX_FILES) { tip(`${MAX_FILES} files at a time.`); break; }
    try {
      const f = await readFile(file);
      if (tray.reduce((n, g) => n + g.data.length, f.data.length) > BUDGET) { tip("Together these files are too big. Send them one by one."); break; }
      tray.push(f);
      showTray();
      if (f.cut) tip(`${f.name} is long. He gets the first 60,000 characters.`);
    } catch (err) { tip(err.message); }
  }
  el.q.focus();
}
$("#add").addEventListener("click", () => $("#file").click());
$("#file").addEventListener("change", (e) => { take([...e.target.files]); e.target.value = ""; });
el.q.addEventListener("paste", (e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); take(f); } });
for (const t of ["dragover", "drop"]) addEventListener(t, (e) => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  e.preventDefault();
  el.dock.classList.toggle("drop", t === "dragover" && !inWorld);
  if (t === "drop" && !inWorld) take([...e.dataTransfer.files]);
});
addEventListener("dragleave", (e) => { if (!e.relatedTarget) el.dock.classList.remove("drop"); });

/* ---------------- taking him along: an icon of his own, or a page for the wrist ---------------- */
let landed = ""; // how far an accepted installation has come, in words
let invite = null; // the browser's own question whether to install, kept until the visitor wants it
const standing = matchMedia("(display-mode: standalone)"), installed = () => standing.matches || navigator.standalone === true;
function howTo() {
  const ua = navigator.userAgent, apple = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (installed()) return "He is installed. You are in the app right now.";
  if (landed) return landed;
  if (/Android/.test(ua)) return invite ? "He lands among your other apps." : "Open the browser menu and tap Install app or Add to Home screen. The browser inside a wallet cannot do this; Chrome and Samsung Internet can.";
  if (invite) return "";
  if (apple) return "Tap Share, then Add to Home Screen. The app keeps chats of its own; those in Safari stay in Safari.";
  if (/Chrome|Edg/.test(ua)) return "Use the install icon at the end of the address bar, or look for Install in the browser menu.";
  if (/Safari/.test(ua)) return "In the menu bar, choose File, then Add to Dock. The app keeps chats of its own; those in Safari stay in Safari.";
  return "This browser may not install sites. Chrome, Edge and Safari can.";
}
function showCarry() {
  $("#install").hidden = !invite || installed();
  $("#how").textContent = howTo();
  document.querySelector(".carry [data-carry=app]").hidden = installed();
}
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); invite = e; landed = ""; showCarry(); });
addEventListener("appinstalled", () => { invite = null; landed = "Done. He is among your apps now."; showCarry(); });
$("#install").addEventListener("click", async () => {
  const e = invite;
  invite = null; // it can only be asked once
  const answer = await e?.prompt()?.catch(() => null);
  if (answer?.outcome === "accepted") landed ||= "Installing. Look for his face among your apps.";
  showCarry();
});
for (const b of document.querySelectorAll("[data-carry]")) b.addEventListener("click", () => {
  ears.drop();
  el.menu.close();
  showCarry();
  $("#carry").showModal();
  $(b.dataset.carry === "watch" ? "#carryWatch h3" : "#carryApp h3").focus();
});
showCarry();

/* ---------------- input ---------------- */
let boxH = 0;
function grow() {
  el.q.style.height = "auto";
  el.q.style.height = `${Math.min(120, el.q.scrollHeight)}px`;
  if (el.dock.offsetHeight !== boxH) { boxH = el.dock.offsetHeight; layout(); if (mode === "idle") drawTitle(pal); }
}
let composing = false, before = "";
el.q.addEventListener("compositionstart", () => { composing = true; });
el.q.addEventListener("compositionend", () => { composing = false; typed(); });
el.q.addEventListener("input", () => { if (!composing) typed(); });
function typed() {
  ears.drop(); // whoever types has taken over, and late words must not undo it
  grow();
  const now = el.q.value, added = [...now].length - [...before].length, end = el.q.selectionStart;
  if (added > 0) {
    // a copy of what was just typed peels off and goes down his throat
    const upto = [...now.slice(0, end)].length;
    if (now.length < 1200) feed(letterSpots(now).slice(Math.max(0, upto - added), upto).slice(-14), 0.02);
    S.ev += 0.7;
  }
  before = now;
  if (mode === "idle") S.eT = now ? clamp(0.3 + now.length * 0.014, 0, 0.7) : 0.2;
  else if (mode === "talk") S.eT = 0.92;
}
el.q.addEventListener("focus", () => { if (mode === "idle") S.eT = Math.max(S.eT, 0.2); });
el.q.addEventListener("blur", () => { if (mode === "idle" && !el.q.value && !inWorld) S.eT = 0.12; });
el.q.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); el.dock.requestSubmit(); }
});
el.dock.addEventListener("submit", (e) => { e.preventDefault(); ask(el.q.value); });
el.chips.addEventListener("click", (e) => {
  const b = e.target.closest(".row button");
  if (!b) return;
  el.q.value = b.textContent;
  ask(b.textContent);
});
el.reply.addEventListener("click", () => words?.skip());

/* ---------------- talking to him ---------------- */
const mic = $("#mic"), known = tongues();
let tongue = known[0], begun = "", byHand = false; // the language he listens for, what stood in the box before he did, who ended it
const ears = createEars({
  onWords: (text) => {
    el.q.value = `${begun}${text}`.slice(0, 4000);
    before = el.q.value; // spoken letters stay in the box until they are sent
    grow();
    el.q.scrollTop = el.q.scrollHeight;
    pulse = Math.max(pulse, 0.5);
    if (mode === "idle") S.eT = clamp(0.36 + text.length * 0.008, 0, 0.7);
  },
  onState: (on, why) => {
    mic.classList.toggle("on", on);
    mic.setAttribute("aria-pressed", on);
    mic.setAttribute("aria-label", on ? "Stop listening" : "Talk instead of typing");
    if (on) return hearing();
    tip(why || "");
    tone(420, 0.07, 0.03, "square", 260);
    if (mode === "idle") { mood = "neutral"; S.eT = el.q.value ? 0.4 : 0.12; }
    // only after the visitor ended it: a press meant for the microphone must never land on something that sends.
    // On a phone the box would bring up the keyboard, so there nothing moves.
    if (byHand && !why && el.q.value.trim() && matchMedia("(hover:hover)").matches) el.q.focus({ preventScroll: true });
    byHand = false;
  },
});
/** While he listens: which language he expects, and the others one tap away. */
function hearing() {
  tip("");
  const n = $("#tip"), others = known.filter((l) => l !== tongue).map((l) => {
    const b = document.createElement("button");
    b.type = "button";
    b.lang = l;
    b.textContent = tongueName(l);
    b.addEventListener("click", () => { keep("tongue", l); tongue = l; el.q.value = before = begun.trim(); listen(); }); // what the wrong language made of it goes
    return b;
  });
  n.append(`Listening for ${tongueName(tongue, "en")}. Switch to `, ...others.flatMap((b, i) => (i ? [" or ", b] : [b])));
  n.hidden = false;
  grow();
}
function listen() {
  words?.skip();
  voice.stop(); // or he would hear himself
  begun = el.q.value.trim() ? `${el.q.value.trim()} ` : "";
  if (mode === "idle") { mood = "curious"; S.eT = Math.max(S.eT, 0.36); }
  tone(260, 0.07, 0.03, "square", 420);
  ears.start(tongue, el.keep.value === "private");
}
mic.addEventListener("click", () => {
  if (ears.on) { byHand = true; return ears.stop(); }
  if (canHear) return listen();
  el.q.focus();
  tip("This browser has no speech to text of its own. Use the microphone on your keyboard, or open the site in Chrome, Edge or Safari.");
});
document.addEventListener("visibilitychange", () => { if (document.hidden) ears.drop(); });
$("#home").addEventListener("click", () => { if (inWorld) closeWorld(); reset(); });
el.fresh.addEventListener("click", () => { if (inWorld) closeWorld(); reset(); });
function toggleSound() {
  soundOn = !soundOn;
  keep("sound", soundOn ? "on" : "off");
  if (!soundOn) voice.stop(); else unlock();
  showSound();
}
el.sound.addEventListener("click", toggleSound);
$("#menuSound").addEventListener("click", toggleSound);
el.model.addEventListener("change", chooseModel);
// a wallet came or went, or this page slept while something was burned or asked elsewhere
addEventListener("offmodel:wallet", () => { signed++; recount(); });
addEventListener("pageshow", (e) => { if (e.persisted) recount(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - counted > 30_000) recount(); });
el.keep.addEventListener("change", () => { wanted = el.keep.value; if (wanted === "private") ears.drop(); tip(KEEP[wanted]); });
el.act.addEventListener("input", () => setDial(+el.act.value));
addEventListener("keydown", (e) => {
  if (document.querySelector("dialog[open]") || booting || e.isComposing || e.keyCode === 229) return;
  if (e.key === "Escape") { if (words) words.skip(); else if (inWorld) closeWorld(); }
  const typing = e.target.closest?.("textarea,input,select");
  if (e.target === body && !inWorld && e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) el.q.focus({ preventScroll: true }); // the letter lands in the box
  if (!typing && !inWorld && (e.key === "PageDown" || (e.key === "ArrowDown" && e.target === body))) openWorld();
});
addEventListener("pointermove", (e) => {
  S.mx = (e.clientX / W) * 2 - 1;
  S.my = 1 - (e.clientY / H) * 2;
  pointerAt = performance.now();
});

/* ---------------- scroll opens the world ---------------- */
let inWorld = false, booting = true, wish = false, pull = 0, pullAt = 0, innerAt = 0;
const world = createWorld({ onAsk: askInside, onClose: () => closeWorld() });
function openWorld() {
  if (inWorld) return;
  if (booting) { wish = true; return hurry(); } // asked for before he was up: as soon as he is
  ears.drop();
  arrive();
  inWorld = true;
  words?.skip();
  pull = 0;
  document.querySelector("main").inert = true;
  $("#portal").setAttribute("aria-expanded", "true");
  history.replaceState(null, "", "#pons");
  impact(1);
  tone(60, 0.9, 0.05, "sawtooth", 240);
  pose();
  layout();
  world.show();
  if (matchMedia("(hover:hover)").matches) world.input.focus({ preventScroll: true });
}
function closeWorld() {
  if (!inWorld) return;
  inWorld = false;
  pull = 0;
  document.querySelector("main").inert = false;
  $("#portal").setAttribute("aria-expanded", "false");
  history.replaceState(null, "", location.pathname + location.search);
  world.hide();
  if (words) words.skip();
  if (mode === "talk") showLast();
  tone(240, 0.7, 0.04, "sawtooth", 60);
  pose();
  layout();
  drawTitle(pal);
  if (matchMedia("(hover:hover)").matches) el.q.focus({ preventScroll: true });
}
$("#portal").addEventListener("click", () => (inWorld ? closeWorld() : openWorld()));

const canScroll = (n, d) => n && n.scrollHeight > n.clientHeight + 2 && (d > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight - 1 : n.scrollTop > 0);
/** One path for wheel and touch: positive pulls the world open, negative closes it. */
function drag(d, target) {
  if (booting || coming !== null) { innerAt = performance.now(); return; } // and none of its momentum afterwards
  if (document.querySelector("dialog[open]")) return;
  const now = performance.now(), box = target.closest?.(inWorld ? ".scroll,#out" : ".words,#q");
  if (canScroll(box, d)) { innerAt = now; return; }
  if (now - innerAt < 260) { innerAt = now; return; } // momentum left over from scrolling a list
  pullAt = now;
  if (!inWorld) { pull = clamp(pull + d / 420, 0, 1); if (pull > 0.5) openWorld(); }
  else if (d < 0) { pull = clamp(pull - d / 420, 0, 1); if (pull > 0.6) closeWorld(); }
}
addEventListener("wheel", (e) => {
  if (!e.ctrlKey) drag(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -160, 160), e.target);
}, { passive: true });
let touchY = null;
addEventListener("touchstart", (e) => { touchY = e.touches.length === 1 && !e.target.closest(".dial") ? e.touches[0].clientY : null; }, { passive: true });
addEventListener("touchmove", (e) => {
  if (touchY === null) return;
  const y = e.touches[0].clientY;
  drag((touchY - y) * 2.4, e.target);
  touchY = y;
}, { passive: true });

/* ---------------- left alone, he gets restless ---------------- */
const LINES = ["Type or talk to him.", "He eats the letters.", "Scroll. The world opens.", "Ask in English or 中文."];
let line = 0, nextLine = 7, nextKnock = 5, nextBlink = 3, knocks = [];
document.documentElement.addEventListener("mouseleave", (e) => {
  if (e.clientY > 4 || mode !== "idle" || inWorld || booting || coming !== null) return; // heading for the tabs
  el.q.placeholder = "Leaving? Leave a question.";
  nextLine = S.uT + 6;
  mood = "suspicious";
  S.eT = 0.55;
});
document.documentElement.addEventListener("mouseenter", () => {
  if (mode !== "idle" || inWorld) return;
  mood = "neutral";
  S.eT = el.q.value ? S.eT : 0.12;
});
document.addEventListener("visibilitychange", () => { document.title = document.hidden ? "He is still here" : "OFFMODEL"; });

function idleLife() {
  const t = S.uT, idle = mode === "idle" && !inWorld;
  if (t > nextLine) {
    nextLine = t + 7;
    if (!el.q.value && idle) el.q.placeholder = LINES[(line = (line + 1) % LINES.length)];
  }
  if (t > nextKnock) {
    nextKnock = t + rand(5, 11);
    if (idle && !calm && !ears.on && coming === null) {
      const side = rand() < 0.5 ? -1 : 1;
      const at = [S.cx + side * S.uS * rand(0.9, 1.5), S.cy + rand(-0.2, 0.4)];
      knocks = [0, 0.19].map((d) => ({ at, when: t + d }));
    }
  }
  if (knocks[0] && t > knocks[0].when) {
    S.knock = [...knocks.shift().at, 0, 1];
    tone(75, 0.09, 0.05, "sine", 45);
  }
  if (t > nextBlink) { nextBlink = t + rand(2.5, 7); S.blink = 1; }
}

/* ---------------- frame ---------------- */
let last = performance.now(), veil = 1;
function frame(now) {
  requestAnimationFrame(frame);
  const gap = (now - last) / 1000, dt = Math.min(0.05, gap);
  last = now;
  S.uT += dt;
  idleLife();

  // the pane gives a little under the wheel, then comes apart
  if (now - pullAt > 700) pull *= Math.exp(-6 * dt);
  const openT = inWorld ? 1 - pull * 0.25 : pull * 0.3;
  S.uOpen = calm ? openT : S.uOpen + (openT - S.uOpen) * ease(inWorld ? 2.1 : 3.2, dt);
  if (inWorld && S.uOpen > 0.994) S.uOpen = 1;
  if (!inWorld && S.uOpen < 0.003) S.uOpen = 0;
  const part = clamp((S.uOpen - 0.12) / 0.8, 0, 1);
  S.uSplit = S.splitT * part * part * (3 - 2 * part);
  world.node.classList.toggle("on", inWorld && S.uOpen > 0.6);
  if (!inWorld && S.uOpen < 0.35 && !world.node.hidden) world.node.hidden = true;
  const v = clamp(1 - S.uOpen * 3.2, 0, 1);
  if (v !== veil) { veil = v; document.querySelector("main").style.opacity = v; }

  // he comes out on a spring, a little too far, then settles
  if (calm) { S.e += (S.eT - S.e) * ease(5, dt); S.ev = 0; }
  else { S.ev += ((S.eT - S.e) * 60 - S.ev * 9) * dt; S.e += S.ev * dt; }
  S.e = clamp(S.e, 0, 1.25);
  if (impactPending && (S.e > 0.8 || !scene)) { if (impactPending === turn) impact(1); impactPending = 0; }
  const out = mode !== "idle" || inWorld;
  S.g1 += (S.e - S.g1) * ease(3.2, dt);
  S.g2 += ((out ? S.e : 0) - S.g2) * ease(1.6, dt);
  if (!out) S.g1 = Math.min(S.g1, S.g2);

  const crT = S.uOpen > 0.01 ? Math.max(S.crT, Math.min(1, S.uOpen * 6)) : S.crT;
  S.uCr += (crT - S.uCr) * ease(crT > S.uCr ? 14 : S.uT < freshTill ? 2.6 : 1.1, dt);
  if (S.uCr < 0.003 && crT === 0) S.uCr = 0;
  S.uTitleA += (S.titleT - S.uTitleA) * ease(!S.titleT ? 3.5 : S.uT < freshTill ? 5 : 2, dt);
  S.kick *= Math.exp(-4.2 * dt);
  S.shake *= Math.exp(-5 * dt);
  S.uFlash *= Math.exp(-14 * dt);
  S.blink *= Math.exp(-16 * dt);
  S.knock[2] += dt;

  const targetS = ease(4.5, dt);
  S.uS += (S.uSt - S.uS) * targetS;
  S.cy += (S.cyT - S.cy) * targetS;
  S.cx = calm ? 0 : (Math.random() - 0.5) * S.shake;
  if (coming !== null) rush(gap); // by the clock: a slow computer sees fewer pictures of it, not a longer wait

  // mouth
  pulse *= Math.exp(-9 * dt);
  const talking = voice.on && !words ? 0.12 + 0.2 * Math.abs(Math.sin(S.uT * 9.5) * Math.sin(S.uT * 3.1)) : 0;
  const chewing = mood === "thinking" && S.e > 0.6 ? 0.18 + 0.16 * Math.sin(S.uT * 11) : 0;
  S.uM += (Math.max(pulse, talking, chewing) - S.uM) * ease(24, dt);

  // gaze: the cursor, or the box while you type, or up and away while he thinks
  const busy = document.activeElement === el.q && now - pointerAt > 1500;
  const drift = [Math.sin(S.uT * 0.5) * 0.4, Math.sin(S.uT * 0.37) * 0.25];
  let gx = S.mx * 1.3, gy = (S.my - S.cy) * 1.2;
  if (mode === "wait") [gx, gy] = [0.7, 0.9];
  else if (busy) [gx, gy] = [Math.sin(S.uT * 0.9) * 0.3, -0.9];
  else if (now - pointerAt > 6000) [gx, gy] = drift;
  S.eyeX += (clamp(gx, -1, 1) - S.eyeX) * ease(9, dt);
  S.eyeY += (clamp(gy, -1, 1) - S.eyeY) * ease(9, dt);
  const still = now - pointerAt > 6000;
  S.lookX += ((still ? drift[0] * 0.6 : S.mx) - S.lookX) * ease(3.5, dt);
  S.lookY += ((still ? drift[1] * 0.6 : S.my) - S.lookY) * ease(3.5, dt);
  if (calm) S.lookX = S.lookY = 0;

  const F = FACE[mood], m = ease(6, dt);
  S.uBrow += (F.brow - S.uBrow) * m;
  S.uSmile += (F.smile - S.uSmile) * m;
  S.uTilt += (F.tilt - S.uTilt) * m;
  S.baseL = mix(S.baseL ?? 0.8, F.lidL, m);
  S.baseR = mix(S.baseR ?? 0.7, F.lidR, m);
  S.lidL = S.baseL * (1 - Math.min(1, S.blink * 1.6));
  S.lidR = S.baseR * (1 - Math.min(1, S.blink * 1.6));
  F.tint.forEach((v2, i) => { S.tint[i] += (v2 * (i === 3 && !out ? 0.5 : 1) - S.tint[i]) * m; });
  S.uAct += (el.act.value / 100 - S.uAct) * ease(7, dt);
  applyPalette();

  scene?.draw(S, pal);
  drawPanels();
  drawFlying(dt);
  shoveHeader();
}

/* ---------------- start ---------------- */
const remember = (k) => { try { return localStorage.getItem(`offmodel-${k}`); } catch { return null; } };
function keep(k, v) { try { localStorage.setItem(`offmodel-${k}`, v); } catch { /* storage blocked */ } }
soundOn = remember("sound") !== "off";
if (known.includes(remember("tongue"))) tongue = remember("tongue");
if (remember("model") === "haiku") el.model.value = "haiku"; // Opus waits until the server has said it is open
fillFooters();
for (const b of document.querySelectorAll("[data-shove]")) label(b, b.textContent.trim());
showSound();
setDial(50);
boxH = el.dock.offsetHeight;
resizeAll();
S.uS = S.uSt;
S.cy = S.cyT;
addEventListener("resize", resizeAll);
window.visualViewport?.addEventListener("resize", layout);
document.fonts?.load('900 40px "Tektur"').then(resizeAll, () => {});
document.fonts?.ready.then(resizeAll);
requestAnimationFrame(frame);

/* ---------------- the way in: he rushes at the glass from far behind it, hits it, and the page rises around him ---------------- */
let freshTill = 0; // right after he came in, the glass heals faster, so the headline can be read
let coming = null; // seconds since the dark parted; below zero while it is still shut, null when nobody is coming
const HIT = 0.6, RISE = 0.86, REST = 1.45;
function rush(dt) {
  const was = coming, big = Math.min(0.84, (W / H) * 0.62);
  S.uTitleA = 0;
  S.cy = S.cyT = 0;
  S.eT = 1;
  if (coming >= 0) coming += dt;
  if (coming < HIT) {
    S.uS = mix(0.03, big, Math.max(0, coming / HIT) ** 3);
    S.e = S.g1 = S.g2 = 1;
    S.ev = S.uCr = 0;
    return;
  }
  S.uSt = big;
  if (was < HIT) { mood = "amused"; impact(0.9); S.ev = 3; }
  if (coming >= RISE) document.documentElement.classList.remove("enter");
  if (coming >= REST) arrive();
}
function arrive() {
  document.documentElement.classList.remove("enter");
  if (coming === null) return;
  coming = null;
  freshTill = S.uT + 4;
  nextLine = S.uT + 7;
  if (mode === "idle") mood = "neutral";
  layout();
  pose();
}
for (const t of ["pointerdown", "keydown"]) addEventListener(t, () => { if (coming > 0) arrive(); }, { capture: true, passive: true });

async function start(short) {
  const root = document.documentElement, turned = short && root.classList.contains("turned");
  booting = true;
  if (!short && !calm && scene && !location.hash.startsWith("#pons")) { coming = -1; root.classList.add("enter"); }
  const brain = recount().then((j) => j.ready === true);
  const pons = short ? Promise.resolve("") : world.load().then((b) => `${b.launches} launches in ${b.hours} hours`, () => "no answer");
  await boot({
    node: $("#boot"), short, calm: calm || turned, // coming from another page, the page turn was the entrance
    facts: { glass: scene ? `${W} by ${H}, WebGL 2` : "flat, no WebGL 2", voice: "speechSynthesis" in window, ears: canHear, brain, pons },
    open: (skipped) => {
      if (skipped) arrive(); else if (coming !== null) coming = 0;
      // Ready to type, unless the visitor is already somewhere else. After the long start-up nobody is moved: a
      // screen reader may be halfway through the page by then, and any letter finds its way into the box anyway.
      const free = !document.activeElement || document.activeElement === body;
      if ((short || calm || (skipped && skipped !== "Tab")) && free && !inWorld && !wish && !location.hash.startsWith("#pons") && matchMedia("(hover:hover)").matches) el.q.focus({ preventScroll: true });
    },
    beep: (f, d) => tone(f, d, 0.03),
    eat: (box) => {
      const spots = [], r = document.createRange(), walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) for (let i = 0; i < n.length; i++) {
        r.setStart(n, i);
        r.setEnd(n, i + 1);
        const b = r.getBoundingClientRect();
        if (b.width) spots.push({ ch: n.data[i], x: b.left + b.width / 2, y: b.top + b.height / 2 });
      }
      feed(spots, 0.0012);
    },
  });
  root.classList.remove("turned");
  booting = false;
  try { sessionStorage.setItem("offmodel-booted", "1"); } catch { /* storage blocked */ }
  const deep = /^#pons=(0x[0-9a-fA-F]{40})$/.exec(location.hash);
  if (location.hash === "#pons" || deep || wish) openWorld();
  wish = false;
  if (deep) world.run(`open ${deep[1]}`);
  if (!location.hash) import("./welcome.js").then((m) => m.welcome(() => mode === "idle" && !booting && coming === null && !inWorld && !el.q.value)).catch((err) => console.warn("No greeting", err));
}
$("#reboot").addEventListener("click", () => { el.menu.close(); if (inWorld) closeWorld(); reset(); el.q.blur(); start(false); }); // the key that skips must not land in the box
let seenBoot = false;
try { seenBoot = sessionStorage.getItem("offmodel-booted") === "1"; } catch { /* storage blocked */ }
start(seenBoot || document.documentElement.classList.contains("turned")); // coming from another page, nobody would see it start
