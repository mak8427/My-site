const root = document.documentElement;
const menu = document.querySelector(".menu");
const nav = document.querySelector("nav");
const theme = document.querySelector("#theme");
const selector = document.querySelector("select");
const pause = document.querySelector("#pause");
const slider = document.querySelector(".compare input");
const ruler = document.querySelector("#scroll-ruler");
const languages = {
    en: ["Light theme", "Pause animation", "Reveal original image", "Page position"],
    it: ["Tema chiaro", "Pausa animazione", "Mostra la foto originale", "Posizione nella pagina"],
    de: ["Helles Design", "Animation anhalten", "Originalbild einblenden", "Seitenposition"]
};

function preference(key, value) {
    try {
        if (value === undefined) return localStorage.getItem(key);
        localStorage.setItem(key, value);
    } catch {
        // Preferences still work for this page when browser storage is disabled.
    }
}

nav.append(document.querySelector(".contact-link").cloneNode(true));
const translated = document.querySelectorAll("[data-it]");
translated.forEach(element => element.dataset.en = element.textContent);
function setLanguage(code) {
    if (!Object.hasOwn(languages, code)) code = "en";
    root.lang = selector.value = code;
    translated.forEach(element => element.textContent = element.dataset[code]);
    [theme, pause, slider, ruler].forEach((control, index) => {
        control?.setAttribute("aria-label", languages[code][index]);
    });
}

const url = new URL(location.href);
setLanguage(url.searchParams.get("lang") || preference("language") || "en");
selector.addEventListener("change", () => {
    setLanguage(selector.value);
    rebuildTitleRail();
    updateRuler();
    preference("language", selector.value);
    if (url.searchParams.has("lang")) {
        const updated = new URL(location.href);
        updated.searchParams.set("lang", selector.value);
        history.replaceState(null, "", updated);
    }
});

function setLight(light) {
    root.classList.toggle("light", light);
    document.querySelector('meta[name="theme-color"]').content = light ? "#f6f5ef" : "#101117";
    theme.setAttribute("aria-pressed", String(light));
}
setLight(preference("theme") === "light");
theme.addEventListener("click", () => {
    setLight(!root.classList.contains("light"));
    preference("theme", root.classList.contains("light") ? "light" : "dark");
});

function toggleMenu(open) {
    nav.classList.toggle("open", open);
    menu.setAttribute("aria-expanded", String(open));
}
document.addEventListener("click", event => {
    const opening = menu.contains(event.target) && !nav.classList.contains("open");
    toggleMenu(opening);
    if (opening) nav.querySelector("a").focus({ preventScroll: true });
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && nav.classList.contains("open")) {
        toggleMenu(false);
        menu.focus();
    }
});
const links = [...nav.querySelectorAll("a")];
const targets = links.map(link => document.querySelector(link.hash));
const allSections = [document.querySelector("#profile"), ...targets].filter(Boolean);
let currentLink;
function sectionName(section) {
    if (!section) return "";
    if (section.id === "profile") return { en: "Orbit", it: "Orbita", de: "Orbit" }[root.lang] || "Orbit";
    const match = links.find(link => link.hash === "#" + section.id);
    return match ? match.textContent.trim() : "";
}
function trackSection() {
    const current = links[targets.findLastIndex(section => section.getBoundingClientRect().top <= 150)];
    if (current !== currentLink) {
        currentLink?.removeAttribute("aria-current");
        current?.setAttribute("aria-current", "location");
        currentLink = current;
    }
    updateRuler();
}

const rulerTrack = ruler?.querySelector(".ruler-track");
const rulerScale = ruler?.querySelector(".ruler-scale");
const rulerBracket = ruler?.querySelector(".ruler-bracket");
const rulerSections = ruler?.querySelector(".ruler-sections");
const rulerCursor = ruler?.querySelector(".ruler-cursor");
const digitCols = ruler ? [...ruler.querySelectorAll(".ruler-digit-col")] : [];
const titleRail = document.querySelector("#title-rail");
const railLetters = titleRail?.querySelector(".rail-letters");
const sectionMarks = [];
const rulerTicks = [];
const RULER_STEPS = 100;
const TICK_PITCH = 22;

