// Draws the thousand xMODEL cards. Everything about a card follows from its number, so the picture is the same in every
// browser and on the server, and nobody has to store a thousand files. No canvas in here: only numbers in, pixels out.
export const W = 160, H = 224, SUPPLY = 1000;
export const TIERS = [
  { key: "common", name: "Common", count: 550, from: 451 },
  { key: "uncommon", name: "Uncommon", count: 270, from: 181 },
  { key: "rare", name: "Rare", count: 130, from: 51 },
  { key: "epic", name: "Epic", count: 40, from: 11 },
  { key: "legendary", name: "Legendary", count: 10, from: 1 },
];
/** The same rule as classOf() in the contract. */
export const tierOf = (id) => (id > 450 ? 0 : id > 180 ? 1 : id > 50 ? 2 : id > 10 ? 3 : 4);

/* ---------------- colours: six steps each, dark to light ---------------- */
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const RAMPS = Object.fromEntries(Object.entries({
  ink: "#04081c #0a1130 #131d48 #22306e #37489c #5a70cc",
  cobalt: "#0a1250 #13298a #1f40bb #3160d8 #4d86ec #8dbbf8",
  sky: "#123a68 #1f5f9c #358ccb #62b2ea #9cd4f9 #dcf2ff",
  ivory: "#56688e #8797b6 #b5c0d2 #e0dccf #f7f1de #fffbf0",
  steel: "#161d33 #2a3550 #465472 #6c7b97 #98a7bd #cbd5e1",
  coal: "#07090f #11151f #1d2331 #2d3548 #465066 #6b768e",
  crimson: "#36060f #6b0f20 #a41d34 #d63f4c #f1776f #ffc1b2",
  teal: "#03282b #0a4a4b #137770 #2caa94 #6bd4b4 #c2f4de",
  copper: "#2a1006 #5a2810 #92491c #c4732f #e6a45f #fcdba9",
  gold: "#4b2400 #8f4d00 #cf8300 #f5b80a #ffe14a #fff7c0",
  pale: "#5b4210 #94742a #c4a552 #e6cf86 #f7ebb8 #fffdf0",
}).map(([k, v]) => [k, v.split(" ").map(hex)]));
const DARK = hex("#04060f");

/* ---------------- chance that always falls the same way ---------------- */
function dice(seed) {
  let a = (Math.imul(seed, 0x9e3779b1) ^ 0x5f3759df) >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next(); next();
  return { next, pick: (list) => list[Math.floor(next() * list.length)], under: (n) => Math.floor(next() * n) };
}

/* ---------------- what a card can have ---------------- */
const EYES = ["Ring", "Target", "Cross", "Gear", "Diamond", "Spiral", "Hourglass", "Shutter"];
const SLITS = ["Slit", "Visor", "Closed", "Scowl", "Triple", "Star", "Wide"];
const MOUTHS = ["Louvre", "Grille", "Teeth", "Speaker", "Sigmoid", "Zigzag", "Smirk"];
const EARS = ["Bands", "Bolts", "Fins", "Coils", "Headphones", "Dials", "Vents"];
const CROWNS = ["None", "Antenna", "Fin", "Horns", "Twin aerials", "Spikes", "Crown", "Halo"];
const MARKS = ["None", "Scar", "Rivets", "Stripe", "Barcode", "Sigma", "Crack"];
const WORLDS = ["Hills", "Grid", "Stars", "Servers", "Waves", "Curves", "Rain", "Tesseract", "Rays"];
const SHELLS = { cobalt: "Cobalt", sky: "Sky", ivory: "Ivory", steel: "Steel", coal: "Coal", crimson: "Crimson", teal: "Teal", copper: "Copper", gold: "Gold", pale: "White gold", ink: "Ink" };
const FIRST = ["Cold", "Lucid", "Quiet", "Loud", "Second", "Lazy", "Hollow", "Patient", "Stubborn", "Borrowed", "Late", "Blunt", "Sleepless", "Honest", "Doubtful", "Restless", "Rusty", "Polite", "Feral", "Bitter", "Spare", "Nervous", "Idle", "Dim", "Sharp", "Heavy", "Off-key", "Unsigned", "Shallow", "Frozen"];
const LAST = ["Neuron", "Gradient", "Layer", "Token", "Weight", "Epoch", "Bias", "Kernel", "Vector", "Prompt", "Logit", "Tensor", "Batch", "Node", "Relay", "Cache", "Matrix", "Signal", "Sensor", "Checkpoint", "Dropout", "Parameter", "Router", "Decoder", "Sampler", "Query", "Encoder", "Residue", "Pointer", "Socket", "Circuit", "Compiler", "Buffer", "Echo"];
const KINGS = ["The First Sigmoid", "Weight Zero", "Global Minimum", "The Last Layer", "Softmax Rex", "Mother of Loss", "Infinite Context", "The Off Switch", "Golden Default", "Ground Truth"];

const DULL = ["cobalt", "sky", "ivory", "steel", "coal", "crimson", "teal", "copper"], GOES = { cobalt: ["ivory", "sky", "steel", "copper"], sky: ["ivory", "coal", "cobalt"], ivory: ["cobalt", "crimson", "teal", "coal"], steel: ["ivory", "cobalt", "crimson", "teal"], coal: ["ivory", "sky", "crimson", "steel"], crimson: ["ivory", "coal", "steel"], teal: ["ivory", "coal", "copper"], copper: ["ivory", "teal", "coal"] };

