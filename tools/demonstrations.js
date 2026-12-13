// Display experiments use idealised conditions. All times are simulated.
const lessons = {
    array: {
        label: ["Sunlight", "Luce solare", "Sonnenlicht"],
        first: ["Power", "Potenza", "Leistung"],
        second: ["Generated", "Energia", "Erzeugt"],
        action: ["Restart", "Riavvia", "Neustart"],
        note: [
            "Example per 1 m² at 25% efficiency. Full sun gives 340 Wh in one hour. All energy goes to an ideal 340 Wh battery.",
            "Esempio per 1 m² con efficienza del 25%. Un’ora di pieno sole produce 340 Wh, tutti destinati a una batteria ideale da 340 Wh.",
            "Beispiel für 1 m² bei 25 % Wirkungsgrad. Eine Stunde volle Sonne liefert 340 Wh für einen idealen 340-Wh-Akku."
        ]
    },
    antenna: {
        label: ["Link use", "Utilizzo del canale", "Kanalauslastung"],
        first: ["Data rate", "Velocità", "Datenrate"],
        second: ["Sent", "Inviati", "Gesendet"],
        action: ["Restart", "Riavvia", "Neustart"],
        note: [
            "Simulated five-minute contact. The counter assumes uninterrupted transfer with no packet overhead.",
            "Contatto simulato di cinque minuti, senza interruzioni né dati di servizio.",
            "Fünf Minuten simulierter Funkkontakt ohne Unterbrechungen oder Protokolldaten."
        ]
    },
    bus: {
        label: ["Target", "Target", "Zielwinkel"],
        first: ["Pointing", "Puntamento", "Ausrichtung"],
        second: ["Reaction wheels", "Ruote di reazione", "Drallräder"],
        action: ["Disturb", "Disturbo", "Störimpuls"],
        note: [
            "Select Roll, Pitch or Yaw to command a 3-axis slew. Three orthogonal reaction wheels spin up to rotate and stabilize the spacecraft without burning propellant.",
            "Seleziona Rollio, Beccheggio o Imbardata per comandare l’assetto su 3 assi. Tre ruote di reazione orientano e stabilizzano il satellite senza propellente.",
            "Wähle Rollen, Nicken oder Gieren für eine 3-Achsen-Ausrichtung. Drei orthogonale Drallräder stabilisieren den Satelliten ohne Treibstoff."
        ]
    }
};

const AXIS_NAMES = [
    ["Roll", "Rollio", "Rollen"],
    ["Pitch", "Beccheggio", "Nicken"],
    ["Yaw", "Imbardata", "Gieren"]
];

const BUS_NOTES = {
    axis0: [
        "Roll — Tilts the spacecraft sideways across its flight track to image off-nadir targets or correct lateral drift.",
        "Rollio — Inclina il satellite lateralmente rispetto alla rotta per osservare bersagli fuori nadir o correggere derive.",
        "Rollen — Kippt den Satelliten seitlich zur Flugrichtung, um schräge Ziele zu erfassen oder Drift auszugleichen."
    ],
    axis1: [
        "Pitch — Tilts the nose forward or backward along the orbit to keep the cameras aligned with the ground track.",
        "Beccheggio — Inclina il satellite avanti o indietro lungo l’orbita per mantenere le camere allineate al suolo.",
        "Nicken — Neigt den Satelliten vor oder zurück entlang der Bahn, um die Kameras über dem Boden auszurichten."
    ],
    axis2: [
        "Yaw — Twists around the Earth-pointing axis to compensate for Earth’s rotation beneath the satellite.",
        "Imbardata — Ruota attorno all’asse verticale per compensare la rotazione terrestre sotto il satellite.",
        "Gieren — Dreht um die erdgerichtete Achse, um die Erdrotation unter dem Satelliten auszugleichen."
    ],
    star: [
        "Star tracker — An optical camera that photographs star patterns and matches them to an onboard catalog to measure 3D orientation to within arcseconds.",
        "Sensore stellare — Una camera ottica fotografa i campi stellari e li confronta con un catalogo di bordo per misurare l’assetto 3D con precisione al secondo d’arco.",
        "Sternsensor — Eine optische Kamera vergleicht Sternmuster mit einem Bordkatalog und bestimmt die 3D-Ausrichtung auf Bogensekunden genau."
    ],
    nadir: [
        "Nadir lock — Keeps the imaging telescope aimed straight down at Earth’s surface so consecutive passes line up pixel-for-pixel.",
        "Puntamento nadir — Mantiene il telescopio puntato verticalmente verso la Terra affinché i passaggi successivi si allineino pixel per pixel.",
        "Nadir-Sperre — Hält das Teleskop senkrecht auf die Erde ausgerichtet, damit aufeinanderfolgende Überflüge pixelgenau deckungsgleich bleiben."
    ]
};

