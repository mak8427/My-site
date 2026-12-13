const root = document.documentElement;
const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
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
translated.forEach(element => element.dataset.en ??= element.textContent);
function setLanguage(code) {
    if (!Object.hasOwn(languages, code)) code = "en";
    root.lang = selector.value = code;
    translated.forEach(element => element.textContent = element.dataset[code]);
    document.querySelectorAll("[data-alt-it]").forEach(img => {
        img.dataset.altEn ??= img.alt;
        img.alt = img.getAttribute("data-alt-" + code);
    });
    [theme, pause, slider, ruler].forEach((control, index) => {
        control?.setAttribute("aria-label", languages[code][index]);
    });
}

const url = new URL(location.href);
setLanguage(url.searchParams.get("lang") || root.lang);
selector.addEventListener("change", () => {
    setLanguage(selector.value);
    refreshAngleCopy?.();
    rebuildTitleRail();
    updateRuler();
    if (location.protocol !== "file:") {
        const updated = new URL(location.href);
        updated.searchParams.delete("lang");
        updated.pathname = selector.value === "en" ? "/" : "/" + selector.value + "/";
        history.replaceState(null, "", updated);
        document.querySelector('link[rel="canonical"]').href =
            document.querySelector('link[hreflang="' + selector.value + '"]').href;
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
    const scrollY = window.scrollY;
    const atBottom = cachedMaxScroll > 1 && scrollY >= cachedMaxScroll - 24;
    let current;
    if (atBottom && links.length) {
        current = links.at(-1);
    } else {
        let idx = -1;
        for (let i = 1; i < sectionTops.length; i++) {
            if (scrollY + 150 >= sectionTops[i]) idx = i - 1;
        }
        current = idx >= 0 ? links[idx] : undefined;
    }
    if (current !== currentLink) {
        currentLink?.removeAttribute("aria-current");
        current?.setAttribute("aria-current", "location");
        currentLink = current;
    }
}

const rulerTrack = ruler?.querySelector(".ruler-track");
const rulerScale = ruler?.querySelector(".ruler-scale");
const rulerBracket = ruler?.querySelector(".ruler-bracket");
const rulerSections = ruler?.querySelector(".ruler-sections");
const rulerCursor = ruler?.querySelector(".ruler-cursor");
const digitCols = ruler ? [...ruler.querySelectorAll(".ruler-digit-col")] : [];
const titleRail = document.querySelector("#title-rail");
const railLetters = titleRail?.querySelector(".rail-letters");
const railLinks = titleRail?.querySelector(".rail-links");
const heroTitle = document.querySelector("#profile h1");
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

// ArtCraft-style hero letter-drag + curved section-title conveyor + clickable corner jump links.
let titleEntries = [];
let sectionTops = [];
let heroGlyphs = [];
let hoveredRail = -1;
const BASE_TITLE_PX = 20;
const SMALL_SCALE = .54;
const VERTICAL_SCALE = .62;

// Measure glyph widths via offscreen Canvas2D (zero forced DOM layout reflows).
let measureCtx = null;
function measureAdvances(text) {
    if (!measureCtx) {
        measureCtx = document.createElement("canvas").getContext("2d");
    }
    if (measureCtx) {
        measureCtx.font = `700 ${BASE_TITLE_PX}px JetBrainsMono, monospace`;
        return [...text].map(ch => {
            const w = measureCtx.measureText(ch === " " ? "\u00a0" : ch).width;
            return ch === " " ? Math.max(8, w) : Math.max(7, w + 1.4);
        });
    }
    return [...text].map(ch => ch === " " ? 8 : 15);
}

// Measure each character's exact geometry from <h1>'s bounding box directly
// (avoids browser Range.getBoundingClientRect() quirks under CSS transforms and
// stays accurate across language switches, zoom levels, and resizes).
let heroMetrics = null;
const profileEl = document.querySelector("#profile");
function measureHeroGlyphs() {
    if (!heroTitle) return;
    const text = heroTitle.textContent.trim();
    if (!text) return;
    const hr = heroTitle.getBoundingClientRect();
    if (!hr.width || !hr.height) return;
    const cs = getComputedStyle(heroTitle);
    const padL = parseFloat(cs.paddingLeft) || 0;
    const padR = parseFloat(cs.paddingRight) || 0;
    const textLeft = hr.left + padL;
    const textWidth = Math.max(1, hr.width - padL - padR);
    const fontSize = parseFloat(cs.fontSize) || 76;
    const currentLift = parseFloat(profileEl?.style.getPropertyValue("--lift")) || 0;
    const docCenterY = hr.top + window.scrollY + currentLift + hr.height / 2;
    const profileH = profileEl?.clientHeight || window.innerHeight;
    heroMetrics = {
        len: text.length,
        textLeft,
        textWidth,
        docCenterY,
        profileH,
        scale: fontSize / BASE_TITLE_PX
    };
}

function rebuildTitleRail() {
    if (!railLetters || !railLinks) return;
    railLetters.replaceChildren();
    railLinks.replaceChildren();
    hoveredRail = -1;
    titleEntries = allSections.map((section, idx) => {
        const text = idx === 0 && heroTitle
            ? heroTitle.textContent.trim().toUpperCase()
            : sectionName(section).toUpperCase();
        const widths = measureAdvances(text);
        const total = widths.reduce((sum, w) => sum + w, 0);
        const spans = [...text].map(ch => {
            const span = document.createElement("span");
            span.className = idx === 0 ? "rail-char rail-hero-char" : "rail-char";
            span.textContent = ch;
            railLetters.append(span);
            return span;
        });
        const link = document.createElement("a");
        link.className = "rail-link";
        link.href = "#" + section.id;
        link.setAttribute("aria-label", text);
        link.addEventListener("pointerenter", () => { hoveredRail = idx; scheduleRuler(); });
        link.addEventListener("pointerleave", () => { if (hoveredRail === idx) { hoveredRail = -1; scheduleRuler(); } });
        link.addEventListener("focus", () => { hoveredRail = idx; scheduleRuler(); });
        link.addEventListener("blur", () => { if (hoveredRail === idx) { hoveredRail = -1; scheduleRuler(); } });
        railLinks.append(link);
        return { section, text, widths, total, spans, link };
    });
    measureHeroGlyphs();
    layoutRuler();
}

let cachedMaxScroll = 1, cachedDocH = 900, cachedTrackH = 600, cachedHeader = 62;
function maxScroll() {
    return cachedMaxScroll;
}

function layoutRuler() {
    cachedDocH = Math.max(window.innerHeight, document.documentElement.scrollHeight);
    cachedMaxScroll = Math.max(1, cachedDocH - window.innerHeight);
    cachedHeader = parseFloat(getComputedStyle(root).getPropertyValue("--header")) || 62;
    cachedTrackH = rulerTrack?.clientHeight || 600;
    const total = cachedMaxScroll;
    sectionTops = allSections.map(section =>
        section.id === "profile" ? 0 : Math.min(total, Math.max(0, section.offsetTop - cachedHeader))
    );
    sectionMarks.forEach(({ mark }, i) => {
        const pct = Math.max(0, Math.min(100, (sectionTops[i] / total) * 100));
        mark.style.top = pct.toFixed(2) + "%";
    });
    if (rulerBracket) {
        const bh = Math.max(24, (window.innerHeight / cachedDocH) * cachedTrackH);
        rulerBracket.dataset.bh = bh.toFixed(1);
        rulerBracket.style.height = bh.toFixed(1) + "px";
    }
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

function placeRailLink(link, visible, left, top, width, height) {
    if (!link) return;
    if (!visible) {
        link.style.display = "none";
        return;
    }
    link.style.display = "block";
    link.style.left = Math.round(left) + "px";
    link.style.top = Math.round(top) + "px";
    link.style.width = Math.max(24, Math.round(width)) + "px";
    link.style.height = Math.max(16, Math.round(height)) + "px";
}

function updateTitleRail(scrollY) {
    if (!titleRail || !titleEntries.length) return;
    const wide = window.innerWidth >= 1200 && !motionPreference.matches;
    if (!wide) {
        if (heroTitle) heroTitle.style.visibility = "";
        return;
    }
    const header = cachedHeader;
    const vw = window.innerWidth, vh = window.innerHeight;
    const rightX = vw - 56;
    const railX = vw - 42;
    const R = 64;
    const topBase = header + 18;
    const botBase = vh - 196;
    const rowH = 17;
    const n = titleEntries.length;

    // 1. ArtCraft-style hero wordmark letter-by-letter drag from center <h1> into top-right!
    const heroEntry = titleEntries[0];
    const heroDrag = Math.max(0, Math.min(1, (scrollY - 2) / 340));
    const nextHeroProg = n > 1
        ? Math.max(0, Math.min(1, (scrollY - Math.max(0, (sectionTops[1] || 800) - 520)) / 520))
        : 0;
    const heroShrunk = Math.max(0, Math.min(1, (nextHeroProg - .65) / .35));

    // Compute smooth arrival progress p[i] for sections 1..n-1.
    const p = titleEntries.map((_, i) => {
        if (i === 0) return 1;
        const start = sectionTops[i - 1] ?? 0;
        const end = Math.max(start + 120, sectionTops[i] ?? start + 600);
        const span = Math.min(end - start, Math.max(520, (end - start) * .88));
        const begin = end - span;
        return Math.max(0, Math.min(1, (scrollY - begin) / Math.max(1, span)));
    });

    let activeIdx = 0;
    for (let i = 1; i < n; i++) if (p[i] >= .92) activeIdx = i;

    // Render hero entry (i = 0) with smooth staggered right-to-left letter dragging!
    if (heroEntry) {
        if (!heroMetrics || heroMetrics.len !== heroEntry.spans.length) measureHeroGlyphs();
        const showFloatingHero = (heroDrag > 0 || window.scrollY > 2) && heroMetrics && heroMetrics.len === heroEntry.spans.length;
        if (heroTitle) heroTitle.style.visibility = showFloatingHero ? "hidden" : "";
        const heroHovered = hoveredRail === 0;
        const targetSc = activeIdx === 0
            ? (.76 - heroShrunk * (.76 - SMALL_SCALE))
            : SMALL_SCALE;
        const heroEndY = activeIdx === 0
            ? topBase + 10 - heroShrunk * 10
            : topBase;
        const heroFadeOut = activeIdx > 2 ? 0 : 1;
        let cursor = 0;
        const len = heroEntry.spans.length;
        const hm = heroMetrics;
        const pNorm = hm ? Math.max(0, Math.min(1, scrollY / Math.max(1, hm.profileH))) : 0;
        const heroLift = hm ? hm.profileH * (pNorm * pNorm * (3 - 2 * pNorm)) * .24 : 0;
        const rawStartY = hm ? hm.docCenterY - scrollY - heroLift : topBase;
        for (let c = 0; c < len; c++) {
            const span = heroEntry.spans[c];
            const w = heroEntry.widths[c];
            const mid = cursor + w * .5;
            cursor += w;
            if (!showFloatingHero || !heroFadeOut) {
                span.style.opacity = "0";
                continue;
            }
            // Rightmost letter leads smoothly into the top-right slot without clipping the header.
            const delay = ((len - 1 - c) / Math.max(1, len - 1)) * .34;
            const localT = Math.max(0, Math.min(1, (heroDrag - delay) / (1 - delay)));
            const ease = localT < .5
                ? 4 * localT * localT * localT
                : 1 - Math.pow(-2 * localT + 2, 3) / 2;
            const scaleEase = Math.pow(localT, .75);
            const sc = hm.scale + (targetSc - hm.scale) * scaleEase;
            const minSafeY = header + 14 + (BASE_TITLE_PX * sc) * .52;
            const startY = Math.max(minSafeY, rawStartY);
            const startX = hm.textLeft + ((c + .5) / len) * hm.textWidth;
            const endX = rightX - (heroEntry.total - mid) * targetSc;
            const endY = heroEndY;
            const x = startX + (endX - startX) * ease;
            const y = Math.max(header + 10, startY + (endY - startY) * ease);
            const rot = Math.sin(ease * Math.PI) * -4 * (1 - ease);
            const bright = heroHovered ? 100 : (activeIdx === 0 ? Math.round(100 - heroShrunk * 60) : 40);
            span.style.opacity = "1";
            span.style.color = heroHovered
                ? "var(--accent)"
                : `color-mix(in srgb, var(--ink) ${bright}%, var(--bg))`;
            span.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
        }
        const heroW = heroEntry.total * targetSc;
        placeRailLink(heroEntry.link, showFloatingHero && heroDrag > .8 && heroFadeOut > 0,
            rightX - heroW - 4, heroEndY - 10, heroW + 8, 20);
    }

    const L_bot = Math.max(24, (railX - R) - (rightX - 180));
    const arc = Math.PI * R / 2;

    // 2. Render section titles (i = 1..n-1) with wide curved corner whipping + clickable jump links.
    for (let i = 1; i < n; i++) {
        const entry = titleEntries[i];
        const prog = p[i];
        const nextProg = i + 1 < n ? p[i + 1] : 0;
        const hovered = hoveredRail === i;

        let upcomingRank = 0;
        for (let k = 1; k < i; k++) upcomingRank += 1 - Math.min(1, p[k] * 4);
        const isPast = Math.max(0, Math.min(1, (nextProg - .72) / .28));
        const pastSlot = i - Math.max(0, activeIdx - 2);
        const botRowY = botBase + upcomingRank * rowH;
        const activeTopY = topBase + Math.min(activeIdx, 2) * rowH + 14;
        const targetTopY = topBase + Math.min(i, 2) * rowH + 14;
        const parkedPastY = topBase + Math.max(0, pastSlot) * rowH;

        const totalWord = entry.total;
        let cursor = 0;
        for (let c = 0; c < entry.spans.length; c++) {
            const span = entry.spans[c];
            const w = entry.widths[c];
            const mid = cursor + w * .5;
            cursor += w;

            if (prog <= .001) {
                const x = rightX - (totalWord - mid) * SMALL_SCALE;
                span.style.opacity = String(upcomingRank > 5.5 ? 0 : .95);
                span.style.color = hovered
                    ? "var(--accent)"
                    : "color-mix(in srgb, var(--ink) 44%, var(--bg))";
                span.style.transform = `translate3d(${x.toFixed(1)}px,${botRowY.toFixed(1)}px,0) translate(-50%,-50%) scale(${SMALL_SCALE})`;
            } else if (prog >= .999) {
                const isActive = i === activeIdx;
                const sc = isActive ? 1 - isPast * (1 - SMALL_SCALE) : SMALL_SCALE;
                const bright = hovered ? 100 : (isActive ? Math.round(100 - isPast * 60) : 40);
                const x = rightX - (totalWord - mid) * sc;
                const y = isActive
                    ? activeTopY - isPast * (activeTopY - parkedPastY)
                    : parkedPastY;
                const fadeOut = i < activeIdx - 2 ? 0 : 1;
                span.style.opacity = String(fadeOut);
                span.style.color = hovered
                    ? "var(--accent)"
                    : `color-mix(in srgb, var(--ink) ${bright}%, var(--bg))`;
                span.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) scale(${sc.toFixed(3)})`;
            } else {
                // Wide ArtCraft curved corner whip: rightmost letters lead off the bottom stack,
                // climb vertically up the right edge, and arc smoothly around the top-right curve!
                const localVert = Math.max(40, (botRowY - R) - (targetTopY + R));
                const pathTravel = arc + localVert + arc;
                const leadOffset = (totalWord - mid) * (VERTICAL_SCALE * 1.15);
                const headS = L_bot + prog * (pathTravel + totalWord * 1.15);
                const charS = headS - leadOffset;
                const endTopDist = Math.max(0, charS - (L_bot + pathTravel));
                const totalPath = L_bot + pathTravel + totalWord;
                const sample = sampleConveyor(charS, totalPath, rightX, railX, targetTopY, botRowY, R);

                let x = sample.x, y = sample.y, rot = sample.rot, sc = VERTICAL_SCALE, bright = 74;
                if (charS <= L_bot) {
                    const t = Math.max(0, Math.min(1, prog * 3));
                    x = rightX - (totalWord - mid) * SMALL_SCALE + (sample.x - (rightX - (totalWord - mid) * SMALL_SCALE)) * t;
                    y = botRowY;
                    sc = SMALL_SCALE + (VERTICAL_SCALE - SMALL_SCALE) * t;
                    bright = Math.round(44 + 24 * t);
                } else if (charS >= L_bot + pathTravel) {
                    const settle = Math.min(1, endTopDist / Math.max(14, totalWord * .4));
                    sc = VERTICAL_SCALE + (1 - VERTICAL_SCALE) * settle;
                    x = rightX - (totalWord - mid) * sc;
                    y = targetTopY;
                    rot = 0;
                    bright = Math.round(78 + 22 * settle);
                } else if (sample.zone > 1) {
                    const t = sample.zone - 1;
                    sc = VERTICAL_SCALE + (1 - VERTICAL_SCALE) * t;
                    bright = Math.round(76 + 24 * t);
                    const targetX = rightX - (totalWord - mid) * sc;
                    x = sample.x * (1 - t * t) + targetX * (t * t);
                } else {
                    sc = SMALL_SCALE + (VERTICAL_SCALE - SMALL_SCALE) * Math.min(1, sample.zone);
                    bright = Math.round(46 + 34 * Math.min(1, sample.zone));
                }
                span.style.opacity = "1";
                span.style.color = hovered
                    ? "var(--accent)"
                    : `color-mix(in srgb, var(--ink) ${bright}%, var(--bg))`;
                span.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
            }
        }

        // Position clickable jump links over upcoming bottom-right and past top-right titles.
        if (prog <= .001 && upcomingRank <= 5.5) {
            const w = totalWord * SMALL_SCALE;
            placeRailLink(entry.link, true, rightX - w - 6, botRowY - 8, w + 12, 16);
        } else if (prog >= .999 && i < activeIdx && i >= activeIdx - 2) {
            const w = totalWord * SMALL_SCALE;
            placeRailLink(entry.link, true, rightX - w - 6, parkedPastY - 8, w + 12, 16);
        } else {
            placeRailLink(entry.link, false);
        }
    }
}

let lastPct = -1, lastActiveIdx = -1, lastDocHeight = 0;
let railScrollY = window.scrollY, railLastTime = 0;
function updateRuler(smooth = false, now = performance.now()) {
    trackSection();
    if (!ruler || !rulerCursor || !rulerTrack) return false;
    const total = cachedMaxScroll;
    const scrollY = window.scrollY;
    const ratio = Math.max(0, Math.min(1, scrollY / total));
    const pct = Math.round(ratio * 100);
    const trackH = cachedTrackH;
    const cursorPx = ratio * trackH;

    // Move glowing needle + roll mechanical odometer digit columns only when pct changes.
    rulerCursor.style.transform = `translate3d(0, ${cursorPx.toFixed(2)}px, 0)`;
    if (pct !== lastPct) {
        const digits = String(pct).padStart(3, "0");
        digitCols.forEach((col, i) => {
            col.style.transform = `translateY(-${digits[i]}em)`;
        });
    }

    // Translate the vernier scale strip vertically as you scroll.
    const stripSpan = Math.max(0, RULER_STEPS * TICK_PITCH - trackH);
    const offset = -ratio * stripSpan;
    if (rulerScale) rulerScale.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0)`;

    // Viewport indicator bracket (translate only — height cached in layoutRuler).
    if (rulerBracket) {
        const bh = parseFloat(rulerBracket.dataset.bh) || 40;
        const by = ratio * (trackH - bh);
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
        const tStr = sx > 1.01 ? `scaleX(${sx.toFixed(3)})` : "";
        if (tick.bar.style.transform !== tStr) tick.bar.style.transform = tStr;
        const opStr = boost > .02
            ? ((tick.major ? .72 : .30) + boost * (tick.major ? .28 : .52)).toFixed(2)
            : "";
        if (tick.bar.style.opacity !== opStr) tick.bar.style.opacity = opStr;
    }

    // Determine active section from cached sectionTops (zero getBoundingClientRect calls).
    let activeIdx = 0;
    if (total > 1 && scrollY >= total - 24) {
        activeIdx = allSections.length - 1;
    } else {
        for (let i = 1; i < sectionTops.length; i++) {
            if (scrollY + 160 >= sectionTops[i]) activeIdx = i;
        }
    }
    if (pct !== lastPct || activeIdx !== lastActiveIdx) {
        lastPct = pct;
        lastActiveIdx = activeIdx;
        const active = allSections[activeIdx];
        const name = sectionName(active);
        ruler.setAttribute("aria-valuenow", String(pct));
        ruler.setAttribute("aria-valuetext", pct + "%" + (name ? " · " + name : ""));
        sectionMarks.forEach(({ section, mark }) => mark.classList.toggle("active", section === active));
    }

    // Smoothly damp title-rail scroll position so mouse-wheel steps glide instead of jumping.
    const dt = railLastTime ? Math.min(.05, (now - railLastTime) / 1000) : .016;
    railLastTime = now;
    const diff = scrollY - railScrollY;
    let needsMore = false;
    if (!smooth || motionPreference.matches || Math.abs(diff) < .35) {
        railScrollY = scrollY;
    } else {
        railScrollY += diff * (1 - Math.exp(-dt * 14));
        needsMore = true;
    }
    updateTitleRail(railScrollY);
    return needsMore;
}

function scheduleRuler() {
    if (rulerRaf) return;
    const step = now => {
        rulerRaf = 0;
        if (updateRuler(true, now)) {
            rulerRaf = requestAnimationFrame(step);
        } else {
            railLastTime = 0;
        }
    };
    rulerRaf = requestAnimationFrame(step);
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
        const h = document.documentElement.scrollHeight;
        if (h === lastDocHeight) return;
        lastDocHeight = h;
        layoutRuler();
        scheduleRuler();
    }).observe(document.body);
    window.addEventListener("resize", () => {
        lastDocHeight = document.documentElement.scrollHeight;
        measureHeroGlyphs();
        layoutRuler();
        scheduleRuler();
    }, { passive: true });
    lastDocHeight = document.documentElement.scrollHeight;
    requestAnimationFrame(() => {
        layoutRuler();
        updateRuler();
    });
    document.fonts?.ready.then(() => {
        lastDocHeight = document.documentElement.scrollHeight;
        rebuildTitleRail();
        updateRuler();
    });
}
document.addEventListener("scroll", scheduleRuler, { passive: true });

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
    annotation.querySelectorAll("[srcset]").forEach(img => {
        img.dataset.sizes ??= img.sizes;
        img.sizes = expanded ? "100vw" : img.dataset.sizes;
    });
    enlarge.setAttribute("aria-expanded", String(expanded));
    if (expanded) annotation.setAttribute("role", "dialog");
    else annotation.removeAttribute("role");
    document.querySelectorAll("header, footer, main > :not(#hedgerows), #hedgerows > :not(figure)").forEach(el => {
        el.inert = expanded;
    });
    enlarge.focus({ preventScroll: true });
}
enlarge.addEventListener("click", () => resizeAnnotation(!annotation.classList.contains("expanded")));
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && annotation.classList.contains("expanded")) resizeAnnotation(false);
});