if (rulerScale && rulerSections) {
    for (let step = 0; step <= RULER_STEPS; step++) {
        const tick = document.createElement("div");
        const major = step % 5 === 0;
        tick.className = major ? "ruler-tick major" : "ruler-tick";
        tick.style.top = (step * TICK_PITCH) + "px";
        const bar = document.createElement("span");
        bar.className = "ruler-tick-bar";
        tick.append(bar);
        if (major) {
            const num = document.createElement("span");
            num.className = "ruler-tick-num";
            num.textContent = String(step);
            tick.append(num);
        }
        rulerScale.append(tick);
        rulerTicks.push({ y: step * TICK_PITCH, bar, major });
    }
    allSections.forEach(section => {
        const mark = document.createElement("span");
        mark.className = "ruler-mark";
        rulerSections.append(mark);
        sectionMarks.push({ section, mark });
    });
}

// ArtCraft-style curved section-title conveyor along the right margin.
let titleEntries = [];
let sectionTops = [];
const BASE_TITLE_PX = 24;
const SMALL_SCALE = .48;
const VERTICAL_SCALE = .58;

function measureAdvances(text) {
    const probe = document.createElement("span");
    probe.className = "rail-char rail-probe";
    document.body.append(probe);
    const widths = [...text].map(ch => {
        probe.textContent = ch === " " ? "\u00a0" : ch;
        const w = probe.getBoundingClientRect().width;
        return ch === " " ? Math.max(7, w) : Math.max(6, w + .8);
    });
    probe.remove();
    return widths;
}

function rebuildTitleRail() {
    if (!railLetters) return;
    railLetters.replaceChildren();
    titleEntries = allSections.map(section => {
        const text = sectionName(section).toUpperCase();
        const widths = measureAdvances(text);
        const total = widths.reduce((sum, w) => sum + w, 0);
        const spans = [...text].map(ch => {
            const span = document.createElement("span");
            span.className = "rail-char";
            span.textContent = ch;
            railLetters.append(span);
            return span;
        });
        return { section, text, widths, total, spans };
    });
    layoutRuler();
}