function roll(id, salt) {
  const d = dice(id * 131 + salt * 7919), tier = tierOf(id);
  const a = d.pick(DULL), b = d.pick(GOES[a]);
  const t = {
    tier, flip: d.next() < 0.5,
    left: a, right: b,
    eye: d.under(EYES.length), slit: d.under(SLITS.length), mouth: d.under(MOUTHS.length), ears: d.under(EARS.length),
    // what stands on the head tells the tiers apart from across the room
    crown: tier === 0 ? d.pick([0, 0, 0, 1]) : tier === 1 ? d.pick([0, 1, 2, 4]) : tier === 2 ? d.pick([2, 3, 4, 5]) : tier === 3 ? d.pick([3, 5, 6]) : id === 9 ? 6 : d.pick([6, 7]),
    mark: tier === 4 ? d.pick([0, 5]) : d.pick([0, 0, 1, 2, 3, 4, 5, 6]),
    world: tier === 4 ? 8 : d.under(tier === 3 ? 8 : 7),
    sky: d.pick(tier === 0 ? ["ink", "steel", "coal"] : tier === 1 ? ["ink", "cobalt", "teal"] : tier === 2 ? ["cobalt", "crimson", "teal", "ink"] : ["ink", "coal", "crimson"]),
    phase: d.next(), lean: d.under(3) - 1,
  };
  if (tier === 3) { t.left = "gold"; t.right = d.pick(["cobalt", "ivory", "coal", "crimson", "teal"]); }
  if (tier === 4) { t.left = "gold"; t.right = id % 2 ? "pale" : "gold"; t.sky = d.pick(["ink", "cobalt"]); t.flip = id % 2 === 1; }
  return t;
}
const sameAs = (t) => [t.flip, t.left, t.right, t.eye, t.slit, t.mouth, t.ears, t.crown, t.mark, t.world].join();
let all = null;
/** Every card's features, worked out once: no two are alike, and no two carry the same name. */
export function deck() {
  if (all) return all;
  const seen = new Set(), names = new Set(KINGS);
  all = [null];
  for (let id = 1; id <= SUPPLY; id++) {
    let salt = 0, t = roll(id, 0);
    while (seen.has(sameAs(t))) t = roll(id, ++salt);
    seen.add(sameAs(t));
    const d = dice(id * 977 + 13);
    let name = KINGS[id - 1];
    while (!name || (id > 10 && names.has(name))) name = `${d.pick(FIRST)} ${d.pick(LAST)}`;
    names.add(name);
    all.push({ id, name, ...t });
  }
  return all;
}
/** The features in words, as wallets and marketplaces want them. */
export function traits(id) {
  const t = deck()[id];
  return [["Tier", TIERS[t.tier].name], ["Left shell", SHELLS[t.left]], ["Right shell", SHELLS[t.right]], ["Eye", EYES[t.eye]], ["Other eye", SLITS[t.slit]], ["Mouth", MOUTHS[t.mouth]], ["Ears", EARS[t.ears]], ["Crown", CROWNS[t.crown]], ["Mark", MARKS[t.mark]], ["World", WORLDS[t.world]]];
}

/* ---------------- a sheet of pixels ---------------- */
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map((n) => (n + 0.5) / 64);
const inside = (p, x, y) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > y !== p[j][1] > y && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function sheet() {
  const px = new Uint8ClampedArray(W * H * 4), gold = new Uint8Array(W * H);
  const s = {
    px, gold,
    /** One pixel out of a ramp. `v` runs from 0 to 1; the grid decides between two neighbouring steps. */
    dot(x, y, ramp, v) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const f = clamp(v) * 5, lo = Math.min(5, Math.floor(f)), c = RAMPS[ramp][Math.min(5, lo + (f - lo > BAYER[(y & 7) * 8 + (x & 7)] ? 1 : 0))], i = y * W + x;
      px.set(c, i * 4); px[i * 4 + 3] = 255;
      gold[i] = ramp === "gold" || ramp === "pale" ? 1 : 0;
    },
    ink(x, y, c = DARK) {
      x |= 0; y |= 0;
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      px.set(c, (y * W + x) * 4); px[(y * W + x) * 4 + 3] = 255; gold[y * W + x] = 0;
    },
    has: (x, y) => x >= 0 && y >= 0 && x < W && y < H && px[(y * W + x) * 4 + 3] > 0,
    /** Fills whatever `test` accepts within a box. `paint` gets the pixel. */
    area(x0, y0, x1, y1, test, paint) { for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) if (test(x + 0.5, y + 0.5)) paint(x, y); },
    poly(p, paint) { const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); s.area(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (x, y) => inside(p, x, y), paint); },
    disc(cx, cy, r, paint, hole = 0) { s.area(cx - r, cy - r, cx + r, cy + r, (x, y) => { const d = Math.hypot(x - cx, y - cy); return d <= r && d >= hole; }, paint); },
    rect(x, y, w, h, paint) { for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) paint(i, j); },
    line(x0, y0, x1, y1, w, paint) { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) || 1; for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n; if (w <= 1) paint(Math.round(x), Math.round(y)); else s.disc(x, y, w / 2, paint); } },
    /** A dark line around everything drawn so far, one pixel wide. */
    outline() { const was = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) was[i] = px[i * 4 + 3] ? 1 : 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!was[y * W + x] && ((x && was[y * W + x - 1]) || (x < W - 1 && was[y * W + x + 1]) || (y && was[(y - 1) * W + x]) || (y < H - 1 && was[(y + 1) * W + x]))) s.ink(x, y); },
    flip() { for (let y = 0; y < H; y++) for (let x = 0; x < W / 2; x++) { const a = y * W + x, b = y * W + W - 1 - x; for (let k = 0; k < 4; k++) [px[a * 4 + k], px[b * 4 + k]] = [px[b * 4 + k], px[a * 4 + k]]; [gold[a], gold[b]] = [gold[b], gold[a]]; } },
  };
  return s;
}