const comparison = slider.parentElement;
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

const angle = document.querySelector("#view-angle");
const angleFigure = document.querySelector(".view-angle");
let refreshAngleCopy;
if (angle && angleFigure) {
    const sightline = document.querySelector("#sightline");
    const aircraft = document.querySelector("#aircraft");
    const angleOut = angleFigure.querySelector("output");
    const angleArc = document.querySelector("#angle-arc");
    const angleArcLabel = document.querySelector("#angle-arc-label");
    const canopyCover = document.querySelector("#canopy-cover");
    const lesionReticle = document.querySelector("#lesion-reticle");
    const occlusionCallout = document.querySelector("#occlusion-callout");
    const reticleTag = document.querySelector("#reticle-tag");
    const occlusionTag = document.querySelector("#occlusion-tag");
    const signalStatus = document.querySelector("#signal-status");
    const redLbl = document.querySelector("#red-lbl");
    const nirLbl = document.querySelector("#nir-lbl");
    const redVal = document.querySelector("#red-val");
    const nirVal = document.querySelector("#nir-val");
    const specRef = document.querySelector("#spec-ref");
    const specLive = document.querySelector("#spec-live");
    const specFill = document.querySelector("#spec-fill");
    const bandDots = [
        document.querySelector("#band-b"),
        document.querySelector("#band-g"),
        document.querySelector("#band-r"),
        document.querySelector("#band-re"),
        document.querySelector("#band-nir")
    ];
    const modeButtons = [...angleFigure.querySelectorAll("[data-spec-mode]")];
    const angleCaption = document.querySelector("#angle-caption");
    const anglePlay = document.querySelector("#angle-play");

    const angleCopy = {
        en: {
            reticle: "LESION", occlusion: "HIDDEN",
            pause: "Pause angle sweep", play: "Play angle sweep",
            status: [
                "Near-nadir (0–10°) · occluded",
                "Transition (10–22°) · shifting",
                "Off-nadir (15–45°) · lesions exposed"
            ],
            captionRaw: [
                "At 0–10° near-nadir, green crown leaves hide lower Cercospora spots — symptomatic plots look nearly healthy.",
                "Moving off-nadir hides soil gaps and begins exposing outer rosette leaves while raw reflectance drifts upward.",
                "At 15–45° off-nadir, raw reflectance rises ~28% with angle while exposed outer lesions raise Red and lower NIR vs healthy plants."
            ],
            captionNorm: [
                "With 5-band sum normalization (p_b), healthy p_NIR stays flat (~0.63), while occluded nadir spots stay close to healthy.",
                "As oblique geometry exposes outer symptomatic leaves, brightness drift is removed and normalized p_NIR starts separating.",
                "Sum normalization removes angular brightness drift — healthy p_NIR stays flat (~0.63) while Cercospora separates cleanly (~0.52)."
            ]
        },
        it: {
            reticle: "LESIONE", occlusion: "NASCOSTA",
            pause: "Metti in pausa la scansione", play: "Avvia la scansione",
            status: [
                "Quasi nadir (0–10°) · nascosta",
                "Transizione (10–22°) · in variazione",
                "Off-nadir (15–45°) · lesioni visibili"
            ],
            captionRaw: [
                "A 0–10° (quasi nadir) la chioma superiore verde copre le macchie di Cercospora sulle foglie esterne.",
                "Inclinando la camera scompaiono gli spazi di suolo e iniziano a comparire le foglie esterne mentre la riflettanza sale.",
                "A 15–45° off-nadir la riflettanza grezza sale di ~28% con l’angolo, ma le lesioni esterne separano rosso e NIR dalla coltura sana."
            ],
            captionNorm: [
                "Con la normalizzazione sulle 5 bande (p_b), il p_NIR sano resta piatto (~0,63) mentre al nadir la malattia è ancora coperta.",
                "Con la vista obliqua la deriva di luminosità viene rimossa e il p_NIR normalizzato inizia a separarsi.",
                "La normalizzazione annulla la deriva angolare: il p_NIR sano resta a ~0,63 mentre Cercospora scende a ~0,52."
            ]
        },
        de: {
            reticle: "FLECKEN", occlusion: "VERDECKT",
            pause: "Schwenk anhalten", play: "Schwenk starten",
            status: [
                "Nadirnah (0–10°) · verdeckt",
                "Übergang (10–22°) · Verschiebung",
                "Off-Nadir (15–45°) · Flecken sichtbar"
            ],
            captionRaw: [
                "Bei 0–10° (Nadir) verdecken gesunde Kronenblätter die Cercospora-Flecken auf den älteren Außenblättern.",
                "Mit schrägerem Blick verschwinden Bodenlücken, Außenblätter kommen ins Bild und die Rohreflexion steigt an.",
                "Bei 15–45° steigt die Rohreflexion um ~28 % mit dem Winkel, während sichtbare Flecken Rot und NIR von gesunden Pflanzen trennen."
            ],
            captionNorm: [
                "Nach 5-Band-Summennormierung (p_b) bleibt gesundes p_NIR stabil (~0,63), doch im Nadir bleiben Flecken verdeckt.",
                "Sobald der schräge Blick Außenblätter erfasst, entfällt die Winkeldrift und normiertes p_NIR beginnt sich zu trennen.",
                "Die Summennormierung entfernt die Winkeldrift: gesundes p_NIR bleibt bei ~0,63, Cercospora trennt sich klar (~0,52)."
            ]
        }
    };

    // MicaSense RedEdge-P 5-band reflectance profile grounded in the ONCERCO manuscript (0–45° VZA).
    // Bands: Blue 475, Green 560, Red 668, Red edge 717, NIR 842 nm.
    const BAND_NM = [475, 560, 668, 717, 842];
    const H0 = [0.016, 0.045, 0.022, 0.108, 0.320]; // Healthy nadir (sum=0.511, p_NIR≈0.63)
    const D_NADIR = [0.017, 0.046, 0.024, 0.106, 0.305]; // Symptomatic plot occluded at 0–10° nadir
    const D_OBLIQUE = [0.024, 0.060, 0.048, 0.120, 0.268]; // Symptomatic oblique 45° (p_NIR≈0.52, raw NIR≈0.27)

    const SPEC_MIN = 458, SPEC_MAX = 860, SPEC_X0 = 20, SPEC_W = 326, SPEC_Y0 = 60, SPEC_H = 50;
    const sx = nm => SPEC_X0 + ((nm - SPEC_MIN) / (SPEC_MAX - SPEC_MIN)) * SPEC_W;
    const bandXs = BAND_NM.map(sx);

    function normalize5(vals) {
        const sum = vals.reduce((a, b) => a + b, 0) || 1;
        return vals.map(v => v / sum);
    }

    // Smooth Catmull-Rom spline passing strictly through all 5 MicaSense band measurements.
    function smoothPath(xs, ys) {
        let d = `M${xs[0].toFixed(1)} ${ys[0].toFixed(1)}`;
        for (let i = 0; i < xs.length - 1; i++) {
            const p0x = xs[Math.max(0, i - 1)], p0y = ys[Math.max(0, i - 1)];
            const p1x = xs[i], p1y = ys[i];
            const p2x = xs[i + 1], p2y = ys[i + 1];
            const p3x = xs[Math.min(xs.length - 1, i + 2)], p3y = ys[Math.min(ys.length - 1, i + 2)];
            const c1x = p1x + (p2x - p0x) / 6;
            const c1y = Math.min(SPEC_Y0, Math.max(8, p1y + (p2y - p0y) / 6));
            const c2x = p2x - (p3x - p1x) / 6;
            const c2y = Math.min(SPEC_Y0, Math.max(8, p2y - (p3y - p1y) / 6));
            d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
        }
        return d;
    }

    let currentAngle = Math.min(45, Number(angle.value) || 35);
    let specMode = "raw";
    let lastStateIdx = -1;
    let sweepPlaying = !motionPreference.matches;
    let inView = false;
    let sweepRaf = 0;
    let sweepClock = 3.2;
    let lastTick = 0;

    function applyCopy(stateIdx) {
        const copy = angleCopy[root.lang] || angleCopy.en;
        if (reticleTag) reticleTag.textContent = copy.reticle;
        if (occlusionTag) occlusionTag.textContent = copy.occlusion;
        if (signalStatus) signalStatus.textContent = copy.status[stateIdx];
        if (angleCaption) {
            angleCaption.textContent = (specMode === "norm" ? copy.captionNorm : copy.captionRaw)[stateIdx];
        }
        if (anglePlay) {
            anglePlay.setAttribute("aria-pressed", String(sweepPlaying));
            anglePlay.setAttribute("aria-label", sweepPlaying ? copy.pause : copy.play);
        }
    }

    function renderAngle(theta, syncInput = true) {
        currentAngle = Math.max(0, Math.min(45, theta));
        const deg = Math.round(currentAngle);
        const rad = currentAngle * Math.PI / 180;
        const t = Math.max(0, Math.min(1, (currentAngle - 8) / 32));
        const vis = t * t * (3 - 2 * t);
        // ~+28% non-Lambertian angular brightness drift from 0° to 45° VZA.
        const drift = 1 + 0.28 * Math.pow(currentAngle / 45, 1.35);

        sightline?.setAttribute("transform", `rotate(${currentAngle.toFixed(2)})`);
        aircraft?.setAttribute("transform", `translate(0 -196) rotate(${(-currentAngle * .88).toFixed(2)})`);
        if (syncInput) angle.value = String(deg);
        angleOut.value = deg + "°";
        angle.setAttribute("aria-valuetext", deg + "°");

        if (angleArc && angleArcLabel) {
            if (currentAngle < 3) {
                angleArc.setAttribute("d", "");
                angleArcLabel.style.opacity = "0";
            } else {
                const R = 92;
                const ex = 270 + R * Math.sin(rad);
                const ey = 256 - R * Math.cos(rad);
                angleArc.setAttribute("d", `M270 164 A${R} ${R} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`);
                const mid = rad * .5;
                angleArcLabel.setAttribute("x", (270 + 109 * Math.sin(mid)).toFixed(1));
                angleArcLabel.setAttribute("y", (256 - 109 * Math.cos(mid)).toFixed(1));
                angleArcLabel.textContent = deg + "°";
                angleArcLabel.style.opacity = String(Math.min(1, (currentAngle - 3) / 7));
            }
        }

        if (canopyCover) canopyCover.style.opacity = (1 - vis * .44).toFixed(3);
        const lock = Math.max(0, Math.min(1, (currentAngle - 21) / 13));
        if (lesionReticle) {
            lesionReticle.setAttribute("opacity", lock.toFixed(3));
            const s = 1.2 - lock * .2;
            lesionReticle.setAttribute("transform", `translate(333 268) scale(${s.toFixed(3)})`);
        }
        if (occlusionCallout) {
            occlusionCallout.setAttribute("opacity", Math.max(0, Math.min(1, 1 - (currentAngle - 7) / 11)).toFixed(3));
        }

        const healthyRaw = H0.map(v => v * drift);
        const diseaseRaw = D_NADIR.map((v, i) => (v * drift) * (1 - vis) + D_OBLIQUE[i] * vis);
        const isNorm = specMode === "norm";
        const healthyVals = isNorm ? normalize5(healthyRaw) : healthyRaw;
        const diseaseVals = isNorm ? normalize5(diseaseRaw) : diseaseRaw;
        const yMax = isNorm ? 0.72 : 0.45;
        const sy = v => SPEC_Y0 - Math.max(0, Math.min(yMax, v)) / yMax * SPEC_H;

        const refYs = healthyVals.map(sy);
        const liveYs = diseaseVals.map(sy);
        const liveD = smoothPath(bandXs, liveYs);
        specRef?.setAttribute("d", smoothPath(bandXs, refYs));
        specLive?.setAttribute("d", liveD);
        specFill?.setAttribute("d", `${liveD} L${bandXs[4].toFixed(1)} ${SPEC_Y0} L${bandXs[0].toFixed(1)} ${SPEC_Y0} Z`);
        bandDots.forEach((dot, i) => {
            if (!dot) return;
            dot.setAttribute("cx", bandXs[i].toFixed(1));
            dot.setAttribute("cy", liveYs[i].toFixed(1));
        });

        if (redLbl) redLbl.textContent = isNorm ? "p_R" : "R";
        if (nirLbl) nirLbl.textContent = isNorm ? "p_NIR" : "NIR";
        if (redVal) {
            redVal.textContent = isNorm
                ? `${diseaseVals[2].toFixed(2)} vs ${healthyVals[2].toFixed(2)}`
                : `${diseaseVals[2].toFixed(3)} vs ${healthyVals[2].toFixed(3)}`;
        }
        if (nirVal) {
            nirVal.textContent = `${diseaseVals[4].toFixed(2)} vs ${healthyVals[4].toFixed(2)}`;
        }

        const stateIdx = currentAngle <= 10 ? 0 : currentAngle < 23 ? 1 : 2;
        angleFigure.dataset.state = ["occluded", "shifting", "detected"][stateIdx];
        if (stateIdx !== lastStateIdx) {
            lastStateIdx = stateIdx;
            applyCopy(stateIdx);
        }
    }

    refreshAngleCopy = () => applyCopy(Math.max(0, lastStateIdx));

    modeButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            specMode = btn.dataset.specMode === "norm" ? "norm" : "raw";
            angleFigure.dataset.mode = specMode;
            modeButtons.forEach(b => b.setAttribute("aria-pressed", String(b === btn)));
            applyCopy(Math.max(0, lastStateIdx));
            renderAngle(currentAngle, false);
        });
    });

    // Smooth periodic sweep: hold at 0° nadir -> sweep to 42° VZA -> hold -> return.
    const CYCLE = 9.4;
    const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    function angleForTime(t) {
        const u = ((t % CYCLE) + CYCLE) % CYCLE;
        if (u < 1.5) return 0;
        if (u < 4.3) return 42 * ease((u - 1.5) / 2.8);
        if (u < 6.8) return 42;
        return 42 * (1 - ease((u - 6.8) / 2.6));
    }

    function stopSweepLoop() {
        if (sweepRaf) cancelAnimationFrame(sweepRaf);
        sweepRaf = 0;
        lastTick = 0;
    }
    function startSweepLoop() {
        if (sweepRaf || !sweepPlaying || !inView) return;
        const step = now => {
            if (!sweepPlaying || !inView) {
                stopSweepLoop();
                return;
            }
            const dt = lastTick ? Math.min(.05, (now - lastTick) / 1000) : .016;
            lastTick = now;
            sweepClock = (sweepClock + dt) % CYCLE;
            renderAngle(angleForTime(sweepClock), true);
            sweepRaf = requestAnimationFrame(step);
        };
        sweepRaf = requestAnimationFrame(step);
    }
    function setSweep(active) {
        sweepPlaying = active;
        applyCopy(Math.max(0, lastStateIdx));
        if (sweepPlaying) {
            sweepClock = currentAngle > 22 ? 4.4 : 1.4;
            startSweepLoop();
        } else {
            stopSweepLoop();
        }
    }

    const pauseOnUser = () => { if (sweepPlaying) setSweep(false); };
    angle.addEventListener("pointerdown", pauseOnUser);
    angle.addEventListener("keydown", pauseOnUser);
    angle.addEventListener("input", () => {
        pauseOnUser();
        renderAngle(Number(angle.value), false);
    });
    anglePlay?.addEventListener("click", () => setSweep(!sweepPlaying));
    motionPreference.addEventListener("change", () => {
        if (motionPreference.matches) setSweep(false);
    });

    const viewObserver = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        if (inView) startSweepLoop();
        else stopSweepLoop();
    }, { threshold: .2 });
    viewObserver.observe(angleFigure);

    renderAngle(currentAngle, true);
}

