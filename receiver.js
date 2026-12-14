// Formfire's Target Punch, drawn on a TV from what the phone sends
// (app/lib/platform/cast_frame.dart). The look follows the app's painter
// (app/lib/ui/screens/target_punch_screen.dart): keep the two in step.
"use strict";

const NS = "urn:x-cast:app.formfire.game";
const W = 1920, H = 1080;
const C = {
  bg: "#0E0C0B", text: "#F6F1EC", muted: "#A89E95", outline: "#3A322B",
  ember: "#FF6B3D", gold: "#FFC247",
};
const DISPLAY = '800 {s}px "Big Shoulders Display", "Barlow", sans-serif';
const UI = '700 {s}px "Barlow", sans-serif';
const font = (f, s) => f.replace("{s}", Math.round(s));

const canvas = document.getElementById("tv");
const g = canvas.getContext("2d");

let frame = null;       // the latest round state
let frameAt = 0;        // when it came (ms, performance clock)
let book = {};          // the song's moves (demo figure)
let connected = false;  // a phone is casting

function fit() {
  // Chromecasts draw a 720p or 1080p surface: no more pixels than the screen.
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener("resize", fit);
fit();

function onMessage(data) {
  const m = typeof data === "string" ? JSON.parse(data) : data;
  if (!m) return;
  if (m.t === "hello") {
    book = m.dance ? Demo.parseBook(m.dance) : {};
    connected = true;
  } else if (m.t === "f") {
    frame = m;
    frameAt = performance.now();
    connected = true;
  } else if (m.t === "bye") {
    frame = null;
  }
}

// ---- helpers -----------------------------------------------------------

function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
}
const handColor = (h) => (h === "left" ? C.gold : h === "right" ? C.text : C.ember);

function circle(x, y, r, fill, stroke, width) {
  g.beginPath();
  g.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width || 2; g.stroke(); }
}

function text(s, x, y, f, size, color, align = "center", base = "middle") {
  g.font = font(f, size);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = base;
  g.fillText(s, x, y);
}

/** The camera picture's box: portrait, full height, in the middle. */
function box(f) {
  const aspect = f.aspect > 0 ? f.aspect : 9 / 16;
  const h = H, w = h * aspect;
  const x0 = (W - w) / 2;
  return { x0, w, h, map: (x, y) => [x0 + x * w, y * h], scale: h };
}

// ---- the scene -----------------------------------------------------------

function drawStage(b) {
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  // The stage in the picture's box: dark, a warm floor glow, a grid.
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "#15110f");
  grad.addColorStop(0.7, "#120f0d");
  grad.addColorStop(1, "#2a1710");
  g.fillStyle = grad;
  g.fillRect(b.x0, 0, b.w, H);
  g.strokeStyle = "rgba(246,241,236,0.08)";
  g.lineWidth = 1;
  const horizon = H * 0.72, cx = W / 2;
  for (let i = 0; i <= 8; i++) {
    const y = horizon + (H - horizon) * Math.pow(i / 8, 1.6);
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
  }
  for (let i = -10; i <= 10; i++) {
    g.beginPath(); g.moveTo(cx + i * 30, horizon); g.lineTo(cx + i * 260, H); g.stroke();
  }
}

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

function drawBody(f, b) {
  const lm = f.lm;
  if (!lm) return;
  const pt = (i) => (lm[i * 3 + 2] >= 0.3 ? b.map(lm[i * 3], lm[i * 3 + 1]) : null);
  const hot = f.fire === "inferno" ? 1 : f.fire === "blaze" ? 0.75 : f.fire === "ember" ? 0.5 : 0.3;
  g.lineCap = "round";
  // The glow as wide faint strokes under the line (a blur is too slow
  // for a Chromecast every frame). One path for all the bones.
  g.beginPath();
  for (const [i, j] of BONES) {
    const p = pt(i), q = pt(j);
    if (!p || !q) continue;
    g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]);
  }
  for (const [color, a, w] of [[C.ember, 0.12 + 0.1 * hot, 44], [C.ember, 0.25 + 0.3 * hot, 24], [C.gold, 0.95, 7]]) {
    g.strokeStyle = rgba(color, a); g.lineWidth = w; g.stroke();
  }
  const nose = pt(0);
  if (nose) circle(nose[0], nose[1], 34, null, rgba(C.gold, 0.8), 6);
}

