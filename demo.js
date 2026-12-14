// The move demo figure (a port of app/lib/games/punch_demo.dart: keep the
// two in step). Figure units: arm length 1, x right on screen, y up; the
// person's left (side 0) on screen right.
"use strict";

const Demo = (() => {
  const DIRS = {
    up: [0, 1], down: [0, -1], out: [1, 0], in: [-1, 0],
    up_out: [0.7071, 0.7071], up_in: [-0.7071, 0.7071],
    down_out: [0.7071, -0.7071], down_in: [-0.7071, -0.7071],
  };
  const pos = (p) => (Array.isArray(p) && p.length === 2 ? [+p[0], +p[1]] : [0, 0]);

  /** The moves of a dance file, by key. */
  function parseBook(file) {
    const out = {};
    const moves = (file && file.moves) || {};
    for (const key of Object.keys(moves)) {
      const m = moves[key];
      if (!m || typeof m.name !== "string" || typeof m.beats !== "number" || !Array.isArray(m.acts)) continue;
      const acts = [];
      for (const a of m.acts) {
        const what = ["punch", "slash", "path", "step", "squat", "knee"].includes(a && a.do) ? a.do : null;
        if (!what || typeof a.b !== "number") continue;
        const from = pos(a.from);
        const to = a.to == null ? from : pos(a.to);
        acts.push({
          b: a.b, what, side: a.side === "right" ? 1 : 0,
          at: pos(a.at), dir: DIRS[a.dir] || [0, 0],
          from, to, via: a.via == null ? [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2] : pos(a.via),
          len: typeof a.len === "number" ? a.len : 0,
        });
      }
      out[key] = { name: m.name, beats: m.beats, acts };
    }
    return out;
  }

  const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const smooth = (x) => x * x * (3 - 2 * x);
  function weight(t, b, lead = 0.6, hold = 0.15, tail = 0.6) {
    const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
    if (t < b) return ease(1 - (b - t) / lead);
    if (t <= b + hold) return 1;
    return ease(1 - (t - b - hold) / tail);
  }
  function curve(a, t) {
    const u = 1 - t;
    return [
      a.from[0] * u * u + a.via[0] * 2 * u * t + a.to[0] * t * t,
      a.from[1] * u * u + a.via[1] * 2 * u * t + a.to[1] * t * t,
    ];
  }

  /**
   * The middle joint of a limb from a to c (bones l1, l2), bending toward
   * pref; crossing the limb's line smoothly; soften keeps small bends small
   * (punch_demo.dart bendJoint: keep in step).
   */
  function bendJoint(a, c, l1, l2, pref, soften = false) {
    const d = [c[0] - a[0], c[1] - a[1]];
    let dist = Math.hypot(d[0], d[1]);
    const pl = Math.max(Math.hypot(pref[0], pref[1]), 1e-6);
    if (dist < 1e-9) return [a[0] + (pref[0] / pl) * l1, a[1] + (pref[1] / pl) * l1];
    const u = [d[0] / dist, d[1] / dist];
    dist = Math.min(dist, l1 + l2 - 1e-4);
    const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    let h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    if (soften) h *= clamp(h / 0.5, 0.3, 1);
    const n = [-u[1], u[0]];
    const BAND = 0.35;
    const side = ((n[0] * pref[0] + n[1] * pref[1]) / pl + BAND) / (2 * BAND);
    const k = side <= 0 ? 0 : side >= 1 ? 1 : side * side * (3 - 2 * side);
    const joint = [a[0] + u[0] * x + n[0] * h * (2 * k - 1), a[1] + u[1] * x + n[1] * h * (2 * k - 1)];
    const f = clamp(Math.hypot(d[0], d[1]) / 0.45, 0, 1);
    const e = lerp([a[0] + (pref[0] / pl) * l1, a[1] + (pref[1] / pl) * l1], joint, f * f * (3 - 2 * f));
    const te = Math.hypot(e[0] - c[0], e[1] - c[1]);
    return te > l2 ? [c[0] + ((e[0] - c[0]) / te) * l2, c[1] + ((e[1] - c[1]) / te) * l2] : e;
  }

  /** How much the figure grooves in each part of the song. */
  function grooveFor(section) {
    return { intro: 0.3, warm: 0.45, verse: 0.65, build: 0.8, drop: 1.0, breakdown: 0.4, outro: 0.4 }[section] ?? 0.5;
  }

  /** The figure doing `move` at beat `t` into it (looping), mirrored or not, grooving. */
  function pose(move, t, mirror, groove = 0) {
    const beats = Math.max(1, move.beats);
    t = ((t % beats) + beats) % beats;
    const acts = move.acts.map((a) => (mirror ? Object.assign({}, a, { side: 1 - a.side }) : a));
    const sx = (side) => (side === 0 ? 1 : -1);
    const phase = t - Math.floor(t);
    const dip = groove * 0.07 * (0.5 + 0.5 * Math.cos(2 * Math.PI * phase));
    const sway = groove * 0.06 * Math.sin(Math.PI * t);
    const steps = acts.filter((a) => a.what === "step").sort((a, b) => a.b - b.b);
    const stance = 0.16;
    let shift = 0, bounce = 0;
    const footX = [stance + 0.08, -stance - 0.08];
    const lift = [0, 0];
    if (steps.length) {
      let c = sx(steps[steps.length - 1].side) * 0.45;
      shift = c;
      footX[0] = c + stance;
      footX[1] = c - stance;
      for (const st of [...steps, { b: steps[0].b + beats, side: steps[0].side }]) {
        if (t < st.b - 0.5) break;
        const c1 = sx(st.side) * 0.45;
        const lead = st.side, trail = 1 - lead;
        const kl = clamp((t - (st.b - 0.5)) / 0.5, 0, 1);
        const kt = clamp((t - st.b) / 0.45, 0, 1);
        const kh = clamp((t - (st.b - 0.35)) / 0.6, 0, 1);
        footX[lead] += (c1 + sx(lead) * stance - footX[lead]) * smooth(kl);
        footX[trail] += (c1 + sx(trail) * stance - footX[trail]) * smooth(kt);
        lift[lead] = Math.sin(Math.PI * kl) * 0.3;
        lift[trail] = Math.sin(Math.PI * kt) * 0.2;
        shift = c + (c1 - c) * smooth(kh);
        bounce = Math.max(bounce, 0.08 * Math.sin(Math.PI * kh));
        c = c1;
      }
    }
    shift += sway * (steps.length ? 0.4 : 1);
    const active = new Set();
    if (steps.some((s) => weight(t, s.b, 0.7, 0.15, 0.5) > 0.3)) active.add("feet");
    let drop = 0;
    for (const a of acts) {
      if (a.what !== "squat") continue;
      const w = weight(t, a.b, 0.9, 0.2, 0.8);
      drop = Math.max(drop, 0.45 * w);
      if (w > 0.3) active.add("body");
    }
    drop = Math.max(drop, bounce) + dip;
    const tilt = groove * 0.035 * Math.sin(Math.PI * t);
    const chest = shift - 0.4 * sway * (steps.length ? 0.4 : 1);
    const sh = [[chest + 0.3, -drop + tilt], [chest - 0.3, -drop - tilt]];
    const hips = [[shift + 0.2, -1 - drop], [shift - 0.2, -1 - drop]];
    const feet = [[footX[0], -2.6 + lift[0]], [footX[1], -2.6 + lift[1]]];
    const knees = [0, 1].map((i) => bendJoint(hips[i], feet[i], 0.8, 0.8, [sx(i), 0.15], true));
    const pointed = [lift[0] / 0.2, lift[1] / 0.2];
    for (const a of acts) {
      if (a.what !== "knee") continue;
      const w = weight(t, a.b, 0.5, 0.15, 0.5);
      if (w <= 0) continue;
      const i = a.side;
      const up = [hips[i][0] + sx(i) * 0.25, hips[i][1] + 0.05];
      knees[i] = lerp(knees[i], up, w);
      feet[i] = lerp(feet[i], add(up, [sx(i) * 0.05, -0.7]), w);
      pointed[i] = Math.max(pointed[i], w);
      if (w > 0.3) active.add("knee" + i);
    }
    const toes = [0, 1].map((i) =>
      lerp(add(feet[i], [sx(i) * 0.07, -0.13]), add(feet[i], [sx(i) * 0.02, -0.19]), clamp(pointed[i], 0, 1)));
    const guarding = acts.some((a) => a.what === "punch" || a.what === "slash" || a.what === "path");
    const rest = [0, 1].map((i) => guarding
      ? add(sh[i], [-sx(i) * 0.15, -0.02])
      : add(sh[i], [sx(i) * 0.1 + groove * 0.06 * Math.sin(Math.PI * t + i * Math.PI), -0.92]));
    const hands = [rest[0], rest[1]];
    const best = [0, 0];
    const place = (side, p) => add(sh[side], [sx(side) * p[0], p[1]]);
    for (const a of acts) {
      const i = a.side;
      if (a.what === "punch") {
        const w = weight(t, a.b, 0.45, 0.15, 0.5);
        if (w > best[i]) { best[i] = w; hands[i] = lerp(rest[i], place(i, a.at), w); }
      } else if (a.what === "slash") {
        const wind = [a.at[0] - a.dir[0] * 0.45, a.at[1] - a.dir[1] * 0.45];
        const follow = [a.at[0] + a.dir[0] * 0.35, a.at[1] + a.dir[1] * 0.35];
        const w = weight(t, a.b, 0.7, 0.25, 0.5);
        if (w > best[i]) {
          best[i] = w;
          const k = clamp((t - (a.b - 0.35)) / 0.5, 0, 1);
          hands[i] = lerp(rest[i], place(i, lerp(wind, follow, k)), w);
        }
      } else if (a.what === "path") {
        const into = (t - a.b) / Math.max(a.len, 0.5);
        const w = into < 0 ? weight(t, a.b, 0.6, 0) : into <= 1 ? 1 : weight(t, a.b + a.len, 0.6, 0);
        if (w > best[i]) { best[i] = w; hands[i] = lerp(rest[i], place(i, curve(a, clamp(into, 0, 1))), w); }
      }
    }
    for (let i = 0; i < 2; i++) if (best[i] > 0.3) active.add("hand" + i);
    const elbows = [0, 1].map((i) => bendJoint(sh[i], hands[i], 0.52, 0.52, [sx(i) * 0.8, -1]));
    const nod = groove * 0.03 * (0.5 + 0.5 * Math.cos(2 * Math.PI * phase));
    return { sh, elbows, hands, hips, knees, feet, toes, head: [chest, 0.55 - drop - nod], active };
  }

  /** What the figure shows at song beat k (DanceView.demoAt in the app). */
  function demoAt(d, k) {
    if (d.name == null && d.next != null) return [d.nextId, d.nextMirror, k - (Math.floor(k) + d.nextIn) + 4];
    return [d.id, d.mirror, d.beat + (k - Math.floor(k))];
  }

  return { parseBook, pose, demoAt, grooveFor };
})();