// The HTML posters remain usable during loading and on devices without WebGL.
const canvas = document.querySelector("#orbit-view");
const missions = [...document.querySelectorAll(".mission a")];
let scenePromise;
async function loadScene() {
    if (location.protocol === "file:" || motionPreference.matches) return;
    const context = canvas.getContext("webgl2", { alpha: true, antialias: false });
    if (!context) return;
    try {
        const { start } = await import("./assets/orbit/satellite.js?v=20261213h");
        await start(canvas, context, pause);
    } catch {
        canvas.hidden = pause.hidden = true;
    }
}
function ensureScene() {
    return scenePromise ??= loadScene();
}
const profile = document.querySelector("#profile");
profile.classList.add("posters");
let requestedMission = 0;
document.querySelector("header").addEventListener("click", () => requestedMission++);
document.addEventListener("keydown", event => {
    if (event.key === "Escape") requestedMission++;
});
async function explore(event, index) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || motionPreference.matches ||
        canvas.classList.contains("ready")) return;
    event.preventDefault();
    const ticket = ++requestedMission;
    profile.setAttribute("aria-busy", "true");
    await ensureScene();
    profile.removeAttribute("aria-busy");
    if (ticket !== requestedMission || motionPreference.matches) return;
    if (canvas.classList.contains("ready")) missions[index].click();
    else location.assign(missions[index].href);
}
missions.forEach((link, index) => {
    link.addEventListener("click", event => explore(event, index));
    document.querySelectorAll(".model:not(.globe)")[index].addEventListener("click", event => explore(event, index));
});
function animateDesktop() {
    if (!motionPreference.matches && !navigator.connection?.saveData &&
        (matchMedia("(min-width: 961px) and (hover: hover)").matches || location.protocol === "file:")) {
        if (window.requestIdleCallback) requestIdleCallback(ensureScene, { timeout: 1200 });
        else setTimeout(ensureScene, 100);
    }
}
animateDesktop();
motionPreference.addEventListener("change", animateDesktop);
