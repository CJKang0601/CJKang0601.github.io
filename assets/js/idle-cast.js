/* Idle visitors: 3D figures drawn as clouds of dots, like the visitor globe.
 *
 * When the visitor has not moved the mouse, scrolled or typed for a while, one
 * of two characters walks in from the left or right edge (they take turns):
 *
 *  - a museum-style T. rex skeleton, which stops beside the text column,
 *    lowers its head to peer at the page, then turns to look at the visitor;
 *  - a ronin, who finds an empty margin, chooses which way to face, and
 *    practises a sword form: bow, draw, cuts, shake off, sheathe, bow. Then he
 *    may turn round and go again, or walk across to the other margin.
 *
 * As soon as the visitor moves again the figure's dots blow away and drift
 * into "Always exploring." on the home page (or into the site name in the
 * header when that line is not on screen), which glows for a moment.
 *
 * Desktop only (fine pointer, wide window); off with reduced motion and while
 * the tab is hidden. Appears at most a few times per visit.
 * Add ?rex or ?ronin to the URL to see that one after two seconds.
 */
(() => {
  const FORCE = (location.search.match(/[?&](rex|ronin)\b/) || [])[1];
  const IDLE_MS = FORCE ? 2000 : 45000;
  const MAX_PER_VISIT = FORCE ? 99 : 3;
  const ok = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1100px)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  if (document.querySelector(".mini-me")) return;  // the 404 page has its own character

  // ---- 3D math (y up, x forward, z to the figure's left) -------------------
  const mul = (a, b) => [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
  const ry = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; };   // yaw
  const rz = (t) => { const c = Math.cos(t), s = Math.sin(t); return [c, -s, 0, s, c, 0, 0, 0, 1]; };   // pitch (+ raises the front)
  const rx = (t) => { const c = Math.cos(t), s = Math.sin(t); return [1, 0, 0, 0, c, -s, 0, s, c]; };   // roll
  const app = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

  // ---- Models: bones are nodes; each node owns dots in its own frame -------
  // `nodes` and `ORDER` point at the active character's model.
  let nodes = {}, ORDER = [];
  function node(name, parent, at) {
    nodes[name] = { name, parent, at, pts: [], eye: [], yaw: 0, pitch: 0, roll: 0, lift: [0, 0, 0], hidden: false };
    ORDER.push(name);
    return nodes[name];
  }
  function rest() { for (const n of Object.values(nodes)) { n.yaw = n.pitch = n.roll = 0; n.lift = [0, 0, 0]; } }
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

  // An elliptical shell (cloth, a head): rings along a segment, plus lengthwise
  // lines so it reads as a surface without filling it in.
  function shell(n, a, b, rx0, rz0, rx1, rz1, ringStep = 4.5, ringN = 16, lines = 8) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), k = Math.max(1, Math.round(L / ringStep));
    const at = (t, g) => { const c = lerp3(a, b, t); return [c[0] + Math.cos(g) * (rx0 + (rx1 - rx0) * t), c[1], c[2] + Math.sin(g) * (rz0 + (rz1 - rz0) * t)]; };
    for (let i = 0; i <= k; i++) for (let j = 0; j < ringN; j++) n.pts.push(at(i / k, (j / ringN) * Math.PI * 2));
    const m = Math.max(1, Math.round(L / 2.2));
    for (let j = 0; j < lines; j++) for (let i = 0; i <= m; i++) n.pts.push(at(i / m, (j / lines) * Math.PI * 2 + 0.2));
  }
  function ellipsoid(n, c, r, rings = 9, per = 18) {
    for (let i = 1; i < rings; i++) {
      const v = (i / rings) * Math.PI, y = Math.cos(v), rr = Math.sin(v), m = Math.max(5, Math.round(per * rr));
      for (let j = 0; j < m; j++) { const g = (j / m) * Math.PI * 2 + i * 0.3; n.pts.push([c[0] + Math.cos(g) * rr * r[0], c[1] + y * r[1], c[2] + Math.sin(g) * rr * r[2]]); }
    }
    for (let i = 0; i <= 24; i++) { const v = (i / 24) * Math.PI * 2; n.pts.push([c[0] + Math.sin(v) * r[0], c[1] + Math.cos(v) * r[1], c[2]]); }
  }
  function ring(n, c, r, axis = "x", per = 14) {
    for (let j = 0; j < per; j++) {
      const g = (j / per) * Math.PI * 2, u = Math.cos(g) * r, v = Math.sin(g) * r;
      n.pts.push(axis === "x" ? [c[0], c[1] + u, c[2] + v] : axis === "y" ? [c[0] + u, c[1], c[2] + v] : [c[0] + u, c[1] + v, c[2]]);
    }
  }

  // ======================= T. rex ===========================================
  function buildRex() {
    node("root", null, [0, 0, 0]);
    const pelvis = node("pelvis", "root", [0, 97, 0]);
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
    // Proportions follow a measured T. rex mount: a long back and tail, and a
    // skull about as long as the thigh bone.
    column(torso, (t) => [t * 95, Math.sin(t * Math.PI) * 5 - t * 3, 0], 95, 2.6, 3, 10, 6, 0, 0, 7);
    for (let x = 8; x <= 86; x += 5.6) {
      const mid = Math.sin(((x - 4) / 84) * Math.PI);
      const D = 20 + mid * 30, W = 10 + mid * 15;
      for (const side of [-1, 1]) {
        for (let a = 0; a <= 1.0001; a += 0.045) {
          torso.pts.push([x - a * 13, 2 - D * a, side * (3 + W * Math.sin(Math.PI * a * 0.82))]);
        }
      }
    }
    for (let x = 14; x <= 76; x += 4.4) {  // gastralia: belly ribs
      const mid = Math.sin(((x - 12) / 84) * Math.PI), y = 2 - (20 + mid * 30) - 2 + (x - 14) * 0.08;
      line(torso, [x - 8, y + 2, -11], [x, y, 0], 2.2);
      line(torso, [x - 8, y + 2, 11], [x, y, 0], 2.2);
    }
    for (const z of [-13, 13]) {  // tiny arms
      bone(torso, [84, -26, z], [90, -38, z * 1.05], 1.5, 1.3, 2.6, 5);
      bone(torso, [90, -38, z * 1.05], [97, -37, z * 1.05], 1.2, 1, 2.4, 4);
      line(torso, [97, -37, z * 1.05], [100, -40, z * 0.95], 1.4);
      line(torso, [97, -37, z * 1.05], [100, -38, z * 1.12], 1.4);
    }

    const neck = node("neck", "torso", [95, 2, 0]);
    column(neck, (t) => [t * 30 + Math.sin(t * Math.PI) * 2.5, t * 26 + Math.sin(t * Math.PI) * 5, 0], 34, 6, 5, 9, 5, 0, 0, 4.2);   // short, thick neck

    const head = node("head", "neck", [32, 28, 0]);
    // Skull as a dotted wireframe: lengthwise lines around elliptical cross
    // sections (deep and wide at the back, narrow at the snout) plus a few
    // rings, with the eye socket and the two big skull windows left open.
    const skull = (x, g) => {
      const t = (x + 2) / 62;
      // Rounded off at the back and the snout tip.
      const cap = Math.sqrt(Math.max(0.04, 1 - Math.pow(Math.max(0, x - 50) / 11, 2))) * Math.sqrt(Math.max(0.2, 1 - Math.pow(Math.max(0, 2 - x) / 5, 2)));
      const top0 = 15 - 3 * t - 6 * t * t, bot0 = -19 + 9 * t + 3 * t * t;   // deep at the back, blunt snout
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

    // The skull is drawn at a convenient size above; scale it to about the
    // length of the femur.
    const SK = 0.72;
    for (const n of [head, jaw]) for (const q of [...n.pts, ...n.eye]) { q[0] *= SK; q[1] *= SK; q[2] *= SK; }
    jaw.at = jaw.at.map((v) => v * SK);

    // Tail: three segments so it can sway.
    const tail1 = node("tail1", "pelvis", [-16, 6, 0]);
    column(tail1, (t) => [-t * 66, -t * 3, 0], 66, 3, 2.4, 9, 6, 9, 6, 6);
    const tail2 = node("tail2", "tail1", [-66, -3, 0]);
    column(tail2, (t) => [-t * 64, -t * 4, 0], 64, 2.3, 1.5, 5.5, 2.5, 6, 3, 5.6);
    const tail3 = node("tail3", "tail2", [-64, -4, 0]);
    column(tail3, (t) => [-t * 60, -t * 2, 0], 60, 1.4, 0.5, 2, 0, 3, 0, 4.4);

    for (const [name, z] of [["L", 12], ["R", -12]]) {
      const thigh = node("thigh" + name, "pelvis", [0, -2, z]);
      bone(thigh, [0, 0, 0], [14, -40, 0], 3.4, 2.8);
      const shin = node("shin" + name, "thigh" + name, [14, -40, 0]);
      bone(shin, [0, 0, 0], [-8, -38, 0], 2.8, 2.1);
      bone(shin, [1.5, -4, 3.2], [-6.5, -36, 2.4], 1.1, 0.9, 3.6, 4);   // fibula
      const foot = node("foot" + name, "shin" + name, [-8, -38, 0]);
      bone(foot, [0, 0, 0], [6, -19, 0], 2, 1.8, 2.8, 5);
      const toes = node("toes" + name, "foot" + name, [6, -19, 0]);
      for (const tz of [-4.5, 0, 4.5]) {
        bone(toes, [0, 0, 0], [12 + (tz ? -2 : 1), -1, tz], 1.3, 0.9, 2.2, 4);
        line(toes, [12 + (tz ? -2 : 1), -1, tz], [15 + (tz ? -2 : 1), -2.5, tz], 1);
      }
      line(toes, [0, 0, 0], [-5, 2, tz0(z)], 1.2);   // dewclaw
    }
  }
  const tz0 = (z) => (z > 0 ? 2 : -2);

  function rexWalk(phase, amt, t) {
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
  function rexLook(s) {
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

  const rex = {
    name: "rex",
    build: buildRex,
    fit: (margin, width) => innerWidth * 0.75 / width, // three quarters of the window wide
    behind: true,                                   // so big it walks behind the page content
    stride: 74,
    walk: rexWalk,
    *script(c) {
      // Stop with the snout just short of the text column, then look about.
      // Stop in the middle of the window, a little ahead of centre.
      yield* c.walkTo(innerWidth / 2 - (c.lo + c.hi) / 2 + c.dir * innerWidth * 0.04, 62 * scale);
      for (let s = 0; ; s += yield) rexLook(s);
    },
  };

  // ======================= Ronin ============================================
  function buildRonin() {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // same hair every time
    node("root", null, [0, 0, 0]);
    const pelvis = node("pelvis", "root", [0, 92, 0]);
    // Two swords tucked through the sash on the left hip, hilts forward:
    // the long one (its hilt is a separate node, hidden while drawn) and the short one.
    bone(pelvis, [11, 7, 14], [-58, -6, 17], 1.4, 1.2, 2.6, 4);
    bone(pelvis, [9, 4, 16.5], [-30, -3, 18.5], 1.2, 1.1, 2.6, 4);
    bone(pelvis, [9, 4, 16.5], [24, 8, 16], 1.2, 1.2, 2.4, 4);
    ring(pelvis, [9, 4, 16.5], 2.6, "x", 10);
    const hilt = node("hilt", "pelvis", [11, 7, 14]);
    bone(hilt, [1, 0.3, 0], [24, 4.5, -2], 1.4, 1.4, 2.4, 5);
    ring(hilt, [1, 0.3, 0], 3.6, "x", 12);

    for (const [sd, z] of [["L", 8], ["R", -8]]) {
      // Hakama: divided trousers, full but not stiff, widening a little to the ankle.
      const thigh = node("thigh" + sd, "pelvis", [0, -4, z]);
      shell(thigh, [0, 2, 0], [0, -44, 0], 9.5, 8.5, 10.5, 9.5, 5, 14, 7);
      const shin = node("shin" + sd, "thigh" + sd, [0, -44, 0]);
      shell(shin, [0, 0, 0], [0, -40, 0], 10.5, 9.5, 12, 11, 5, 15, 8);
      for (let y = -6; y >= -38; y -= 8) line(shin, [9 + y * -0.02, y, 3], [10.5, y - 6, 3], 1.8);   // folds
      const foot = node("foot" + sd, "shin" + sd, [0, -42, 0]);
      line(foot, [-4, 0, 0], [11, 0, 0], 1.6);                                     // sandals
      line(foot, [-4, 0, 3], [10, 0, 3], 2);
      line(foot, [-4, 0, -3], [10, 0, -3], 2);
      line(foot, [7, 0, 0], [5, 3, 2.5], 1.2);
    }

    const torso = node("torso", "pelvis", [0, 2, 0]);
    shell(torso, [0, 0, 0], [0, 8, 0], 11.5, 14.5, 11.5, 14.5, 2.2, 22, 0);          // obi (sash)
    shell(torso, [0, 8, 0], [-1, 48, 0], 11, 14, 10.5, 19, 5, 18, 9);                // kimono
    line(torso, [10.4, 47, 8], [12, 16, -4], 1.4);                                   // collar, open at the chest
    line(torso, [10.4, 47, -8], [11.8, 26, 2], 1.4);
    line(torso, [10.4, 47, 8], [5, 51, 5], 1.4);
    line(torso, [10.4, 47, -8], [5, 51, -5], 1.4);

    const neck = node("neck", "torso", [-1, 49, 0]);
    bone(neck, [0, 0, 0], [1, 7, 0], 4, 4, 2.4, 7);
    const head = node("head", "neck", [1.5, 7, 0]);
    ellipsoid(head, [1, 11, 0], [9.5, 11.5, 8.5], 8, 18);
    // Untidy hair tied up at the back: a loose mass with strands sticking out.
    ellipsoid(head, [-3, 17, 0], [9, 7, 9], 6, 16);
    ellipsoid(head, [-9, 22, 0], [4, 3.5, 3.5], 4, 10);
    for (let i = 0; i < 34; i++) {
      const g = rnd() * Math.PI * 2, up = rnd();
      const from = [-9 + Math.cos(g) * 2, 22 + up * 3, Math.sin(g) * 2.5];
      const len = 5 + rnd() * 8, dx = -0.4 - rnd() * 0.8, dy = 0.3 + up * 0.9, dz = Math.sin(g) * 0.8;
      const n = Math.hypot(dx, dy, dz);
      line(head, from, [from[0] + dx / n * len, from[1] + dy / n * len, from[2] + dz / n * len], 1.5);
    }
    for (let i = 0; i < 22; i++) {
      const g = rnd() * Math.PI * 2, from = [-3 + Math.cos(g) * 7, 14 + rnd() * 8, Math.sin(g) * 8];
      line(head, from, [from[0] - 2 - rnd() * 4, from[1] - 3 - rnd() * 6, from[2] * 1.15], 1.5);
    }
    // Kasa (straw hat), worn on some visits only.
    const kasa = node("kasa", "head", [0, 0, 0]);
    for (const [r, h] of [[3, 30], [8, 28], [13, 25.5], [18, 23], [23, 20.5], [27, 18.5]]) ring(kasa, [1, h, 0], r, "y", Math.round(r * 2.4) + 4);
    for (let j = 0; j < 16; j++) { const g = (j / 16) * Math.PI * 2; line(kasa, [1, 30, 0], [1 + Math.cos(g) * 27, 18.5, Math.sin(g) * 27], 2.2); }

    for (const [sd, z] of [["L", 1], ["R", -1]]) {
      const sh = node("shoulder" + sd, "torso", [-1, 45, z * 18]);
      shell(sh, [0, 0, 0], [0, -26, 0], 5.5, 5.5, 7, 6.5, 4.5, 12, 6);               // sleeve
      const el = node("elbow" + sd, "shoulder" + sd, [0, -26, 0]);
      shell(el, [0, 0, 0], [0, -20, 0], 7.5, 6.5, 8.5, 7, 4.5, 14, 6);               // wide sleeve
      for (let y = -4; y >= -22; y -= 4.5) line(el, [-8.5, y, 0], [-12, y - 3, 0], 1.6); // the sleeve's hanging pocket
      bone(el, [0, -17, 0], [0, -25, 0], 2.4, 2.4, 2.2, 6);                          // forearm
      const hand = node("hand" + sd, "elbow" + sd, [0, -26, 0]);
      ellipsoid(hand, [0.5, -1, 0], [3.2, 3.8, 2.6], 4, 9);
    }
    // The drawn sword, held in the right hand; its blade runs along the hand's
    // +x, so "katana.pitch" is the wrist.
    const k = node("katana", "handR", [0.5, -1, 0]);
    bone(k, [-21, 0, 0], [3, 0, 0], 1.6, 1.5, 2.4, 5);                               // grip
    ring(k, [4, 0, 0], 4.2, "x", 14);
    for (let i = 0; i <= 36; i++) {
      const t = i / 36, xx = 5 + t * 70, curve = Math.sin(t * Math.PI * 0.9) * 1.3;
      k.pts.push([xx, curve + 0.9 * (1 - t * 0.4), 0], [xx, curve - 1.2 * (1 - t * 0.5), 0]);
    }
    k.hidden = true;
    k.fine = nodes.hilt.fine = true;          // drawn as fine, even strokes
    for (const n of Object.values(nodes)) {
      if (n.fine) continue;
      for (const q of n.pts) { q[0] += (rnd() - 0.5) * 1.8; q[1] += (rnd() - 0.5) * 1.8; q[2] += (rnd() - 0.5) * 1.8; }
    }
  }

  // Poses are lists of "node.prop" values; anything unlisted is zero.
  // Conventions: shoulder pitch raises the arm forward; roll < 0 brings the
  // right arm across the body (and > 0 the left); blade angle from horizontal
  // ≈ shoulder + elbow + katana pitch.
  const STANCE = { "thighL.pitch": 0.22, "shinL.pitch": -0.14, "footL.pitch": -0.08, "thighR.pitch": -0.2, "shinR.pitch": -0.12, "footR.pitch": 0.32, "pelvis.dy": -3 };
  const HAND_ON_SAYA = { "shoulderL.pitch": 0.22, "shoulderL.roll": 0.08, "elbowL.pitch": 0.75 };
  const P = {
    stand: { "shoulderL.pitch": 0.05, "shoulderL.roll": -0.06, "elbowL.pitch": 0.12, "shoulderR.pitch": 0.05, "shoulderR.roll": 0.06, "elbowR.pitch": 0.12, "torso.pitch": -0.06, "neck.pitch": -0.04, "head.pitch": 0.08 },
    bow: { ...HAND_ON_SAYA, "shoulderR.pitch": 0.3, "elbowR.pitch": 0.1, "torso.pitch": -0.42, "neck.pitch": -0.15, "pelvis.dx": -3 },
    reach: { ...HAND_ON_SAYA, "shoulderR.pitch": 0.8, "shoulderR.roll": -0.5, "elbowR.pitch": 1.25, "torso.yaw": 0.18, "katana.pitch": 1.2, "katana.yaw": 0.4 },
    draw: { ...STANCE, "shoulderL.pitch": 0.1, "shoulderL.roll": 0.3, "elbowL.pitch": 0.5, "shoulderR.pitch": 1.45, "shoulderR.roll": 0.45, "elbowR.pitch": 0.05, "katana.pitch": -1.5, "torso.yaw": -0.3, "pelvis.dx": 10, "thighL.pitch": 0.38, "pelvis.dy": -6 },
    chudan: { ...STANCE, "shoulderR.pitch": 0.8, "shoulderR.roll": -0.14, "elbowR.pitch": 0.5, "shoulderL.pitch": 0.68, "shoulderL.roll": 0.3, "elbowL.pitch": 0.62, "katana.pitch": -0.75 },
    jodan: { ...STANCE, "shoulderR.pitch": 2.75, "shoulderR.roll": -0.12, "elbowR.pitch": 0.45, "shoulderL.pitch": 2.6, "shoulderL.roll": 0.22, "elbowL.pitch": 0.55, "katana.pitch": -0.75, "torso.pitch": 0.06, "neck.pitch": 0.05 },
    cut: { ...STANCE, "shoulderR.pitch": 1.15, "shoulderR.roll": -0.1, "elbowR.pitch": 0.12, "shoulderL.pitch": 1.05, "shoulderL.roll": 0.22, "elbowL.pitch": 0.25, "katana.pitch": -1.45, "torso.pitch": -0.14, "pelvis.dx": 16, "pelvis.dy": -7, "thighL.pitch": 0.42, "shinL.pitch": -0.22, "thighR.pitch": -0.34 },
    kesa: { ...STANCE, "shoulderR.pitch": 1.0, "shoulderR.roll": 0.25, "elbowR.pitch": 0.15, "shoulderL.pitch": 0.95, "shoulderL.roll": 0.45, "elbowL.pitch": 0.3, "katana.pitch": -1.35, "katana.roll": 0.6, "torso.pitch": -0.1, "torso.yaw": -0.28, "pelvis.dx": 14, "pelvis.dy": -7, "thighL.pitch": 0.4, "shinL.pitch": -0.2, "thighR.pitch": -0.32 },
    chiburi: { ...STANCE, ...HAND_ON_SAYA, "shoulderR.pitch": 0.75, "shoulderR.roll": 0.75, "elbowR.pitch": 0.35, "katana.pitch": -1.2, "torso.yaw": -0.12 },
    sheathe: { ...HAND_ON_SAYA, "shoulderR.pitch": 0.85, "shoulderR.roll": -0.52, "elbowR.pitch": 1.3, "katana.pitch": 1.15, "katana.yaw": 0.4, "torso.yaw": 0.15 },
  };

  function applyPose(p) {
    rest();
    for (const key in p) {
      const [n, prop] = key.split(".");
      const nd = nodes[n];
      if (!nd) continue;
      if (prop === "dx") nd.lift[0] = p[key]; else if (prop === "dy") nd.lift[1] = p[key]; else nd[prop] = p[key];
    }
  }
  const mix = (a, b, u) => {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * u;
    return o;
  };

  function roninWalk(phase, amt) {
    const p = { ...P.stand };
    for (const [sd, off] of [["L", 0], ["R", Math.PI]]) {
      const q = phase + off, swing = Math.sin(q) * 0.36 * amt, lift = Math.max(0, Math.cos(q)) * 0.6 * amt;
      p["thigh" + sd + ".pitch"] = swing + lift * 0.25;
      p["shin" + sd + ".pitch"] = -lift;
      p["foot" + sd + ".pitch"] = lift * 0.4 - swing * 0.5;
    }
    p["shoulderR.pitch"] = 0.05 - Math.sin(phase) * 0.28 * amt;
    p["shoulderL.pitch"] = 0.05 + Math.sin(phase) * 0.22 * amt;
    p["elbowR.pitch"] = 0.15 + Math.max(0, -Math.sin(phase)) * 0.2 * amt;
    p["pelvis.dy"] = -(1 - Math.cos(phase * 2)) * 1.1 * amt;
    p["torso.yaw"] = Math.sin(phase) * 0.06 * amt;
    p["head.pitch"] = -0.04;
    applyPose(p);
  }

  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const ronin = {
    name: "ronin",
    build: buildRonin,
    fit: (margin) => margin / 600,                  // small, with room for the sword on either side
    stride: 62,
    ink: true,                                      // drawn like ink wash, not grey dots
    walk: roninWalk,
    *script(c) {
      // He walks in on a slant to a free spot in a margin (usually the near
      // one), chooses any direction to face, and practises; then he may face
      // another way, move to another spot, or cross to the other margin.
      let side = Math.random() < 0.6 ? -c.dir : c.dir;   // -1 left margin, 1 right margin
      const spot = (sd) => {
        const w = sd < 0 ? c.col.left : innerWidth - c.col.right;
        return (sd < 0 ? w / 2 : c.col.right + w / 2) + (Math.random() - 0.5) * w * 0.35;
      };
      yield* c.walkTo(spot(side), 90, Math.random());
      for (;;) {
        yield* c.turnTo(Math.random() * Math.PI * 2);
        yield* form(c);
        yield* c.hold(P.stand, 1 + Math.random());
        const r = Math.random();
        if (r < 0.4) { side = -side; yield* c.walkTo(spot(side), 110, Math.random()); }
        else if (r < 0.75) yield* c.walkTo(spot(side), 80, Math.random());
      }
    },
  };

  // The sword form, as key poses: [pose, seconds to reach it, seconds to hold].
  function* form(c) {
    const cuts = [];
    for (let i = 0, n = 2 + (Math.random() < 0.5 ? 1 : 0); i < n; i++) {
      cuts.push([P.jodan, 0.55, 0.25], [Math.random() < 0.35 ? P.kesa : P.cut, 0.16, 0.45], [P.chudan, 0.6, 0.55]);
    }
    yield* c.play([
      [P.stand, 0.4, 0.3], [P.bow, 0.9, 0.5], [P.stand, 0.8, 0.5],
      [P.reach, 0.55, 0.15, () => { nodes.hilt.hidden = true; nodes.katana.hidden = false; }],
      [P.draw, 0.2, 0.55], [P.chudan, 0.7, 0.8],
      ...cuts,
      [P.chiburi, 0.28, 0.6],
      [P.sheathe, 0.8, 0.1, () => { nodes.hilt.hidden = false; nodes.katana.hidden = true; }],
      [P.stand, 0.7, 0.4], [P.bow, 0.9, 0.5], [P.stand, 0.8, 0.2],
    ]);
  }

  const CAST = { rex, ronin };

  // ======================= Engine ===========================================
  const models = {};
  function load(ch) {
    if (!models[ch.name]) { nodes = {}; ORDER = []; ch.build(); models[ch.name] = { nodes, ORDER }; }
    ({ nodes, ORDER } = models[ch.name]);
    if (nodes.katana) { nodes.katana.hidden = true; nodes.hilt.hidden = false; }
    if (nodes.kasa) nodes.kasa.hidden = Math.random() > 0.3;   // the straw hat, now and then
  }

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

  let canvas, ctx, dpr = 1, dotColor = "#888", eyeColor = "#06c", inkColor = "#1d1d1f";
  // The figure stands on a floor: x across the screen, depth from 0 (front)
  // to 1 (back), where it stands higher up and smaller.
  let x = 0, depth = 0, dir = 1, scale = 0.8, viewYaw = 0.4;
  const FLOOR = 220, RISE = 80, SHRINK = 0.35;   // depth 1 = 220 px of walking, 80 px up, 35% smaller
  const ground = () => innerHeight - 10 - depth * RISE;
  const PITCH = 0.16, FOCAL = 1100;
  const fine = [];   // [start, end) point ranges of nodes drawn as fine strokes
  const yawFor = (d) => (d > 0 ? 0.42 : Math.PI - 0.42);

  function project(out, outEye) {
    solve();
    const cy = Math.cos(viewYaw), sy = Math.sin(viewYaw), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
    const groundY = ground(), sc = scale * (1 - depth * SHRINK);
    let zmin = Infinity, zmax = -Infinity;
    const put = (arr, w) => {
      const vx = w[0] * cy + w[2] * sy, vz0 = -w[0] * sy + w[2] * cy;
      const vy = w[1] * cp + vz0 * sp, vz = -w[1] * sp + vz0 * cp;
      const f = FOCAL / (FOCAL + vz);
      arr.push(x + vx * sc * f, groundY - vy * sc * f, vz);
      if (vz < zmin) zmin = vz; if (vz > zmax) zmax = vz;
    };
    fine.length = 0;
    for (const name of ORDER) {
      const n = nodes[name];
      if (n.hidden) continue;
      if (n.fine) fine.push(out.length / 3, out.length / 3 + n.pts.length);
      for (const p of n.pts) { const q = app(n.R, p); put(out, [q[0] + n.T[0], q[1] + n.T[1], q[2] + n.T[2]]); }
      for (const p of n.eye) { const q = app(n.R, p); put(outEye, [q[0] + n.T[0], q[1] + n.T[1], q[2] + n.T[2]]); }
    }
    return [zmin, zmax];
  }

  // Ink wash: dots of uneven size, each with a faint bleed around it; near
  // strokes are dense ink, far ones diluted. A soft wash marks the ground.
  const jitter = (k) => ((Math.imul(k + 1, 2654435761) >>> 0) / 4294967296);
  function drawInk(pts, zmin, zmax) {
    const groundY = ground(); let span = zmax - zmin || 1; const base = Math.max(1, 1.6 * scale * (1 - depth * SHRINK));
    let fx = 0, n = 0;
    for (let i = 0; i < pts.length; i += 3) if (pts[i + 1] > groundY - 6 * scale) { fx += pts[i]; n++; }
    fx = n ? fx / n : x;
    const g = ctx.createRadialGradient(fx, groundY, 0, fx, groundY, 70 * scale);
    g.addColorStop(0, inkColor); g.addColorStop(1, "transparent");
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.translate(fx, groundY); ctx.scale(1, 0.12); ctx.translate(-fx, -groundY);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(fx, groundY, 70 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    const bands = [[], [], [], []];
    const isFine = (k) => { for (let f = 0; f < fine.length; f += 2) if (k >= fine[f] && k < fine[f + 1]) return true; return false; };
    // Shade by the body's own depth, so a sword pointed at the visitor doesn't wash the body out.
    zmin = Infinity; zmax = -Infinity;
    for (let i = 0; i < pts.length; i += 3) if (!isFine(i / 3)) { zmin = Math.min(zmin, pts[i + 2]); zmax = Math.max(zmax, pts[i + 2]); }
    span = zmax - zmin || 1;
    for (let i = 0; i < pts.length; i += 3) {
      const k = i / 3, j = jitter(k);
      if (isFine(k)) continue;
      bands[Math.min(3, ((pts[i + 2] - zmin) / span * 4) | 0)].push(pts[i], pts[i + 1], base * (0.5 + j * j * 1.4));
    }
    // Swords: a thin continuous line through their dots, in order.
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = Math.max(0.8, base * 0.55);
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.85;
    for (let f = 0; f < fine.length; f += 2) {
      ctx.beginPath();
      for (let k = fine[f]; k < fine[f + 1]; k++) {
        const px = pts[k * 3], py = pts[k * 3 + 1];
        if (k > fine[f] && Math.hypot(px - pts[k * 3 - 3], py - pts[k * 3 - 2]) < 4 * base) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    ctx.fillStyle = inkColor;
    const alpha = [0.92, 0.62, 0.36, 0.18];
    for (const [k, grow, a] of [[1, 2.4, 0.07], [0, 1, 1]]) {
      bands.forEach((arr, bi) => {
        ctx.globalAlpha = alpha[bi] * a;
        ctx.beginPath();
        for (let i = 0; i < arr.length; i += 3) {
          const r = arr[i + 2] * 0.5 * grow;
          ctx.moveTo(arr[i] + r, arr[i + 1]);
          ctx.arc(arr[i], arr[i + 1], r, 0, Math.PI * 2);
        }
        ctx.fill();
      });
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    const pts = [], eyes = [];
    const [zmin, zmax] = project(pts, eyes);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (ch.ink) { drawInk(pts, zmin, zmax); return pts; }
    const s = Math.min(2.4, Math.max(1, 1.5 * scale));
    // Four depth bands: nearer dots are darker, like the globe's shading.
    const bands = [[], [], [], []], span = zmax - zmin || 1;
    // Drawn large, the dots spread apart; fill the gaps between neighbouring
    // dots (they are generated along lines and rings, in order) so it stays dense.
    const extra = scale > 1.4 ? 2 : 1;
    for (let i = 0; i < pts.length; i += 3) {
      const band = bands[Math.min(3, ((pts[i + 2] - zmin) / span * 4) | 0)];
      band.push(pts[i], pts[i + 1]);
      if (extra > 1 && i + 3 < pts.length) {
        const dx = pts[i + 3] - pts[i], dy = pts[i + 4] - pts[i + 1], d = Math.hypot(dx, dy);
        if (d > s * 1.5 && d < 18) for (let m = 1; m < extra; m++) band.push(pts[i] + dx * m / extra, pts[i + 1] + dy * m / extra);
      }
    }
    ctx.fillStyle = dotColor;
    const fade = ch.behind ? 0.7 : 1;      // lighter when it is behind the text
    [0.95, 0.72, 0.5, 0.32].forEach((a, b) => {
      ctx.globalAlpha = a * fade;
      ctx.beginPath();
      const arr = bands[b];
      for (let i = 0; i < arr.length; i += 2) ctx.rect(arr[i] - s / 2, arr[i + 1] - s / 2, s, s);
      ctx.fill();
    });
    if (eyes.length) {
      ctx.fillStyle = eyeColor;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      // Only the eye on the side facing us (the two eyes are stored one after the other).
      const half = eyes.length / 2;
      let za = 0, zb = 0;
      for (let i = 0; i < half; i += 3) { za += eyes[i + 2]; zb += eyes[half + i + 2]; }
      for (let i = za < zb ? 0 : half, end = i + half; i < end; i += 3) ctx.rect(eyes[i] - s / 2, eyes[i + 1] - s / 2, s, s);
      ctx.fill();
    }
    return pts;
  }

  function textColumn() {
    const m = document.getElementById("content");
    const r = m ? m.getBoundingClientRect() : { left: innerWidth / 2 - 380, right: innerWidth / 2 + 380 };
    return { left: Math.max(0, r.left), right: Math.min(innerWidth, r.right) };
  }
  function bounds() {
    const pts = [];
    project(pts, []);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pts.length; i += 3) { lo = Math.min(lo, pts[i] - x); hi = Math.max(hi, pts[i] - x); }
    return [lo, hi];
  }

  // ---- Script helpers (generators; each `yield` waits one frame and gets dt) --
  let ch, phase = 0, curPose = {};
  const ctl = {
    dir: 1, col: null, lo: 0, hi: 0,
    // Walk in a straight line to (tx, td) on the floor. The ronin first turns
    // to face where he is going; the rex only ever walks across.
    *walkTo(tx, speed0, td = depth) {
      const mx = tx - x, mz = (td - depth) * FLOOR, L = Math.hypot(mx, mz);
      if (L < 0.5) return;
      if (ch.name === "ronin") yield* ctl.turnTo(Math.atan2(-mz, mx));
      const sx = x, sd = depth;
      for (let gone = 0; gone < L - 0.5;) {
        const remaining = L - gone;
        const speed = speed0 * Math.min(1, Math.max(0.3, remaining / 70));
        const dt = yield;
        gone = Math.min(L, gone + speed * dt);
        x = sx + mx * gone / L;
        depth = sd + (td - sd) * gone / L;
        phase += dt * speed / (scale * ch.stride / Math.PI);   // stride matches ground speed
        ch.walk(phase, Math.min(1, remaining / 20), phase);
      }
      ch.walk(phase, 0, phase);
      curPose = ch.name === "ronin" ? { ...P.stand } : {};
    },
    // Turn on the spot to heading h (0 = toward the right edge, PI/2 = toward
    // the visitor, -PI/2 = away), the short way round.
    *turnTo(h) {
      const diff = ((h - viewYaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
      if (Math.abs(diff) < 0.02) return;
      const from = viewYaw, secs = 0.35 + Math.abs(diff) / Math.PI * 0.7;
      dir = ctl.dir = Math.cos(h) >= 0 ? 1 : -1;
      for (let t = 0; t < secs;) {
        t += yield;
        viewYaw = from + diff * ease(t / secs);
        ch.walk(phase += 0.12, 0.35, phase);
      }
      viewYaw = from + diff;
      ch.walk(phase, 0, phase);
      curPose = { ...P.stand };
    },
    *hold(p, secs) {
      applyPose(p);
      curPose = p;
      for (let t = 0; t < secs;) t += yield;
    },
    *play(keys) {
      for (const [p, reach, hold, after] of keys) {
        const from = curPose;
        for (let t = 0; t < reach;) {
          t += yield;
          applyPose(mix(from, p, ease(Math.min(1, t / reach))));
        }
        curPose = p;
        if (after) after();
        applyPose(p);
        for (let t = 0; t < hold;) t += yield;
      }
    },
  };

  // ---- Lifecycle -----------------------------------------------------------
  let state = "off", timer = 0, raf = 0, shown = 0, last = 0, run = null;

  function nextCharacter() {
    if (FORCE) return CAST[FORCE];
    let i = +(sessionStorage.getItem("idle-cast") ?? Math.floor(Math.random() * 2));
    sessionStorage.setItem("idle-cast", String((i + 1) % 2));
    return [rex, ronin][i % 2];
  }

  function enter() {
    if (state !== "off" || shown >= MAX_PER_VISIT || !ok.matches || still.matches || document.hidden) return;
    shown++;
    ch = nextCharacter();
    load(ch);
    canvas = document.createElement("canvas");
    canvas.className = "idle-cast";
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
    inkColor = cs.getPropertyValue("--text").trim() || "#1d1d1f";

    dir = ctl.dir = Math.random() < 0.5 ? 1 : -1;      // 1: comes in from the left, facing right
    depth = ch.name === "ronin" ? Math.random() : 0;
    viewYaw = yawFor(dir);
    const col = ctl.col = textColumn();
    const margin = Math.min(col.left, innerWidth - col.right);
    x = 0; scale = 1;
    ch.walk(0, 1, 0);
    const [lo0, hi0] = bounds();
    scale = ch.ink ? Math.max(0.26, Math.min(0.36, ch.fit(margin))) : Math.max(0.42, ch.fit(margin, hi0 - lo0));
    canvas.style.zIndex = ch.behind ? "-1" : "";
    [ctl.lo, ctl.hi] = bounds();
    x = dir > 0 ? -ctl.hi - 12 : innerWidth - ctl.lo + 12;
    phase = 0;
    run = ch.script(ctl);
    run.next();
    state = "on";
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    run.next(dt);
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
    if (state !== "on") return;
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
        r: ch.ink ? Math.max(1, 1.6 * scale) * (0.6 + Math.random() * Math.random() * 2.4) : Math.min(2.4, Math.max(1, 1.5 * scale)) * (0.7 + Math.random() * 0.6),
      });
    }

    const start = performance.now();
    let glowed = false;
    const frame = (now) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.fillStyle = ch.ink ? inkColor : dotColor;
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
        target.classList.add("idle-glow");
        setTimeout(() => target.classList.remove("idle-glow"), 1600);
      }
      if (alive) raf = requestAnimationFrame(frame);
      else { hide(); schedule(); }
    };
    raf = requestAnimationFrame(frame);
  }

  function pickTarget() {
    const lede = document.querySelector("[data-idle-target]");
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
    if (state === "on") dissolve(e.clientX ?? innerWidth / 2, e.clientY ?? innerHeight / 2);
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
    if (document.hidden) { clearTimeout(timer); if (state === "on") hide(); }
    else schedule();
  });
  addEventListener("resize", () => {
    if (state === "on") hide();
    schedule();
  });
  schedule();
})();