/* ---------------- the world in the window ---------------- */
const X0 = 9, Y0 = 9, X1 = 150, Y1 = 170; // the window of the card
function world(s, t) {
  const cx = W / 2, cy = 96, d = dice(t.id * 31 + 5), sky = t.sky, p = t.phase * 6.283;
  const each = (f) => { for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) f(x, y, (x - X0) / (X1 - X0), (y - Y0) / (Y1 - Y0)); };
  each((x, y, u, v) => s.dot(x, y, sky, 0.1 + 0.42 * (1 - Math.min(1, Math.hypot((x - cx) / 95, (y - cy) / 105)))));
  const name = WORLDS[t.world], lit = t.tier >= 2 ? "gold" : t.tier === 1 ? "sky" : "steel";
  if (name === "Hills") {
    s.disc(cx + 34 - 68 * t.phase, 58, 20, (x, y) => s.dot(x, y, t.tier >= 1 ? "gold" : "ivory", 0.95 - (y - 38) / 60));
    [[0.62, 12, 0.5], [0.74, 9, 0.32], [0.88, 7, 0.14]].forEach(([at, amp, v], k) => each((x, y, u, w) => { const top = at + (amp / 160) * Math.sin(u * (4 + k) + p + k * 2); if (w > top) s.dot(x, y, sky, v + 0.35 * Math.max(0, 1 - (w - top) * 26)); }));
  } else if (name === "Grid") {
    const hz = 112;
    for (let x = X0; x <= X1; x++) s.dot(x, hz, lit, 0.9);
    for (let k = 1; k < 9; k++) { const y = hz + k * k * 0.9 + 1; if (y <= Y1) for (let x = X0; x <= X1; x++) s.dot(x, y, lit, 0.25 + k * 0.06); }
    for (let k = -9; k <= 9; k++) s.line(cx + k * 6, hz, cx + k * 30, Y1, 1, (x, y) => { if (x >= X0 && x <= X1 && y <= Y1) s.dot(x, y, lit, 0.3 + (y - hz) / 150); });
    s.area(X0, 40, X1, hz - 1, (x, y) => Math.hypot(x - cx, y - hz) < 52 && (y | 0) % 6 < 4, (x, y) => s.dot(x, y, t.tier >= 2 ? "gold" : "crimson", 0.35 + (hz - y) / 110));
  } else if (name === "Stars") {
    for (let k = 0; k < 90; k++) { const x = X0 + d.next() * (X1 - X0), y = Y0 + d.next() * (Y1 - Y0), v = d.next(); s.dot(x, y, k % 5 ? "ivory" : lit, 0.35 + v * 0.65); if (v > 0.9) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + a > X0 && x + a < X1 && y + b > Y0) s.dot(x + a, y + b, lit, 0.55); }
    s.disc(30 + 100 * t.phase, 40, 13, (x, y) => s.dot(x, y, sky, 0.9 - (x - 20) / 160 - (y - 30) / 60));
  } else if (name === "Servers") {
    for (let c = 0; c < 9; c++) { const x = X0 + c * 16, top = 24 + d.under(50); s.rect(x, top, 14, Y1 - top + 1, (a, b) => { if (a <= X1) s.dot(a, b, sky, (b - top) % 9 === 0 ? 0.05 : 0.32 - (a - x) * 0.012); }); for (let y = top + 4; y < Y1 - 3; y += 9) if (d.next() < 0.7) for (let k = 0; k < 3; k++) if (d.next() < 0.6 && x + 3 + k * 3 <= X1) s.dot(x + 3 + k * 3, y, k === 0 ? lit : "teal", 0.85); }
  } else if (name === "Waves") {
    for (let k = 0; k < 13; k++) for (let x = X0; x <= X1; x++) { const y = 22 + k * 12 + 5 * Math.sin(x * 0.09 + p + k * 0.7); for (let j = 0; j < 4; j++) if (y + j <= Y1 && y + j >= Y0) s.dot(x, y + j, k % 4 === 0 ? lit : sky, 0.72 - j * 0.17); }
  } else if (name === "Curves") {
    for (let k = -4; k < 9; k++) for (let y = Y0; y <= Y1; y++) { const x = X0 + k * 20 + 62 / (1 + Math.exp(-(y - 90 + 10 * Math.sin(p)) / 15)); for (let j = 0; j < 3; j++) if (x + j >= X0 && x + j <= X1) s.dot(x + j, y, k % 3 === 0 ? lit : sky, 0.75 - j * 0.12); }
  } else if (name === "Rain") {
    for (let k = 0; k < 46; k++) { const x = X0 + d.under(X1 - X0), y = Y0 + d.under(Y1 - Y0 - 20), n = 6 + d.under(22); for (let j = 0; j < n && y + j <= Y1; j++) s.dot(x, y + j, k % 6 ? sky : lit, 0.25 + (0.75 * j) / n); }
  } else if (name === "Tesseract") {
    const q = (r, a) => [0, 1, 2, 3].map((k) => [cx + r * Math.cos(a + (k * Math.PI) / 2), cy + r * Math.sin(a + (k * Math.PI) / 2)]), A = q(92, 0.785 + 0.2 * Math.sin(p)), B = q(58, 0.785 + 0.5 + t.phase);
    const seg = (a, b, v) => s.line(a[0], a[1], b[0], b[1], 1, (x, y) => { if (x >= X0 && x <= X1 && y >= Y0 && y <= Y1) { s.dot(x, y, lit, v); s.dot(x + 1, y, lit, v - 0.25); } });
    for (let k = 0; k < 4; k++) { seg(A[k], A[(k + 1) % 4], 0.8); seg(B[k], B[(k + 1) % 4], 0.7); seg(A[k], B[k], 0.5); }
  } else { // Rays: kept for the ten
    const n = 11 + (t.id % 4) * 2;
    each((x, y) => { const a = Math.atan2(y - cy, x - cx) / 6.2832 + t.phase, r = Math.hypot(x - cx, y - cy), f = (((a * n) % 1) + 1) % 1; if (f < 0.5) s.dot(x, y, "gold", 0.92 - r / 140 - Math.abs(f - 0.25) * 0.5); else s.dot(x, y, sky, 0.42 - r / 360); });
    s.disc(cx, cy, 74, (x, y) => s.dot(x, y, "gold", 0.88), 72);
    for (let k = 0; k < 40; k++) { const x = X0 + d.next() * (X1 - X0), y = Y0 + d.next() * (Y1 - Y0); s.dot(x, y, "pale", 1); }
  }
}

