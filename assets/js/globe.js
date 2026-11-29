// 3D visitor globe (cobe, ~5 KB WebGL). Loaded only when the section exists.
import createGlobe from "https://cdn.jsdelivr.net/npm/cobe@0.6.3/+esm";

const root = document.querySelector("[data-visitor-globe]");
if (root) init(root);

async function init(root) {
    const $ = (sel) => root.querySelector(sel);
    const fmt = (n) => Number(n).toLocaleString("en-US");

    let data = { total: 0, countries: 0, updated: null, points: [] };
    try {
        const res = await fetch(root.dataset.src, { cache: "no-cache" });
        if (res.ok) data = await res.json();
    } catch (e) { /* keep defaults */ }

    $("[data-total]").textContent = fmt(data.total || 0);
    const nCountries = data.countries || data.points.length;
    $("[data-countries]").textContent = fmt(nCountries) + (nCountries === 1 ? " country" : " countries");

    const top = $("[data-top]");
    data.points.slice(0, 5).forEach((p) => {
        const li = document.createElement("li");
        const name = document.createElement("span");
        const count = document.createElement("span");
        name.textContent = p.name;
        count.textContent = fmt(p.count);
        li.append(name, count);
        top.append(li);
    });

    if (data.updated) {
        const el = $("[data-updated]");
        el.textContent = "Countries updated " + new Date(data.updated + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
        el.hidden = false;
    }

    // Live total from GoatCounter's public counter (needs "Allow adding visitor counts" on).
    if (root.dataset.counter) {
        fetch(root.dataset.counter)
            .then((r) => (r.ok ? r.json() : null))
            .then((j) => {
                // The public counter is cached for up to 4 hours, so never show less than the daily data.
                const live = j && j.count ? parseInt(String(j.count).replace(/\D/g, ""), 10) : NaN;
                if (live > (data.total || 0)) $("[data-total]").textContent = fmt(live);
            })
            .catch(() => {});
    }

    // Start WebGL only when the section scrolls into view.
    const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
            io.disconnect();
            startGlobe($("canvas.globe"), data.points);
        }
    }, { rootMargin: "200px" });
    io.observe(root);
}

function startGlobe(canvas, points) {
    const max = Math.max(1, ...points.map((p) => p.count));
    const markers = points.map((p) => ({
        location: [p.lat, p.lng],
        size: 0.03 + 0.07 * Math.sqrt(p.count / max),
    }));

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Start facing Taiwan (cobe: phi = PI - (lng_rad - PI/2)).
    let phi = Math.PI - ((121 * Math.PI) / 180 - Math.PI / 2);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let dragStart = null;
    let dragOffset = 0;
    let width = 0;
    const onResize = () => { width = canvas.offsetWidth; };
    onResize();
    window.addEventListener("resize", onResize);

    const themes = {
        light: { dark: 0, diffuse: 1.2, mapBrightness: 6, baseColor: [1, 1, 1], markerColor: [0, 0.4, 0.8], glowColor: [0.93, 0.93, 0.95] },
        dark: { dark: 1, diffuse: 1.6, mapBrightness: 4, baseColor: [0.32, 0.32, 0.34], markerColor: [0.16, 0.6, 1], glowColor: [0.12, 0.12, 0.13] },
    };
    const currentTheme = () => (document.documentElement.getAttribute("data-theme") === "dark" ? themes.dark : themes.light);

    let globe;
    try {
        globe = createGlobe(canvas, {
            devicePixelRatio: dpr,
            width: width * dpr,
            height: width * dpr,
            phi,
            theta: 0.3,
            mapSamples: 16000,
            markers,
            ...currentTheme(),
            onRender: (state) => {
                if (!dragStart && !reduceMotion) phi += 0.0025;
                state.phi = phi + dragOffset;
                state.width = width * dpr;
                state.height = width * dpr;
                Object.assign(state, currentTheme());
            },
        });
    } catch (e) {
        canvas.closest(".globe-wrap").hidden = true;
        return;
    }
    requestAnimationFrame(() => canvas.classList.add("is-ready"));

    // Drag to spin.
    canvas.addEventListener("pointerdown", (e) => {
        dragStart = e.clientX - dragOffset * 200;
        canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
        if (dragStart !== null) dragOffset = (e.clientX - dragStart) / 200;
    });
    const end = () => { dragStart = null; };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    return globe;
}