function maxScroll() {
    return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

function layoutRuler() {
    const total = maxScroll();
    const header = parseFloat(getComputedStyle(root).getPropertyValue("--header")) || 62;
    sectionTops = allSections.map(section =>
        section.id === "profile" ? 0 : Math.max(0, section.offsetTop - header)
    );
    sectionMarks.forEach(({ mark }, i) => {
        const pct = Math.max(0, Math.min(100, (sectionTops[i] / total) * 100));
        mark.style.top = pct.toFixed(2) + "%";
    });
}

// Sample a continuous 3-segment rounded-corner C-path parameterized by arc length s:
// 0 .. L_bot: horizontal bottom-right approach -> bottom quarter-circle bend (radius R)
// -> vertical climb up right rail -> top quarter-circle bend (radius R) -> top horizontal slot.
function sampleConveyor(s, totalLen, rightX, railX, topY, botY, R) {
    const arc = Math.PI * R / 2;
    const L_bot = Math.max(20, (railX - R) - (rightX - 180));
    const L_vert = Math.max(40, (botY - R) - (topY + R));
    const clamped = Math.max(0, Math.min(totalLen, s));
    // Map [0, totalLen] onto the 5 geometric pieces:
    // [0]: horizontal bottom approach toward corner (x increasing right -> railX - R)
    // [1]: bottom quarter-circle (0 deg -> -90 deg)
    // [2]: vertical rail climb (y decreasing botY - R -> topY + R, rot -90 deg)
    // [3]: top quarter-circle (-90 deg -> 0 deg, turning left into top horizontal!)
    // [4]: top horizontal slot (right-aligned at rightX)
    const p1 = L_bot;
    const p2 = p1 + arc;
    const p3 = p2 + L_vert;
    const p4 = p3 + arc;
    if (clamped <= p1) {
        return { x: (railX - R) - (p1 - clamped), y: botY, rot: 0, zone: 0 };
    }
    if (clamped <= p2) {
        const a = (clamped - p1) / R; // 0 .. pi/2
        return {
            x: (railX - R) + R * Math.sin(a),
            y: (botY - R) + R * Math.cos(a),
            rot: -a * 180 / Math.PI,
            zone: a / (Math.PI / 2)
        };
    }
    if (clamped <= p3) {
        return { x: railX, y: (botY - R) - (clamped - p2), rot: -90, zone: 1 };
    }
    if (clamped <= p4) {
        const a = (clamped - p3) / R; // 0 .. pi/2
        // Smooth bend from vertical (-90 deg) back to horizontal (0 deg) pointing right along topY.
        return {
            x: (railX - R) + R * Math.cos(a),
            y: (topY + R) - R * Math.sin(a),
            rot: -(1 - a / (Math.PI / 2)) * 90,
            zone: 1 + a / (Math.PI / 2)
        };
    }
    return { x: (railX - R) - (clamped - p4), y: topY, rot: 0, zone: 2 };
}

let pointerY = -1;
let rulerRaf = 0;

function updateTitleRail(scrollY) {
    if (!titleRail || !titleEntries.length || window.innerWidth < 1200) return;
    const header = parseFloat(getComputedStyle(root).getPropertyValue("--header")) || 62;
    const vw = window.innerWidth, vh = window.innerHeight;
    const rightX = vw - 52;
    const railX = vw - 44;
    const R = 28;
    const topBase = header + 22;
    const botBase = vh - 168;
    const rowH = 15;
    const n = titleEntries.length;

    // Fade in the hero title only once scrolling starts (keeps landing hero clean around Landsat 8).
    const heroFade = Math.max(0, Math.min(1, (scrollY - 60) / 220));

    // Compute smooth per-section arrival progress p[i] in [0, 1].
    const p = titleEntries.map((_, i) => {
        if (i === 0) return 1;
        const start = sectionTops[i - 1] ?? 0;
        const end = Math.max(start + 120, sectionTops[i] ?? start + 600);
        const span = Math.min(end - start, Math.max(460, (end - start) * .85));
        const begin = end - span;
        return Math.max(0, Math.min(1, (scrollY - begin) / Math.max(1, span)));
    });

    // Determine active section index (last section mostly arrived).
    let activeIdx = 0;
    for (let i = 1; i < n; i++) if (p[i] >= .88) activeIdx = i;

    const L_bot = Math.max(20, (railX - R) - (rightX - 180));
    const arc = Math.PI * R / 2;
    const L_vert = Math.max(40, (botBase - R) - (topBase + R));

    for (let i = 0; i < n; i++) {
        const entry = titleEntries[i];
        const prog = p[i];
        const nextProg = i + 1 < n ? p[i + 1] : 0;

        // Stacked rank among upcoming sections (bottom-right) and completed sections (top-right).
        let upcomingRank = 0;
        for (let k = 1; k < i; k++) upcomingRank += 1 - Math.min(1, p[k] * 4);
        let pastRank = 0;
        for (let k = i + 1; k < n; k++) pastRank += Math.max(0, (p[k] - .72) / .28);

        // Compute top parked row and active-to-past shrinkage.
        const isPast = Math.max(0, Math.min(1, (nextProg - .72) / .28));
        const topRowY = topBase + (i === 0 ? 0 : Math.min(i, 4) * rowH) - Math.max(0, activeIdx - 3) * rowH;
        const clampedTopY = Math.max(header + 14, Math.min(header + 96, topBase + (i - Math.max(0, activeIdx - 2)) * rowH));
        const botRowY = botBase + upcomingRank * rowH;

        // Horizontal parked scale & alpha.
        const parkedScale = i === 0
            ? (1 - isPast) * .82 + isPast * SMALL_SCALE
            : SMALL_SCALE;

        // Determine if character is parked bottom, climbing the rail, or parked top.
        const totalWord = entry.total;
        let cursor = 0;
        for (let c = 0; c < entry.spans.length; c++) {
            const span = entry.spans[c];
            const w = entry.widths[c];
            const mid = cursor + w * .5;
            cursor += w;

            // Hide hero "ORBIT" completely at scrollY = 0; fade in gently once scrolled.
            if (i === 0 && heroFade <= .01) {
                span.style.opacity = "0";
                continue;
            }

            if (prog <= .001) {
                // Parked cleanly in bottom-right upcoming stack.
                const x = rightX - (totalWord - mid) * SMALL_SCALE;
                const y = botRowY;
                span.style.opacity = String(upcomingRank > 5.2 ? 0 : .92);
                span.style.color = "color-mix(in srgb, var(--ink) 38%, var(--bg))";
                span.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) scale(${SMALL_SCALE})`;
            } else if (prog >= .999) {
                // Parked in top-right active headline or completed stack.
                const sc = i === activeIdx
                    ? 1 - isPast * (1 - SMALL_SCALE)
                    : SMALL_SCALE;
                const bright = i === activeIdx ? Math.round(100 - isPast * 64) : 36;
                const x = rightX - (totalWord - mid) * sc;
                const y = i === activeIdx
                    ? topBase + Math.min(activeIdx, 2) * rowH + (1 - isPast) * 10
                    : clampedTopY;
                const fadeOut = i < activeIdx - 2 ? 0 : (i === 0 ? heroFade : 1);
                span.style.opacity = String(fadeOut);
                span.style.color = `color-mix(in srgb, var(--ink) ${bright}%, var(--bg))`;
                span.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) scale(${sc.toFixed(3)})`;
            } else {
                // Mid-transition: letters peel off the bottom-right stack, curve around the corner,
                // climb vertically up the right rail at -90deg, and round the top corner into active!
                const targetTopY = topBase + Math.min(i, 2) * rowH + 10;
                const localVert = Math.max(40, (botRowY - R) - (targetTopY + R));
                const pathTravel = arc + localVert + arc;
                // Stagger each character along the arc by its physical advance (rightmost letter leads).
                const leadOffset = (totalWord - mid) * VERTICAL_SCALE;
                const headS = L_bot + prog * (pathTravel + totalWord * .95);
                const charS = headS - leadOffset;
                const endTopDist = Math.max(0, charS - (L_bot + pathTravel));
                const totalPath = L_bot + pathTravel + totalWord;
                const sample = sampleConveyor(charS, totalPath, rightX, railX, targetTopY, botRowY, R);

                let x = sample.x, y = sample.y, rot = sample.rot, sc = VERTICAL_SCALE, bright = 48;
                if (charS <= L_bot) {
                    // Still approaching the bottom corner horizontally.
                    const t = Math.max(0, Math.min(1, prog * 3));
                    x = rightX - (totalWord - mid) * SMALL_SCALE + (sample.x - (rightX - (totalWord - mid) * SMALL_SCALE)) * t;
                    y = botRowY;
                    sc = SMALL_SCALE + (VERTICAL_SCALE - SMALL_SCALE) * t;
                    bright = Math.round(38 + 14 * t);
                } else if (charS >= L_bot + pathTravel) {
                    // Already rounded the top corner into horizontal active position!
                    const settle = Math.min(1, endTopDist / Math.max(12, totalWord * .35));
                    sc = VERTICAL_SCALE + (1 - VERTICAL_SCALE) * settle;
                    const finalX = rightX - (totalWord - mid) * sc;
                    x = finalX;
                    y = targetTopY;
                    rot = 0;
                    bright = Math.round(58 + 42 * settle);
                } else if (sample.zone > 1) {
                    // Rounding the top quarter-circle into horizontal active title.
                    const t = sample.zone - 1;
                    sc = VERTICAL_SCALE + (1 - VERTICAL_SCALE) * t;
                    bright = Math.round(76 + 24 * t);
                    // Blend smoothly toward the final right-aligned horizontal X as it straightens.
                    const targetX = rightX - (totalWord - mid) * sc;
                    x = sample.x * (1 - t * t) + targetX * (t * t);
                } else {
                    // Bottom corner or vertical climb.
                    sc = SMALL_SCALE + (VERTICAL_SCALE - SMALL_SCALE) * Math.min(1, sample.zone);
                    bright = Math.round(44 + 34 * Math.min(1, sample.zone));
                }
                span.style.opacity = "1";
                span.style.color = `color-mix(in srgb, var(--ink) ${bright}%, var(--bg))`;
                span.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
            }
        }
    }
}

