/* Small figures drawn as clouds of dots, like the visitor globe.
 *
 * Home page: a little ronin, drawn like ink wash and seen from above like a
 * character on a handheld game's overworld map, lives in the blank margin
 * beside the text. He wanders about, practises sword forms, and kneels to
 * rest; when he is still and the pointer comes near, he turns his head to it.
 * Now and then he walks off the bottom of the window and comes back up in the
 * other margin.
 *
 * 404 page: a T. rex skeleton, scanned from a museum mount, walks in behind
 * the message, lowers its head to peer at the page, then looks at the visitor.
 *
 * Desktop only (fine pointer, wide window); off with reduced motion, paused
 * while the tab is hidden.
 */
(() => {
  const main = document.getElementById("content");
  const PAGE = main && main.classList.contains("page-home") ? "home" : main && main.classList.contains("page-404") ? "404" : null;
  if (!PAGE) return;
  const ok = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1100px)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const RONIN_SCALE = +(location.search.match(/[?&]size=([\d.]+)/) || [])[1] || 0.6;    // ?size= to look closer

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
  // Dots on a surface carry its outward direction as p[3..5], so the ronin's
  // far sides can be left out (seen whole, the front and back of every sleeve
  // and fold pile up into a blur).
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
        const o = [v[0] * Math.cos(g) + w[0] * Math.sin(g), v[1] * Math.cos(g) + w[1] * Math.sin(g), v[2] * Math.cos(g) + w[2] * Math.sin(g)];
        n.pts.push([c[0] + o[0] * r, c[1] + o[1] * r, c[2] + o[2] * r, ...o]);
      }
    }
  }

  // An elliptical shell (cloth, a head): rings along a segment, plus lengthwise
  // lines so it reads as a surface without filling it in.
  function shell(n, a, b, rx0, rz0, rx1, rz1, ringStep = 4.5, ringN = 16, lines = 8) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), k = Math.max(1, Math.round(L / ringStep));
    const at = (t, g) => { const c = lerp3(a, b, t); return [c[0] + Math.cos(g) * (rx0 + (rx1 - rx0) * t), c[1], c[2] + Math.sin(g) * (rz0 + (rz1 - rz0) * t), Math.cos(g), 0, Math.sin(g)]; };
    for (let i = 0; i <= k; i++) for (let j = 0; j < ringN; j++) n.pts.push(at(i / k, (j / ringN) * Math.PI * 2));
    const m = Math.max(1, Math.round(L / 2.2));
    for (let j = 0; j < lines; j++) for (let i = 0; i <= m; i++) n.pts.push(at(i / m, (j / lines) * Math.PI * 2 + 0.2));
  }
  function ellipsoid(n, c, r, rings = 9, per = 18) {
    for (let i = 1; i < rings; i++) {
      const v = (i / rings) * Math.PI, y = Math.cos(v), rr = Math.sin(v), m = Math.max(5, Math.round(per * rr));
      for (let j = 0; j < m; j++) { const g = (j / m) * Math.PI * 2 + i * 0.3; n.pts.push([c[0] + Math.cos(g) * rr * r[0], c[1] + y * r[1], c[2] + Math.sin(g) * rr * r[2], Math.cos(g) * rr, y, Math.sin(g) * rr]); }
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
  // Not modelled by hand: the dots come from a 3D scan of a mounted T. rex
  // skeleton, sampled evenly over its surface in Blender and split into the
  // bones below (the mount stands with one foot raised, so the left leg is the
  // right one mirrored; the head, lowered in the mount, is raised to look
  // ahead).
  //
  // assets/data/rex-points.bin, packed small (about 28 KB gzipped):
  //   Int16 header, lengths in 1/50 of a unit: the node count, then per node
  //   (in REX_NODES order) its parent's index, its joint relative to the
  //   parent (x toward the head, y up, z to its left), its dot count, and the
  //   low corner and size of the box holding its dots;
  //   then per node its dots as bytes, 0-255 across that box: all x, then all
  //   y, then all z, each stored as the step from the dot before (the dots are
  //   sorted along a space-filling curve, so the steps are small and gzip well).
  // The left leg holds no dots of its own: it is the right one mirrored.
  //
  // Fetched only on the 404 page, after the page itself has loaded.
  const REX_URL = new URL("../data/rex-points.bin", document.currentScript.src);
  const REX_NODES = ["root", "pelvis", "torso", "neck", "head", "jaw", "tail1", "tail2", "tail3",
    "thighL", "shinL", "footL", "toesL", "thighR", "shinR", "footR", "toesR"];
  const REX_MIRROR = { thighL: "thighR", shinL: "shinR", footL: "footR", toesL: "toesR" };
  const REX_EYE = [18, -4.8, 8.9];    // in the orbit, relative to the head's joint
  let rexData = null;                  // null: not asked for (or failed), false: on its way
  function fetchRex() {
    if (rexData !== null || !ok.matches || still.matches) return;
    rexData = false;
    fetch(REX_URL, { priority: "low" })
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((buf) => { rexData = decodeRex(buf); start(); })
      .catch(() => { rexData = null; });
  }
  function decodeRex(buf) {
    const n = new Int16Array(buf, 0, 1)[0], H = 11;   // header values per node
    if (n !== REX_NODES.length) throw new Error("rex-points.bin: unexpected nodes");
    const h = new Int16Array(buf, 0, 1 + n * H), bytes = new Uint8Array(buf, (1 + n * H) * 2);
    const parts = {};
    let off = 0;
    REX_NODES.forEach((name, i) => {
      const b = 1 + i * H, count = h[b + 4], pts = [];
      for (let j = 0; j < count; j++) pts.push([0, 0, 0]);
      for (let ax = 0; ax < 3; ax++) {
        const lo = h[b + 5 + ax] / 50, size = h[b + 8 + ax] / 50 / 255;
        for (let j = 0, v = 0; j < count; j++) {
          v = (v + bytes[off++]) & 255;
          // Half a step of fixed jitter, so the dots don't sit on a visible grid.
          const jit = ((Math.imul(j * 3 + ax + 1, 2654435761) >>> 0) / 4294967296 - 0.5) * 0.9;
          pts[j][ax] = lo + (v + jit) * size;
        }
      }
      parts[name] = { parent: h[b] < 0 ? null : REX_NODES[h[b]], at: [h[b + 1] / 50, h[b + 2] / 50, h[b + 3] / 50], pts };
    });
    for (const [l, r] of Object.entries(REX_MIRROR)) parts[l].pts = parts[r].pts.map(([px, py, pz]) => [px, py, -pz]);
    return REX_NODES.map((name) => parts[name]);
  }
  function buildRex() {
    rexData.forEach((p, i) => { node(REX_NODES[i], p.parent, p.at).pts = p.pts; });
    const [ex, ey, ez] = REX_EYE;
    for (const z of [-1, 1]) {                                               // glowing eyes
      for (let a = 0; a < Math.PI * 2; a += 0.6) nodes.head.eye.push([ex + Math.cos(a) * 1.4, ey + Math.sin(a) * 1.4, z * ez]);
      nodes.head.eye.push([ex, ey, z * ez]);
    }
  }

  // Walking: each foot follows a step cycle measured against the ground (planted
  // for most of it and carried back at the body's speed, then lifted and swung
  // forward), and the leg reaches for it: thigh and shin solved as two bones in
  // the side plane, the long foot bone turned only to lift the heel at push-off.
  // The hips sink a little while walking, as real legs walk bent.
  const DUTY = 0.62, STEP = 36, STEP_AT = -8, STEP_LIFT = 12, WALK_SINK = 6;
  const angle = (v) => Math.atan2(v[1], v[0]);
  function legTo(side, bx, by, footTurn, toeTurn) {
    const th = nodes["thigh" + side], fem = nodes["shin" + side].at, tib = nodes["foot" + side].at, met = nodes["toes" + side].at;
    const lf = Math.hypot(fem[0], fem[1]), lt = Math.hypot(tib[0], tib[1]);
    const c = Math.cos(footTurn), s = Math.sin(footTurn);
    const ax = bx - (met[0] * c - met[1] * s), ay = by - (met[0] * s + met[1] * c);    // ankle
    const dx = ax - th.at[0], dy = ay - th.at[1];
    const d = Math.min(Math.hypot(dx, dy), (lf + lt) * 0.999);
    const fa = Math.atan2(dy, dx) + Math.acos(Math.max(-1, Math.min(1, (lf * lf + d * d - lt * lt) / (2 * lf * d))));  // knee forward
    const kx = th.at[0] + lf * Math.cos(fa), ky = th.at[1] + lf * Math.sin(fa);
    const ta = Math.atan2(ay - ky, ax - kx);
    const p1 = fa - angle(fem), p2 = ta - angle(tib) - p1;
    th.pitch = p1;
    nodes["shin" + side].pitch = p2;
    nodes["foot" + side].pitch = footTurn - p1 - p2;
    nodes["toes" + side].pitch = toeTurn - footTurn;
  }
  function rexWalk(phase, amt, t) {
    rest();
    const sink = -(WALK_SINK + (1 - Math.cos(phase * 2)) * 1.6) * amt;
    for (const [side, off] of [["L", 0], ["R", Math.PI]]) {
      const n = ["thigh", "shin", "foot", "toes"].map((b) => nodes[b + side].at);
      const bx0 = n[0][0] + n[1][0] + n[2][0] + n[3][0], by0 = n[0][1] + n[1][1] + n[2][1] + n[3][1];   // ball of the foot at rest
      const u = (((phase + off) / (2 * Math.PI)) % 1 + 1) % 1;
      let x, y = 0, heel, toe = 0;
      if (u < DUTY) {                                     // planted, carried back
        const q = u / DUTY;
        x = STEP_AT + STEP - 2 * STEP * q;
        heel = -0.5 * ease((q - 0.5) / 0.5);
      } else {                                            // lifted and swung forward
        const q = (u - DUTY) / (1 - DUTY);
        x = STEP_AT - STEP + 2 * STEP * ease(q);
        y = STEP_LIFT * Math.sin(Math.PI * q);
        heel = -0.5 * (1 - ease(q * 1.6));
        toe = -0.45 * Math.sin(Math.PI * q);
      }
      legTo(side, bx0 + x * amt, by0 + y * amt - sink, heel * amt, toe * amt);
    }
    nodes.pelvis.lift = [0, sink, 0];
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
    pitch: 0.16,                                    // seen nearly from the side
    fit: (width) => innerWidth * 0.75 / width,      // three quarters of the window wide
    behind: true,                                   // so big it walks behind the page content
    cloud: true,                                    // scanned dots, in no particular order
    stride: STEP / DUTY,                            // the body moves as far as a planted foot is carried back
    walk: rexWalk,
    *script(c) {
      // Stop in the middle of the window, a little ahead of centre, then look about.
      yield* c.walkTo(innerWidth / 2 - (c.lo + c.hi) / 2 + c.dir * innerWidth * 0.04, gy, 62 * scale);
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
    // A larger head and hat, like a small character on a game map.
    for (const q of nodes.head.pts) { q[0] *= 1.3; q[1] *= 1.3; q[2] *= 1.3; }
    for (const q of nodes.kasa.pts) { q[0] *= 0.9; q[1] *= 1.3; q[2] *= 0.9; }   // the hat sits on it, no wider
    // Ink tones: dark hair, sash, hakama and hat; a paler kimono.
    const TONE = { head: 1, kasa: 0.5, neck: 0.18, torso: 0.3, shoulderL: 0.3, shoulderR: 0.3, elbowL: 0.3, elbowR: 0.3, handL: 0.15, handR: 0.15, pelvis: 0.9, footL: 0.85, footR: 0.85 };
    for (const n of Object.values(nodes)) n.tone = TONE[n.name] ?? 0.68;   // the rest: hakama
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
    // Resting: down on one knee on the way, then kneeling (seiza), sitting on
    // the heels with the hands on the thighs; breathing between seiza and seizaIn.
    kneel: { "pelvis.dy": -38, "thighL.pitch": 1.4, "shinL.pitch": -1.4, "thighR.pitch": -0.05, "shinR.pitch": -1.55, "footR.pitch": -1.5, "torso.pitch": -0.12, "shoulderL.pitch": 0.35, "elbowL.pitch": 0.5, "shoulderR.pitch": 0.25, "elbowR.pitch": 0.4, "head.pitch": -0.1 },
    seiza: { "pelvis.dy": -64, "thighL.pitch": 1.3, "shinL.pitch": -2.87, "footL.pitch": -1.6, "thighR.pitch": 1.3, "shinR.pitch": -2.87, "footR.pitch": -1.6, "torso.pitch": -0.03, "shoulderL.pitch": 0.5, "shoulderL.roll": -0.08, "elbowL.pitch": 0.8, "shoulderR.pitch": 0.5, "shoulderR.roll": 0.08, "elbowR.pitch": 0.8, "neck.pitch": -0.08, "head.pitch": -0.22 },
  };
  P.seizaIn = { ...P.seiza, "torso.pitch": 0.0, "shoulderL.pitch": 0.47, "shoulderR.pitch": 0.47, "pelvis.dy": -63.3, "head.pitch": -0.2 };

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

  const ronin = {
    name: "ronin",
    build: buildRonin,
    pitch: 1.0,                                     // looking down on him, like an overworld map
    small: true,                                    // a small canvas that travels with him
    stride: 62,
    ink: true,                                      // drawn like ink wash, not grey dots
    walk: roninWalk,
    *script(c) {
      yield* sitDown(c, 4 + Math.random() * 6);     // found resting
      for (;;) {
        const r = Math.random();
        if (r < 0.36) yield* wander(c);
        else if (r < 0.66) { yield* c.turnTo(Math.random() * Math.PI * 2); yield* (Math.random() < 0.55 ? form(c) : suburi(c)); }
        else if (r < 0.88) { yield* c.walkTo(...c.spot(), 34); yield* sitDown(c, 10 + Math.random() * 14); }
        else yield* c.cross();
        yield* lookAbout(c);
      }
    },
  };

  function* wander(c) {
    for (let i = 0, n = 1 + Math.floor(Math.random() * 3); i < n; i++) {
      yield* c.walkTo(...c.spot(), 30 + Math.random() * 14);
      yield* c.hold(P.stand, 0.4 + Math.random() * 1.4);
    }
  }
  function* lookAbout(c) {
    const a = Math.random() < 0.5 ? 1 : -1;
    c.calm = true;
    yield* c.play([
      [P.stand, 0.4, 0.5 + Math.random()],
      [{ ...P.stand, "neck.yaw": 0.75 * a, "head.pitch": 0.02 }, 0.6, 0.7 + Math.random()],
      [{ ...P.stand, "neck.yaw": -0.6 * a }, 0.9, 0.5 + Math.random()],
      [P.stand, 0.6, 0.4 + Math.random()],
    ]);
    c.calm = false;
  }
  // Kneel, mostly facing the visitor, breathe, glance about now and then, get up.
  function* sitDown(c, secs) {
    yield* c.turnTo(Math.PI / 2 + (Math.random() - 0.5) * 1.6);
    yield* c.play([[P.kneel, 0.8, 0.15], [P.seiza, 0.9, 0.2]]);
    c.calm = true;
    let glance = 2 + Math.random() * 4, turn = 0, want = 0;
    for (let t = 0; t < secs;) {
      const dt = yield;
      t += dt;
      if ((glance -= dt) < 0) { want = want ? 0 : (Math.random() - 0.5) * 1.4; glance = 2 + Math.random() * 5; }
      turn += (want - turn) * Math.min(1, dt * 2);
      applyPose({ ...mix(P.seiza, P.seizaIn, (Math.sin(t * 1.3) + 1) / 2), "neck.yaw": turn });
    }
    c.calm = false;
    curPose = { ...P.seiza, "neck.yaw": turn };
    yield* c.play([[P.kneel, 0.7, 0.15], [P.stand, 0.8, 0.3]]);
  }
  const drawSword = () => { nodes.hilt.hidden = true; nodes.katana.hidden = false; };
  const sheatheSword = () => { nodes.hilt.hidden = false; nodes.katana.hidden = true; };
  // Practice swings: raise overhead, cut straight down, again and again.
  function* suburi(c) {
    const swings = [];
    for (let i = 0, n = 4 + Math.floor(Math.random() * 4); i < n; i++) swings.push([P.jodan, 0.42, 0.1], [P.cut, 0.14, 0.28]);
    yield* c.play([
      [P.stand, 0.3, 0.2], [P.reach, 0.5, 0.12, drawSword], [P.draw, 0.2, 0.4], [P.chudan, 0.6, 0.6],
      ...swings,
      [P.chudan, 0.6, 0.6], [P.chiburi, 0.28, 0.5], [P.sheathe, 0.8, 0.1, sheatheSword], [P.stand, 0.7, 0.3],
    ]);
  }

  // The sword form, as key poses: [pose, seconds to reach it, seconds to hold].
  function* form(c) {
    const cuts = [];
    for (let i = 0, n = 2 + (Math.random() < 0.5 ? 1 : 0); i < n; i++) {
      cuts.push([P.jodan, 0.55, 0.25], [Math.random() < 0.35 ? P.kesa : P.cut, 0.16, 0.45], [P.chudan, 0.6, 0.55]);
    }
    yield* c.play([
      [P.stand, 0.4, 0.3], [P.bow, 0.9, 0.5], [P.stand, 0.8, 0.5],
      [P.reach, 0.55, 0.15, drawSword],
      [P.draw, 0.2, 0.55], [P.chudan, 0.7, 0.8],
      ...cuts,
      [P.chiburi, 0.28, 0.6],
      [P.sheathe, 0.8, 0.1, sheatheSword],
      [P.stand, 0.7, 0.4], [P.bow, 0.9, 0.5], [P.stand, 0.8, 0.2],
    ]);
  }

  // ======================= Engine ===========================================
  const models = {};
  function load(ch) {
    if (!models[ch.name]) { nodes = {}; ORDER = []; ch.build(); models[ch.name] = { nodes, ORDER }; }
    ({ nodes, ORDER } = models[ch.name]);
    if (nodes.katana) { nodes.katana.hidden = true; nodes.hilt.hidden = false; }
    if (nodes.kasa) nodes.kasa.hidden = Math.random() < 0.7;   // the straw hat, on some visits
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
  // (x, gy): where the figure's feet are, in viewport pixels. The floor is
  // seen at `pitch` from the horizontal: a step toward the visitor moves the
  // feet down the screen by sin(pitch) of a step across.
  let x = 0, gy = 0, dir = 1, scale = 0.8, viewYaw = 0.4, pitch = 0.16;
  const ground = () => gy;
  const FOCAL = 1100;
  const fine = [];   // [start, end) point ranges of nodes drawn as fine strokes
  const tones = [];  // [start, end, tone] point ranges, for the ink
  const yawFor = (d) => (d > 0 ? 0.42 : Math.PI - 0.42);
  const wrap = (a) => ((a % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;

  function project(out, outEye) {
    solve();
    const cy = Math.cos(viewYaw), sy = Math.sin(viewYaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const groundY = ground(), sc = scale;
    let zmin = Infinity, zmax = -Infinity;
    const put = (arr, w) => {
      const vx = w[0] * cy + w[2] * sy, vz0 = -w[0] * sy + w[2] * cy;
      const vy = w[1] * cp + vz0 * sp, vz = -w[1] * sp + vz0 * cp;
      const f = FOCAL / (FOCAL + vz);
      arr.push(x + vx * sc * f, groundY - vy * sc * f, vz);
      if (vz < zmin) zmin = vz; if (vz > zmax) zmax = vz;
    };
    const cull = ch.small;
    fine.length = tones.length = 0;
    for (const name of ORDER) {
      const n = nodes[name];
      if (n.hidden) continue;
      if (n.fine) fine.push(out.length / 3, out.length / 3 + n.pts.length);
      const from = out.length / 3;
      for (const p of n.pts) {
        if (cull && !n.fine && p.length > 3) {
          const R = n.R, a = R[0] * p[3] + R[1] * p[4] + R[2] * p[5], b = R[3] * p[3] + R[4] * p[4] + R[5] * p[5], c = R[6] * p[3] + R[7] * p[4] + R[8] * p[5];
          if (-b * sp + (-a * sy + c * cy) * cp > 0.2) continue;   // faces away from us
        }
        const q = app(n.R, p); put(out, [q[0] + n.T[0], q[1] + n.T[1], q[2] + n.T[2]]);
      }
      if (n.tone) tones.push(from, out.length / 3, n.tone);
      for (const p of n.eye) { const q = app(n.R, p); put(outEye, [q[0] + n.T[0], q[1] + n.T[1], q[2] + n.T[2]]); }
    }
    return [zmin, zmax];
  }

  // Ink wash: dots of uneven size, each with a faint bleed around it; near
  // strokes are dense ink, far ones diluted. A soft wash marks the ground.
  const jitter = (k) => ((Math.imul(k + 1, 2654435761) >>> 0) / 4294967296);
  function drawInk(pts) {
    const groundY = ground(), base = Math.max(1, 1.6 * scale), R = 34 * scale;
    let fx = 0, n = 0;
    for (let i = 0; i < pts.length; i += 3) if (Math.abs(pts[i + 1] - groundY) < 6 * scale) { fx += pts[i]; n++; }
    fx = n ? fx / n : x;
    const g = ctx.createRadialGradient(fx, groundY, 0, fx, groundY, R);
    g.addColorStop(0, inkColor); g.addColorStop(1, "transparent");
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.translate(fx, groundY); ctx.scale(1, Math.sin(pitch) * 0.75); ctx.translate(-fx, -groundY);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(fx, groundY, R, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // Body parts as flat ink tones, painted back to front over a dark outline
    // of the whole figure, like a small character on a game map; then a few
    // darker dots for the grain of the brush, and the swords as fine lines.
    const r = Math.max(1.3, 3 * scale), dot = (x0, y0, rr) => { ctx.moveTo(x0 + rr, y0); ctx.arc(x0, y0, rr, 0, Math.PI * 2); };
    const parts = [];
    for (let t = 0; t < tones.length; t += 3) {
      let z = 0;
      for (let k = tones[t]; k < tones[t + 1]; k++) z += pts[k * 3 + 2];
      parts.push([z / Math.max(1, tones[t + 1] - tones[t]), tones[t], tones[t + 1], tones[t + 2]]);
    }
    parts.sort((p, q) => q[0] - p[0]);
    ctx.globalAlpha = 1;
    ctx.fillStyle = inkColor;
    ctx.beginPath();
    for (const [, s0, s1] of parts) for (let k = s0; k < s1; k++) dot(pts[k * 3], pts[k * 3 + 1], r + 1);
    ctx.fill();
    for (const [, s0, s1, tone] of parts) {
      ctx.fillStyle = shade(tone);
      ctx.beginPath();
      for (let k = s0; k < s1; k++) dot(pts[k * 3], pts[k * 3 + 1], r);
      ctx.fill();
    }
    ctx.fillStyle = grainColor;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    for (const [, s0, s1] of parts) for (let k = s0; k < s1; k += 3) { const j = jitter(k); if (j < 0.5) dot(pts[k * 3], pts[k * 3 + 1], 0.4 + j * 1.2); }
    ctx.fill();
    // Swords: a thin continuous line through their dots, in order.
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = Math.max(1, base * 0.7);
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.95;
    for (let f = 0; f < fine.length; f += 2) {
      ctx.beginPath();
      for (let k = fine[f]; k < fine[f + 1]; k++) {
        const px = pts[k * 3], py = pts[k * 3 + 1];
        if (k > fine[f] && Math.hypot(px - pts[k * 3 - 3], py - pts[k * 3 - 2]) < 4 * base) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // The ronin's canvas is a small box that travels with him; the rex's covers
  // the window.
  const BOX = { w: 170, h: 160, ax: 85, ay: 108 };   // at scale 0.3: size, and where the feet are
  let boxX = NaN, boxY = NaN;
  function frameCanvas() {
    if (!ch.small) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, innerWidth, innerHeight); return; }
    const k = scale / 0.3, ox = Math.round(x - BOX.ax * k), oy = Math.round(gy - BOX.ay * k);
    if (ox !== boxX || oy !== boxY) { canvas.style.transform = `translate(${ox}px, ${oy}px)`; boxX = ox; boxY = oy; }
    ctx.setTransform(dpr, 0, 0, dpr, -ox * dpr, -oy * dpr);
    ctx.clearRect(ox, oy, BOX.w * k, BOX.h * k);
  }

  let attend = 0;   // extra turn of the ronin's head, toward the pointer
  function draw() {
    const pts = [], eyes = [];
    const neck = ch.small && nodes.neck, kept = neck ? neck.yaw : 0;
    if (neck) neck.yaw = kept + attend;
    const [zmin, zmax] = project(pts, eyes);
    if (neck) neck.yaw = kept;
    if (ch.cloud) {
      // The scanned legs are posed bone by bone, with nothing keeping the feet
      // down: lift the whole figure so its lowest dot stands on the floor.
      let low = -Infinity;
      for (let i = 1; i < pts.length; i += 3) if (pts[i] > low) low = pts[i];
      const over = low - ground();
      if (over > 0) {
        for (let i = 1; i < pts.length; i += 3) pts[i] -= over;
        for (let i = 1; i < eyes.length; i += 3) eyes[i] -= over;
      }
    }
    frameCanvas();
    if (ch.ink) { drawInk(pts); return; }
    const s = Math.min(2.4, Math.max(1, 1.5 * scale));
    // Four depth bands: nearer dots are darker, like the globe's shading.
    const bands = [[], [], [], []], span = zmax - zmin || 1;
    for (let i = 0; i < pts.length; i += 3) bands[Math.min(3, ((pts[i + 2] - zmin) / span * 4) | 0)].push(pts[i], pts[i + 1]);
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

  // The ronin's ground: the blank margin on one side of the text, below the header.
  let side = Math.random() < 0.5 ? -1 : 1;
  function region(sd = side) {
    const col = textColumn(), pad = 28 * scale / 0.3;   // room for the sword
    const r = sd < 0 ? { x0: pad, x1: col.left - pad } : { x0: col.right + pad, x1: innerWidth - pad };
    r.y0 = 52 + 80 * scale / 0.3;
    r.y1 = innerHeight - 26;
    return r;
  }
  const roomy = (r) => r.x1 - r.x0 > 30 && r.y1 - r.y0 > 120;

  // ---- Script helpers (generators; each `yield` waits one frame and gets dt) --
  let ch, phase = 0, curPose = {};
  const ctl = {
    dir: 1, lo: 0, hi: 0, calm: false,
    spot() { const r = region(); return [r.x0 + Math.random() * (r.x1 - r.x0), r.y0 + Math.random() * (r.y1 - r.y0)]; },
    // Walk in a straight line to (tx, ty) on the floor. The ronin first turns
    // to face where he is going; the rex only ever walks across.
    *walkTo(tx, ty, speed0) {
      const mx = tx - x, mz = (ty - gy) / Math.sin(pitch), L = Math.hypot(mx, mz);
      if (L < 0.5) return;
      if (ch.small) yield* ctl.turnTo(Math.atan2(mz, mx));
      const sx = x, sy = gy, slow = ch.small ? 14 : 70, settle = ch.small ? 6 : 20;
      for (let gone = 0; gone < L - 0.5;) {
        const remaining = L - gone;
        const speed = speed0 * Math.min(1, Math.max(0.3, remaining / slow));
        const dt = yield;
        gone = Math.min(L, gone + speed * dt);
        x = sx + (tx - sx) * gone / L;
        gy = sy + (ty - sy) * gone / L;
        phase += dt * speed / (scale * ch.stride / Math.PI);   // stride matches ground speed
        ch.walk(phase, Math.min(1, remaining / settle), phase);
      }
      ch.walk(phase, 0, phase);
      curPose = ch.small ? { ...P.stand } : {};
    },
    // Turn on the spot to heading h (0 = toward the right edge, PI/2 = toward
    // the visitor, -PI/2 = away), the short way round.
    *turnTo(h) {
      const diff = wrap(h - viewYaw);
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
      ctl.calm = true;
      for (let t = 0; t < secs;) t += yield;
      ctl.calm = false;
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
    // Off the bottom of the window, and back up into the other margin.
    *cross() {
      yield* ctl.walkTo(x, innerHeight + 90 * scale / 0.3, 40);
      side = -side;
      const r = region();
      x = r.x0 + Math.random() * (r.x1 - r.x0);
      yield* ctl.walkTo(...ctl.spot(), 40);
    },
  };

  // ---- Lifecycle -----------------------------------------------------------
  let running = false, raf = 0, last = 0, lastDraw = 0, run = null;
  let px = -1e4, py = -1e4;   // the pointer

  function readColors() {
    if (!canvas) return;
    const cs = getComputedStyle(canvas);
    dotColor = cs.color;
    eyeColor = cs.getPropertyValue("--accent").trim() || "#06c";
    inkColor = cs.getPropertyValue("--text").trim() || "#1d1d1f";
    const rgb = (c) => { ctx.fillStyle = "#000"; ctx.fillStyle = c; const h = ctx.fillStyle; return h[0] === "#" ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : h.match(/[\d.]+/g).slice(0, 3).map(Number); };
    const ink = rgb(inkColor), paper = rgb(cs.getPropertyValue("--bg").trim() || "#fff");
    // On dark paper the ink is pale. Keep him the same man (dark hair, pale
    // robe) by turning the tones over, so only his outline is in pale ink.
    const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, night = lum(paper) < lum(ink);
    shades = {};
    shade = (t) => shades[t] || (shades[t] = `rgb(${ink.map((v, i) => Math.round(paper[i] + (v - paper[i]) * (night ? 0.95 - t * 0.72 : t))).join()})`);
    grainColor = night ? `rgb(${paper.join()})` : inkColor;
  }
  let shades = {}, shade = () => inkColor, grainColor = inkColor;

  function start() {
    if (running || !ok.matches || still.matches) return;
    if (PAGE === "404" && !Array.isArray(rexData)) { fetchRex(); return; }   // starts again once the dots arrive
    ch = PAGE === "404" ? rex : ronin;
    load(ch);
    pitch = ch.pitch;
    phase = 0; attend = 0; curPose = {};
    if (ch.small) {
      scale = RONIN_SCALE;
      if (!roomy(region())) { side = -side; if (!roomy(region())) return; }
      [x, gy] = ctl.spot();
      viewYaw = Math.PI / 2 + (Math.random() - 0.5) * 2;
      dir = ctl.dir = Math.cos(viewYaw) >= 0 ? 1 : -1;
    } else {
      // It stands on the footer's top edge when the footer is on screen (it is behind the page).
      const foot = document.querySelector(".site-footer"), ft = foot ? foot.getBoundingClientRect().top : Infinity;
      gy = Math.min(innerHeight - 10, ft - 4);
      dir = ctl.dir = Math.random() < 0.5 ? 1 : -1;      // 1: comes in from the left, facing right
      viewYaw = yawFor(dir);
      x = 0; scale = 1;
      ch.walk(0, 1, 0);
      const [lo0, hi0] = bounds();
      scale = Math.max(0.42, ch.fit(hi0 - lo0));
      [ctl.lo, ctl.hi] = bounds();
      x = dir > 0 ? -ctl.hi - 12 : innerWidth - ctl.lo + 12;
    }
    canvas = document.createElement("canvas");
    canvas.className = "figure-cast";
    canvas.setAttribute("aria-hidden", "true");
    dpr = Math.min(2, devicePixelRatio || 1);
    const w = ch.small ? Math.ceil(BOX.w * scale / 0.3) : innerWidth, h = ch.small ? Math.ceil(BOX.h * scale / 0.3) : innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    if (ch.behind) canvas.style.zIndex = "-1";
    boxX = boxY = NaN;
    document.body.appendChild(canvas);
    ctx = canvas.getContext("2d");
    readColors();
    run = ch.script(ctl);
    run.next();
    running = true;
    resume();
  }

  function resume() {
    cancelAnimationFrame(raf);
    if (!running || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    run.next(dt);
    // He turns his head toward the pointer when it comes near and he is not busy.
    let want = 0;
    if (ch.small && ctl.calm && Math.hypot(px - x, py - gy + 30 * scale / 0.3) < 170) {
      const kept = nodes.neck.yaw;
      want = Math.max(-1.2, Math.min(1.2, wrap(Math.atan2((py - gy) / Math.sin(pitch), px - x) - viewYaw))) - kept;
      want = Math.max(-1.3 - kept, Math.min(1.3 - kept, want));
    }
    const turning = Math.abs(want - attend) > 0.01;
    attend += (want - attend) * Math.min(1, dt * 5);
    // Calm (standing, sitting): a few frames a second is plenty.
    if (!ctl.calm || turning || now - lastDraw > 70) { draw(); lastDraw = now; }
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(raf);
    if (canvas) canvas.remove();
    canvas = null;
    running = false;
    ctl.calm = false;
  }

  addEventListener("pointermove", (e) => { px = e.clientX; py = e.clientY; }, { passive: true });
  document.addEventListener("visibilitychange", resume);
  let resizing = 0;
  addEventListener("resize", () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => {
      stop(); start();   // the margins have moved: start again somewhere in one of them
    }, 150);
  });
  for (const m of [ok, still]) m.addEventListener("change", () => { stop(); start(); });
  new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  start();
})();