function drawTarget(f, b, t, nextStep) {
  const [cx, cy] = b.map(t.x, t.y);
  const r = t.r * b.scale;
  if (t.k === "duck") return drawBeam(b, cy, t);
  if (t.k === "step") return drawStep(f, b, cx, cy, r, t, t === nextStep);
  if (t.k === "knee") return drawKnee(cx, cy, r, t);
  if (t.k === "path" && t.path) return drawPath(b, cx, cy, r, t);
  const color = handColor(t.h);
  const a = t.s ? 1 : 0.25 + 0.5 * t.a;
  circle(cx, cy, r, rgba(color, (t.s ? 0.28 : 0.1) * a), rgba(color, t.s ? 0.95 : 0.55 * a), t.s ? 5 : 2);
  if (t.a < 1) circle(cx, cy, r * (1 + 1.4 * (1 - t.a)), null, rgba(color, 0.25 + 0.65 * t.a), 3);
  if (t.k === "slash" && t.dir) {
    // (Body-space x is image x scaled by the aspect; as a direction on screen
    // that scaling cancels: the box is the image's shape.)
    const u = norm([t.dir[0], t.dir[1]]);
    const p = [-u[1], u[0]];
    g.beginPath();
    g.moveTo(cx - u[0] * r * 0.1 + p[0] * r * 0.5, cy - u[1] * r * 0.1 + p[1] * r * 0.5);
    g.lineTo(cx + u[0] * r * 0.5, cy + u[1] * r * 0.5);
    g.lineTo(cx - u[0] * r * 0.1 - p[0] * r * 0.5, cy - u[1] * r * 0.1 - p[1] * r * 0.5);
    g.strokeStyle = rgba(color, a); g.lineWidth = 6; g.lineCap = "round"; g.lineJoin = "round"; g.stroke();
    return;
  }
  let label = null;
  if (t.k === "low") label = "▼";
  else if (t.k === "cross") label = crossArrow(f, b, t, cx);
  else if (t.k === "slash") label = null; // a slash keeps its chevron
  else if (t.h === "left") label = "L";
  else if (t.h === "right") label = "R";
  if (label) text(label, cx, cy, DISPLAY, r * 0.8, color);
}

function norm(v) {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}

function crossArrow(f, b, t, cx) {
  const lm = f.lm, i = t.h === "left" ? 11 : 12;
  if (!lm || lm[i * 3 + 2] < 0.5) return "✕";
  return b.map(lm[i * 3], lm[i * 3 + 1])[0] < cx ? "◀" : "▶";
}

function drawBeam(b, cy, t) {
  const y = cy - (1 - t.a) * H * 0.25;
  const a = t.s ? 1 : 0.3 + 0.5 * t.a;
  g.fillStyle = rgba(C.ember, (t.s ? 0.55 : 0.22) * a);
  g.fillRect(b.x0, y - 12, b.w, 24);
  g.strokeStyle = rgba(C.gold, 0.9 * a); g.lineWidth = t.s ? 5 : 3;
  g.beginPath(); g.moveTo(b.x0, y); g.lineTo(b.x0 + b.w, y); g.stroke();
  text("▼ SQUAT ▼", W / 2, y + 40, DISPLAY, 38, rgba(C.text, a));
}

