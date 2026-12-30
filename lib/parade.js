// What the announcements on X look like: a card on a stage that gets louder with its rarity.
// Common, Uncommon and Rare are still pictures. Epic and Legendary move.
import sharp from "sharp";
import { H, W, flat, tierOf } from "../src/card.js";

const PW = 200, PH = 250, X0 = (PW - W) / 2, Y0 = (PH - H) / 2, CX = PW / 2, CY = PH / 2;
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const STAGE = [["#0b1230", "#101a42"], ["#0a1a3d", "#123a78"], ["#170b3f", "#2a1a78"], ["#3a0f06", "#c25a06"], ["#5a2c00", "#ffc21a"]].map((c) => c.map(hex));
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((n) => (n + 0.5) / 16);
const chance = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** One picture, PW by PH, as RGBA. `k` runs from 0 to 1 over the loop. */
function frame(id, card, k) {
  const tier = tierOf(id), [dark, light] = STAGE[tier], px = new Uint8Array(PW * PH * 4);
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= PW || y >= PH) return; const i = (y * PW + x) * 4; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255; };
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const dx = x + 0.5 - CX, dy = y + 0.5 - CY, far = Math.hypot(dx, dy) / 160;
    let v = 0.55 - far * 0.5; // a glow behind the card
    if (tier === 1) v = (x + y) % 24 < 12 ? 0.6 - far * 0.4 : 0.1;
    if (tier === 2) v = 0.75 - far * 0.8 + 0.2 * Math.sin(far * 40);
    if (tier >= 3) v = (((Math.atan2(dy, dx) / (2 * Math.PI) + 1 + k / 12) * 12) % 1 < 0.5 ? 1.1 : 0.25) - far * 0.35;
    put(x, y, v > BAYER[(y % 4) * 4 + (x % 4)] ? light : dark);
  }
  const spark = (x, y, r, c) => { for (let d = -r; d <= r; d++) { put(x + d, y, c); put(x, y + d, c); } };
  for (let i = 0; i < [0, 0, 26, 34, 60][tier]; i++) {
    const x = Math.floor(chance(i * 3 + id) * PW), fall = tier === 4 ? k : 0, y = Math.floor(((chance(i * 3 + 1 + id) + fall) % 1) * PH), blink = (chance(i * 3 + 2 + id) + k) % 1;
    if (tier === 4 && i % 2) { const c = [[255, 255, 255], [77, 125, 255], [255, 225, 74]][i % 3], tall = blink < 0.5 ? 4 : 2; for (let a = 0; a < 3; a++) for (let b = 0; b < tall; b++) put(x + a, y + b, c); } else if (tier === 2 || blink < 0.6) spark(x, y, blink < 0.3 ? 2 : 1, [255, 246, 205]);
  }
  const sweep = tier >= 3 ? -60 + k * (W + H + 120) : -999; // a band of light runs over the card
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    if (!card[i + 3]) continue;
    const d = Math.abs(x + y * 0.6 - sweep), glow = d < 9 ? 0.6 : d < 16 && (x + y) % 2 ? 0.35 : 0;
    put(X0 + x, Y0 + y, [0, 1, 2].map((c) => Math.round(card[i + c] + (255 - card[i + c]) * glow)));
  }
  const edge = [null, [77, 125, 255], [147, 130, 255], k % 0.25 < 0.125 ? [255, 200, 40] : [255, 120, 20], k % 0.25 < 0.125 ? [255, 255, 255] : [255, 214, 40]][tier];
  if (edge) for (let t = 0; t < (tier >= 3 ? 4 : 2); t++) { for (let x = t; x < PW - t; x++) { put(x, t, edge); put(x, PH - 1 - t, edge); } for (let y = t; y < PH - t; y++) { put(t, y, edge); put(PW - 1 - t, y, edge); } }
  return px;
}

/** The picture for a post. `still` asks for one that does not move. */
export async function poster(id, still = false) {
  const card = flat(id);
  if (still || tierOf(id) < 3) return { data: await sharp(frame(id, card, 0.3), { raw: { width: PW, height: PH, channels: 4 } }).resize(PW * 5, PH * 5, { kernel: "nearest" }).png({ palette: true, compressionLevel: 9 }).toBuffer(), type: "image/png", category: "tweet_image" };
  const N = 16, Z = 3, big = Buffer.alloc(PW * PH * Z * Z * 4 * N);
  for (let n = 0; n < N; n++) {
    const px = frame(id, card, n / N), row = Buffer.alloc(PW * Z * 4);
    for (let y = 0; y < PH; y++) {
      for (let x = 0; x < PW; x++) for (let z = 0; z < Z; z++) row.set(px.subarray((y * PW + x) * 4, (y * PW + x) * 4 + 4), (x * Z + z) * 4);
      for (let z = 0; z < Z; z++) row.copy(big, ((n * PH + y) * Z + z) * PW * Z * 4);
    }
  }
  return { data: await sharp(big, { raw: { width: PW * Z, height: PH * Z * N, channels: 4, pageHeight: PH * Z }, limitInputPixels: false }).gif({ loop: 0, delay: Array(N).fill(80), dither: 0, effort: 4 }).toBuffer(), type: "image/gif", category: "tweet_gif" };
}
