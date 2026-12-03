/* Idle T. rex: a 3D museum-style skeleton drawn as a cloud of dots, like the
 * visitor globe.
 *
 * When the visitor has not moved the mouse, scrolled or typed for a while, the
 * skeleton walks in from the left or right edge, stops beside the text column,
 * lowers its head to peer at the page, then turns to look at the visitor. As
 * soon as the visitor moves again its dots blow away and drift into
 * "Always exploring." on the home page (or into the site name in the header
 * when that line is not on screen), which glows for a moment.
 *
 * Desktop only (fine pointer, wide window); off with reduced motion and while
 * the tab is hidden. Appears at most a few times per visit.
 * Add ?rex to the URL to see it after two seconds.
 */
(() => {
  const TEST = /[?&]rex\b/.test(location.search);
  const IDLE_MS = TEST ? 2000 : 45000;
  const MAX_PER_VISIT = TEST ? 99 : 3;
  const WALK_SPEED = 62;            // px per second
  const ok = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1100px)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  if (document.querySelector(".mini-me")) return;  // the 404 page has its own character

  // ---- 3D math (y up, x toward the snout, z to the rex's left) -------------
  const mul = (a, b) => [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
  const ry = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; };   // yaw
  const rz = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; };   // pitch (+ lifts the front)
  const rx = (t) => { const c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, c, -s, 0, s, c]; };   // roll
  const app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];

  // ---- Model: bones are nodes; each node owns dots in its own frame --------
  const nodes = {};
  function node(name, parent, at) {
    nodes[name] = { name, parent, at, pts: [], eye: [], yaw: 0, pitch: 0, roll: 0, lift: [0, 0, 0] };
    return nodes[name];
  }
  const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  function line(n, a, b, step = 2.4) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), k = Math.max(1, Math.round(L / step));
    for (let i = 0; i <= k; i++) n.pts.push(lerp3(a, b, i / k));
  }
  // A bone as a thin tube: rings of dots along a segment, with knobbed ends.
  function bone(n, a, b, r0, r1 = r0, step = 3.2, ringN = 6) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
    const u = d.map((x) => x / L);
    let p = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    let v = [u[1] * p[2] - u[2] * p[1], u[2] * p[0] - u[0] * p[2], u[0] * p[1] - u[1] * p[0]];
    const vl = Math.hypot(...v); v = v.map((x) => x / vl);
    const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const k = Math.max(1, Math.round(L / step));
    for (let i = 0; i <= k; i++) {
      const t = i / k, end = i === 0 || i === k;
      const r = (r0 + (r1 - r0) * t) * (end ? 1.35 : 1), c = lerp3(a, b, t);
      const m = end ? ringN + 2 : ringN;
      for (let j = 0; j < m; j++) {
        const g = (j / m) * Math.PI * 2 + i * 0.5;
        n.pts.push([c[0] + (v[0] * Math.cos(g) + w[0] * Math.sin(g)) * r, c[1] + (v[1] * Math.cos(g) + w[1] * Math.sin(g)) * r, c[2] + (v[2] * Math.cos(g) + w[2] * Math.sin(g)) * r]);
      }
    }
  }
  // Vertebral column along a curve: a small ring per vertebra, a spine on top, chevrons below.
  function column(n, f, len, r0, r1, spine0, spine1, chevron0 = 0, chevron1 = 0, gap = 5) {
    for (let s = 0; s <= len; s += gap) {
      const t = s / len, c = f(t), r = r0 + (r1 - r0) * t;
      for (let j = 0; j < 7; j++) { const g = (j / 7) * Math.PI * 2; n.pts.push([c[0], c[1] + Math.cos(g) * r, c[2] + Math.sin(g) * r]); }
      const sp = spine0 + (spine1 - spine0) * t;
      if (sp > 0.5) line(n, [c[0], c[1] + r, 0], [c[0] - sp * 0.25, c[1] + r + sp, 0], 2.4);
      const ch = chevron0 + (chevron1 - chevron0) * t;
      if (ch > 0.5) line(n, [c[0], c[1] - r, 0], [c[0] - ch * 0.35, c[1] - r - ch, 0], 2.4);
    }
    for (let s = 0; s <= len; s += 1.6) n.pts.push(f(s / len));
  }

  function buildModel() {
    node("root", null, [0, 0, 0]);
    const pelvis = node("pelvis", "root", [0, 95, 0]);
    // Ilium plates on both sides, pubis with its "boot", ischium.
    for (const z of [-8, 8]) {
      // Ilium: a long, low blade over the hip socket (dotted outline + a few struts).
      for (let a = 0; a < Math.PI * 2; a += 0.075) {
        const c = Math.cos(a), sn = Math.sin(a);
        pelvis.pts.push([c * 28, 4 + (sn > 0 ? sn * 9 : sn * 5), z]);
      }
      for (let xx = -20; xx <= 20; xx += 8) line(pelvis, [xx, 4 - 4, z], [xx, 4 + 8 * Math.sqrt(1 - (xx / 28) ** 2), z], 2.6);
      bone(pelvis, [3, -2, z * 0.8], [13, -40, z * 0.3], 2.2, 2);
      bone(pelvis, [-6, -2, z * 0.8], [-24, -28, z * 0.3], 1.8, 1.2);
    }
    bone(pelvis, [-6, -42, 0], [26, -42, 0], 3.2, 2.4, 2.6, 7);

    const torso = node("torso", "pelvis", [10, 7, 0]);
    column(torso, (t) => [t * 70, Math.sin(t * Math.PI) * 4 - t * 2, 0], 70, 2.6, 3, 9, 6, 0, 0, 7);
    for (let x = 6; x <= 62; x += 5.2) {
      const mid = Math.sin(((x - 4) / 60) * Math.PI);
      const D = 18 + mid * 28, W = 10 + mid * 14;
      for (const side of [-1, 1]) {
        for (let a = 0; a <= 1.0001; a += 0.045) {
          torso.pts.push([x - a * 9, 2 - D * a, side * (3 + W * Math.sin(Math.PI * a * 0.82))]);
        }
      }
    }
    for (let x = 12; x <= 56; x += 4.4) {  // gastralia: belly ribs
      const mid = Math.sin(((x - 4) / 60) * Math.PI), y = 2 - (18 + mid * 28) - 4 + (x - 12) * 0.08;
      line(torso, [x - 8, y + 2, -11], [x, y, 0], 2.2);
      line(torso, [x - 8, y + 2, 11], [x, y, 0], 2.2);
    }
    for (const z of [-13, 13]) {  // tiny arms
      bone(torso, [60, -24, z], [66, -36, z * 1.05], 1.5, 1.3, 2.6, 5);
      bone(torso, [66, -36, z * 1.05], [74, -35, z * 1.05], 1.2, 1, 2.4, 4);
      line(torso, [74, -35, z * 1.05], [77, -38, z * 0.95], 1.4);
      line(torso, [74, -35, z * 1.05], [77, -36, z * 1.12], 1.4);
    }

    const neck = node("neck", "torso", [70, 2, 0]);
    column(neck, (t) => [t * 24 + Math.sin(t * Math.PI) * 2, t * 20 + Math.sin(t * Math.PI) * 4, 0], 26, 3.6, 3.2, 6, 4, 0, 0, 4.6);

    const head = node("head", "neck", [26, 22, 0]);
    // Skull as a dotted wireframe: lengthwise lines around elliptical cross
    // sections (deep and wide at the back, narrow at the snout) plus a few
    // rings, with the eye socket and the two big skull windows left open.
    const skull = (x, g) => {
      const t = (x + 2) / 62;
      // Rounded off at the back and the snout tip.
      const cap = Math.sqrt(Math.max(0.04, 1 - Math.pow(Math.max(0, x - 50) / 11, 2))) * Math.sqrt(Math.max(0.2, 1 - Math.pow(Math.max(0, 2 - x) / 5, 2)));
      const top0 = 13 - 3 * t - 6 * t * t, bot0 = -15 + 6 * t + 3 * t * t;
      const hw = (15 - t * 9) * cap, cy = (top0 + bot0) / 2, hh = (top0 - bot0) / 2 * cap;
      const top = cy + hh, bot = cy - hh;
      const y = cy + Math.sin(g) * hh, z = Math.cos(g) * hw;
      return { p: [x, y, z], yr: (y - bot) / (top - bot || 1), side: Math.abs(z) > hw * 0.45, bot, hw, t };
    };
    const open = (x, q) => q.side && (
      (x > 6 && x < 15 && q.yr > 0.5 && q.yr < 0.92) ||      // orbit
      (x > 20 && x < 36 && q.yr > 0.3 && q.yr < 0.68) ||     // antorbital window
      (x > -1 && x < 6 && q.yr > 0.25 && q.yr < 0.8));       // temporal window
    const G = 12;
    for (let j = 0; j < G; j++) {
      const g = (j / G) * Math.PI * 2;
      if (Math.sin(g) < -0.5 && j % 2) continue;             // lighter underside
      for (let x = -2; x <= 60; x += 1.7) { const q = skull(x, g); if (!open(x, q)) head.pts.push(q.p); }
    }
    for (let x = 4; x <= 60; x += 11) {
      for (let j = 0; j < 28; j++) { const q = skull(x, (j / 30) * Math.PI * 2); if (!open(x, q)) head.pts.push(q.p); }
    }
    for (let x = 16; x < 58; x += 3.6) {                     // upper teeth
      const q = skull(x, 0), zz = q.hw * 0.82;
      line(head, [x, q.bot, zz], [x + 0.8, q.bot - 4.2 + q.t * 1.5, zz], 1.1);
      line(head, [x, q.bot, -zz], [x + 0.8, q.bot - 4.2 + q.t * 1.5, -zz], 1.1);
    }
    for (const z of [-1, 1]) {                                               // glowing eyes
      for (let a = 0; a < Math.PI * 2; a += 0.6) head.eye.push([10.5 + Math.cos(a) * 1.4, 7.2 + Math.sin(a) * 1.4, z * 10.6]);
      head.eye.push([10.5, 7.2, z * 10.6]);
    }

    const jaw = node("jaw", "head", [-1, -13, 0]);
    for (let x = 0; x <= 60; x += 1.7) {
      const t = x / 60, hw = 13.5 - t * 9, h = 8 - t * 4.5;
      for (const s of [-1, 1]) {
        const zz = s * hw;
        jaw.pts.push([x, -h, zz], [x, 0, zz]);
        if (Math.round(x / 1.7) % 3 === 0) jaw.pts.push([x, -h * 0.5, zz * 1.02]);
      }
    }
    for (let x = 17; x < 58; x += 3.6) {
      const t = x / 60, zz = (13.5 - t * 9) * 0.9;
      line(jaw, [x, 0, zz], [x + 0.6, 3.6 - t * 1.2, zz], 1.1);
      line(jaw, [x, 0, -zz], [x + 0.6, 3.6 - t * 1.2, -zz], 1.1);
    }
    for (let z = -4.5; z <= 4.5; z += 1.5) jaw.pts.push([60, -2.5, z]);

    // Tail: three segments so it can sway.
    const tail1 = node("tail1", "pelvis", [-16, 6, 0]);
    column(tail1, (t) => [-t * 58, -t * 3, 0], 58, 3, 2.4, 9, 6, 9, 6, 6);
    const tail2 = node("tail2", "tail1", [-58, -3, 0]);
    column(tail2, (t) => [-t * 56, -t * 4, 0], 56, 2.3, 1.5, 5.5, 2.5, 6, 3, 5.6);
    const tail3 = node("tail3", "tail2", [-56, -4, 0]);
    column(tail3, (t) => [-t * 52, -t * 2, 0], 52, 1.4, 0.5, 2, 0, 3, 0, 4.4);

    for (const [name, z] of [["L", 12], ["R", -12]]) {
      const thigh = node("thigh" + name, "pelvis", [0, -2, z]);
      bone(thigh, [0, 0, 0], [14, -40, 0], 3.4, 2.8);
      const shin = node("shin" + name, "thigh" + name, [14, -40, 0]);
      bone(shin, [0, 0, 0], [-8, -38, 0], 2.8, 2.1);
      bone(shin, [1.5, -4, 3.2], [-6.5, -36, 2.4], 1.1, 0.9, 3.6, 4);   // fibula
      const foot = node("foot" + name, "shin" + name, [-8, -38, 0]);
      bone(foot, [0, 0, 0], [6, -17, 0], 2, 1.8, 2.8, 5);
      const toes = node("toes" + name, "foot" + name, [6, -17, 0]);
      for (const tz of [-4.5, 0, 4.5]) {
        bone(toes, [0, 0, 0], [12 + (tz ? -2 : 1), -1, tz], 1.3, 0.9, 2.2, 4);
        line(toes, [12 + (tz ? -2 : 1), -1, tz], [15 + (tz ? -2 : 1), -2.5, tz], 1);
      }
      line(toes, [0, 0, 0], [-5, 2, tz0(z)], 1.2);   // dewclaw
    }
  }
  const tz0 = (z) => (z > 0 ? 2 : -2);

  // World transforms for every node, then every dot.
  const ORDER = ["root", "pelvis", "torso", "neck", "head", "jaw", "tail1", "tail2", "tail3",
                 "thighL", "shinL", "footL", "toesL", "thighR", "shinR", "footR", "toesR"];
  function solve() {
    for (const name of ORDER) {
      const n = nodes[name];
      const r = mul(mul(ry(n.yaw), rz(n.pitch)), rx(n.roll));
      const at = [n.at[0] + n.lift[0], n.at[1] + n.lift[1], n.at[2] + n.lift[2]];
      if (!n.parent) { n.R = r; n.T = at; continue; }
      const p = nodes[n.parent];
      const o = app(p.R, at);
      n.R = mul(p.R, r);
      n.T = [p.T[0] + o[0], p.T[1] + o[1], p.T[2] + o[2]];
    }
  }

  // ---- Rendering -----------------------------------------------------------
  let canvas, ctx, dpr = 1, dotColor = "#888", eyeColor = "#06c";
  let x = 0, targetX = 0, dir = 1, scale = 0.8, viewYaw = 0.4;
  const PITCH = 0.16, FOCAL = 1100;

  function project(out, outEye) {
    solve();
    const cy = Math.cos(viewYaw), sy = Math.sin(viewYaw), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
    const groundY = innerHeight - 10;
    let zmin = Infinity, zmax = -Infinity;
    const put = (arr, w) => {
      const vx = w[0] * cy + w[2] * sy, vz0 = -w[0] * sy + w[2] * cy;
      const vy = w[1] * cp + vz0 * sp, vz = -w[1] * sp + vz0 * cp;
      const f = FOCAL / (FOCAL + vz);
      arr.push(x + vx * scale * f, groundY - vy * scale * f, vz);
      if (vz < zmin) zmin = vz; if (vz > zmax) zmax = vz;
    };
    for (const name of ORDER) {
      const n = nodes[name];
      for (const p of n.pts) { const q = app(n.R, p); put(out, [q[0] + n.T[0], q[1] + n.T[1], q[2] + n.T[2]]); }
      for (const p of n.eye) { const q = app(n.R, p); put(outEye, [q[0] + n.T[0], q[1] + n.T[1], q[2] + n.T[2]]); }
    }
    return [zmin, zmax];
  }

  function draw() {
    const pts = [], eyes = [];
    const [zmin, zmax] = project(pts, eyes);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const s = Math.max(1, 1.5 * scale);
    // Four depth bands: nearer dots are darker, like the globe's shading.
    const bands = [[], [], [], []], span = zmax - zmin || 1;
    for (let i = 0; i < pts.length; i += 3) bands[Math.min(3, ((pts[i + 2] - zmin) / span * 4) | 0)].push(pts[i], pts[i + 1]);
    ctx.fillStyle = dotColor;
    [0.95, 0.72, 0.5, 0.32].forEach((a, b) => {
      ctx.globalAlpha = a;
      ctx.beginPath();
      const arr = bands[b];
      for (let i = 0; i < arr.length; i += 2) ctx.rect(arr[i] - s / 2, arr[i + 1] - s / 2, s, s);
      ctx.fill();
    });
    ctx.fillStyle = eyeColor;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    // Only the eye on the side facing us (the two eyes are stored one after the other).
    const half = eyes.length / 2;
    let za = 0, zb = 0;
    for (let i = 0; i < half; i += 3) { za += eyes[i + 2]; zb += eyes[half + i + 2]; }
    for (let i = za < zb ? 0 : half, end = i + half; i < end; i += 3) ctx.rect(eyes[i] - s / 2, eyes[i + 1] - s / 2, s, s);
    ctx.fill();
    return pts;
  }

  // ---- Poses ---------------------------------------------------------------
  const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  function rest() { for (const n of Object.values(nodes)) { n.yaw = n.pitch = n.roll = 0; n.lift = [0, 0, 0]; } }

  function walkPose(phase, amt, t) {
    rest();
    for (const [side, off] of [["L", 0], ["R", Math.PI]]) {
      const p = phase + off;
      const swing = Math.sin(p) * 0.38 * amt;
      const lift = Math.max(0, Math.cos(p)) * 0.75 * amt;
      nodes["thigh" + side].pitch = swing;
      nodes["shin" + side].pitch = -lift;
      nodes["foot" + side].pitch = lift * 0.55 - swing * 0.4;
      nodes["toes" + side].pitch = -(swing - lift + (lift * 0.55 - swing * 0.4)) * 0.9;
    }
    nodes.pelvis.lift = [0, -(1 - Math.cos(phase * 2)) * 1.6 * amt, 0];
    nodes.pelvis.roll = Math.sin(phase) * 0.025 * amt;
    nodes.torso.pitch = Math.sin(phase * 2) * 0.012 * amt;
    nodes.neck.pitch = -0.08 + Math.sin(phase * 2 + 0.6) * 0.04 * amt;
    nodes.head.pitch = 0.06 - Math.sin(phase * 2 + 0.6) * 0.04 * amt;
    nodes.tail1.yaw = Math.sin(phase) * 0.06 * amt;
    nodes.tail2.yaw = Math.sin(phase - 0.6) * 0.08 * amt;
    nodes.tail3.yaw = Math.sin(phase - 1.2) * 0.1 * amt;
    nodes.tail1.pitch = 0.04;
    nodes.jaw.pitch = -0.04 - Math.max(0, Math.sin(t * 0.7)) * 0.04;
  }

  // Curious, lamp-like looking: lower the head toward the page and tilt it,
  // pause, then swing round to look at the visitor and tilt the other way.
  function lookPose(s) {
    rest();
    const breathe = Math.sin(s * 1.5);
    const down = ease((s - 0.3) / 1.4);
    const cyc = Math.max(0, s - 1.8) % 10;
    const atYou = ease((cyc - 3.2) / 0.9) - ease((cyc - 7.2) / 1.0);      // turn to the visitor and back
    const tilt = -ease(cyc / 0.7) + ease((cyc - 1.8) / 0.6) * 0.6       // tilt at the page
               + ease((cyc - 4.4) / 0.6) * 0.9 - ease((cyc - 6.4) / 0.7) * 0.5;
    const sniff = cyc > 8.4 && cyc < 9.6 ? Math.sin((cyc - 8.4) / 1.2 * Math.PI * 3) : 0;
    nodes.pelvis.lift = [0, -down * 6 + breathe * 0.4, 0];
    nodes.pelvis.pitch = -down * 0.06;
    nodes.torso.pitch = -down * 0.05 + breathe * 0.006;
    nodes.neck.pitch = -0.08 - down * 0.4 + atYou * 0.3;
    nodes.neck.yaw = atYou * 0.35 * dir;
    nodes.head.pitch = 0.06 - down * 0.16 + atYou * 0.08 + sniff * 0.03;
    nodes.head.yaw = atYou * 0.55 * dir;
    nodes.head.roll = tilt * 0.32 * dir;
    nodes.jaw.pitch = -0.04 - Math.abs(sniff) * 0.1;
    for (const sd of ["L", "R"]) {                                          // crouch a little
      nodes["thigh" + sd].pitch = down * 0.16;
      nodes["shin" + sd].pitch = -down * 0.3;
      nodes["foot" + sd].pitch = down * 0.14;
    }
    nodes.tail1.pitch = 0.04 + down * 0.05;
    nodes.tail1.yaw = Math.sin(s * 0.8) * 0.05;
    nodes.tail2.yaw = Math.sin(s * 0.8 - 0.7) * 0.08;
    nodes.tail3.yaw = Math.sin(s * 0.8 - 1.4) * 0.12;
  }

  // ---- Lifecycle -----------------------------------------------------------
  let state = "off", timer = 0, raf = 0, shown = 0, last = 0, phase = 0, arrivedAt = 0, t0 = 0;

  function textColumn() {
    const m = document.getElementById("content");
    const r = m ? m.getBoundingClientRect() : { left: innerWidth / 2 - 380, right: innerWidth / 2 + 380 };
    return { left: Math.max(0, r.left), right: Math.min(innerWidth, r.right) };
  }

  function bounds() {
    const pts = [], eyes = [];
    project(pts, eyes);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pts.length; i += 3) { lo = Math.min(lo, pts[i] - x); hi = Math.max(hi, pts[i] - x); }
    return [lo, hi];
  }

  function enter() {
    if (state !== "off" || shown >= MAX_PER_VISIT || !ok.matches || still.matches || document.hidden) return;
    if (!nodes.root) buildModel();
    shown++;
    canvas = document.createElement("canvas");
    canvas.className = "idle-rex";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const cs = getComputedStyle(canvas);
    dotColor = cs.color;
    eyeColor = cs.getPropertyValue("--accent").trim() || "#06c";

    dir = Math.random() < 0.5 ? 1 : -1;      // 1: comes in from the left, facing right
    viewYaw = dir > 0 ? 0.42 : Math.PI - 0.42;
    const col = textColumn();
    const margin = Math.min(col.left, innerWidth - col.right);
    x = 0; scale = 1; lookPose(30);
    const [lo0, hi0] = bounds();
    scale = Math.max(0.42, Math.min(0.85, (margin - 56) / (hi0 - lo0)));
    walkPose(0, 1, 0);
    const [lo, hi] = bounds();
    if (dir > 0) { x = -hi - 12; targetX = Math.max(24 - lo, col.left - 4 - hi); }
    else { x = innerWidth - lo + 12; targetX = Math.min(innerWidth - 24 - hi, col.right + 4 - lo); }
    state = "walk";
    t0 = last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state === "walk") {
      const remaining = (targetX - x) * dir;
      const speed = WALK_SPEED * Math.min(1, Math.max(0.3, remaining / 70));
      x += dir * speed * dt;
      phase += dt * speed / (scale * 74 / Math.PI);     // stride matches ground speed
      const amt = Math.min(1, remaining / 20);
      walkPose(phase, amt, (now - t0) / 1000);
      if (remaining <= 0.5) { state = "look"; arrivedAt = now; }
    } else if (state === "look") {
      const s = (now - arrivedAt) / 1000;
      lookPose(s);   // its curves start at the standing pose, so there is no jump
    }
    draw();
    raf = requestAnimationFrame(tick);
  }

  function hide() {
    cancelAnimationFrame(raf);
    if (canvas) canvas.remove();
    canvas = null;
    state = "off";
  }

  // ---- Dissolve into dust --------------------------------------------------
  function dissolve(cx, cy) {
    if (state !== "walk" && state !== "look") return;
    state = "dust";
    cancelAnimationFrame(raf);
    const pts = draw();

    const target = pickTarget();
    const tr = target.getBoundingClientRect();
    let far = 1;
    for (let i = 0; i < pts.length; i += 3) far = Math.max(far, Math.hypot(pts[i] - cx, pts[i + 1] - cy));
    const ps = [];
    for (let i = 0; i < pts.length; i += 3) {
      const px = pts[i], py = pts[i + 1];
      const ax = px - cx, ay = py - cy, an = Math.hypot(ax, ay) || 1;
      ps.push({
        x0: px, y0: py,
        // Blown away from the pointer and upward, then drawn to the target.
        c1x: px + ax / an * (40 + Math.random() * 110), c1y: py - 70 - Math.random() * 160 + ay / an * 30,
        x1: tr.left + Math.random() * tr.width, y1: tr.top + tr.height * (0.2 + Math.random() * 0.6),
        delay: (an / far) * 500 + Math.random() * 180,
        dur: 1200 + Math.random() * 800,
        r: Math.max(1, 1.5 * scale) * (0.7 + Math.random() * 0.6),
      });
    }

    const start = performance.now();
    let glowed = false;
    const frame = (now) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.fillStyle = dotColor;
      let alive = 0, arrived = 0;
      for (const p of ps) {
        const u = (now - start - p.delay) / p.dur;
        if (u >= 1) { arrived++; continue; }
        alive++;
        const e = u <= 0 ? 0 : 1 - Math.pow(1 - u, 2.2) * (1 - u * 0.2);
        const a = 1 - e, b = e;
        const px = a * a * p.x0 + 2 * a * b * p.c1x + b * b * p.x1;
        const py = a * a * p.y0 + 2 * a * b * p.c1y + b * b * p.y1;
        ctx.globalAlpha = 0.85 * (1 - Math.max(0, u - 0.75) / 0.25);
        ctx.fillRect(px - p.r / 2, py - p.r / 2, p.r, p.r);
      }
      if (!glowed && arrived > ps.length * 0.45) {
        glowed = true;
        target.classList.add("rex-glow");
        setTimeout(() => target.classList.remove("rex-glow"), 1600);
      }
      if (alive) raf = requestAnimationFrame(frame);
      else { hide(); schedule(); }
    };
    raf = requestAnimationFrame(frame);
  }

  function pickTarget() {
    const lede = document.querySelector("[data-rex-target]");
    if (lede) {
      const r = lede.getBoundingClientRect();
      if (r.top > 60 && r.bottom < innerHeight - 20) return lede;
    }
    return document.querySelector(".site-brand") || document.body;
  }

  // ---- Idle detection ------------------------------------------------------
  let lastX = -1, lastY = -1;
  function schedule() {
    clearTimeout(timer);
    if (state === "off") timer = setTimeout(enter, IDLE_MS);
  }
  function activity(e) {
    if (state === "walk" || state === "look") dissolve(e.clientX ?? innerWidth / 2, e.clientY ?? innerHeight / 2);
    else schedule();
  }
  addEventListener("mousemove", (e) => {
    if (Math.abs(e.clientX - lastX) + Math.abs(e.clientY - lastY) < 3) return;  // ignore jitter
    lastX = e.clientX; lastY = e.clientY;
    activity(e);
  }, { passive: true });
  ["wheel", "scroll", "keydown", "pointerdown", "touchstart"].forEach((type) =>
    addEventListener(type, activity, { passive: true }));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { clearTimeout(timer); if (state === "walk" || state === "look") hide(); }
    else schedule();
  });
  addEventListener("resize", () => {
    if (state === "walk" || state === "look") hide();
    schedule();
  });
  schedule();
})();
