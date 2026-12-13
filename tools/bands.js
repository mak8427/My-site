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

    let active = -1, id = 0, manual = false, drag = null, phase = 0, wavePhase = 0;
    let viewStart = 0, viewSpan = .42, cursorU = .65, panVelocity = 0, mapper = createMapper(ribbons[0]);
    let sliderActive = false, lastNm = 560;

    const peak = index => {
        const { start, step, samples } = curves[id][index];
        return start + step * samples.indexOf(Math.max(...samples));
    };

    function nearest(nm) {
        // Prefer narrow colour channels over broad PAN unless no other band responds.
        let best = 0, score = -Infinity;
        curves[id].forEach((curve, i) => {
            if (!id && i === 7) return;
            const s = sensitivity(curve, nm);
            const dist = Math.abs(peak(i) - nm) / Math.max(400, nm);
            const candidate = s - dist * .04;
            if (candidate > score) {
                best = i;
                score = candidate;
            }
        });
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
        ticks.replaceChildren();
        const sEnd = viewStart + viewSpan;
        let lastPct = -15;
        for (const nm of ribbon.ticks) {
            const s = mapper.nmToS(nm);
            if (s < viewStart - .002 || s > sEnd + .002) continue;
            const pct = ((s - viewStart) / viewSpan) * 100;
            if (pct - lastPct < 7.5 && nm !== ribbon.ticks.at(-1)) continue;
            lastPct = pct;
            const label = document.createElement("span");
            label.style.left = pct.toFixed(2) + "%";
            label.textContent = nm >= 10000 ? (nm / 1000).toFixed(1) + "µ" : String(nm);
            ticks.append(label);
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
        // Dramatic physical contrast: ~11.5 tight rapid cycles in violet (380 nm),
        // ~4 in red (700 nm), ~1.1 in SWIR (2200 nm), and ~0.55 broad wave in thermal IR.
        const cycles = Math.max(.55, Math.min(11.5, 11.5 * Math.pow(380 / Math.max(380, nm), .92)));
        const pts = [];
        const steps = 80;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const x = (t * 84).toFixed(1);
            const env = Math.sin(t * Math.PI);
            const y = (11 - Math.sin(t * cycles * Math.PI * 2 - wavePhase) * (5.6 + 2.6 * env)).toFixed(2);
            pts.push((i ? "L" : "M") + x + "," + y);
        }
        wavePath.setAttribute("d", pts.join(""));
    }

    function updateReadout(nm, response, color, s) {
        lastNm = nm;
        const band = spectra[id][active];
        const sensor = id ? "S2A · MSI" : active < 9 ? "OLI" : "TIRS";
        const wavelength = typeof band.wavelength === "number"
            ? band.wavelength.toLocaleString(document.documentElement.lang, { useGrouping: false })
            : band.wavelength;
        if (bandBadge) {
            bandBadge.textContent = band.label + " · " + local(band.name);
            bandBadge.style.setProperty("--band-color", band.color);
        }
        if (regionTag) regionTag.textContent = regionName(nm);
        result.textContent = sensor + "  /  " + wavelength + " nm  /  " + band.resolution + " m";
        note.textContent = nm > 740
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
        const label = local(["Response", "Risposta", "Empfindlichkeit"]);
        const pct = Math.round(response * 100);
        const nmText = nm >= 10000 ? (nm / 1000).toFixed(2) + " µm" : Math.round(nm) + " nm";
        const text = nmText + "  ·  " + band.label + "  " + label + " " + pct + "%";
        control.value = Math.round(cursorU * 1000);
        control.setAttribute("aria-valuetext", text);
        control.style.setProperty("--u", cursorU.toFixed(4));
        if (nmReadout) nmReadout.textContent = nmText;
        if (respReadout) respReadout.textContent = band.label + " " + pct + "%";
        drawWave(nm);
        const litCount = Math.round(response * respBars.length);
        respBars.forEach((bar, i) => {
            bar.classList.toggle("on", i < litCount);
            bar.classList.toggle("peak", i === litCount - 1 && litCount > 0);
        });
        if (specWin) {
            specWin.style.left = (viewStart * 100).toFixed(2) + "%";
            specWin.style.width = (viewSpan * 100).toFixed(2) + "%";
        }
        if (specDot) specDot.style.left = (s * 100).toFixed(2) + "%";
        scan.style.setProperty("--light", "#" + color.getHexString());
    }

    function apply(rebuildPlot = true) {
        const s = Math.max(0, Math.min(1, viewStart + cursorU * viewSpan));
        const nm = mapper.sToNm(s);
        active = nearest(nm);
        const response = sensitivity(curves[id][active], nm);
        const color = wavelengthColor(nm);
        if (rebuildPlot) plot.updateWindow(curves[id], active, viewStart, viewSpan, mapper.sToNm, mapper.nmToS);
        plot.sample(cursorU, response);
        renderTicks();
        updateEdges();
        updateReadout(nm, response, color, s);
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
            apply(true);
        } else if (panVelocity) {
            if (panBy(panVelocity * dt)) apply(true);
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