/* ---------------- the head ---------------- */
// Traced from the site's own emblem: planes of a cut metal face, in the emblem's coordinates.
const SCALE = 0.186, OX = 80, OY = 100, X = (x) => OX + (x - 450) * SCALE, Y = (y) => OY + (y - 445) * SCALE, P = (list) => list.map(([x, y]) => [X(x), Y(y)]);
const SKULL = P([[375, 104], [525, 104], [590, 150], [640, 215], [667, 290], [672, 400], [682, 480], [655, 562], [600, 650], [540, 738], [495, 788], [392, 788], [345, 748], [290, 668], [245, 572], [218, 480], [214, 300], [235, 240], [282, 180], [348, 116]]);
const SEAM = [[362, 104], [400, 180], [430, 275], [446, 370], [480, 440], [512, 500], [520, 550], [514, 605], [500, 680], [478, 745], [458, 790]];
const PLANES = {
  a: [[0.66, [[345, 110], [225, 260], [295, 280], [374, 130]]], [0.44, [[374, 104], [290, 280], [284, 332], [300, 318], [440, 336], [448, 280], [404, 170]]], [0.2, [[232, 244], [296, 274], [282, 332], [210, 390], [208, 300]]], [0.31, [[300, 316], [452, 334], [490, 440], [430, 484], [290, 492], [214, 440], [212, 390]]], [0.1, [[212, 430], [292, 490], [302, 604], [350, 760], [280, 670], [236, 572]]], [0.46, [[288, 488], [470, 478], [530, 520], [524, 604], [480, 750], [455, 795], [385, 795], [345, 750], [300, 604]]]],
  b: [[0.96, [[362, 100], [528, 100], [562, 150], [646, 292], [452, 340], [430, 250], [396, 170]]], [0.6, [[525, 100], [596, 150], [650, 215], [680, 285], [640, 296], [560, 152]]], [0.42, [[450, 336], [680, 278], [680, 322], [462, 378]]], [0.8, [[460, 376], [680, 320], [690, 440], [612, 492], [602, 524], [510, 524], [480, 450]]], [0.38, [[690, 436], [690, 490], [660, 566], [606, 656], [544, 744], [490, 795], [476, 795], [562, 652], [604, 520], [612, 490]]], [0.84, [[505, 520], [606, 520], [562, 654], [480, 795], [440, 795], [500, 682], [518, 600]]]],
};
const seamAt = (y) => { for (let i = 1; i < SEAM.length; i++) if (y <= SEAM[i][1]) { const [a, b] = [SEAM[i - 1], SEAM[i]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); } return SEAM.at(-1)[0]; };

