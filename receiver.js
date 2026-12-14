// Formfire's Target Punch, drawn on a TV from what the phone sends
// (app/lib/platform/cast_frame.dart). The look follows the app's painter
// (app/lib/ui/screens/target_punch_screen.dart): keep the two in step.
"use strict";

const NS = "urn:x-cast:app.formfire.game";
const W = 1920, H = 1080;
const C = {
  bg: "#0E0C0B", text: "#F6F1EC", muted: "#A89E95", outline: "#3A322B",
  ember: "#FF6B3D", gold: "#FFC247", cool: "#9AD8FF", knee: "#B99CFF",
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

function foot(cx, cy, s, k) {
  g.beginPath();
  g.ellipse(cx, cy + s * 0.25 * k, s * 0.475 * k, s * 0.775 * k, 0, 0, Math.PI * 2);
  g.moveTo(cx + s * 0.425 * k, cy - s * 0.78 * k);
  g.ellipse(cx, cy - s * 0.78 * k, s * 0.425 * k, s * 0.36 * k, 0, 0, Math.PI * 2);
}

function drawStep(f, b, cx, cy, r, t, lead) {
  const color = C.cool;
  const a = t.s ? 1 : 0.6 + 0.4 * t.a;
  const s = r * 1.15;
  foot(cx, cy, s, 1);
  g.fillStyle = rgba(color, (0.25 + 0.6 * t.a) * a); g.fill();
  g.strokeStyle = rgba(color, t.s ? 1 : 0.85 * a); g.lineWidth = t.s ? 5 : 3; g.stroke();
  for (let k = 0; k < 4; k++) {
    circle(cx + (k - 1.5) * s * 0.25, cy - s * 1.35 + Math.abs(k - 1.5) * s * 0.08, s * 0.12, rgba(color, 0.9 * a));
  }
  if (t.a < 1) {
    foot(cx, cy, s, 1 + 0.35 * (1 - t.a));
    g.strokeStyle = rgba(color, 0.3 + 0.6 * t.a); g.lineWidth = 3; g.stroke();
  }
  const way = t.dir ? (t.dir[0] >= 0 ? 1 : -1) : 1;
  // From your foot to it, for the step that's next.
  const lm = f.lm, ankle = t.h === "right" ? 28 : 27;
  if (lead && lm && t.a > 0.25 && lm[ankle * 3 + 2] >= 0.3) {
    const from = b.map(lm[ankle * 3], lm[ankle * 3 + 1]);
    const gap = [cx - from[0], cy - from[1]];
    const dist = Math.hypot(gap[0], gap[1]);
    if (dist > s * 1.4) {
      const u = [gap[0] / dist, gap[1] / dist], n = [-u[1], u[0]];
      const phase = (t.a * 4) % 1;
      for (let k = 0; k < 3; k++) {
        const fk = (k + phase) / 3;
        const p = [from[0] + u[0] * (s * 0.4 + (dist - s * 1.4) * fk), from[1] + u[1] * (s * 0.4 + (dist - s * 1.4) * fk)];
        const arm = s * 0.28;
        g.beginPath();
        g.moveTo(p[0] - u[0] * arm + n[0] * arm, p[1] - u[1] * arm + n[1] * arm);
        g.lineTo(p[0], p[1]);
        g.lineTo(p[0] - u[0] * arm - n[0] * arm, p[1] - u[1] * arm - n[1] * arm);
        g.strokeStyle = rgba(color, (0.35 + 0.6 * fk) * a); g.lineWidth = 6; g.lineCap = "round"; g.stroke();
      }
    }
  }
  // (The engine's dir is body space: +x is the person's left, on screen right.)
  text(way > 0 ? "STEP ›" : "‹ STEP", cx, cy + s * 1.45, DISPLAY, Math.max(24, Math.min(40, r * 0.6)), rgba(color, a), "center", "top");
}

function drawKnee(cx, cy, r, t) {
  const color = C.knee;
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
  const dot = (i, color, r) => {
    if (lm[i * 3 + 2] < 0.3) return;
    const p = b.map(lm[i * 3], lm[i * 3 + 1]);
    circle(p[0], p[1], r, rgba(color, 0.9));
  };
  if (kinds.has("knee")) { dot(25, C.knee, 14); dot(26, C.knee, 14); }
  if (kinds.has("step")) { dot(27, C.cool, 14); dot(28, C.cool, 14); }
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
    const color = s.k === "knee" ? C.knee : s.k === "step" ? C.cool : handColor(s.h);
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
  const move = book[id];
  if (move) drawFigure(Demo.pose(move, ((t % move.beats) + move.beats) % move.beats, mirror), cx, 390, 115);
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

/** The demo figure, `u` pixels an arm length, the head's top near (cx, top). */
function drawFigure(p, cx, cy, u) {
  const m = (q) => [cx + q[0] * u, cy - q[1] * u];
  const lit = (k) => p.active.has(k);
  const bone = (a, b, color, on) => {
    const A = m(a), B = m(b);
    g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]);
    g.strokeStyle = on ? color : rgba(color, 0.35); g.lineWidth = on ? 16 : 12; g.lineCap = "round"; g.stroke();
  };
  const body = lit("body");
  const midS = [(p.sh[0][0] + p.sh[1][0]) / 2, (p.sh[0][1] + p.sh[1][1]) / 2];
  const midH = [(p.hips[0][0] + p.hips[1][0]) / 2, (p.hips[0][1] + p.hips[1][1]) / 2];
  bone(p.sh[0], p.sh[1], C.muted, body);
  bone(midS, midH, C.muted, body);
  bone(p.hips[0], p.hips[1], C.muted, body);
  const h = m(p.head);
  circle(h[0], h[1], u * 0.22, rgba(C.muted, 0.55));
  for (let i = 0; i < 2; i++) {
    bone(p.hips[i], p.knees[i], C.knee, lit("knee" + i));
    bone(p.knees[i], p.feet[i], C.cool, lit("feet"));
    if (lit("knee" + i)) { const k = m(p.knees[i]); circle(k[0], k[1], 22, C.knee); }
    if (lit("feet")) { const k = m(p.feet[i]); circle(k[0], k[1], 18, C.cool); }
  }
  for (let i = 0; i < 2; i++) {
    const color = i === 0 ? C.gold : C.text;
    bone(p.sh[i], p.hands[i], color, lit("hand" + i));
    const k = m(p.hands[i]);
    circle(k[0], k[1], lit("hand" + i) ? 24 : 16, rgba(color, lit("hand" + i) ? 1 : 0.4));
  }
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