function updateRuler() {
    if (!ruler || !rulerCursor || !rulerTrack) return;
    const total = maxScroll();
    const scrollY = window.scrollY;
    const ratio = Math.max(0, Math.min(1, scrollY / total));
    const pct = Math.round(ratio * 100);
    const trackH = rulerTrack.clientHeight || 600;
    const cursorPx = ratio * trackH;

    // Move glowing needle + roll mechanical odometer digit columns.
    rulerCursor.style.transform = `translate3d(0, ${cursorPx.toFixed(2)}px, 0)`;
    const digits = String(pct).padStart(3, "0");
    digitCols.forEach((col, i) => {
        col.style.transform = `translateY(-${digits[i]}em)`;
    });

    // Translate the vernier scale strip vertically as you scroll.
    const stripSpan = Math.max(0, RULER_STEPS * TICK_PITCH - trackH);
    const offset = -ratio * stripSpan;
    if (rulerScale) rulerScale.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;

    // Viewport indicator bracket (proportional to viewport height / document height).
    if (rulerBracket) {
        const docH = Math.max(window.innerHeight, document.documentElement.scrollHeight);
        const bh = Math.max(24, (window.innerHeight / docH) * trackH);
        const by = ratio * (trackH - bh);
        rulerBracket.style.height = bh.toFixed(1) + "px";
        rulerBracket.style.transform = `translate3d(0, ${by.toFixed(1)}px, 0)`;
    }

    // Proximity tick-wave around cursor needle (or pointer while hovering/scrubbing).
    const focusY = pointerY >= 0 ? pointerY : cursorPx;
    for (let i = 0; i < rulerTicks.length; i++) {
        const tick = rulerTicks[i];
        const screenY = tick.y + offset;
        if (screenY < -60 || screenY > trackH + 60) continue;
        const d = Math.abs(screenY - focusY);
        const boost = d < 90 ? Math.exp(-(d * d) / 1400) : 0;
        const sx = 1 + boost * (tick.major ? .45 : .85);
        tick.bar.style.transform = sx > 1.01 ? `scaleX(${sx.toFixed(3)})` : "";
        tick.bar.style.opacity = boost > .02
            ? String((tick.major ? .72 : .30) + boost * (tick.major ? .28 : .52))
            : "";
    }

    const active = allSections[Math.max(0, allSections.findLastIndex(section => section.getBoundingClientRect().top <= 160))];
    const name = sectionName(active);
    ruler.setAttribute("aria-valuenow", String(pct));
    ruler.setAttribute("aria-valuetext", pct + "%" + (name ? " · " + name : ""));
    sectionMarks.forEach(({ section, mark }) => mark.classList.toggle("active", section === active));
    updateTitleRail(scrollY);
}