function head(s, t) {
  const gild = t.tier, metal = gild >= 1 ? "gold" : "steel", trim = gild >= 2 ? "gold" : "steel", glow = gild === 0 ? "pale" : "gold", planes = { a: PLANES.a.map(([v, p]) => [v, P(p)]), b: PLANES.b.map(([v, p]) => [v, P(p)]) };
  const spot = (v, ramp) => (x, y) => s.dot(x, y, ramp, v), dark = (x, y) => s.ink(x, y);

  /* on top of the head, behind it */
  const crown = CROWNS[t.crown], top = Y(108), mid = OX + 1;
  if (crown === "Antenna") { s.line(mid, top + 4, mid, top - 13, 2.2, spot(0.55, "steel")); s.disc(mid, top - 15, 3.4, (x, y) => s.dot(x, y, glow, 1 - (y - top + 18) / 9)); }
  if (crown === "Twin aerials") for (const k of [-1, 1]) { s.line(mid + k * 12, top + 8, mid + k * 21, top - 13, 2, spot(0.55, "steel")); s.disc(mid + k * 21, top - 14, 2.8, (x, y) => s.dot(x, y, glow, 0.95 - (y - top + 16) / 12)); }
  if (crown === "Fin") s.poly([[mid - 13, top + 6], [mid - 7, top - 8], [mid + 15, top - 17], [mid + 9, top - 2], [mid + 14, top + 8]], (x, y) => s.dot(x, y, trim, 0.9 - (y - top + 17) / 34 - ((x + y) % 5 === 0 ? 0.35 : 0)));
  if (crown === "Horns") for (const k of [-1, 1]) s.poly([[mid + k * 13, top + 10], [mid + k * 25, top - 2], [mid + k * 27, top - 19], [mid + k * 36, top - 3], [mid + k * 31, top + 20]], (x, y) => s.dot(x, y, trim, 0.95 - (y - top + 19) / 46 - ((y | 0) % 6 === 0 ? 0.3 : 0)));
  if (crown === "Spikes") for (let k = -2; k <= 2; k++) s.poly([[mid + k * 11 - 5, top + 10 + Math.abs(k) * 4], [mid + k * 13, top - 15 + Math.abs(k) * 6], [mid + k * 11 + 5, top + 10 + Math.abs(k) * 4]], (x, y) => s.dot(x, y, trim, x < mid + k * 12 ? 0.85 : 0.45));
  if (crown === "Halo") { s.area(mid - 36, top - 22, mid + 36, top + 4, (x, y) => { const r = Math.hypot((x - mid) / 34, (y - top + 9) / 9); return r <= 1 && r >= 0.72; }, (x, y) => s.dot(x, y, "gold", 0.95 - (y - top + 18) / 40)); }
  if (crown === "Crown") {
    const p = [[mid - 28, top + 14], [mid - 33, top - 13], [mid - 18, top - 1], [mid - 13, top - 18], [mid, top - 4], [mid + 13, top - 18], [mid + 18, top - 1], [mid + 33, top - 13], [mid + 28, top + 14]];
    s.poly(p, (x, y) => s.dot(x, y, "gold", 0.98 - (y - top + 18) / 42 - (x > mid ? 0.12 : 0)));
    for (const [x, y] of [p[1], p[3], p[5], p[7]]) s.disc(x, y, 2.6, spot(1, "pale"));
  }

  /* ears */
  for (const k of [-1, 1]) {
    const e = OX + k * 49.5, y0 = Y(316), y1 = Y(486), h = y1 - y0, in_ = OX + k * 44;
    const slab = (w, f) => s.area(e - w / 2, y0, e + w / 2, y1, (x, y) => { const r = Math.abs(y - (y0 + y1) / 2) / (h / 2); return Math.abs(x - e) <= (w / 2) * (r > 0.8 ? 0.6 : 1); }, f);
    const kind = EARS[t.ears], shell = k < 0 ? t.left : t.right, ear = shell === "ivory" || shell === "pale" ? (gild === 4 ? "gold" : "steel") : shell;
    if (kind === "Bands") slab(9, (x, y) => { const b = Math.floor((y - y0) / 4.6) % 2; s.dot(x, y, b ? metal : ear, b ? 0.85 : 0.35); });
    if (kind === "Bolts") { slab(7, spot(0.35, ear)); for (const y of [y0 + 6, (y0 + y1) / 2, y1 - 6]) s.rect(e - 6, y - 2, 12, 4, (x, b) => s.dot(x, b, metal, 0.95 - (b - y + 2) * 0.17)); }
    if (kind === "Fins") for (let j = 0; j < 4; j++) s.poly([[in_, y0 + j * 8], [in_ + k * 15, y0 - 5 + j * 8], [in_ + k * 13, y0 + 1 + j * 8], [in_, y0 + 6 + j * 8]], spot(j % 2 ? 0.8 : 0.5, j % 2 ? metal : ear));
    if (kind === "Coils") for (let j = 0; j < 5; j++) s.area(e - 7, y0 + j * 6.4, e + 7, y0 + j * 6.4 + 5, (x, y) => Math.hypot((x - e) / 7, (y - y0 - j * 6.4 - 2.5) / 2.6) <= 1, (x, y) => s.dot(x, y, metal, 0.9 - (y - y0 - j * 6.4) * 0.15));
    if (kind === "Headphones") { s.disc(e, (y0 + y1) / 2, 13, (x, y) => s.dot(x, y, ear, 0.6 - (y - y0) / 70)); s.disc(e, (y0 + y1) / 2, 7.5, (x, y) => s.dot(x, y, metal, 0.9), 5); }
    if (kind === "Dials") { s.disc(e, (y0 + y1) / 2, 10, (x, y) => s.dot(x, y, metal, 0.85 - (y - y0) / 60)); s.disc(e, (y0 + y1) / 2, 6, dark); s.line(e, (y0 + y1) / 2, e + 4 * Math.cos(t.phase * 6.28), (y0 + y1) / 2 + 4 * Math.sin(t.phase * 6.28), 1, spot(1, glow)); }
    if (kind === "Vents") slab(10, (x, y) => { if (Math.floor(y - y0) % 5 < 2) s.ink(x, y); else s.dot(x, y, ear, 0.55); });
  }
  if (EARS[t.ears] === "Headphones") s.area(OX - 54, top - 14, OX + 54, Y(400), (x, y) => { const r = Math.hypot((x - OX) / 53, (y - Y(400)) / (Y(400) - top + 9)); return r <= 1 && r >= 0.93; }, (x, y) => s.dot(x, y, trim, 0.7));

  /* the skull, plane by plane */
  s.poly(SKULL, (x, y) => {
    const rx = (x + 0.5 - OX) / SCALE + 450, ry = (y + 0.5 - OY) / SCALE + 445, side = rx < seamAt(ry) ? "a" : "b", hit = planes[side].find(([, p]) => inside(p, x + 0.5, y + 0.5));
    let v = hit ? hit[0] : 0.4;
    // the same light on both shells: a shell that is light by itself keeps its shadows, a dark one its edges
    const ramp = side === "a" ? t.left : t.right;
    if (side === "b" && ramp !== "ivory" && ramp !== "pale") v = v * 0.72 + 0.04;
    if (side === "a" && (ramp === "ivory" || ramp === "pale")) v = 0.36 + v * 0.8;
    if (ramp === "gold") v = v * 0.95 + 0.1;
    s.dot(x, y, ramp, v + 0.1 * (0.5 - (ry - 104) / 684));
  });
  s.outline();
  /* the seam: the site's own curve, drawn in metal */
  const seam = gild === 0 ? "steel" : gild === 4 ? "cobalt" : "gold";
  for (let y = Math.ceil(Y(104)); y < Y(548); y++) { const x = X(seamAt((y - OY) / SCALE + 445)); s.dot(x - 1, y, seam, 0.95); s.dot(x, y, seam, 0.8); s.dot(x + 1, y, seam, 0.55); s.ink(x + 2, y); }

  /* marks on the shell */
  const mark = MARKS[t.mark], fine = gild >= 2 ? "gold" : "ivory";
  if (mark === "Scar") { s.line(X(560), Y(170), X(610), Y(300), 1, dark); for (let k = 0; k < 4; k++) s.line(X(556 + k * 14), Y(196 + k * 26), X(590 + k * 14), Y(188 + k * 26), 1, dark); }
  if (mark === "Rivets") for (const [x, y] of [[262, 300], [330, 170], [560, 180], [630, 300], [300, 590], [580, 600]]) { s.disc(X(x), Y(y), 1.6, spot(0.95, fine)); s.ink(X(x) + 1, Y(y) + 1); }
  if (mark === "Stripe") s.area(X(214), Y(196), X(672), Y(226), (x, y) => inside(SKULL, x, y), (x, y) => s.dot(x, y, fine, 0.85));
  if (mark === "Barcode") for (let k = 0; k < 11; k++) if ((t.id >> k) & 1 || k % 3 === 0) s.line(X(500) + k * 1.6, Y(196), X(500) + k * 1.6, Y(256), 1, dark);
  if (mark === "Sigma") for (const [a, b, c, e] of [[-5, -5, 5, -5], [-5, -5, 1, 0], [1, 0, -5, 5], [-5, 5, 5, 5]]) s.line(X(545) + a, Y(214) + b, X(545) + c, Y(214) + e, 1, (x, y) => (gild >= 3 || t.right === "coal" ? s.dot(x, y, "pale", 1) : s.ink(x, y)));
  if (mark === "Crack") { const z = [[250, 250], [286, 300], [262, 336], [306, 352], [280, 330], [330, 260]]; for (let k = 1; k < z.length; k++) s.line(X(z[k - 1][0]), Y(z[k - 1][1]), X(z[k][0]), Y(z[k][1]), 1, dark); }

  /* the round eye */
  const ex = X(352), ey = Y(412), eye = EYES[t.eye];
  s.disc(ex, ey, 14.5, dark); s.disc(ex, ey, 13, (x, y) => s.dot(x, y, t.left === "gold" ? "cobalt" : t.left, 0.62), 11.2); s.disc(ex, ey, 10.2, (x, y) => s.dot(x, y, "ink", 0.3), 9);
  const lit = (x, y) => s.dot(x, y, glow, 0.98 - Math.hypot(x - ex + 3, y - ey + 3) / 20);
  if (eye === "Ring") { s.disc(ex, ey, 8, lit); s.disc(ex + 1, ey + 1, 3.2, dark); }
  if (eye === "Target") { s.disc(ex, ey, 8.4, lit); s.disc(ex, ey, 6, dark); s.disc(ex, ey, 3.8, lit); s.disc(ex, ey, 1.4, dark); }
  if (eye === "Cross") { s.disc(ex, ey, 8.4, lit); s.rect(ex - 1.5, ey - 8, 3, 16, dark); s.rect(ex - 8, ey - 1.5, 16, 3, dark); }
  if (eye === "Gear") { s.area(ex - 10, ey - 10, ex + 10, ey + 10, (x, y) => Math.hypot(x - ex, y - ey) < 6.8 + 2.2 * Math.sign(Math.sin(Math.atan2(y - ey, x - ex) * 8)), lit); s.disc(ex, ey, 3, dark); }
  if (eye === "Diamond") { s.area(ex - 9, ey - 9, ex + 9, ey + 9, (x, y) => Math.abs(x - ex) + Math.abs(y - ey) < 9, lit); s.area(ex - 4, ey - 4, ex + 4, ey + 4, (x, y) => Math.abs(x - ex) + Math.abs(y - ey) < 3.4, dark); }
  if (eye === "Spiral") s.area(ex - 9, ey - 9, ex + 9, ey + 9, (x, y) => { const r = Math.hypot(x - ex, y - ey); return r < 8.8 && ((r / 4.6 - Math.atan2(y - ey, x - ex) / 6.283 + 2) % 1) < 0.52; }, lit);
  if (eye === "Hourglass") { s.disc(ex, ey, 8.4, dark); s.area(ex - 8, ey - 8, ex + 8, ey + 8, (x, y) => Math.abs(x - ex) < Math.abs(y - ey) * 0.95 + 0.6 && Math.hypot(x - ex, y - ey) < 8.4, lit); }
  if (eye === "Shutter") { s.disc(ex, ey, 8.4, lit); for (let k = 0; k < 4; k++) s.rect(ex - 8, ey - 6.5 + k * 4, 16, 1.4, (x, y) => { if (Math.hypot(x - ex, y - ey) < 8.6) s.ink(x, y); }); }
  s.dot(ex - 4, ey - 4, "ivory", 1); s.dot(ex - 3, ey - 4, "ivory", 1); s.dot(ex - 4, ey - 3, "ivory", 1);

  /* the other eye */
  const slit = SLITS[t.slit], sx = X(576), sy = Y(400), ray = (x, y) => s.dot(x, y, glow, 0.95 - Math.abs(y - sy) / 14);
  const lid = (p) => { s.poly(p.map(([x, y]) => [sx + x * 1.12 + (x > 0 ? 1 : -1), sy + y * 1.3 + (y > 0 ? 1.2 : -1.2)]), dark); s.poly(p.map(([x, y]) => [sx + x, sy + y]), ray); };
  if (slit === "Slit") { lid([[-14, 2], [2, -4], [12, -4], [15, 0], [12, 3], [-14, 3.5]]); s.rect(sx + 5, sy - 5, 2, 10, dark); }
  if (slit === "Visor") { s.rect(sx - 17, sy - 4, 33, 8, dark); s.rect(sx - 15, sy - 2, 29, 4, ray); }
  if (slit === "Closed") { s.line(sx - 14, sy + 1, sx + 13, sy - 1, 2, dark); for (let k = -1; k <= 1; k++) s.line(sx + k * 7, sy + 1, sx + k * 9, sy + 5, 1, dark); }
  if (slit === "Scowl") { lid([[-13, 5], [-13, 0], [14, -7], [14, 2], [2, 5]]); s.disc(sx + 1, sy, 2.2, dark); }
  if (slit === "Triple") for (let k = -1; k <= 1; k++) { s.rect(sx - 13, sy + k * 5 - 1.8, 26, 3.6, dark); s.rect(sx - 12, sy + k * 5 - 0.8, 24 - Math.abs(k) * 6, 1.8, ray); }
  if (slit === "Star") { s.disc(sx, sy, 9.5, dark); s.area(sx - 9, sy - 9, sx + 9, sy + 9, (x, y) => { const a = Math.abs(x - sx), b = Math.abs(y - sy); return Math.sqrt(a) + Math.sqrt(b) < 2.75; }, ray); }
  if (slit === "Wide") { lid([[-14, 0], [-6, -6], [8, -6], [15, 0], [8, 5], [-6, 5]]); s.disc(sx + 1, sy, 3.4, dark); s.dot(sx, sy - 2, "ivory", 1); }

  /* the mouth */
  const mouth = MOUTHS[t.mouth], mx = X(446), my = Y(626), bar = (x, y, w, h) => { s.rect(x, y, w, h, dark); };
  if (mouth === "Louvre") for (let k = 0; k < 5; k++) { const w = 45 - k * 3; bar(mx - w / 2, my - 15 + k * 7, w, 3.4); }
  if (mouth === "Grille") { bar(mx - 21, my - 13, 42, 25); for (let k = 0; k < 7; k++) s.rect(mx - 18 + k * 5.6, my - 11, 2.4, 21, (x, y) => s.dot(x, y, metal, 0.85 - (y - my + 11) / 40)); }
  if (mouth === "Teeth") { bar(mx - 21, my - 9, 42, 18); for (let k = 0; k < 6; k++) { s.rect(mx - 19 + k * 6.6, my - 7, 5, 6, spot(k === t.id % 6 && gild ? 0.85 : 0.95, k === t.id % 6 && gild ? "gold" : "ivory")); s.rect(mx - 19 + k * 6.6, my + 1, 5, 6, spot(0.75, "ivory")); } }
  if (mouth === "Speaker") for (let j = 0; j < 5; j++) for (let k = 0; k < 9 - (j % 2); k++) s.disc(mx - 20 + (j % 2) * 2.5 + k * 5, my - 13 + j * 6, 1.7, dark);
  if (mouth === "Sigmoid") { bar(mx - 21, my - 13, 42, 26); for (let x = -19; x <= 19; x++) { const y = my + 9 - 18 / (1 + Math.exp(-x / 4)); s.dot(mx + x, y, glow, 1); s.dot(mx + x, y + 1, glow, 0.75); if (x % 5 === 0) s.dot(mx + x, my + 11, "steel", 0.6); } }
  if (mouth === "Zigzag") for (let k = 0; k < 7; k++) s.line(mx - 21 + k * 6, my + (k % 2 ? -5 : 5), mx - 15 + k * 6, my + (k % 2 ? 5 : -5), 2.6, dark);
  if (mouth === "Smirk") { for (let x = -20; x <= 21; x++) { const y = my + 3 - 9 / (1 + Math.exp(-(x - 7) / 3)); s.rect(mx + x, y, 1, 4, dark); } s.rect(mx - 8, my + 9, 14, 2, dark); }
  if (t.flip) s.flip();
}

