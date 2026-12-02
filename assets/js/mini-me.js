// Mini me: a small figure that strolls in the page margins on the home page.
// When the pointer rests on a link or button (except in the top navigation), it looks over, walks to the edge of
// the text column next to it, leans on the column and looks back at the viewer.
// Desktop only (fine pointer, wide window); off when reduced motion is requested.

const W = 48;           // figure width (SVG units = CSS px)
const H = 76;           // figure height; feet sit at the bottom
const HALF = W / 2;
const LEAN_GAP = 31;    // distance from the column edge to the figure's center when leaning
const TARGETS = "a[href], button, summary, [role='button']";

const SVG = `
<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <ellipse class="mm-shadow" cx="24" cy="74" rx="13" ry="2.6"/>
  <g class="mm-figure">
    <g class="mm-leg mm-leg-l"><rect class="mm-pants" x="17" y="52" width="6" height="18" rx="3"/><rect class="mm-shoe" x="15.5" y="67.5" width="9" height="5" rx="2.5"/></g>
    <g class="mm-leg mm-leg-r"><rect class="mm-pants" x="25" y="52" width="6" height="18" rx="3"/><rect class="mm-shoe" x="23.5" y="67.5" width="9" height="5" rx="2.5"/></g>
    <g class="mm-arm mm-arm-l"><rect class="mm-hoodie mm-dark" x="9" y="35" width="5.5" height="16" rx="2.75"/><circle class="mm-skin" cx="11.75" cy="51.5" r="2.6"/></g>
    <g class="mm-arm mm-arm-r"><rect class="mm-hoodie mm-dark" x="33.5" y="35" width="5.5" height="16" rx="2.75"/><circle class="mm-skin" cx="36.25" cy="51.5" r="2.6"/></g>
    <rect class="mm-hoodie mm-dark" x="13" y="31.5" width="22" height="24" rx="8"/>
    <path class="mm-hood" d="M18 32.5 Q24 37 30 32.5"/>
    <g class="mm-print">
      <circle cx="19.5" cy="44" r="1.5" fill="#ff9f0a"/>
      <circle cx="24" cy="46" r="1.5" fill="#30d158"/>
      <circle cx="28.5" cy="44" r="1.5" fill="#0a84ff"/>
      <path d="M19 48.5 Q21.5 47 24 48.5 T29 48.5" fill="none" stroke="#ff375f" stroke-width="1" stroke-linecap="round"/>
    </g>
    <g class="mm-head">
      <rect class="mm-skin" x="21" y="28" width="6" height="5"/>
      <circle class="mm-skin" cx="11.6" cy="20.5" r="2.6"/>
      <circle class="mm-skin" cx="36.4" cy="20.5" r="2.6"/>
      <circle class="mm-skin" cx="24" cy="19" r="12.5"/>
      <path class="mm-hair mm-dark" d="M11.4 19.5 C10.6 9.5 16.5 4.2 24 4.2 C31.5 4.2 37.4 9.5 36.6 19.5 C35.4 16 33.6 13.6 31 12.8 C29.6 14.8 26.4 15.6 23.2 15.1 C20.6 14.7 18.6 13.9 17.4 12.6 C14.8 14 12.6 16.4 11.4 19.5 Z"/>
      <path class="mm-hair mm-dark" d="M17 6.5 L15.2 2.6 L19.6 5.2 Z M23 4.6 L23.6 0.8 L26 4.5 Z M29.4 5.4 L33 2.8 L32 6.8 Z"/>
      <circle class="mm-cheek" cx="16.3" cy="24.6" r="1.9"/>
      <circle class="mm-cheek" cx="31.7" cy="24.6" r="1.9"/>
      <g class="mm-eyes"><g class="mm-blink">
        <ellipse cx="19.6" cy="21" rx="1.5" ry="1.9"/>
        <ellipse cx="28.4" cy="21" rx="1.5" ry="1.9"/>
      </g></g>
      <path class="mm-mouth" d="M22 26.2 Q24 27.6 26 26.2"/>
      <path class="mm-smile" d="M21.4 25.6 Q24 29.4 26.6 25.6 Z"/>
    </g>
  </g>
</svg>
<span class="mm-bubble" hidden></span>`;

