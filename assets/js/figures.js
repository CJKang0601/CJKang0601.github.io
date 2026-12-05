/* The 404 page's T. rex, drawn as a cloud of dots like the visitor globe.
 *
 * A T. rex skeleton, scanned from a museum mount, walks in behind the
 * message, lowers its head to peer at the page, then looks at the visitor.
 *
 * Desktop only (fine pointer, wide window); off with reduced motion, paused
 * while the tab is hidden.
 */
(() => {
  const ok = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1100px)");
  const still = matchMedia("(prefers-reduced-motion: reduce)");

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
  const nodes = {}, ORDER = [];
  function node(name, parent, at) {
    nodes[name] = { name, parent, at, pts: [], eye: [], yaw: 0, pitch: 0, roll: 0, lift: [0, 0, 0] };
    ORDER.push(name);
    return nodes[name];
  }
  function rest() { for (const n of Object.values(nodes)) { n.yaw = n.pitch = n.roll = 0; n.lift = [0, 0, 0]; } }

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


  // ======================= Engine ===========================================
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

  let canvas, ctx, dpr = 1, dotColor = "#888", eyeColor = "#06c";
  // (x, gy): where its feet are, in viewport pixels.
  let x = 0, gy = 0, dir = 1, scale = 0.8, viewYaw = 0.4;
  const PITCH = 0.16;              // seen nearly from the side
  const FOCAL = 1100;
  const STRIDE = STEP / DUTY;      // the body moves as far as a planted foot is carried back
  const yawFor = (d) => (d > 0 ? 0.42 : Math.PI - 0.42);

  function project(out, outEye) {
    solve();
    const cy = Math.cos(viewYaw), sy = Math.sin(viewYaw), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
    let zmin = Infinity, zmax = -Infinity;
    const put = (arr, w) => {
      const vx = w[0] * cy + w[2] * sy, vz0 = -w[0] * sy + w[2] * cy;
      const vy = w[1] * cp + vz0 * sp, vz = -w[1] * sp + vz0 * cp;
      const f = FOCAL / (FOCAL + vz);
      arr.push(x + vx * scale * f, gy - vy * scale * f, vz);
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
    // The scanned legs are posed bone by bone, with nothing keeping the feet
    // down: lift the whole figure so its lowest dot stands on the floor.
    let low = -Infinity;
    for (let i = 1; i < pts.length; i += 3) if (pts[i] > low) low = pts[i];
    const over = low - gy;
    if (over > 0) {
      for (let i = 1; i < pts.length; i += 3) pts[i] -= over;
      for (let i = 1; i < eyes.length; i += 3) eyes[i] -= over;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const s = Math.min(2.4, Math.max(1, 1.5 * scale));
    // Four depth bands: nearer dots are darker, like the globe's shading.
    // All of it is light, as it stands behind the text.
    const bands = [[], [], [], []], span = zmax - zmin || 1;
    for (let i = 0; i < pts.length; i += 3) bands[Math.min(3, ((pts[i + 2] - zmin) / span * 4) | 0)].push(pts[i], pts[i + 1]);
    ctx.fillStyle = dotColor;
    [0.95, 0.72, 0.5, 0.32].forEach((a, b) => {
      ctx.globalAlpha = a * 0.7;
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
  }

  function bounds() {
    const pts = [];
    project(pts, []);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pts.length; i += 3) { lo = Math.min(lo, pts[i] - x); hi = Math.max(hi, pts[i] - x); }
    return [lo, hi];
  }

  // What it does (a generator; each `yield` waits one frame and gets dt): walk
  // in, stop in the middle of the window, a little ahead of centre, then look
  // about for good.
  function* script(lo, hi) {
    const sx = x, tx = innerWidth / 2 - (lo + hi) / 2 + dir * innerWidth * 0.04, L = Math.abs(tx - sx);
    let phase = 0;
    for (let gone = 0; gone < L - 0.5;) {
      const remaining = L - gone;
      const speed = 62 * scale * Math.min(1, Math.max(0.3, remaining / 70));
      const dt = yield;
      gone = Math.min(L, gone + speed * dt);
      x = sx + (tx - sx) * gone / L;
      phase += dt * speed / (scale * STRIDE / Math.PI);   // stride matches ground speed
      rexWalk(phase, Math.min(1, remaining / 20), phase);
    }
    for (let s = 0; ; s += yield) rexLook(s);
  }

  // ---- Lifecycle -----------------------------------------------------------
  let running = false, raf = 0, last = 0, run = null;

  function readColors() {
    if (!canvas) return;
    const cs = getComputedStyle(canvas);
    dotColor = cs.color;
    eyeColor = cs.getPropertyValue("--accent").trim() || "#06c";
  }

  function start() {
    if (running || !ok.matches || still.matches) return;
    if (!Array.isArray(rexData)) { fetchRex(); return; }   // starts again once the dots arrive
    if (!ORDER.length) buildRex();
    // It stands on the footer's top edge when the footer is on screen (it is behind the page).
    const foot = document.querySelector(".site-footer"), ft = foot ? foot.getBoundingClientRect().top : Infinity;
    gy = Math.min(innerHeight - 10, ft - 4);
    dir = Math.random() < 0.5 ? 1 : -1;      // 1: comes in from the left, facing right
    viewYaw = yawFor(dir);
    x = 0; scale = 1;
    rexWalk(0, 1, 0);
    const [lo0, hi0] = bounds();
    scale = Math.max(0.42, innerWidth * 0.75 / (hi0 - lo0));   // three quarters of the window wide
    const [lo, hi] = bounds();
    x = dir > 0 ? -hi - 12 : innerWidth - lo + 12;
    canvas = document.createElement("canvas");
    canvas.className = "figure-cast";
    canvas.setAttribute("aria-hidden", "true");
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    canvas.style.width = innerWidth + "px"; canvas.style.height = innerHeight + "px";
    document.body.appendChild(canvas);
    ctx = canvas.getContext("2d");
    readColors();
    run = script(lo, hi);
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
    draw();
    raf = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(raf);
    if (canvas) canvas.remove();
    canvas = null;
    running = false;
  }

  document.addEventListener("visibilitychange", resume);
  let resizing = 0;
  addEventListener("resize", () => {
    clearTimeout(resizing);
    resizing = setTimeout(() => { stop(); start(); }, 150);   // the window has changed: walk in again
  });
  for (const m of [ok, still]) m.addEventListener("change", () => { stop(); start(); });
  new MutationObserver(readColors).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
  start();
})();