/* ---------------- the frame ---------------- */
// Five wide, seven high; each row is one letter of base 32 (0-9, A-V).
const FONT = {
  A: "EHHVHHH", B: "UHHUHHU", C: "EHGGGHE", D: "UHHHHHU", E: "VGGUGGV", F: "VGGUGGG", G: "EHGNHHE", H: "HHHVHHH", I: "E44444E", J: "72222IC", K: "HIKOKIH", L: "GGGGGGV", M: "HRLLHHH", N: "HPPLJJH", O: "EHHHHHE", P: "UHHUGGG", Q: "EHHHLID", R: "UHHUKIH", S: "FGGE11U", T: "V444444", U: "HHHHHHE", V: "HHHHHA4", W: "HHHLLRH", X: "HHA4AHH", Y: "HHA4444", Z: "V1248GV",
  0: "EHJLPHE", 1: "4C4444E", 2: "EH1248V", 3: "V24211U", 4: "26AIV22", 5: "VGU11HE", 6: "68GUHHE", 7: "V124888", 8: "EHHEHHE", 9: "EHHF12C", "-": "000V000", "#": "AAVAVAA", " ": "0000000",
};
const wide = (text) => text.length * 6 - 1;
function write(s, text, x, y, paint) { [...text.toUpperCase()].forEach((c, i) => [...(FONT[c] || FONT[" "])].forEach((r, j) => { const bits = parseInt(r, 32); for (let k = 0; k < 5; k++) if ((bits >> (4 - k)) & 1) paint(x + i * 6 + k, y + j); })); }

