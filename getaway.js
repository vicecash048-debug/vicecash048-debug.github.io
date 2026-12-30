import { createGame, update, render, makeArt } from "./getaway-core.js";

const $ = (id) => document.getElementById(id);
const canvas = $("road"), c = canvas.getContext("2d", { alpha: false });
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, touch = matchMedia("(pointer: coarse)").matches;
const money = (n) => `$${n.toLocaleString("en-US")}`;
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const target = Math.min(9999999, Math.max(0, parseInt(new URLSearchParams(location.search).get("beat"), 10) || 0));

const RANKS = [[0, "Sunday Driver"], [2000, "Lookout"], [5000, "Driver"], [10000, "Wheelman"], [20000, "Ghost"], [40000, "Legend"]];
const rankOf = (cash) => RANKS.filter(([n]) => cash >= n).pop()[1];

let W = 0, H = 0, quality = 1, art = null, g = createGame(1), playing = false, last = 0, left = 0, slow = 0;
const held = new Set(), fingers = new Map();

function resize() {
  const d = Math.min(devicePixelRatio || 1, 2) * quality;
  W = innerWidth; H = innerHeight; canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
}
const input = () => {
  let v = 0;
  for (const k of held) v += k; for (const s of fingers.values()) v += s;
  return Math.max(-1, Math.min(1, v));
};

/* sound: everything is synthesized, nothing to download */
let ac = null, eng, engGain, sir, sirGain, master, soundOn = store.get("getaway-sound") !== "off";
function audio() {
  if (ac) { ac.resume(); return; }
  const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
  ac = new Ctx(); master = ac.createGain(); master.gain.value = soundOn ? 0.5 : 0; master.connect(ac.destination);
  const low = ac.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 520;
  eng = ac.createOscillator(); eng.type = "sawtooth"; engGain = ac.createGain(); engGain.gain.value = 0; eng.connect(low).connect(engGain).connect(master); eng.start();
  sir = ac.createOscillator(); sir.type = "triangle"; sirGain = ac.createGain(); sirGain.gain.value = 0; sir.connect(sirGain).connect(master); sir.start();
}
function blip(f1, f2, dur, vol, type = "sine") {
  if (!ac) return; const o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(a).connect(master); o.start(); o.stop(t + dur);
}
function sounds() {
  if (ac) {
    const t = ac.currentTime, near = 1 - g.gap / 100;
    eng.frequency.setTargetAtTime(48 + (g.v / 12000) * 74 + Math.abs(g.steer) * 6, t, 0.06); engGain.gain.setTargetAtTime(playing ? 0.16 : 0, t, 0.08);
    sir.frequency.setTargetAtTime(Math.sin(g.t * 4.4) > 0 ? 760 : 560, t, 0.05); sirGain.gain.setTargetAtTime(playing ? 0.012 + near * near * 0.13 : 0, t, 0.1);
  }
  for (const [e] of g.events) {
    if (e === "cash") blip(880, 1500, 0.12, 0.2); else if (e === "close") blip(500, 1100, 0.16, 0.16, "triangle");
    else if (e === "crash") blip(170, 38, 0.4, 0.6, "square"); else if (e === "gate") blip(330, 990, 0.35, 0.22, "triangle"); else if (e === "busted") blip(420, 60, 0.9, 0.4, "sawtooth");
  }
  g.events.length = 0;
}
function setSound(on) { soundOn = on; store.set("getaway-sound", on ? "on" : "off"); $("sound").textContent = on ? "Sound on" : "Sound off"; $("sound").setAttribute("aria-pressed", String(on)); if (master) master.gain.value = on ? 0.5 : 0; }