function drawStep(f, b, cx, cy, r, t, lead) {
  // A pad on the floor in its side's colour, an arrow the way to go; it
  // fills as the beat nears, a thick ring tightening onto it.
  const color = handColor(t.h);
  const a = t.s ? 1 : 0.55 + 0.45 * t.a;
  const pw = r * 2.3, ph = r * 0.95;
  const pad = (k) => { g.beginPath(); g.ellipse(cx, cy, pw * k / 2, ph * k / 2, 0, 0, Math.PI * 2); };
  pad(1); g.fillStyle = rgba(color, 0.12 * a); g.fill();
  const fill = t.s ? 1 : t.a;
  if (fill > 0) { pad(fill); g.fillStyle = rgba(color, (t.s ? 0.85 : 0.35 + 0.4 * fill) * a); g.fill(); }
  pad(1); g.strokeStyle = rgba(color, t.s ? 1 : 0.9 * a); g.lineWidth = t.s ? 6 : 4; g.stroke();
  if (t.a < 1 && !t.s) {
    pad(1 + 0.6 * (1 - t.a));
    g.strokeStyle = rgba(color, 0.25 + 0.7 * t.a); g.lineWidth = 7; g.stroke();
  }
  // (The engine's dir is body space: +x is the person's left, on screen right.)
  const way = t.dir ? (t.dir[0] >= 0 ? 1 : -1) : 1;
  const ah = ph * 0.32, aw = ph * 0.38;
  g.beginPath();
  g.moveTo(cx - way * aw * 0.6, cy - ah); g.lineTo(cx + way * aw * 0.6, cy); g.lineTo(cx - way * aw * 0.6, cy + ah);
  g.strokeStyle = fill > 0.6 ? "rgba(20,10,5,0.9)" : rgba(color, a);
  g.lineWidth = Math.max(4, r * 0.16); g.lineCap = "round"; g.lineJoin = "round"; g.stroke();
  // From your foot to it, for the step that's next, when the foot is a way off.
  const lm = f.lm, ankle = t.h === "right" ? 28 : 27;
  if (lead && lm && t.a > 0.25 && lm[ankle * 3 + 2] >= 0.3) {
    const from = b.map(lm[ankle * 3], lm[ankle * 3 + 1]);
    const gap = [cx - from[0], cy - from[1]];
    const dist = Math.hypot(gap[0], gap[1]);
    if (dist > pw * 0.8) {
      const u = [gap[0] / dist, gap[1] / dist], n = [-u[1], u[0]];
      const phase = (t.a * 4) % 1;
      for (let k = 0; k < 3; k++) {
        const fk = (k + phase) / 3;
        const p = [from[0] + u[0] * (r * 0.4 + (dist - pw * 0.6) * fk), from[1] + u[1] * (r * 0.4 + (dist - pw * 0.6) * fk)];
        const arm = r * 0.3;
        g.beginPath();
        g.moveTo(p[0] - u[0] * arm + n[0] * arm, p[1] - u[1] * arm + n[1] * arm);
        g.lineTo(p[0], p[1]);
        g.lineTo(p[0] - u[0] * arm - n[0] * arm, p[1] - u[1] * arm - n[1] * arm);
        g.strokeStyle = rgba(color, (0.35 + 0.6 * fk) * a); g.lineWidth = 6; g.lineCap = "round"; g.stroke();
      }
    }
  }
  const size = Math.max(24, Math.min(40, r * 0.6));
  const below = cy + ph * 0.8 + 4;
  const y = below + size <= H ? below : cy - ph * 0.8 - 4 - size;
  text(way > 0 ? "STEP ›" : "‹ STEP", cx, y, DISPLAY, size, rgba(color, a), "center", "top");
}

function drawKnee(cx, cy, r, t) {
  const color = handColor(t.h);
  const a = t.s ? 1 : 0.3 + 0.5 * t.a;
  const rr = (k) => {
    const w = r * 1.3 * k, h = r * 1.7 * k, rad = r * 0.3 * k;
    g.beginPath();
    g.roundRect ? g.roundRect(cx - w / 2, cy - h / 2, w, h, rad) : g.rect(cx - w / 2, cy - h / 2, w, h);
  };
  rr(1);
  g.fillStyle = rgba(color, (t.s ? 0.35 : 0.12) * a); g.fill();
  g.strokeStyle = rgba(color, t.s ? 0.95 : 0.6 * a); g.lineWidth = t.s ? 5 : 2; g.stroke();
  if (t.a < 1) {
    rr(1 + 0.6 * (1 - t.a));
    g.strokeStyle = rgba(color, 0.25 + 0.65 * t.a); g.lineWidth = 3; g.stroke();
  }
  text("▲", cx, cy, DISPLAY, r * 0.8, rgba(color, Math.max(a, 0.8)));
  if (t.a >= 0.6) text((t.h === "left" ? "L" : "R") + " KNEE", cx, cy + r * 0.95, UI, 22, rgba(color, a), "center", "top");
}