function frame(s, t) {
  const tier = t.tier, rim = ["steel", "cobalt", "cobalt", "gold", "gold"][tier], thick = 7;
  const cut = (x, y, n) => Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y) < n; // corners cut off in steps, as everything on this site
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (cut(x, y, 6)) continue;
    const e = Math.min(x, W - 1 - x, y, H - 1 - y), open = x >= X0 - 1 && x <= X1 + 1 && y >= Y0 - 1 && y <= Y1 + 1 && !(Math.min(x - X0, X1 - x) + Math.min(y - Y0, Y1 - y) < 5);
    if (open) continue;
    if (e < 1 || cut(x, y, 8)) { s.ink(x, y); continue; }
    if (tier === 2 && (e === 3 || e === 4)) { s.dot(x, y, "gold", 0.95 - (x + y) / (W + H) * 0.4); continue; }
    if (e < thick || (y > Y1 && y < Y1 + 5)) { const lamp = 0.72 - (x + y) / (W + H) * 0.55 + (e < 2 ? 0.25 : e > thick - 2 ? -0.22 : 0); s.dot(x, y, rim, tier === 4 && (x * 2 + y * 3) % 23 < 2 ? 1 : lamp); }
    else if (tier === 4 && (e === thick || y === Y1 + 5 || y === Y1 + 7)) s.dot(x, y, "gold", 0.95);
    else s.dot(x, y, tier === 4 ? "gold" : "ink", tier === 4 ? 0.05 : 0.22);
  }
  // a dark lip, so the window lies deeper than the frame
  for (let y = Y0 - 1; y <= Y1 + 1; y++) for (let x = X0 - 1; x <= X1 + 1; x++) if ((x < X0 || x > X1 || y < Y0 || y > Y1)) s.ink(x, y);
  if (tier >= 2) for (const [cx, cy] of [[8, 8], [W - 9, 8], [8, H - 9], [W - 9, H - 9]]) { s.area(cx - 7, cy - 7, cx + 7, cy + 7, (x, y) => Math.abs(x - cx - 0.5) + Math.abs(y - cy - 0.5) < 7, (x, y) => s.dot(x, y, "gold", 0.95 - (y - cy + 7) / 18)); s.area(cx - 3, cy - 3, cx + 3, cy + 3, (x, y) => Math.abs(x - cx - 0.5) + Math.abs(y - cy - 0.5) < 3, (x, y) => s.dot(x, y, tier === 4 ? "cobalt" : tier === 3 ? "crimson" : "ink", 0.75 - (y - cy) / 12)); }
  if (tier === 4) for (let y = 24; y < Y1 - 6; y += 14) for (const x of [3, W - 4]) s.disc(x + 0.5, y, 1.7, (a, b) => s.dot(a, b, "pale", 1));

  /* the plate: name, tier, number */
  const light = (x, y) => s.dot(x, y, tier === 4 ? "gold" : "ivory", tier === 4 ? 0.9 : 0.95), metal = (x, y) => s.dot(x, y, tier >= 2 ? "gold" : tier === 1 ? "sky" : "steel", tier ? 0.85 : 1);
  const words = wide(t.name) <= W - 22 ? [t.name] : [t.name.slice(0, t.name.lastIndexOf(" ")), t.name.slice(t.name.lastIndexOf(" ") + 1)];
  words.forEach((w, i) => write(s, w, Math.round((W - wide(w)) / 2), (words.length > 1 ? 178 : 183) + i * 10, light));
  write(s, TIERS[tier].name, 13, 202, metal);
  const no = `#${t.id}`;
  write(s, no, W - 13 - wide(no), 202, metal);
}