function start() {
  audio(); held.clear(); fingers.clear(); g = createGame((Math.random() * 2 ** 32) >>> 0);
  playing = true; left = 0; document.body.classList.add("playing"); $("share-status").textContent = ""; document.activeElement?.blur();
}
function finish() {
  playing = false; const old = Number(store.get("getaway-best")) || 0, best = Math.max(old, g.cash); if (g.cash > old) store.set("getaway-best", String(g.cash));
  $("title").textContent = "Busted";
  $("lead").textContent = target ? (g.cash > target ? `You beat the ${money(target)} challenge. Rank: ${rankOf(g.cash)}.` : `The challenge was ${money(target)}. Rank: ${rankOf(g.cash)}.`) : `Rank: ${rankOf(g.cash)}.${g.cash > old && old ? " New best!" : ""}`;
  $("cash").textContent = money(g.cash); $("km").textContent = `${(g.pos / 216000).toFixed(1)} km`; $("best").textContent = money(best);
  $("score").hidden = $("more").hidden = $("share").hidden = false; $("how").hidden = true; $("start").textContent = "Drive again";
  setTimeout(() => { document.body.classList.remove("playing"); $("menu").scrollTop = 0; $("title").focus({ preventScroll: true }); }, calm ? 200 : 700);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (playing) { left += dt; while (left >= 1 / 60) { update(g, input(), 1 / 60); left -= 1 / 60; } if (g.over) finish(); }
  else if (!g.over && !calm) { g.pos += dt * 3600; g.t += dt; }
  sounds();
  c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  render(c, W, H, g, art, { calm, target, px: W / canvas.width, menu: !document.body.classList.contains("playing") });
  // Lower the resolution on slow devices instead of dropping frames.
  slow = playing && dt > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
  if (slow > 40 && quality > 0.5) { quality -= 0.2; slow = 0; resize(); }
}

const KEYS = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 };
addEventListener("keydown", (e) => { if (e.key in KEYS && playing) { held.add(KEYS[e.key]); e.preventDefault(); } });
addEventListener("keyup", (e) => { if (e.key in KEYS) held.delete(KEYS[e.key]); });
canvas.addEventListener("pointerdown", (e) => { if (!playing) return; e.preventDefault(); canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, e.clientX < W / 2 ? -1 : 1); });
canvas.addEventListener("pointermove", (e) => { if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e.clientX < W / 2 ? -1 : 1); });
for (const n of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(n, (e) => fingers.delete(e.pointerId));
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("blur", () => { held.clear(); fingers.clear(); });
document.addEventListener("visibilitychange", () => { last = performance.now(); if (ac) document.hidden ? ac.suspend() : ac.resume(); });
addEventListener("resize", resize);
$("start").addEventListener("click", start);
$("sound").addEventListener("click", () => setSound(!soundOn));
$("share").addEventListener("click", async () => {
  const url = `https://vicecash048-debug.github.io/getaway?beat=${g.cash}`, text = `I got ${money(g.cash)} in Getaway before the police caught me. Rank: ${rankOf(g.cash)}. Can you beat it?`;
  try {
    if (navigator.share && touch) await navigator.share({ text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $("share-status").textContent = "Challenge copied. Paste it anywhere."; }
  } catch (e) { if (e.name !== "AbortError") $("share-status").textContent = `Copy this link: ${url}`; }
});

setSound(soundOn);
$("how").textContent = touch ? "Hold the left or right side of the screen to steer." : "Steer with the arrow keys, or with A and D.";
if (target) $("lead").textContent = `Someone got ${money(target)} before the police caught them. Can you beat it?`;
resize();

// Freeze the art as bitmaps: some browsers replay every drawing step of a source canvas on each frame.
const freeze = async (v) => Array.isArray(v) ? Promise.all(v.map(freeze)) : createImageBitmap(v).catch(() => v);
await document.fonts.load('40px "Anton"').catch(() => {});
const drawn = makeArt((w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }));
art = Object.fromEntries(await Promise.all(Object.entries(drawn).map(async ([k, v]) => [k, await freeze(v)])));
last = performance.now(); requestAnimationFrame(frame);