function drawPath(b, cx, cy, r, t) {
  const color = handColor(t.h);
  const a = t.s ? 1 : 0.3 + 0.5 * t.a;
  const pts = t.path.pts.map((q) => b.map(q[0], q[1]));
  if (pts.length < 2) return;
  const at = (fr) => {
    const u = Math.max(0, Math.min(1, fr)) * (pts.length - 1);
    const j = Math.min(pts.length - 2, Math.floor(u));
    const k = u - j;
    return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * k, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * k];
  };
  const line = (from, to) => {
    g.beginPath();
    const p0 = at(from);
    g.moveTo(p0[0], p0[1]);
    const n = pts.length - 1;
    for (let j = Math.floor(from * n) + 1; j < Math.ceil(to * n); j++) g.lineTo(pts[j][0], pts[j][1]);
    const p1 = at(to);
    g.lineTo(p1[0], p1[1]);
  };
  g.lineCap = "round"; g.lineJoin = "round";
  line(0, 1); g.strokeStyle = rgba(color, 0.13 * a); g.lineWidth = r * 1.1; g.stroke();
  line(0, 1); g.strokeStyle = rgba(color, 0.6 * a); g.lineWidth = 3; g.stroke();
  const p = t.path.p;
  if (p > 0) { line(0, p); g.strokeStyle = rgba(color, 0.35 + 0.5 * t.path.c); g.lineWidth = r * 0.5; g.stroke(); }
  const end = pts[pts.length - 1];
  circle(end[0], end[1], r * 0.3, rgba(color, 0.5 * a));
  const dot = at(p);
  circle(dot[0], dot[1], r * 0.62, rgba(color, t.s ? 0.5 : 0.15 * a), rgba(color, t.s ? 0.95 : 0.55 * a), t.s ? 5 : 2);
  if (t.a < 1) circle(cx, cy, r * 0.62 * (1 + 1.6 * (1 - t.a)), null, rgba(color, 0.25 + 0.65 * t.a), 3);
}

function drawPoints(f, b) {
  const lm = f.lm;
  if (!lm || f.phase !== "play") return;
  const kinds = new Set(f.targets.map((t) => t.k));
  // Knees and feet in their side's colour, bigger while their target is due.
  const dot = (i, kind, hand) => {
    if (lm[i * 3 + 2] < 0.3) return;
    const p = b.map(lm[i * 3], lm[i * 3 + 1]);
    const now = f.targets.some((t) => t.k === kind && t.h === hand && t.s);
    circle(p[0], p[1], now ? 21 : 14, rgba(handColor(hand), 0.9));
  };
  if (kinds.has("knee")) { dot(25, "knee", "left"); dot(26, "knee", "right"); }
  if (kinds.has("step")) { dot(27, "step", "left"); dot(28, "step", "right"); }
  if (kinds.has("knee")) return; // a fist on a knee mark says "punch it"
  for (const [e, w, hand] of [[13, 15, "left"], [14, 16, "right"]]) {
    if (lm[w * 3 + 2] < 0.5) continue;
    let x = lm[w * 3], y = lm[w * 3 + 1];
    if (lm[e * 3 + 2] >= 0.5) { x += (x - lm[e * 3]) * 0.3; y += (y - lm[e * 3 + 1]) * 0.3; }
    const p = b.map(x, y);
    circle(p[0], p[1], 15, rgba(handColor(hand), 0.9));
  }
}

function drawBursts(f, b) {
  for (const s of f.bursts || []) {
    const [cx, cy] = b.map(s.x, s.y);
    const color = handColor(s.h);
    circle(cx, cy, 28 + 110 * s.age, null, rgba(color, 1 - s.age), 6 * (1 - s.age));
    const word = { perfect: ["PERFECT", C.ember], great: ["GREAT", C.text], good: ["GOOD", C.muted] }[s.g];
    const lift = s.k === "step" ? s.r * b.scale * 2.2 : 0;
    const y = cy - lift - 40 * s.age;
    if (word) text(word[0], cx, y - 20, DISPLAY, 30, rgba(word[1], 1 - s.age));
    text("+" + s.pts, cx, y + 14, DISPLAY, 36, rgba(C.text, 1 - s.age));
  }
}