function scheduleRuler() {
    if (rulerRaf) return;
    rulerRaf = requestAnimationFrame(() => {
        rulerRaf = 0;
        updateRuler();
    });
}

if (ruler && rulerTrack) {
    let scrubbing = false;
    function scrubTo(clientY) {
        const rect = rulerTrack.getBoundingClientRect();
        pointerY = clientY - rect.top;
        const ratio = Math.max(0, Math.min(1, pointerY / Math.max(1, rect.height)));
        window.scrollTo({ top: ratio * maxScroll(), behavior: "instant" });
        scheduleRuler();
    }
    ruler.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button) return;
        scrubbing = true;
        ruler.classList.add("scrubbing");
        ruler.setPointerCapture(event.pointerId);
        scrubTo(event.clientY);
    });
    ruler.addEventListener("pointermove", event => {
        const rect = rulerTrack.getBoundingClientRect();
        pointerY = event.clientY - rect.top;
        if (scrubbing && ruler.hasPointerCapture(event.pointerId)) scrubTo(event.clientY);
        else scheduleRuler();
    });
    ruler.addEventListener("pointerleave", () => {
        if (!scrubbing) {
            pointerY = -1;
            scheduleRuler();
        }
    });
    const endScrub = () => {
        scrubbing = false;
        ruler.classList.remove("scrubbing");
    };
    ruler.addEventListener("pointerup", endScrub);
    ruler.addEventListener("pointercancel", endScrub);
    ruler.addEventListener("lostpointercapture", endScrub);
    ruler.addEventListener("keydown", event => {
        const step = event.key === "ArrowDown" ? 120 : event.key === "ArrowUp" ? -120
            : event.key === "PageDown" ? window.innerHeight * .85 : event.key === "PageUp" ? -window.innerHeight * .85
            : event.key === "Home" ? -maxScroll() : event.key === "End" ? maxScroll() : 0;
        if (!step) return;
        event.preventDefault();
        window.scrollBy({ top: step, behavior: "instant" });
    });
    new ResizeObserver(() => {
        layoutRuler();
        scheduleRuler();
    }).observe(document.body);
    window.addEventListener("resize", () => {
        layoutRuler();
        scheduleRuler();
    }, { passive: true });
    document.fonts?.ready.then(() => {
        rebuildTitleRail();
        updateRuler();
    });
    rebuildTitleRail();
}
document.addEventListener("scroll", () => {
    trackSection();
    scheduleRuler();
}, { passive: true });
trackSection();