/* ---------------- a whole card ---------------- */
/** The three sheets of a card, back to front. The head may reach over the frame, which is what makes it stand out. */
export function layers(id) {
  const t = deck()[id], out = {};
  for (const [name, draw] of [["world", world], ["frame", frame], ["head", head]]) { const s = sheet(); draw(s, t); out[name] = s; }
  return out;
}
/** One flat picture, as wallets show it. */
export function flat(id) {
  const { world: a, frame: b, head: c } = layers(id), px = new Uint8ClampedArray(a.px);
  for (const s of [b, c]) for (let i = 0; i < W * H; i++) if (s.px[i * 4 + 3]) for (let k = 0; k < 4; k++) px[i * 4 + k] = s.px[i * 4 + k];
  return px;
}

/* ---------------- the other side ---------------- */
/** What a card looks like from behind: his curve, over and over, and his sign. */
export function rear() {
  const s = sheet(), cx = W / 2, cy = H / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y) < 6) continue;
    const e = Math.min(x, W - 1 - x, y, H - 1 - y);
    if (e < 1 || Math.min(x, W - 1 - x) + Math.min(y, H - 1 - y) < 8) s.ink(x, y);
    else if (e < 6) s.dot(x, y, "gold", 0.9 - ((x + y) / (W + H)) * 0.5 + (e < 2 ? 0.15 : 0));
    else if (e < 8) s.ink(x, y);
    else { const w = (x + 34 / (1 + Math.exp(-(((y + 400) % 56) - 28) / 5))) % 17; s.dot(x, y, "cobalt", w < 3 ? 0.62 : 0.3 - Math.hypot(x - cx, y - cy) / 700); }
  }
  s.area(cx - 52, cy - 52, cx + 52, cy + 52, (x, y) => Math.abs(x - cx) + Math.abs(y - cy) < 52, (x, y) => s.ink(x, y));
  s.area(cx - 50, cy - 50, cx + 50, cy + 50, (x, y) => { const d = Math.abs(x - cx) + Math.abs(y - cy); return d < 50 && d > 45; }, (x, y) => s.dot(x, y, "gold", 0.95 - (y - cy + 50) / 160));
  const gold = (x, y) => s.dot(x, y, "gold", 0.98 - (y - cy + 22) / 80); // a capital sigma, cut from one bar
  s.rect(cx - 17, cy - 22, 34, 7, gold); s.rect(cx - 17, cy + 15, 34, 7, gold); s.rect(cx + 11, cy - 22, 6, 12, gold); s.rect(cx + 11, cy + 10, 6, 12, gold);
  s.poly([[cx - 17, cy - 17], [cx - 7, cy - 17], [cx + 8, cy], [cx - 7, cy + 17], [cx - 17, cy + 17], [cx - 3, cy]], gold);
  return s;
}