// ---- around the picture ------------------------------------------------

function drawHud(f) {
  // The score, top left; the clock and the song's part, top right.
  text(String(f.score), 60, 40, DISPLAY, 96, C.text, "left", "top");
  const fire = { inferno: " · INFERNO", blaze: " · ON FIRE" }[f.fire] || "";
  text(`${f.hits} hits${f.combo >= 2 ? " · combo " + f.combo : ""}${fire}`, 64, 150, UI, 32,
    f.combo >= 5 ? C.ember : C.muted, "left", "top");
  if (f.phase === "play" && typeof f.vsBest === "number") {
    const d = f.vsBest;
    text(d >= 0 ? `▲ ${d} AHEAD OF YOUR BEST` : `▼ ${-d} BEHIND YOUR BEST`, 64, 196, UI, 28, d >= 0 ? C.gold : C.muted, "left", "top");
  }
  const secs = Math.ceil(f.left / 1000);
  text(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`, W - 60, 40, DISPLAY, 96,
    secs <= 10 && f.phase === "play" ? C.ember : C.text, "right", "top");
  if (f.section && f.phase === "play") text(f.section, W - 64, 150, UI, 32, C.ember, "right", "top");
  if (f.caption) {
    g.font = font(UI, 34);
    const w = g.measureText(f.caption).width + 48;
    g.fillStyle = "rgba(0,0,0,0.8)";
    g.fillRect(W - 60 - w, H - 120, w, 70);
    text(f.caption, W - 60 - w / 2, H - 85, UI, 34, C.text);
  }
}

function drawMove(f) {
  const d = f.dance;
  if (!d || !(f.phase === "play" || f.phase === "countdown")) return;
  const cx = 330;
  const [id, mirror, t] = Demo.demoAt(d, f.beat || 0);
  // The figure only while the move is new (learned: the name is enough).
  const move = d.first ? book[id] : null;
  if (move) drawFigure(Demo.pose(move, ((t % move.beats) + move.beats) % move.beats, mirror, Demo.grooveFor(f.sectionId)), cx, 360, 115);
  let y = 760;
  if (d.name) {
    text(d.name.toUpperCase(), cx, y, DISPLAY, 60, C.text);
    y += 56;
    const n = Math.min(d.beats, 8);
    for (let i = 0; i < n; i++) {
      const on = i === d.beat % 8, done = i < d.beat % 8;
      circle(cx + (i - (n - 1) / 2) * 34, y, 10, on ? C.ember : rgba(C.text, done ? 0.6 : 0.18));
    }
    y += 50;
  }
  let next = null;
  if (d.next != null) {
    if (d.name == null) next = "WATCH · " + d.next.toUpperCase();
    else if (d.next === d.name) next = d.nextMirror !== d.mirror ? "NEXT · OTHER SIDE" : "NEXT · AGAIN";
    else next = "NEXT · " + d.next.toUpperCase();
  }
  if (next) text(next, cx, y, UI, 34, C.gold);
}

/** A tapered capsule from a (width wa) to b (width wb), added to the current path. */
function limb(a, b, wa, wb) {
  const d = [b[0] - a[0], b[1] - a[1]];
  const l = Math.hypot(d[0], d[1]);
  g.moveTo(a[0] + wa / 2, a[1]); g.arc(a[0], a[1], wa / 2, 0, Math.PI * 2);
  g.moveTo(b[0] + wb / 2, b[1]); g.arc(b[0], b[1], wb / 2, 0, Math.PI * 2);
  if (l < 1e-3) return;
  const n = [-d[1] / l, d[0] / l];
  const pts = clockwise([
    [a[0] + n[0] * wa / 2, a[1] + n[1] * wa / 2], [b[0] + n[0] * wb / 2, b[1] + n[1] * wb / 2],
    [b[0] - n[0] * wb / 2, b[1] - n[1] * wb / 2], [a[0] - n[0] * wa / 2, a[1] - n[1] * wa / 2],
  ]);
  g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) g.lineTo(p[0], p[1]);
  g.closePath();
}

/** Twice the signed area (positive: clockwise on screen). */
function area(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a;
}

/** Wound clockwise on screen, as arcs are: one path then fills as one (no holes). */
function clockwise(pts) {
  return area(pts) >= 0 ? pts : pts.slice().reverse();
}

/** Mix two #rrggbb colours. */
function mix(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return "#" + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

/** The figure's proportions (mannequin.dart mannequinWidths: a test keeps them equal). */
const MANNEQUIN_W = {
  upperArm: [0.3, 0.23],
  forearm: [0.23, 0.17],
  fist: [0.16],
  thigh: [0.44, 0.3],
  shin: [0.3, 0.2],
  shoe: [0.2, 0.15],
  neck: [0.28, 0.24],
  head: [0.5, 0.62],
  shoulder: [0.13],
  torso: [0.1, 0.36, 0.12],
  outline: [0.05],
};

/**
 * The mannequin (app/lib/ui/widgets/mannequin.dart: keep in step). `j` has
 * head, sh, elbows, hands, hips, knees, ankles, toes in screen pixels;
 * `unit` is the shoulder width; `lit` the working parts. Like the phone's
 * demo figure: the body at 75% over the outline colour, each part outlined
 * under its fill (so only the outer edge shows).
 */
function mannequin(j, unit, lit) {
  const EDGE = "#0E0C0B", BODY = "#A89E95", A = 0.75;
  const w = (k, i = 0) => unit * MANNEQUIN_W[k][i];
  const side = (i) => (i === 0 ? C.gold : C.text);
  // Colour c at alpha a over the outline colour, as the phone's solid().
  const solid = (c, a) => mix(EDGE, c, a);
  const limbColor = (i, on) => (on ? side(i) : solid(mix(BODY, side(i), 0.3), A + (1 - A) * 0.3));
  const draw = (color, on) => {
    if (on) {
      g.save(); g.shadowColor = rgba(color, 0.55); g.shadowBlur = unit * 0.24;
      g.fillStyle = rgba(color, 0.55); g.fill("nonzero"); g.restore();
    }
    g.strokeStyle = EDGE; g.lineWidth = Math.max(2, w("outline")); g.lineJoin = "round"; g.stroke();
    g.fillStyle = color; g.fill("nonzero");
  };
  for (let i = 0; i < 2; i++) {
    const kneeOn = lit.has("knee" + i), feetOn = lit.has("feet");
    g.beginPath(); limb(j.hips[i], j.knees[i], w("thigh"), w("thigh", 1)); draw(limbColor(i, kneeOn), kneeOn);
    g.beginPath(); limb(j.knees[i], j.ankles[i], w("shin"), w("shin", 1));
    limb(j.ankles[i], j.toes[i], w("shoe"), w("shoe", 1));
    draw(limbColor(i, feetOn), feetOn);
  }
  const P = (o, k = 1) => [o[0] * k, o[1] * k];
  const S = (...v) => v.reduce((s, o) => [s[0] + o[0], s[1] + o[1]], [0, 0]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const [sl, sr] = j.sh, [hl, hr] = j.hips;
  const sm = P(S(sl, sr), 0.5), hm = P(S(hl, hr), 0.5);
  const down = S(hm, P(sm, -1));
  const dl = Math.hypot(down[0], down[1]);
  const up = dl < 1e-3 ? [0, 1] : P(down, 1 / dl);
  g.beginPath(); limb(sm, S(sm, P(S(j.head, P(sm, -1)), 0.55)), w("neck"), w("neck", 1)); draw(solid(BODY, A), false);
  let across = [-up[1], up[0]];
  if (area([S(sm, across), S(hm, across), S(hm, P(across, -1)), S(sm, P(across, -1))]) < 0) across = P(across, -1);
  const half = (a, b) => Math.abs(dot(S(a, P(b, -1)), across)) / 2;
  const along = (a, m) => dot(S(a, P(m, -1)), up);
  const sh = half(sl, sr) + w("torso"), hh = half(hl, hr) + w("torso", 2);
  const slOut = dot(S(sl, P(sr, -1)), across) >= 0;
  const [sa, sb] = slOut ? [sl, sr] : [sr, sl], [ha, hb] = slOut ? [hl, hr] : [hr, hl];
  const cA = S(sm, P(up, along(sa, sm)), P(across, sh)), cB = S(sm, P(up, along(sb, sm)), P(across, -sh));
  const waistA = S(sm, P(down, 0.62), P(across, w("torso", 1))), waistB = S(sm, P(down, 0.62), P(across, -w("torso", 1)));
  const hipA = S(hm, P(up, along(ha, hm)), P(across, hh)), hipB = S(hm, P(up, along(hb, hm)), P(across, -hh));
  const q = (c, e) => g.quadraticCurveTo(c[0], c[1], e[0], e[1]);
  g.beginPath();
  g.moveTo(cA[0], cA[1]);
  q(S(cA, P(down, 0.3)), waistA);
  q(S(hipA, P(up, -unit * 0.05)), hipA);
  q(S(hm, P(up, unit * 0.18)), hipB);
  q(S(hipB, P(up, -unit * 0.05)), waistB);
  q(S(cB, P(down, 0.3)), cB);
  q(S(sm, P(up, -unit * 0.08)), cA);
  g.closePath();
  for (const s of [sl, sr]) { g.moveTo(s[0] + w("shoulder"), s[1]); g.arc(s[0], s[1], w("shoulder"), 0, Math.PI * 2); }
  const bodyOn = lit.has("body");
  draw(bodyOn ? solid(mix(BODY, C.gold, 0.5), A + (1 - A) * 0.5) : solid(BODY, A), bodyOn);
  g.save();
  g.translate(j.head[0], j.head[1]);
  g.rotate(Math.atan2(-up[0], up[1]));
  g.beginPath(); g.ellipse(0, 0, w("head") / 2, w("head", 1) / 2, 0, 0, Math.PI * 2);
  draw(solid(BODY, A), false);
  g.restore();
  for (let i = 0; i < 2; i++) {
    const on = lit.has("hand" + i), h = j.hands[i];
    g.beginPath();
    limb(j.sh[i], j.elbows[i], w("upperArm"), w("upperArm", 1));
    limb(j.elbows[i], h, w("forearm"), w("forearm", 1));
    g.moveTo(h[0] + w("fist"), h[1]); g.arc(h[0], h[1], w("fist"), 0, Math.PI * 2);
    draw(limbColor(i, on), on);
  }
}

/** The demo figure, `u` pixels an arm length, its shoulders' middle at (cx, cy). */
function drawFigure(p, cx, cy, u) {
  const m = (q) => [cx + q[0] * u, cy - q[1] * u];
  const mm = (l) => l.map(m);
  mannequin({ head: m(p.head), sh: mm(p.sh), elbows: mm(p.elbows), hands: mm(p.hands), hips: mm(p.hips),
    knees: mm(p.knees), ankles: mm(p.feet), toes: mm(p.toes) }, 0.6 * u, p.active);
}

function panel(title, body, progress) {
  const w = 900, h = progress == null ? 190 : 230, x = (W - w) / 2, y = H * 0.68;
  g.fillStyle = "rgba(11,13,16,0.88)";
  g.fillRect(x, y, w, h);
  g.strokeStyle = C.outline; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  text(title, x + 40, y + 34, DISPLAY, 56, C.text, "left", "top");
  text(body, x + 40, y + 110, UI, 32, C.muted, "left", "top");
  if (progress != null) {
    g.fillStyle = C.outline; g.fillRect(x + 40, y + 175, w - 80, 10);
    g.fillStyle = C.ember; g.fillRect(x + 40, y + 175, (w - 80) * Math.max(0, Math.min(1, progress)), 10);
  }
}

function drawOverlay(f) {
  if (f.paused) return panel("PAUSED", "The music waits for you. Use the buttons on your phone.");
  if (f.phase === "setup") {
    if (f.setup === "hold") return panel("HOLD IT", "Measuring your reach…", f.setupP);
    if (f.setup === "armsOut") return panel("ARMS OUT WIDE", "Stretch both arms out to the sides.", f.setupP);
    if (f.closer) return panel("COME CLOSER", "You're too far away to see well.");
    return panel("STEP BACK", f.missing ? `Can't see ${f.missing}. Get all of you in view.` : "Get your whole body in view, down to your knees.");
  }
  if (f.phase === "countdown") {
    const n = Math.ceil(f.cd / Math.max(1, f.beatMs));
    const counting = n >= 1 && n <= 4;
    const s = counting ? String(n) : "GET READY";
    g.save();
    g.shadowColor = C.ember; g.shadowBlur = 40;
    text(s, W / 2, H * 0.45, DISPLAY, counting ? 300 : 150, C.text);
    g.restore();
    return;
  }
  if (f.phase === "done") return panel("ROUND OVER", `${f.score} points · ${f.hits} hits. Your summary is on your phone.`);
  if (f.phase === "play" && !f.tracked) panel("STEP BACK IN", "Targets don't count while I can't see you.");
}

