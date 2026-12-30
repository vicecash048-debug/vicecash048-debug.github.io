// Getaway: simulation and drawing. No DOM here, so the same code runs in the page and in the video renderer.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const hash = (i) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export const SEG = 200, DRAW = 120, VMAX = 12000;
const ROAD = 2000, CAMH = 1000, CAMD = 0.84, PLAYER_Z = CAMH * CAMD;
export const LANES = [-0.66, 0, 0.66];
const METER = 216;

const INK = "#17120f", PAPER = "#f4e3cb", GOLD = "#f7b944", ORANGE = "#ff6b3d";

const ease = (i) => clamp((i - 60) / 260, 0, 1);
export const curveAt = (i) => ease(i) * (2.5 * Math.sin(i * 0.013) + 1.7 * Math.sin(i * 0.031 + 2));
const hillAt = (i) => ease(i) * (1100 * Math.sin(i * 0.014) + 520 * Math.sin(i * 0.039 + 1));

export function createGame(seed = 1) {
  let r = seed >>> 0;
  const random = () => { r = (r + 0x6d2b79f5) >>> 0; let t = r; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return {
    random, t: 0, pos: 0, v: VMAX * 0.8, x: 0, steer: 0, gap: 70, cash: 0, best: 0,
    mult: 1, density: 1, theme: 0, themeTo: 0, flash: 0, inv: 0, shake: 0, over: false,
    objs: [], notes: [], events: [], nextRow: 26000, nextGate: 13, gateZ: -1e9, hits: 0, passed: 0,
  };
}

const note = (g, text, color) => { g.notes.push({ text, color, t: 0 }); if (g.notes.length > 2) g.notes.shift(); };

export function update(g, input, dt) {
  if (g.over) return;
  g.t += dt;
  const seg = Math.floor((g.pos + PLAYER_Z) / SEG), k = g.v / VMAX;
  g.steer = lerp(g.steer, input, 1 - Math.exp(-dt * 11));
  g.x += g.steer * dt * 2.15 * (0.35 + 0.65 * k);
  g.x -= curveAt(seg) * dt * 0.115 * k * k;
  g.x = clamp(g.x, -1.35, 1.35);
  const off = Math.abs(g.x) > 1.02;
  const target = off ? VMAX * 0.5 : VMAX;
  g.v += clamp(target - g.v, -VMAX * 0.9 * dt, VMAX * (g.v < VMAX * 0.6 ? 0.5 : 0.22) * dt);
  g.pos += g.v * dt;
  g.inv = Math.max(0, g.inv - dt);
  g.shake = Math.max(0, g.shake - dt * 2.4);
  g.flash = Math.max(0, g.flash - dt * 3);
  g.theme += clamp(g.themeTo - g.theme, -dt * 2.5, dt * 2.5);

  const far = g.pos + DRAW * SEG;
  if (g.t > g.nextGate) {
    g.objs.push({ kind: "gate", z: far, x: 0, v: 0 });
    g.gateZ = far; g.nextGate = g.t + 26; g.nextRow = Math.max(g.nextRow, far + 3600);
  }
  while (far > g.nextRow) {
    const z = g.nextRow, hard = clamp(g.t / 90, 0, 1);
    const lanes = [0, 1, 2].sort(() => g.random() - 0.5);
    const n = g.random() < 0.28 + hard * 0.34 ? 2 : 1, v = VMAX * (0.4 + g.random() * 0.08);
    for (let i = 0; i < n; i++) g.objs.push({ kind: "car", z: z + i * 260, x: LANES[lanes[i]] + (g.random() - 0.5) * 0.08, v, look: Math.floor(g.random() * 4) });
    if (g.random() < 0.72) for (let i = 0; i < 5; i++) g.objs.push({ kind: "cash", z: z + 2600 + i * 620, x: LANES[lanes[2]], v: 0 });
    g.nextRow = z + lerp(14500, 8200, hard) / g.density;
  }

  const me = g.pos + PLAYER_Z;
  for (const o of g.objs) {
    const before = o.z - (me - g.v * dt);
    o.z += o.v * dt;
    const dz = o.z - me, dx = Math.abs(o.x - g.x);
    if (o.kind === "car" && !g.inv && Math.abs(dz) < 330 && dx < 0.37) {
      g.v *= 0.45; g.gap -= 17; g.inv = 1.3; g.shake = 1; g.hits++; o.v = VMAX * 0.62; o.z += 500;
      note(g, "CRASH", ORANGE); g.events.push(["crash", g.t]);
    } else if (o.kind === "car" && !o.done && before > 0 && dz <= 0) {
      o.done = true; g.passed++;
      if (dx < 0.56 && !g.inv) { const c = 25 * g.mult; g.cash += c; g.gap += 1; note(g, `CLOSE CALL +$${c}`, PAPER); g.events.push(["close", g.t]); }
    } else if (o.kind === "cash" && !o.done && Math.abs(dz) < 330 && dx < 0.36) {
      o.done = o.gone = true; g.cash += 50 * g.mult; g.gap += 0.55; g.events.push(["cash", g.t]);
    } else if (o.kind === "gate" && !o.done && dz <= 0) {
      o.done = true; g.flash = 1;
      if (g.x < 0) { g.mult = 2; g.density = 1.32; g.themeTo = 1; note(g, "DOUBLE CASH, MORE TRAFFIC", GOLD); }
      else { g.mult = 1; g.density = 0.8; g.themeTo = 0; g.gap += 24; note(g, "YOU LOST SOME OF THEM", GOLD); }
      g.events.push(["gate", g.t]);
    }
  }
  g.objs = g.objs.filter((o) => !o.gone && o.z > g.pos - 200);
  for (const n of g.notes) n.t += dt;
  g.notes = g.notes.filter((n) => n.t < 1.15);
  g.gap = clamp(g.gap + (g.v / VMAX - (0.95 + g.t * 0.0013)) * 9 * dt, 0, 100);
  if (g.gap <= 0) { g.over = true; g.events.push(["busted", g.t]); }
}

/* ---------- drawing ---------- */

function poly(c, pts, fill) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = fill; c.fill(); }
function round(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); }

