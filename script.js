const root = document.documentElement;
const menu = document.querySelector(".menu");
const nav = document.querySelector("nav");
const theme = document.querySelector("#theme");
const selector = document.querySelector("select");
const pause = document.querySelector("#pause");
const slider = document.querySelector(".compare input");
const languages = {
    en: ["Light theme", "Pause animation", "Reveal original image"],
    it: ["Tema chiaro", "Pausa animazione", "Mostra la foto originale"],
    de: ["Helles Design", "Animation anhalten", "Originalbild einblenden"]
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
    [theme, pause, slider].forEach((control, index) => {
        control.setAttribute("aria-label", languages[code][index]);
    });
}

const url = new URL(location.href);
setLanguage(url.searchParams.get("lang") || preference("language") || "en");
selector.addEventListener("change", () => {
    setLanguage(selector.value);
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
let currentLink;
function trackSection() {
    const current = links[targets.findLastIndex(section => section.getBoundingClientRect().top <= 150)];
    if (current === currentLink) return;
    currentLink?.removeAttribute("aria-current");
    current?.setAttribute("aria-current", "location");
    currentLink = current;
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