const annotation = document.querySelector(".annotation");
const enlarge = annotation.querySelector(".expand");
const bands = annotation.querySelectorAll("[data-band]");
for (const button of bands) {
    button.addEventListener("click", () => {
        annotation.querySelector(".infrared").hidden = button.dataset.band !== "cir";
        bands.forEach(band => band.setAttribute("aria-pressed", String(band === button)));
    });
}

function resizeAnnotation(expanded) {
    annotation.classList.toggle("expanded", expanded);
    enlarge.setAttribute("aria-expanded", String(expanded));
    if (expanded) annotation.setAttribute("role", "dialog");
    else annotation.removeAttribute("role");
    document.querySelectorAll("header, footer, main > :not(#research), #research > :not(figure)").forEach(el => {
        el.inert = expanded;
    });
    enlarge.focus({ preventScroll: true });
}
enlarge.addEventListener("click", () => resizeAnnotation(!annotation.classList.contains("expanded")));
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && annotation.classList.contains("expanded")) resizeAnnotation(false);
});

const comparison = slider.parentElement;
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
const hint = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < .55) return;
    hint.disconnect();
    if (!motionPreference.matches) comparison.classList.add("hint");
}, { threshold: .55 });
hint.observe(comparison);
function dismissHint() {
    hint.disconnect();
    comparison.classList.remove("hint");
}
slider.addEventListener("pointerdown", dismissHint);
slider.addEventListener("focus", dismissHint);
slider.addEventListener("input", () => {
    dismissHint();
    comparison.style.setProperty("--cut", slider.value + "%");
});

async function loadScene() {
    if (location.protocol === "file:" || motionPreference.matches) return;
    const canvas = document.querySelector("#orbit-view");
    const context = canvas.getContext("webgl2", { alpha: true, antialias: false });
    if (!context) return;
    try {
        const { start } = await import("./assets/orbit/satellite.js");
        await start(canvas, context, pause);
    } catch {
        canvas.hidden = pause.hidden = true;
    }
}
window.addEventListener("load", loadScene);