const CELL_COUNT = 20;

export function demonstration(panel, local, draw) {
    const find = selector => panel.querySelector(selector);
    const input = find("input");
    const labelEl = find("label");
    const firstEl = find(".sim-first");
    const secondEl = find(".sim-second");
    const noteEl = find(".sim-note");
    const action = find(".sim-action") || find("button");
    const axisWrap = find(".axis-tabs");
    const axisButtons = axisWrap ? [...axisWrap.querySelectorAll("[data-axis]")] : [];
    const status = find(".sim-time");
    const track = find(".sim-track");
    const fill = find(".sim-fill");
    const a = find(".sim-a"), b = find(".sim-b");
    const level = find(".sim-level");

    // Pre-build 20 discrete fixed-width battery cells so charging adds cells
    // one by one without ever stretching or resizing existing segments.
    const cellsWrap = document.createElement("div");
    cellsWrap.className = "battery-cells";
    const cells = Array.from({ length: CELL_COUNT }, () => {
        const cell = document.createElement("span");
        cell.className = "battery-cell";
        cellsWrap.append(cell);
        return cell;
    });
    track.append(cellsWrap);

    let id, key, time, total, fraction, rate;
    // Independent 3-axis PD attitude controller state: [roll, pitch, yaw].
    let activeAxis = 0, busFocus = "axis", nudgeSign = 1;
    let lastA = "", lastB = "", lastStatus = "", lastLevel = "", lastFillT = "", lastFillBg = "", lastSliderU = "";
    let lastFullCount = -1, lastChargingIdx = -1, lastColor = "";
    const angles = [0, 0, 0];
    const targets = [0, 0, 0];
    const vels = [0, 0, 0];
    const torques = [0, 0, 0];
    const rpms = [1200, 1200, 1200];
    const spins = [0, 0, 0];

    function batteryColor(p) {
        const clamped = Math.max(0, Math.min(1, p));
        // Vivid red (0°) -> amber (38°) -> yellow-green (82°) -> emerald green (142°).
        const hue = Math.round(clamped * 142);
        const light = Math.round(54 - clamped * 4);
        return `hsl(${hue}, 86%, ${light}%)`;
    }

    function updateSliderVar() {
        const min = Number(input.min), max = Number(input.max);
        const span = max - min || 1;
        const u = ((Number(input.value) - min) / span).toFixed(4);
        if (u !== lastSliderU) {
            lastSliderU = u;
            input.style.setProperty("--u", u);
        }
    }

    function updateAxisTabs() {
        if (!axisWrap) return;
        axisButtons.forEach((btn, i) => {
            btn.setAttribute("aria-pressed", String(busFocus === "axis" && i === activeAxis));
            const t = Math.round(targets[i]);
            btn.textContent = local(AXIS_NAMES[i]) + " " + (t > 0 ? "+" : "") + t + "°";
        });
        labelEl.textContent = local(lessons.bus.label) + " · " + local(AXIS_NAMES[activeAxis]);
        const noteKey = busFocus === "axis" ? "axis" + activeAxis : busFocus;
        noteEl.textContent = local(BUS_NOTES[noteKey] || lessons.bus.note);
    }

    function values() {
        const bus = key === "bus", solar = key === "array";
        // Rounded full-sun irradiance near Earth, an illustrative 1 m² panel.
        const power = 1360 * .25;
        const duration = solar ? 3600 : 300;
        fraction = bus ? 1 : Number(input.value) / 100;
        rate = solar ? 180 : 15;
        const output = bus ? 0 : fraction * (solar ? power : id ? 490 : 384);
        return { bus, solar, duration, output };
    }

    function display(dt = 0) {
        if (panel.hidden) return;
        const { bus, solar, duration, output } = values();
        updateSliderVar();
        if (bus) {
            targets[activeAxis] = Number(input.value);
            const step = Math.min(.05, dt);
            if (step > 0) {
                for (let i = 0; i < 3; i++) {
                    const err = targets[i] - angles[i];
                    torques[i] = Math.max(-45, Math.min(45, err * 16 - vels[i] * 5.4));
                    vels[i] += torques[i] * step;
                    angles[i] += vels[i] * step;
                    if (Math.abs(err) < .05 && Math.abs(vels[i]) < .08) {
                        angles[i] = targets[i];
                        vels[i] = 0;
                        torques[i] = 0;
                    }
                    const targetRpm = 1200 + Math.abs(torques[i]) * 78 + Math.abs(vels[i]) * 32;
                    rpms[i] += (targetRpm - rpms[i]) * Math.min(1, step * 7);
                    spins[i] += (rpms[i] / 1200) * step * 2.2;
                }
                time += step;
            }
            const totalErr = Math.hypot(targets[0] - angles[0], targets[1] - angles[1], targets[2] - angles[2]);
            const maxVel = Math.max(Math.abs(vels[0]), Math.abs(vels[1]), Math.abs(vels[2]));
            const lock = Math.max(0, Math.min(1, 1 - totalErr / 24));
            const locked = totalErr < .6 && maxVel < 1.2;
            const fillT = "scaleX(" + lock.toFixed(4) + ")";
            const fillBg = locked ? "#3de085" : "var(--accent)";
            if (fillT !== lastFillT) { lastFillT = fillT; fill.style.transform = fillT; }
            if (fillBg !== lastFillBg) { lastFillBg = fillBg; fill.style.background = fillBg; }
            const cur = angles[activeAxis];
            const nextA = (cur > .05 ? "+" : "") + cur.toFixed(1) + "°";
            const peakRpm = Math.max(rpms[0], rpms[1], rpms[2]);
            const nextB = Math.round(peakRpm).toLocaleString(document.documentElement.lang) + " RPM";
            const stateText = locked
                ? local(["LOCKED", "AGGANCIO", "EINGERASTET"])
                : local(["SLEWING", "ASSETTO", "SCHWENK"]);
            const nextStatus = stateText + " · " + local(["ERR", "ERR", "ABW"]) + " " + totalErr.toFixed(1) + "°";
            const tVal = targets[activeAxis];
            const nextLevel = (tVal > 0 ? "+" : "") + tVal + "°";
            if (nextA !== lastA) { lastA = nextA; a.textContent = nextA; }
            if (nextB !== lastB) { lastB = nextB; b.textContent = nextB; }
            if (nextStatus !== lastStatus) { lastStatus = nextStatus; status.textContent = nextStatus; }
            if (nextLevel !== lastLevel) { lastLevel = nextLevel; level.textContent = nextLevel; }
            return;
        }
        const seconds = Math.min(duration - time, dt * rate);
        time += seconds;
        total += output * seconds / (solar ? 3600 : 8000);
        const progress = Math.max(0, Math.min(1, solar ? total / 340 : time / duration));
        if (solar) {
            const color = batteryColor(progress);
            if (color !== lastColor) {
                lastColor = color;
                track.style.setProperty("--charge-color", color);
            }
            track.classList.toggle("full", progress >= .995);
            const exact = progress * CELL_COUNT;
            const fullCount = Math.floor(exact);
            const partial = exact - fullCount;
            const chargingIdx = (partial > .02 || (fraction > 0 && progress < 1)) ? fullCount : -1;
            if (fullCount !== lastFullCount || chargingIdx !== lastChargingIdx) {
                for (let i = 0; i < CELL_COUNT; i++) {
                    const cell = cells[i];
                    if (i < fullCount) {
                        cell.classList.add("on");
                        cell.classList.remove("charging");
                        cell.style.opacity = "1";
                    } else if (i === chargingIdx) {
                        cell.classList.add("on", "charging");
                    } else {
                        cell.classList.remove("on", "charging");
                        cell.style.opacity = "";
                    }
                }
                lastFullCount = fullCount;
                lastChargingIdx = chargingIdx;
            }
            if (chargingIdx >= 0 && chargingIdx < CELL_COUNT) {
                cells[chargingIdx].style.opacity = (.28 + .72 * partial).toFixed(2);
            }
        } else {
            if (lastFillBg !== "") { lastFillBg = ""; fill.style.background = ""; }
            const fillT = "scaleX(" + progress.toFixed(4) + ")";
            if (fillT !== lastFillT) { lastFillT = fillT; fill.style.transform = fillT; }
        }
        const digits = n => String(Math.floor(n)).padStart(2, "0");
        const clock = digits(time / 60) + ":" + digits(time % 60);
        const nextStatus = clock + " · " + rate + "×" + (solar ? " · " + Math.round(100 * progress) + "%" : "");
        const nextA = Math.round(output) + (solar ? " W" : " Mb/s");
        const nextB = solar ? total.toFixed(1) + " Wh" : total.toFixed(2) + " GB";
        const nextLevel = input.value + "%";
        if (nextStatus !== lastStatus) { lastStatus = nextStatus; status.textContent = nextStatus; }
        if (nextA !== lastA) { lastA = nextA; a.textContent = nextA; }
        if (nextB !== lastB) { lastB = nextB; b.textContent = nextB; }
        if (nextLevel !== lastLevel) { lastLevel = nextLevel; level.textContent = nextLevel; }
    }

    function reset() {
        if (key === "bus") {
            // Inject a vivid 3-axis orbital disturbance so all three reaction wheels counter-spin!
            nudgeSign *= -1;
            const kicks = [18 * nudgeSign, -14 * nudgeSign, 15 * nudgeSign];
            for (let i = 0; i < 3; i++) {
                angles[i] = Math.max(-28, Math.min(28, targets[i] + kicks[i]));
                vels[i] = kicks[i] * 1.25;
                torques[i] = -kicks[i] * 2.1;
                rpms[i] = 3600 + i * 320;
            }
            display();
            return;
        }
        time = total = 0;
        display();
    }

    function show(mission, part) {
        const lesson = lessons[part];
        panel.hidden = !lesson;
        if (axisWrap) axisWrap.hidden = part !== "bus";
        if (!lesson) {
            key = null;
            angles.fill(0); targets.fill(0); vels.fill(0); torques.fill(0);
            return;
        }
        id = mission;
        panel.dataset.lesson = part;
        labelEl.textContent = local(lesson.label);
        firstEl.textContent = local(lesson.first);
        secondEl.textContent = local(lesson.second);
        noteEl.textContent = local(lesson.note);
        action.textContent = local(lesson.action);
        lastA = lastB = lastStatus = lastLevel = lastFillT = lastFillBg = lastSliderU = lastColor = "";
        lastFullCount = lastChargingIdx = -1;
        if (part !== key) {
            key = part;
            if (part === "bus") {
                activeAxis = 0;
                busFocus = "axis";
                input.min = -25;
                input.max = 25;
                input.step = 1;
                input.value = 0;
                targets.fill(0);
                // Start with a lively initial 3-axis stabilization capture on entry.
                angles[0] = 14; angles[1] = -8; angles[2] = 10;
                vels[0] = -6; vels[1] = 4; vels[2] = -5;
                torques[0] = -24; torques[1] = 14; torques[2] = -18;
                rpms[0] = 2900; rpms[1] = 2400; rpms[2] = 2600;
                time = 0;
                updateAxisTabs();
                display();
            } else {
                input.min = 0;
                input.max = 100;
                input.step = 1;
                input.value = 100;
                reset();
            }
        } else {
            if (part === "bus") updateAxisTabs();
            display();
        }
    }

    function setAxis(i) {
        if (key !== "bus" || i < 0 || i > 2) return;
        busFocus = "axis";
        activeAxis = i;
        input.value = String(Math.round(targets[i]));
        updateAxisTabs();
        display();
        draw();
    }
    function setBusFocus(mode, axisIndex) {
        if (key !== "bus") return;
        if (mode === "axis") return setAxis(axisIndex ?? activeAxis);
        busFocus = mode;
        updateAxisTabs();
        display();
        draw();
    }
    axisButtons.forEach((btn, i) => {
        btn.onclick = () => setAxis(i);
    });
    input.oninput = () => {
        if (key === "bus") {
            busFocus = "axis";
            targets[activeAxis] = Number(input.value);
            updateAxisTabs();
        }
        display();
        draw();
    };
    action.onclick = () => { reset(); draw(); };

    const deg = Math.PI / 180;
    return {
        show, tick: display, setAxis, setBusFocus,
        get intensity() { return fraction; },
        get seconds() { return time; },
        get charge() { return total / 340; },
        get roll() { return key === "bus" ? angles[0] * deg : 0; },
        get pitch() { return key === "bus" ? angles[1] * deg : 0; },
        get yaw() { return key === "bus" ? angles[2] * deg : 0; },
        get activeAxis() { return activeAxis; },
        get busFocus() { return busFocus; },
        get torques() { return torques; },
        get spins() { return spins; },
        get locked() {
            return key === "bus" && Math.hypot(targets[0] - angles[0], targets[1] - angles[1], targets[2] - angles[2]) < .6;
        }
    };
}
