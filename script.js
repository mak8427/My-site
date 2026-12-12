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

const rulerScale = ruler?.querySelector(".ruler-scale");
const rulerSections = ruler?.querySelector(".ruler-sections");
const rulerCursor = ruler?.querySelector(".ruler-cursor");
const rulerReadout = ruler?.querySelector(".ruler-readout");
const rulerLabel = ruler?.querySelector(".ruler-label");
const sectionMarks = [];
if (rulerScale && rulerSections) {
    for (let step = 0; step <= 50; step++) {
        const tick = document.createElement("span");
        const major = step % 5 === 0;
        tick.className = major ? "ruler-tick major" : "ruler-tick";
        tick.style.top = (step * 2) + "%";
        if (major) tick.dataset.value = String(step * 2);
        rulerScale.append(tick);
    }
    allSections.forEach(section => {
        const mark = document.createElement("span");
        mark.className = "ruler-mark";
        rulerSections.append(mark);
        sectionMarks.push({ section, mark });
    });
}
function maxScroll() {
    return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}
function layoutRuler() {
    if (!sectionMarks.length) return;
    const total = maxScroll();
    const header = parseFloat(getComputedStyle(root).getPropertyValue("--header")) || 62;
    for (const { section, mark } of sectionMarks) {
        const top = section.id === "profile" ? 0 : Math.max(0, section.offsetTop - header);
        const pct = Math.max(0, Math.min(100, (top / total) * 100));
        mark.style.top = pct.toFixed(2) + "%";
    }
}
function updateRuler() {
    if (!ruler || !rulerCursor) return;
    const total = maxScroll();
    const ratio = Math.max(0, Math.min(1, window.scrollY / total));
    const pct = Math.round(ratio * 100);
    rulerCursor.style.top = (ratio * 100).toFixed(3) + "%";
    rulerReadout.textContent = String(pct).padStart(3, "0") + "%";
    const active = allSections[Math.max(0, allSections.findLastIndex(section => section.getBoundingClientRect().top <= 160))];
    const name = sectionName(active);
    rulerLabel.textContent = name;
    ruler.setAttribute("aria-valuenow", String(pct));
    ruler.setAttribute("aria-valuetext", pct + "%" + (name ? " · " + name : ""));
    sectionMarks.forEach(({ section, mark }) => mark.classList.toggle("active", section === active));
}
if (ruler) {
    const track = ruler.querySelector(".ruler-track");
    let scrubbing = false;
    function scrubTo(clientY) {
        const rect = track.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
        window.scrollTo({ top: ratio * maxScroll(), behavior: "instant" });
    }
    ruler.addEventListener("pointerdown", event => {
        if (!event.isPrimary || event.button) return;
        scrubbing = true;
        ruler.classList.add("scrubbing");
        ruler.setPointerCapture(event.pointerId);
        scrubTo(event.clientY);
    });
    ruler.addEventListener("pointermove", event => {
        if (!scrubbing || !ruler.hasPointerCapture(event.pointerId)) return;
        scrubTo(event.clientY);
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
        updateRuler();
    }).observe(document.body);
    window.addEventListener("resize", () => {
        layoutRuler();
        updateRuler();
    }, { passive: true });
    layoutRuler();
}
document.addEventListener("scroll", trackSection, { passive: true });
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