function drawIdle(msg) {
  g.fillStyle = C.bg;
  g.fillRect(0, 0, W, H);
  g.save();
  g.shadowColor = C.ember; g.shadowBlur = 50;
  text("FORMFIRE", W / 2, H * 0.42, DISPLAY, 170, C.ember);
  g.restore();
  text(msg, W / 2, H * 0.6, UI, 44, C.text);
}

function draw() {
  g.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  const f = frame;
  // Nothing for 3 s: the phone stopped sending (left the round).
  if (!f || performance.now() - frameAt > 3000) {
    drawIdle(connected ? "Start a round on your phone." : "Waiting for your phone…");
  } else {
    const b = box(f);
    drawStage(b);
    g.save();
    g.beginPath(); g.rect(b.x0, 0, b.w, H); g.clip();
    const steps = f.targets.filter((t) => t.k === "step");
    const nextStep = steps.reduce((a, t) => (a == null || t.due < a.due ? t : a), null);
    for (const t of f.targets) drawTarget(f, b, t, nextStep);
    drawBody(f, b);
    drawPoints(f, b);
    drawBursts(f, b);
    g.restore();
    drawHud(f);
    drawMove(f);
    drawOverlay(f);
  }
  requestAnimationFrame(draw);
}

// ---- wiring ---------------------------------------------------------------

