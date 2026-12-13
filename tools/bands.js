import curves from "./responses.json";
import { responsePlot, sensitivity, wavelengthColor } from "./response-plot.js";

// Nominal USGS ranges for Landsat 8 and response-weighted Sentinel-2A MSI centres.
// The display palette assigns illustrative colours outside visible light.
const types = {
    coastal: ["#927cff", "Coastal aerosol", "Aerosol costiero", "Küstenaerosol"],
    blue: ["#429bff", "Blue", "Blu", "Blau"],
    green: ["#55e79d", "Green", "Verde", "Grün"],
    red: ["#ff5955", "Red", "Rosso", "Rot"],
    edge: ["#ff7b99", "Red edge", "Red edge", "Rote Kante"],
    nir: ["#ff93ec", "Near infrared", "Vicino infrarosso", "Nahes Infrarot"],
    narrow: ["#df8aff", "Narrow NIR", "NIR stretto", "Schmales NIR"],
    water: ["#44deff", "Water vapour", "Vapore acqueo", "Wasserdampf"],
    swir: ["#ffb457", "Shortwave infrared", "Infrarosso a onde corte", "Kurzwelliges Infrarot"],
    pan: ["#e6f4ff", "Panchromatic", "Pancromatico", "Panchromatisch"],
    cirrus: ["#a6cbff", "Cirrus", "Cirri", "Zirruswolken"],
    heat: ["#ff8242", "Thermal infrared", "Infrarosso termico", "Thermisches Infrarot"]
};

export const spectra = [
    [
        ["1", "coastal", "430–450", 30], ["2", "blue", "450–510", 30],
        ["3", "green", "530–590", 30], ["4", "red", "640–670", 30],
        ["5", "nir", "850–880", 30], ["6", "swir", "1570–1650", 30],
        ["7", "swir", "2110–2290", 30], ["8", "pan", "500–680", 15],
        ["9", "cirrus", "1360–1380", 30], ["10", "heat", "10600–11190", 100],
        ["11", "heat", "11500–12510", 100]
    ],
    [
        ["1", "coastal", 442.7, 60], ["2", "blue", 492.7, 10],
        ["3", "green", 559.9, 10], ["4", "red", 664.6, 10],
        ["5", "edge", 704.1, 20], ["6", "edge", 740.5, 20],
        ["7", "edge", 782.8, 20], ["8", "nir", 832.8, 10],
        ["8A", "narrow", 864.7, 20], ["9", "water", 945.1, 60],
        ["10", "cirrus", 1373.5, 60], ["11", "swir", 1613.7, 20],
        ["12", "swir", 2202.4, 20]
    ]
].map(bands => bands.map(([number, type, wavelength, resolution]) => ({
    label: "B" + number, color: types[type][0], name: types[type].slice(1), wavelength, resolution
})));

// Single continuous piecewise-linear spectral coordinate s in [0, 1] per spacecraft.
// Initial viewport shows the entire rich visible rainbow; pushing past either extreme
// smoothly pans into Red Edge, NIR, SWIR, and (for Landsat 8) Thermal IR.
const ribbons = [
    {
        span: .42,
        thermalBreak: .80,
        segments: [
            [0.00, 0.42, 380, 740],
            [0.42, 0.58, 740, 1000],
            [0.58, 0.80, 1000, 2450],
            [0.80, 1.00, 10000, 12900]
        ],
        ticks: [380, 440, 500, 560, 620, 680, 740, 860, 980, 1380, 1650, 2200, 10500, 11500, 12500]
    },
    {
        span: .48,
        thermalBreak: -1,
        segments: [
            [0.00, 0.48, 380, 740],
            [0.48, 0.72, 740, 1020],
            [0.72, 1.00, 1020, 2450]
        ],
        ticks: [380, 440, 500, 560, 620, 680, 740, 800, 865, 945, 1375, 1615, 2200]
    }
];