function carArt(c, { body, dark, light, glass = "#141a1f", low = false, police = false, van = false, plate = "" }) {
  const roof = van ? 14 : low ? 62 : 44, belt = low ? 108 : 104;
  round(c, 34, 168, 52, 48, 10, "#0b0908"); round(c, 234, 168, 52, 48, 10, "#0b0908");
  poly(c, van ? [[58, belt], [70, roof], [250, roof], [262, belt]] : [[62, belt + 4], [98, roof], [222, roof], [258, belt + 4]], dark);
  poly(c, van ? [[78, belt - 14], [86, roof + 14], [234, roof + 14], [242, belt - 14]] : [[80, belt], [106, roof + 9], [214, roof + 9], [240, belt]], glass);
  poly(c, [[112, belt - 2], [128, roof + 10], [150, roof + 10], [136, belt - 2]], "rgba(255,220,180,.13)");
  c.beginPath(); c.moveTo(30, 198); c.lineTo(28, 136); c.quadraticCurveTo(34, belt, 64, belt); c.lineTo(256, belt); c.quadraticCurveTo(286, belt, 292, 136); c.lineTo(290, 198); c.closePath(); c.fillStyle = body; c.fill();
  poly(c, [[58, belt], [262, belt], [272, belt + 9], [48, belt + 9]], light);
  poly(c, [[29, 164], [291, 164], [290, 200], [30, 200]], dark);
  if (low) { round(c, 40, belt - 15, 240, 10, 4, dark); poly(c, [[66, belt - 6], [78, belt - 6], [76, belt + 4], [68, belt + 4]], dark); poly(c, [[242, belt - 6], [254, belt - 6], [252, belt + 4], [244, belt + 4]], dark); }
  for (const x of [40, 206]) { round(c, x, 130, 74, 24, 5, "#3a0d0a"); round(c, x + 4, 134, 30, 16, 3, "#ff4a2e"); round(c, x + 39, 134, 30, 16, 3, "#ff7a3a"); }
  if (plate) { round(c, 122, 170, 76, 24, 4, PAPER); c.fillStyle = INK; c.font = "20px Anton, Impact, sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText(plate, 160, 190); }
  else round(c, 132, 172, 56, 18, 3, "#d8c9b0");
  for (const x of [70, 232]) { round(c, x, 192, 18, 9, 4, "#0b0908"); }
  if (police) { round(c, 96, roof - 15, 128, 15, 5, "#0e0c0b"); }
}
function policeFront(c) {
  round(c, 34, 166, 52, 50, 10, "#0b0908"); round(c, 234, 166, 52, 50, 10, "#0b0908");
  poly(c, [[60, 108], [94, 42], [226, 42], [260, 108]], "#15171b"); poly(c, [[78, 104], [104, 52], [216, 52], [242, 104]], "#26343f");
  c.beginPath(); c.moveTo(30, 198); c.lineTo(28, 138); c.quadraticCurveTo(34, 106, 64, 106); c.lineTo(256, 106); c.quadraticCurveTo(286, 106, 292, 138); c.lineTo(290, 198); c.closePath(); c.fillStyle = "#e9e4da"; c.fill();
  poly(c, [[29, 162], [291, 162], [290, 200], [30, 200]], "#1b1d21"); round(c, 104, 142, 112, 32, 5, "#101114");
  for (const x of [40, 220]) { round(c, x, 134, 60, 28, 8, "#fff6d8"); }
}
function palmArt(c, rim) {
  c.lineCap = "round"; c.strokeStyle = "#1d130f"; c.lineWidth = 13; c.beginPath(); c.moveTo(150, 598); c.quadraticCurveTo(128, 340, 168, 128); c.stroke();
  if (rim) { c.strokeStyle = rim; c.lineWidth = 3; c.beginPath(); c.moveTo(156, 598); c.quadraticCurveTo(134, 340, 174, 128); c.stroke(); }
  const top = [168, 122];
  for (const [ex, ey, b] of [[20, 150, -70], [2, 84, -74], [52, 24, -52], [122, 2, -30], [214, 0, -30], [286, 30, -48], [318, 92, -70], [298, 168, -66], [70, 206, -40], [252, 214, -40]]) {
    const mx = (top[0] + ex) / 2, my = (top[1] + ey) / 2 + b, tx = ex - top[0], ty = ey - top[1], l = Math.hypot(tx, ty), nx = -ty / l, ny = tx / l;
    c.beginPath(); c.moveTo(...top); c.quadraticCurveTo(mx, my, ex, ey); c.quadraticCurveTo(mx + nx * 26, my + 40 + ny * 10, ...top); c.closePath(); c.fillStyle = "#1a1512"; c.fill();
    if (rim) { c.strokeStyle = rim; c.lineWidth = 2.4; c.beginPath(); c.moveTo(...top); c.quadraticCurveTo(mx, my, ex, ey); c.stroke(); }
  }
}
function lampArt(c, glow) {
  c.strokeStyle = "#171210"; c.lineWidth = 8; c.lineCap = "round"; c.beginPath(); c.moveTo(150, 598); c.lineTo(150, 60); c.quadraticCurveTo(150, 24, 110, 24); c.lineTo(48, 24); c.stroke();
  const g = c.createRadialGradient(56, 36, 2, 56, 36, 60); g.addColorStop(0, `rgba(255,226,160,${glow})`); g.addColorStop(1, "rgba(255,200,120,0)"); c.fillStyle = g; c.fillRect(-10, -30, 132, 132);
  round(c, 30, 24, 52, 11, 5, "#ffe9b8");
}
function towerArt(c, s, night) {
  const w = 300, h = 600, top = 30 + hash(s) * 190;
  c.fillStyle = night ? ["#141b2c", "#1b2036", "#221a33"][s % 3] : ["#4a2730", "#5a2f33", "#3b2430"][s % 3]; c.fillRect(20, top, w - 40, h - top);
  if (s % 2) c.fillRect(90, top - 34, w - 180, 36);
  c.fillStyle = night ? "rgba(90,130,220,.22)" : "rgba(255,150,80,.25)"; c.fillRect(s % 2 ? 20 : w - 32, top, 12, h - top);
  for (let y = top + 22, j = 0; y < h - 60; y += 34, j++) for (let x = 46, i = 0; x < w - 60; x += 34, i++) { const q = hash(s * 977 + j * 31 + i * 7); if (q < (night ? 0.55 : 0.32)) { c.fillStyle = q < 0.08 ? "#7fd6e8" : q < 0.3 ? "#ffd27a" : "#ffb35a"; c.globalAlpha = 0.5 + q; c.fillRect(x, y, 15, 19); } }
  c.globalAlpha = 1; round(c, 44, h - 46, w - 88, 30, 4, night ? "#ff5a7a" : "#f7b944"); c.fillStyle = INK; c.font = "22px Anton, Impact, sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText(["24/7", "PAWN", "DINER", "GARAGE", "MOTEL"][s % 5], w / 2, h - 23);
}
function bagArt(c) {
  c.beginPath(); c.moveTo(60, 40); c.quadraticCurveTo(4, 84, 14, 136); c.quadraticCurveTo(20, 160, 80, 160); c.quadraticCurveTo(140, 160, 146, 136); c.quadraticCurveTo(156, 84, 100, 40); c.closePath(); c.fillStyle = GOLD; c.fill();
  c.beginPath(); c.moveTo(60, 40); c.quadraticCurveTo(4, 84, 14, 136); c.quadraticCurveTo(18, 152, 44, 157); c.quadraticCurveTo(24, 96, 74, 40); c.closePath(); c.fillStyle = "#ffdf92"; c.fill();
  poly(c, [[50, 12], [64, 24], [80, 8], [96, 24], [110, 12], [100, 42], [60, 42]], "#c9872a"); c.fillStyle = INK; c.font = "76px Anton, Impact, sans-serif"; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText("$", 80, 136);
}
function gateArt(c) {
  for (const x of [10, 990]) { c.fillStyle = "#1a1715"; c.fillRect(x - 10 + (x > 500 ? 0 : 0), 60, 20, 540); }
  c.fillStyle = "#1a1715"; c.fillRect(0, 60, 1000, 16);
  const side = (x, letter, l1, l2, col) => {
    round(c, x, 20, 470, 210, 12, "#0f4a45"); c.strokeStyle = PAPER; c.lineWidth = 6; c.beginPath(); c.roundRect(x + 10, 30, 450, 190, 8); c.stroke();
    c.textBaseline = "alphabetic"; c.textAlign = "left"; c.fillStyle = col; c.font = "150px Anton, Impact, sans-serif"; c.fillText(letter, x + 34, 182);
    c.fillStyle = PAPER; c.font = "58px Anton, Impact, sans-serif"; c.fillText(l1, x + 136, 112); c.fillText(l2, x + 136, 184);
  };
  side(16, "A", "DOUBLE CASH", "MORE TRAFFIC", GOLD); side(514, "B", "LOSE THEM", "FEWER CARS", GOLD);
}
function skylineArt(c, w, h, night) {
  for (let i = 0, x = 0; x < w; i++) {
    const bw = 34 + hash(i + 5) * 62, bh = (0.25 + hash(i + 91) * 0.62) * h; if (x + bw > w) break;
    c.fillStyle = night ? "#111a30" : i % 2 ? "#7a3f3a" : "#6a343a"; c.fillRect(x, h - bh, bw, bh); if (hash(i + 7) > 0.7) c.fillRect(x + bw / 2 - 2, h - bh - 26, 4, 28);
    for (let y = h - bh + 10; y < h - 8; y += 13) for (let q = x + 7; q < x + bw - 8; q += 12) if (hash(((q * 13) | 0) + ((y * 7) | 0)) < 0.24) { c.fillStyle = night ? "rgba(255,210,122,.75)" : "rgba(255,196,120,.6)"; c.fillRect(q, y, 4, 6); }
    x += bw + (hash(i + 33) > 0.6 ? 12 : 0);
  }
}

export function makeArt(canvas) {
  const make = (w, h, draw) => { const k = canvas(w, h); draw(k.getContext("2d")); return k; };
  return {
    player: make(320, 220, (c) => carArt(c, { body: "#e8412a", dark: "#8f1f16", light: "#ff8a5a", low: true, plate: "VICE" })),
    cars: [
      { body: "#2f7f86", dark: "#17474c", light: "#6fc0c2" }, { body: "#e6d3ae", dark: "#9a8560", light: "#fff2d6", van: true },
      { body: "#4c4a78", dark: "#2a2946", light: "#8582c0" }, { body: "#d99a2b", dark: "#8a5a12", light: "#ffd27a" },
    ].map((o) => make(320, 220, (c) => carArt(c, o))),
    police: make(320, 220, policeFront),
    palm: [make(330, 600, (c) => palmArt(c, "#ff9a56")), make(330, 600, (c) => palmArt(c, "#3b5fa8"))],
    lamp: [make(170, 600, (c) => { c.translate(10, 0); lampArt(c, 0.35); }), make(170, 600, (c) => { c.translate(10, 0); lampArt(c, 0.95); })],
    towers: [0, 1].map((n) => [0, 1, 2, 3, 4, 5].map((s) => make(300, 600, (c) => towerArt(c, s, n)))),
    bag: make(160, 164, bagArt),
    gate: make(1000, 600, gateArt),
    skyline: [0, 1].map((n) => make(1400, 170, (c) => skylineArt(c, 1400, 170, n))),
  };
}

const PAL = [
  { sky0: [20, 62, 70], sky1: [244, 150, 84], sky2: [255, 206, 140], fog: [226, 142, 92], land: [[104, 62, 44], [96, 56, 40]], road: [[58, 48, 46], [54, 45, 43]], edge: [[244, 227, 203], [214, 84, 48]], line: [250, 226, 180], sun: [255, 240, 200] },
  { sky0: [6, 10, 26], sky1: [30, 38, 84], sky2: [92, 60, 116], fog: [38, 40, 78], land: [[26, 28, 46], [22, 24, 40]], road: [[34, 36, 50], [30, 32, 46]], edge: [[190, 200, 230], [60, 80, 160]], line: [226, 214, 180], sun: [214, 224, 255] },
];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export function render(c, W, H, g, art, opt = {}) {
  const T = g.theme, night = g.themeTo > 0.5 ? 1 : 0, P = {};
  for (const k of ["sky0", "sky1", "sky2", "fog", "line", "sun"]) P[k] = mix(PAL[0][k], PAL[1][k], T);
  const two = (k) => [0, 1].map((i) => mix(PAL[0][k][i], PAL[1][k][i], T)), land = two("land"), road = two("road"), edge = two("edge");
  const S = Math.min(W * 0.31, H * 0.42), HY = H * 0.43, V = H * (W > H ? 0.42 : 0.38), sh = opt.calm ? 0 : g.shake, px1 = opt.px ?? 1;

  c.save();
  if (sh) c.translate(Math.sin(g.t * 90) * sh * W * 0.012, Math.cos(g.t * 77) * sh * H * 0.006);
  const base = Math.floor(g.pos / SEG), frac = (g.pos - base * SEG) / SEG;
  const me = (g.pos + PLAYER_Z) / SEG, mi = Math.floor(me), camY = CAMH + lerp(hillAt(mi), hillAt(mi + 1), me - mi), camX = g.x * 0.82 * ROAD;

  // sky
  const sky = c.createLinearGradient(0, 0, 0, HY + H * 0.08); sky.addColorStop(0, rgb(P.sky0)); sky.addColorStop(0.66, rgb(P.sky1)); sky.addColorStop(1, rgb(P.sky2));
  c.fillStyle = sky; c.fillRect(-40, -40, W + 80, H + 80);
  let turn = 0; for (let i = 0; i < 40; i++) turn += curveAt(base + i); g.pan = lerp(g.pan ?? 0, turn, 0.08); g.drift = (g.drift ?? 0) + curveAt(base) * (g.v / VMAX) * 0.35;
  const sunX = W * 0.5 - g.pan * S * 0.006, sunR = S * 0.44; c.fillStyle = rgb(P.sun, 0.22); c.beginPath(); c.arc(sunX, HY - sunR * 0.55, sunR * 1.35, 0, TAU); c.fill();
  c.fillStyle = rgb(P.sun); c.beginPath(); c.arc(sunX, HY - sunR * 0.55, sunR * (1 - T * 0.45), 0, TAU); c.fill();
  const sk = art.skyline, kh = S * 0.62, kw = kh * (1400 / 170) * 0.72, off = (((g.drift * S * 0.01) % kw) + kw) % kw;
  for (const [n, a] of [[0, 1 - T], [1, T]]) if (a > 0.01) { c.globalAlpha = a; for (let x = -off; x < W + 40; x += kw) c.drawImage(sk[n], x, HY - kh + H * 0.012, kw + 1, kh); }
  c.globalAlpha = 1; c.fillStyle = rgb(P.fog); c.fillRect(-40, HY, W + 80, H);

  // road, far to near
  const X = [], Y = [], K = []; let x = 0, dx = -curveAt(base) * frac;
  for (let n = 0; n <= DRAW; n++) {
    const i = base + n, z = Math.max(i * SEG - g.pos, 70), s = CAMD / z;
    X[n] = W / 2 + s * (x - camX) * S; Y[n] = HY - s * (hillAt(i) - camY) * V; K[n] = s; x += dx; dx += curveAt(i);
  }
  const bucket = Array.from({ length: DRAW + 1 }, () => []);
  for (const o of g.objs) { const n = Math.floor(o.z / SEG) - base; if (n >= 0 && n < DRAW) bucket[n].push(o); }
  const put = (img, s, px, py, worldW, a = 1) => { const w = s * worldW * S, h = w * (img.height / img.width); if (w < 1.5 || px + w < 0 || px - w > W) return; c.globalAlpha = a; c.drawImage(img, px - w / 2, py - h, w, h); c.globalAlpha = 1; };
  const glowOn = Math.sin(g.t * 11) > 0;

  for (let n = DRAW - 1; n >= 0; n--) {
    const i = base + n, y1 = Y[n], y2 = Y[n + 1], alt = Math.floor(i / 3) & 1, f = Math.pow(n / DRAW, 1.6), w1 = K[n] * ROAD * S, w2 = K[n + 1] * ROAD * S;
    if (y2 < y1) {
      c.fillStyle = rgb(mix(land[alt], P.fog, f)); c.fillRect(-40, y2 - 0.5 * px1, W + 80, y1 - y2 + 1.5 * px1);
      const q = (a, b, col) => poly(c, [[X[n] + a * w1, y1 + px1], [X[n] + b * w1, y1 + px1], [X[n + 1] + b * w2, y2 - 1.6 * px1], [X[n + 1] + a * w2, y2 - 1.6 * px1]], col);
      const e = rgb(mix(edge[alt], P.fog, f)); q(-1.1, -0.99, e); q(0.99, 1.1, e); q(-1, 1, rgb(mix(road[alt], P.fog, f)));
      if (alt) { const l = rgb(mix(P.line, P.fog, f)); q(-0.345, -0.32, l); q(0.32, 0.345, l); }
      if (T > 0.3 && n > 2 && n < 70) { c.globalAlpha = 0.1 * T; q(-0.9, -0.5, "#ff5a7a"); q(0.5, 0.9, "#5aa0ff"); c.globalAlpha = 1; }
    }
    const a = clamp((DRAW - n) / 14, 0, 1), h = hash(i);
    if (i % 5 === 0) for (const side of [-1, 1]) {
      const sx = (o) => X[n] + side * o * w1;
      if (night) { if (i % 10 === 0) put(art.towers[1][(i / 5 + (side > 0 ? 3 : 0)) % 6], K[n], sx(2.75 + h * 0.5), y1, 2600, a); }
      else if (i % 15 === 0 && h > 0.45) put(art.towers[0][(i / 5 + (side > 0 ? 2 : 0)) % 6], K[n], sx(3.3), y1, 2500, a);
      if (!night && i % 10 === 5) put(art.palm[0], K[n], sx(1.62 + h * 0.3), y1, 1650, a);
      if (night && i % 20 === 5) put(art.palm[1], K[n], sx(1.5), y1, 1300, a);
    }
    if (i % 24 === 12) { c.save(); const s = K[n], px = X[n] - 1.28 * w1; put(art.lamp[night], s, px, y1, 560, a); c.translate(X[n] + 1.28 * w1, 0); c.scale(-1, 1); const w = s * 560 * S; if (w > 1.5) { c.globalAlpha = a; c.drawImage(art.lamp[night], -w / 2, y1 - w * (600 / 170), w, w * (600 / 170)); } c.restore(); c.globalAlpha = 1; }
    for (const o of bucket[n].sort((p, q) => q.z - p.z)) {
      const t = o.z / SEG - i, s = CAMD / Math.max(o.z - g.pos, 70), cx = lerp(X[n], X[n + 1], t), cy = lerp(y1, y2, t), ox = cx + o.x * s * ROAD * S;
      if (o.kind === "gate") put(art.gate, s, cx, cy, 4700, a);
      else if (o.kind === "cash") put(art.bag, s, ox, cy - s * 90 * S * (1 + Math.sin(g.t * 6 + o.z) * 0.4), 330, a);
      else { const w = s * 880 * S; c.globalAlpha = 0.4 * a; c.fillStyle = "#000"; c.beginPath(); c.ellipse(ox, cy, w * 0.5, w * 0.07, 0, 0, TAU); c.fill(); put(art.cars[o.look], s, ox, cy, 860, a); }
    }
  }

  // player
  const pw = 0.001 * 860 * S, px = W / 2 + (g.x * ROAD - camX) * 0.001 * S, py = HY + V + Math.sin(g.t * 34) * pw * 0.006 * (g.v / VMAX);
  if (T > 0.3 || g.gap < 40) { const lx = px, b = c.createRadialGradient(lx, py, pw * 0.1, lx, py, Math.min(pw * 1.3, py - HY)); const col = glowOn ? "255,60,50" : "60,110,255"; b.addColorStop(0, `rgba(${col},${0.34 * clamp((60 - g.gap) / 60, 0, 1)})`); b.addColorStop(1, `rgba(${col},0)`); c.fillStyle = b; c.fillRect(0, HY, W, H - HY + 40); }
  c.globalAlpha = 0.5; c.fillStyle = "#000"; c.beginPath(); c.ellipse(px, py + pw * 0.01, pw * 0.52, pw * 0.075, 0, 0, TAU); c.fill(); c.globalAlpha = g.inv && Math.sin(g.t * 26) > 0.2 ? 0.55 : 1;
  c.save(); c.translate(px, py); c.rotate(g.steer * 0.055); c.transform(1, 0, -g.steer * 0.1, 1, 0, 0); c.drawImage(art.player, -pw / 2, -pw * (220 / 320), pw, pw * (220 / 320)); c.restore(); c.globalAlpha = 1;

  if (T > 0.05) { c.strokeStyle = `rgba(190,205,255,${0.28 * T})`; c.lineWidth = Math.max(1, W * 0.0022); c.beginPath(); for (let i = 0; i < 70; i++) { const a = hash(i * 3 + 1), b = hash(i * 7 + 2), y = ((b + g.t * (1.5 + a)) % 1) * H, xx = ((a * 1.3 - g.t * 0.12) % 1 + 1) % 1 * W; c.moveTo(xx, y); c.lineTo(xx - W * 0.008, y + H * 0.035); } c.stroke(); }
  if (g.gap < 34) { const k = (34 - g.gap) / 34; for (const [side, col] of [[0, glowOn ? "255,50,40" : "50,90,255"], [1, glowOn ? "50,90,255" : "255,50,40"]]) { const q = c.createRadialGradient(side * W, H, 0, side * W, H, Math.min(W * 0.8, H * 0.58)); q.addColorStop(0, `rgba(${col},${0.62 * k})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(0, H * 0.4, W, H * 0.6 + 40); } }
  c.restore();
  if (g.flash && !opt.calm) { c.fillStyle = `rgba(244,227,203,${g.flash * 0.45})`; c.fillRect(0, 0, W, H); }

  if (!opt.menu) hud(c, W, H, g, art, glowOn, opt);
}

function text(c, t, x, y, size, color, align = "left", font = "Anton, Impact, sans-serif", stroke = 0.16) {
  c.font = `${size}px ${font}`; c.textAlign = align; c.textBaseline = "alphabetic"; c.lineJoin = "round"; c.strokeStyle = "rgba(23,18,15,.85)"; c.lineWidth = size * stroke; c.strokeText(t, x, y); c.fillStyle = color; c.fillText(t, x, y);
}

function hud(c, W, H, g, art, glowOn, opt) {
  const u = Math.min(W / 540, H / 760), top = (opt.top ?? 0) + 14 * u, pad = 18 * u;
  text(c, `$${g.cash.toLocaleString("en-US")}`, pad, top + 46 * u, 46 * u, GOLD);
  if (opt.target) text(c, g.cash > opt.target ? "YOU LEAD" : `BEAT $${opt.target.toLocaleString("en-US")}`, pad, top + 78 * u, 24 * u, PAPER);
  if (g.mult > 1) text(c, "x2", pad, top + (opt.target ? 112 : 82) * u, 28 * u, PAPER);
  text(c, `${(g.pos / METER / 1000).toFixed(1)} km`, W - pad, top + 40 * u, 32 * u, PAPER, "right");
  // rear mirror: how close the police are
  const mw = 176 * u, mh = 66 * u, mx = W / 2 - mw / 2, my = top;
  c.save(); c.beginPath(); c.roundRect(mx, my, mw, mh, 14 * u); c.fillStyle = "#0d0b0a"; c.fill(); c.beginPath(); c.roundRect(mx + 4 * u, my + 4 * u, mw - 8 * u, mh - 8 * u, 11 * u); c.clip();
  const b = c.createLinearGradient(0, my, 0, my + mh); b.addColorStop(0, "#2b3350"); b.addColorStop(0.45, "#5a4052"); b.addColorStop(0.46, "#2a2527"); b.addColorStop(1, "#393134"); c.fillStyle = b; c.fillRect(mx, my, mw, mh);
  poly(c, [[W / 2 - 4 * u, my + mh * 0.45], [W / 2 + 4 * u, my + mh * 0.45], [W / 2 + mw * 0.42, my + mh], [W / 2 - mw * 0.42, my + mh]], "#4a4145");
  const near = 1 - g.gap / 100, cw = lerp(13, 104, near * near) * u, cx = W / 2 + Math.sin(g.t * 1.7) * 9 * u * near, cy = lerp(my + mh * 0.55, my + mh * 1.04, near), ch = cw * (220 / 320);
  c.drawImage(art.police, cx - cw / 2, cy - ch, cw, ch);
  for (const [s, col] of [[-1, "255,60,50"], [1, "70,120,255"]]) { const on = (s < 0) === glowOn; const q = c.createRadialGradient(cx + s * cw * 0.17, cy - ch * 0.86, 0, cx + s * cw * 0.17, cy - ch * 0.86, cw * (on ? 0.6 : 0.2)); q.addColorStop(0, `rgba(${col},${on ? 1 : 0.6})`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(mx, my, mw, mh); }
  c.restore(); c.strokeStyle = g.gap < 25 && glowOn ? "#ff4a2e" : "#6b5a4c"; c.lineWidth = 3 * u; c.beginPath(); c.roundRect(mx, my, mw, mh, 14 * u); c.stroke();
  if (g.gap < 25) text(c, "THEY ARE CLOSE", W / 2, my + mh + 34 * u, 27 * u, glowOn ? "#ff6b57" : "#8fb0ff", "center");
  if (g.objs.some((o) => o.kind === "gate" && !o.done)) {
    const w = W / 2 - pad * 1.5, h = 92 * u, y = H * 0.2;
    [["A", "DOUBLE CASH", "MORE TRAFFIC", pad, g.x < 0], ["B", "LOSE THEM", "FEWER CARS", W / 2 + pad / 2, g.x >= 0]].forEach(([l, t1, t2, x, on]) => {
      const cw2 = Math.min(w, 300 * u), x0 = l === "A" ? x + w - cw2 : x; round(c, x0, y, cw2, h, 10 * u, on ? GOLD : "#0f4a45");
      c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillStyle = on ? INK : GOLD; c.font = `${64 * u}px Anton, Impact, sans-serif`; c.fillText(l, x0 + 14 * u, y + 72 * u);
      c.fillStyle = on ? INK : PAPER; c.font = `${27 * u}px Anton, Impact, sans-serif`; c.fillText(t1, x0 + 62 * u, y + 42 * u); c.fillText(t2, x0 + 62 * u, y + 74 * u);
    });
  }
  g.notes.forEach((n, i) => { const k = Math.min(1, n.t * 7), size = Math.min(40 * u, (W * 0.92) / (n.text.length * 0.46)) * (0.7 + 0.3 * k); c.globalAlpha = clamp((1.15 - n.t) * 3, 0, 1); text(c, n.text, W / 2, Math.max(H * 0.31, H * 0.2 + 160 * u) - n.t * 22 * u - (g.notes.length - 1 - i) * 46 * u, size, n.color, "center"); c.globalAlpha = 1; });
}