if (typeof cast !== "undefined" && cast.framework) {
  const ctx = cast.framework.CastReceiverContext.getInstance();
  ctx.addCustomMessageListener(NS, (ev) => onMessage(ev.data));
  ctx.addEventListener(cast.framework.system.EventType.SENDER_DISCONNECTED, (ev) => {
    if (ctx.getSenders().length > 0) return;
    frame = null; connected = false;
    // The phone stopped casting: close. (Gone without a word, say out of
    // Wi-Fi: close if it isn't back in a few minutes.)
    if (ev.reason === cast.framework.system.DisconnectReason.REQUESTED_BY_SENDER) ctx.stop();
  });
  // No phone, no frames for 5 minutes: close (the idle timeout is off for
  // a whole song with no media playing).
  setInterval(() => {
    if (ctx.getSenders().length === 0 && performance.now() - frameAt > 5 * 60 * 1000) ctx.stop();
  }, 30 * 1000);
  const options = new cast.framework.CastReceiverOptions();
  options.disableIdleTimeout = true; // a whole song with no media playing
  options.skipPlayersLoad = true;    // no video or audio player here
  ctx.start(options);
} else if (/[?&]demo\b/.test(location.search)) {
  // Locally: play recorded frames (tv/receiver/dev/frames.json).
  fetch("dev/frames.json").then((r) => r.json()).then((rec) => {
    onMessage(rec.hello);
    let i = 0;
    const at = new URLSearchParams(location.search).get("at");
    if (at) i = Math.min(rec.frames.length - 1, +at);
    const step = () => {
      onMessage(rec.frames[i]);
      if (!at) i = (i + 1) % rec.frames.length;
    };
    step();
    setInterval(step, 33);
  });
}
document.fonts && document.fonts.ready.then(() => {});
requestAnimationFrame(draw);