function createMapper(ribbon) {
    const { segments } = ribbon;
    function sToNm(s) {
        const c = Math.max(0, Math.min(1, s));
        for (const [s0, s1, nm0, nm1] of segments) {
            if (c <= s1 + 1e-6) return nm0 + ((c - s0) / (s1 - s0)) * (nm1 - nm0);
        }
        return segments.at(-1)[3];
    }
    function nmToS(nm) {
        for (let i = 0; i < segments.length; i++) {
            const [s0, s1, nm0, nm1] = segments[i];
            if (nm <= nm1 || i === segments.length - 1) {
                const t = Math.max(0, Math.min(1, (nm - nm0) / (nm1 - nm0)));
                return s0 + t * (s1 - s0);
            }
            // Jump gap between SWIR (2450) and Thermal (10000) cleanly at the thermal break.
            const next = segments[i + 1];
            if (nm > nm1 && nm < next[2]) return nm < (nm1 + next[2]) / 2 ? s1 : next[0];
        }
        return 0;
    }
    return { sToNm, nmToS };
}

export function bandSelector(scene, container, scan, local, change, draw) {
    const bandBadge = container.querySelector(".band-badge");
    const regionTag = container.querySelector(".band-region");
    const result = container.querySelector(".band-value");
    const note = container.querySelector(".band-note");
    const control = scan.querySelector("input");
    const nmReadout = scan.querySelector(".nm-readout");
    const respReadout = scan.querySelector(".resp-readout");
    const wavePath = scan.querySelector(".wave-path");
    const respBars = [...scan.querySelectorAll(".resp-bars i")];
    const specWin = scan.querySelector(".spec-win");
    const specDot = scan.querySelector(".spec-dot");
    const ticks = scan.querySelector(".ticks");
    const dragArea = scan.querySelector(".prism");
    const edgeLeft = scan.querySelector(".edge-left");
    const edgeRight = scan.querySelector(".edge-right");
    const plot = responsePlot(scene);
    // Pre-allocate a fixed pool of tick labels so panning never creates/destroys DOM nodes.
    const tickPool = Array.from({ length: 18 }, () => {
        const span = document.createElement("span");
        span.hidden = true;
        ticks.append(span);
        return span;
    });
    // Precompute peak wavelength per band once instead of scanning samples every frame.
    const peaks = curves.map(list => list.map(({ start, step, samples }) => {
        let bestI = 0, bestV = -1;
        for (let i = 0; i < samples.length; i++) {
            if (samples[i] > bestV) { bestV = samples[i]; bestI = i; }
        }
        return start + step * bestI;
    }));

    let active = -1, id = 0, manual = false, drag = null, phase = 0, wavePhase = 0;
    let viewStart = 0, viewSpan = .42, cursorU = .65, panVelocity = 0, mapper = createMapper(ribbons[0]);
    let sliderActive = false, lastNm = 560;
    let prevViewStart = -1, prevActive = -2, prevMission = -1, prevLang = "";
    let lastNmText = "", lastRespText = "", lastRegionText = "", lastNoteFlag = -1, lastLitCount = -1, lastHex = "";

    function nearest(nm) {
        // Prefer narrow colour channels over broad PAN unless no other band responds.
        let best = 0, score = -Infinity;
        const list = curves[id], missionPeaks = peaks[id];
        for (let i = 0; i < list.length; i++) {
            if (!id && i === 7) continue;
            const s = sensitivity(list[i], nm);
            const dist = Math.abs(missionPeaks[i] - nm) / Math.max(400, nm);
            const candidate = s - dist * .04;
            if (candidate > score) {
                best = i;
                score = candidate;
            }
        }
        return best;
    }

    function regionName(nm) {
        if (nm <= 740) return local(["Visible", "Visibile", "Sichtbar"]);
        if (nm <= 1050) return local(["Near infrared", "Vicino infrarosso", "Nahes Infrarot"]);
        if (nm <= 3000) return local(["Shortwave IR", "Infrarosso SWIR", "Kurzwelliges IR"]);
        return local(["Thermal IR", "Infrarosso termico", "Thermisches IR"]);
    }

    function renderTicks() {
        const ribbon = ribbons[id];
        const sEnd = viewStart + viewSpan;
        let lastPct = -15, used = 0;
        for (const nm of ribbon.ticks) {
            const s = mapper.nmToS(nm);
            if (s < viewStart - .002 || s > sEnd + .002) continue;
            const pct = ((s - viewStart) / viewSpan) * 100;
            if (pct - lastPct < 7.5 && nm !== ribbon.ticks.at(-1)) continue;
            if (used >= tickPool.length) break;
            lastPct = pct;
            const label = tickPool[used++];
            const text = nm >= 10000 ? (nm / 1000).toFixed(1) + "µ" : String(nm);
            const left = pct.toFixed(2) + "%";
            if (label.hidden) label.hidden = false;
            if (label.style.left !== left) label.style.left = left;
            if (label.textContent !== text) label.textContent = text;
        }
        for (let i = used; i < tickPool.length; i++) {
            if (!tickPool[i].hidden) tickPool[i].hidden = true;
        }
    }

    function updateEdges() {
        const maxStart = 1 - viewSpan;
        const hasLeft = viewStart > .003;
        const hasRight = viewStart < maxStart - .003;
        if (edgeLeft) {
            edgeLeft.hidden = !hasLeft;
            edgeLeft.classList.toggle("active", panVelocity < -.01);
        }
        if (edgeRight) {
            edgeRight.hidden = !hasRight;
            edgeRight.classList.toggle("active", panVelocity > .01);
        }
    }

    function drawWave(nm) {
        if (!wavePath) return;
        const cycles = Math.max(.55, Math.min(11.5, 11.5 * Math.pow(380 / Math.max(380, nm), .92)));
        let d = "";
        const steps = 48;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const x = (t * 84).toFixed(1);
            const env = Math.sin(t * Math.PI);
            const y = (11 - Math.sin(t * cycles * Math.PI * 2 - wavePhase) * (5.6 + 2.6 * env)).toFixed(1);
            d += (i ? "L" : "M") + x + "," + y;
        }
        wavePath.setAttribute("d", d);
    }

    function updateReadout(nm, response, color, s, bandChanged, windowChanged) {
        lastNm = nm;
        const lang = document.documentElement.lang;
        const langChanged = lang !== prevLang;
        if (langChanged) prevLang = lang;
        const band = spectra[id][active];
        if (bandChanged || langChanged) {
            const sensor = id ? "S2A · MSI" : active < 9 ? "OLI" : "TIRS";
            const wavelength = typeof band.wavelength === "number"
                ? band.wavelength.toLocaleString(lang, { useGrouping: false })
                : band.wavelength;
            if (bandBadge) {
                bandBadge.textContent = band.label + " · " + local(band.name);
                bandBadge.style.setProperty("--band-color", band.color);
            }
            result.textContent = sensor + "  /  " + wavelength + " nm  /  " + band.resolution + " m";
        }
        const reg = regionName(nm);
        if (regionTag && reg !== lastRegionText) {
            lastRegionText = reg;
            regionTag.textContent = reg;
        }
        const noteFlag = nm > 740 ? 1 : 0;
        if (noteFlag !== lastNoteFlag || langChanged) {
            lastNoteFlag = noteFlag;
            note.textContent = noteFlag
                ? local([
                    "Infrared in false colour · push past either edge to pan through all bands",
                    "Infrarosso in falsi colori · spingi ai bordi per scorrere tutte le bande",
                    "Infrarot in Falschfarben · an die Ränder ziehen, um weitere Bänder zu zeigen"
                ])
                : local([
                    "Visible spectrum · push right past 740 nm to reveal infrared bands",
                    "Spettro visibile · spingi oltre 740 nm per rivelare le bande infrarosse",
                    "Sichtbares Spektrum · über 740 nm hinausziehen, um Infrarotbänder zu zeigen"
                ]);
        }
        const pct = Math.round(response * 100);
        const nmText = nm >= 10000 ? (nm / 1000).toFixed(2) + " µm" : Math.round(nm) + " nm";
        const respText = band.label + " " + pct + "%";
        control.value = Math.round(cursorU * 1000);
        control.style.setProperty("--u", cursorU.toFixed(4));
        if (nmText !== lastNmText || respText !== lastRespText || langChanged) {
            const label = local(["Response", "Risposta", "Empfindlichkeit"]);
            control.setAttribute("aria-valuetext", nmText + "  ·  " + band.label + "  " + label + " " + pct + "%");
        }
        if (nmReadout && nmText !== lastNmText) {
            lastNmText = nmText;
            nmReadout.textContent = nmText;
        }
        if (respReadout && respText !== lastRespText) {
            lastRespText = respText;
            respReadout.textContent = respText;
        }
        drawWave(nm);
        const litCount = Math.round(response * respBars.length);
        if (litCount !== lastLitCount) {
            lastLitCount = litCount;
            for (let i = 0; i < respBars.length; i++) {
                respBars[i].classList.toggle("on", i < litCount);
                respBars[i].classList.toggle("peak", i === litCount - 1 && litCount > 0);
            }
        }
        if (specWin && windowChanged) {
            specWin.style.left = (viewStart * 100).toFixed(2) + "%";
            specWin.style.width = (viewSpan * 100).toFixed(2) + "%";
        }
        if (specDot) specDot.style.left = (s * 100).toFixed(2) + "%";
        const hex = "#" + color.getHexString();
        if (hex !== lastHex) {
            lastHex = hex;
            scan.style.setProperty("--light", hex);
        }
    }

    function apply(forceRebuild = false) {
        const s = Math.max(0, Math.min(1, viewStart + cursorU * viewSpan));
        const nm = mapper.sToNm(s);
        active = nearest(nm);
        const response = sensitivity(curves[id][active], nm);
        const color = wavelengthColor(nm);
        const windowChanged = forceRebuild || id !== prevMission || Math.abs(viewStart - prevViewStart) > 1e-5;
        const bandChanged = forceRebuild || id !== prevMission || active !== prevActive;
        if (windowChanged || bandChanged) {
            plot.updateWindow(curves[id], active, viewStart, viewSpan, mapper.sToNm, mapper.nmToS);
            if (windowChanged) renderTicks();
            prevViewStart = viewStart;
            prevActive = active;
            prevMission = id;
        }
        plot.sample(cursorU, response);
        if (windowChanged) updateEdges();
        updateReadout(nm, response, color, s, bandChanged, windowChanged);
        change(active, nm, response, color);
    }

    function panBy(delta) {
        const maxStart = 1 - viewSpan;
        const next = Math.max(0, Math.min(maxStart, viewStart + delta));
        if (Math.abs(next - viewStart) < 1e-6) return false;
        viewStart = next;
        return true;
    }

    function computeEdgePan(u, overshoot = 0) {
        const maxStart = 1 - viewSpan;
        if ((u > .86 || overshoot > 0) && viewStart < maxStart) {
            const strength = Math.max(0, (u - .86) / .14) + Math.min(1.4, Math.max(0, overshoot));
            return .34 * strength;
        }
        if ((u < .14 || overshoot < 0) && viewStart > 0) {
            const strength = Math.max(0, (.14 - u) / .14) + Math.min(1.4, Math.max(0, -overshoot));
            return -.34 * strength;
        }
        return 0;
    }

    function show(mission, visible) {
        container.hidden = scan.hidden = !visible;
        if (!visible) {
            active = -1;
            drag = null;
            sliderActive = false;
            panVelocity = 0;
            plot.hide();
            return;
        }
        const missionChanged = id !== mission || active < 0;
        id = mission;
        const ribbon = ribbons[id];
        mapper = createMapper(ribbon);
        viewSpan = ribbon.span;
        control.min = 0;
        control.max = 1000;
        plot.setRibbon(id, mapper.sToNm, ribbon.thermalBreak);
        if (missionChanged) {
            manual = false;
            panVelocity = 0;
            viewStart = 0;
            // Start cleanly inside the visible rainbow (around green-red).
            const startS = mapper.nmToS(560);
            phase = (startS - .02) / .96;
            cursorU = Math.max(0, Math.min(1, (startS - viewStart) / viewSpan));
        }
        apply(true);
    }

    control.oninput = () => {
        manual = true;
        cursorU = Number(control.value) / 1000;
        panVelocity = sliderActive ? computeEdgePan(cursorU) : 0;
        apply(true);
        draw();
    };
    control.onpointerdown = () => { sliderActive = true; manual = true; };
    const endSlider = () => { sliderActive = false; panVelocity = 0; updateEdges(); };
    control.onpointerup = endSlider;
    control.onpointercancel = endSlider;
    control.onblur = endSlider;
    control.onkeydown = event => {
        if (event.key === "ArrowRight" && cursorU >= .92) {
            if (panBy(.035)) { apply(true); draw(); }
        } else if (event.key === "ArrowLeft" && cursorU <= .08) {
            if (panBy(-.035)) { apply(true); draw(); }
        }
    };

    scan.querySelector("button").onclick = () => {
        manual = false;
        panVelocity = 0;
        const s = viewStart + cursorU * viewSpan;
        phase = Math.max(0, Math.min(1, (s - .02) / .96));
        apply(true);
        draw();
    };

    function pick(clientX) {
        const rect = dragArea.getBoundingClientRect();
        const raw = (clientX - rect.left - 9) / Math.max(1, rect.width - 18);
        cursorU = Math.max(0, Math.min(1, raw));
        const overshoot = raw > 1 ? raw - 1 : raw < 0 ? raw : 0;
        panVelocity = computeEdgePan(cursorU, overshoot * 2.2);
        apply(true);
    }

    dragArea.onpointerdown = event => {
        if (!event.isPrimary || event.button) return;
        dragArea.setPointerCapture(event.pointerId);
        manual = true;
        drag = event.clientY;
        pick(event.clientX);
        draw();
    };
    dragArea.onpointermove = event => {
        if (drag == null || !dragArea.hasPointerCapture(event.pointerId)) return;
        plot.tilt((event.clientY - drag) * .012);
        drag = event.clientY;
        pick(event.clientX);
        draw();
    };
    dragArea.onlostpointercapture = () => {
        drag = null;
        panVelocity = 0;
        updateEdges();
    };

    function update(dt) {
        if (container.hidden) return;
        const speed = Math.max(1.4, Math.min(7.5, 6.2 * Math.pow(380 / Math.max(380, lastNm), .45)));
        wavePhase += dt * speed;
        if (!manual) {
            phase += dt / 16;
            // Smooth triangle sweep across the entire continuous ribbon [0.02, 0.98].
            const tri = 1 - Math.abs(1 - phase % 2);
            const s = .02 + tri * .96;
            const maxStart = 1 - viewSpan;
            const margin = viewSpan * .18;
            if (s > viewStart + viewSpan - margin) viewStart = Math.min(maxStart, s - viewSpan + margin);
            else if (s < viewStart + margin) viewStart = Math.max(0, s - margin);
            cursorU = Math.max(0, Math.min(1, (s - viewStart) / viewSpan));
            panVelocity = 0;
            apply(false);
        } else if (panVelocity) {
            if (panBy(panVelocity * dt)) apply(false);
            else {
                panVelocity = 0;
                updateEdges();
                drawWave(lastNm);
            }
        } else {
            drawWave(lastNm);
        }
    }

    return { show, update, render: plot.render };
}