const fine = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1000px)");
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const main = document.querySelector("main");

if (main && !reduce.matches) start();

function start() {
    const el = document.createElement("div");
    el.className = "mini-me";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = SVG;
    document.body.append(el);

    const eyes = el.querySelector(".mm-eyes");
    const bubble = el.querySelector(".mm-bubble");

    const pos = { x: 0, y: 0 };
    let target = null;          // {x, y} in document coordinates
    let mode = "idle";          // idle | wander | notice | go | lean
    let hoverEl = null;
    let leanSide = "";          // "r": column is to the right of the figure; "l": to the left
    let nextWander = 0;
    let lastT = 0;
    let pointer = { x: -1, y: -1 };
    let timers = [];
    let running = false;

    const now = () => performance.now();
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

    // Content box (without padding) of the column an element belongs to.
    function column(node) {
        const c = (node && node.closest(".site-header-inner, .site-footer-inner, main")) || main;
        const r = c.getBoundingClientRect();
        const cs = getComputedStyle(c);
        return { left: r.left + parseFloat(cs.paddingLeft), right: r.right - parseFloat(cs.paddingRight) };
    }

    const clampY = (y) => Math.min(Math.max(y, scrollY + H + 8), scrollY + innerHeight - 6);

    // Where to stand to lean next to an element, or null if there is no room.
    function standPoint(node) {
        const r = node.getBoundingClientRect();
        if (!r.width && !r.height) return null;
        const col = column(node);
        const leftX = col.left - LEAN_GAP;
        const rightX = col.right + LEAN_GAP;
        const fitsLeft = leftX - HALF >= 4;
        const fitsRight = rightX + HALF <= document.documentElement.clientWidth - 4;
        // Stay on the side the figure is already on, so it never walks across the text.
        const preferLeft = pos.x - scrollX < (col.left + col.right) / 2;
        let side;
        if (preferLeft && fitsLeft) side = "r";
        else if (!preferLeft && fitsRight) side = "l";
        else if (fitsLeft) side = "r";
        else if (fitsRight) side = "l";
        else return null;
        return { x: side === "r" ? leftX : rightX, y: clampY(r.bottom + scrollY), side };
    }

    function wanderPoint() {
        const col = column(main);
        const vw = document.documentElement.clientWidth;
        const onLeft = pos.x < (col.left + col.right) / 2;
        const lo = onLeft ? HALF + 8 : col.right + 44;
        const hi = onLeft ? col.left - 44 : vw - HALF - 8;
        const x = Math.min(hi, Math.max(lo, pos.x + (Math.random() - 0.5) * 360));
        const y = clampY(pos.y + (Math.random() - 0.5) * 260);
        return { x, y };
    }

    function say(text, ms) {
        bubble.textContent = text;
        bubble.hidden = false;
        bubble.classList.remove("is-pop");
        void bubble.offsetWidth;
        bubble.classList.add("is-pop");
        later(() => { bubble.hidden = true; }, ms);
    }

    function look(dx, dy) {
        const d = Math.hypot(dx, dy) || 1;
        eyes.style.transform = `translate(${(dx / d) * 1.8}px, ${(dy / d) * 1.2}px)`;
    }

    function setMode(m) {
        mode = m;
        el.classList.toggle("is-running", m === "go");
        el.classList.toggle("is-leaning", m === "lean");
        el.classList.toggle("lean-r", m === "lean" && leanSide === "r");
        el.classList.toggle("lean-l", m === "lean" && leanSide === "l");
    }

    // Keep the figure on screen: if the page scrolled far away, re-enter from the nearest edge.
    function keepNear() {
        const top = scrollY, bottom = scrollY + innerHeight;
        if (pos.y < top - 40) pos.y = top + H - 10;
        else if (pos.y > bottom + H + 40) pos.y = bottom + 10;
    }

    function frame(t) {
        if (!running) return;
        const dt = Math.min(0.05, (t - (lastT || t)) / 1000);
        lastT = t;

        if (hoverEl && (mode === "go" || mode === "lean")) {
            const p = standPoint(hoverEl);
            if (p) {
                leanSide = p.side;
                target = p;
                if (mode === "lean" && Math.hypot(p.x - pos.x, p.y - pos.y) > 4) setMode("go");
            }
        }
        if (mode === "idle" && t > nextWander) {
            target = wanderPoint();
            setMode("wander");
        }

        let moving = false;
        if (target && (mode === "go" || mode === "wander")) {
            const dx = target.x - pos.x, dy = target.y - pos.y;
            const dist = Math.hypot(dx, dy);
            const speed = mode === "go" ? Math.max(420, dist / 0.7) : 70;
            const step = speed * dt;
            if (dist <= step) {
                pos.x = target.x; pos.y = target.y;
                if (mode === "go") setMode("lean");
                else { setMode("idle"); nextWander = t + 2500 + Math.random() * 4000; }
            } else {
                pos.x += (dx / dist) * step;
                pos.y += (dy / dist) * step;
                moving = true;
                look(dx, dy * 0.5);
            }
        }
        el.classList.toggle("is-walking", moving);

        if (!moving && mode !== "notice") {
            // Look at the viewer: follow the pointer if we know where it is.
            if (pointer.x >= 0) look(pointer.x - pos.x, pointer.y - (pos.y - 57));
            else eyes.style.transform = "";
        }

        const vw = document.documentElement.clientWidth;
        pos.x = Math.min(Math.max(pos.x, HALF + 2), vw - HALF - 2);
        el.style.transform = `translate3d(${pos.x - HALF}px, ${pos.y - H}px, 0)`;
        requestAnimationFrame(frame);
    }

    // Pointer interaction.
    document.addEventListener("pointermove", (e) => { pointer = { x: e.pageX, y: e.pageY }; }, { passive: true });
    document.addEventListener("pointerover", (e) => {
        const node = e.target.closest && e.target.closest(TARGETS);
        if (!node || node === hoverEl || el.contains(node) || node.closest(".site-header")) return;
        const p = standPoint(node);
        if (!p) return;
        clearTimers();
        hoverEl = node;
        later(() => {
            if (hoverEl !== node) return;
            setMode("notice");
            el.classList.remove("is-walking");
            const r = node.getBoundingClientRect();
            look(r.left + r.width / 2 + scrollX - pos.x, r.top + r.height / 2 + scrollY - (pos.y - 57));
            say("!", 600);
            later(() => { if (hoverEl === node) setMode("go"); }, 280);
        }, 90);
    });
    document.addEventListener("pointerout", (e) => {
        if (!hoverEl || hoverEl.contains(e.relatedTarget)) return;
        const wasLeaning = mode === "lean";
        hoverEl = null;
        clearTimers();
        later(() => {
            if (hoverEl) return;
            setMode("idle");
            nextWander = now() + (wasLeaning ? 1500 : 400);
        }, 120);
    });
    el.querySelector("svg").addEventListener("click", () => {
        el.classList.remove("is-hop");
        void el.offsetWidth;
        el.classList.add("is-hop");
        say("Hi!", 1400);
    });
    addEventListener("scroll", () => { if (mode === "idle" || mode === "wander") keepNear(); }, { passive: true });

    // Start, stop, and re-place when the window changes.
    function place() {
        const col = column(main);
        const hero = document.querySelector(".hero");
        const hr = hero ? hero.getBoundingClientRect() : { bottom: innerHeight * 0.7 };
        pos.x = col.right + 70;
        pos.y = clampY(hr.bottom + scrollY);
        nextWander = now() + 1500;
        setMode("idle");
    }
    function update() {
        const on = fine.matches && !reduce.matches;
        el.hidden = !on;
        if (on && !running) {
            running = true;
            lastT = 0;
            place();
            requestAnimationFrame(frame);
        } else if (!on) {
            running = false;
            clearTimers();
        }
    }
    fine.addEventListener("change", update);
    reduce.addEventListener("change", update);
    update();
    requestAnimationFrame(() => el.classList.add("is-ready"));

    // A page can give the figure a line to say on arrival: <div data-mini-me-say="…">.
    const line = document.querySelector("[data-mini-me-say]");
    if (line && running) later(() => say(line.dataset.miniMeSay, 3500), 900);
}
