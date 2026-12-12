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
        label: ["Target roll", "Rollio target", "Ziel-Rollwinkel"],
        first: ["Pointing", "Puntamento", "Ausrichtung"],
        second: ["Reaction wheels", "Ruote di reazione", "Drallräder"],
        action: ["Disturb", "Disturbo", "Störimpuls"],
        note: [
            "Three orthogonal reaction wheels spin up to counter disturbances and slew the spacecraft smoothly onto its nadir target without burning propellant.",
            "Tre ruote di reazione ortogonali accelerano per compensare i disturbi e orientare il satellite verso il bersaglio senza consumare propellente.",
            "Drei orthogonale Drallräder beschleunigen, um Störungen auszugleichen und den Satelliten ohne Treibstoffverbrauch auf das Ziel auszurichten."
        ]
    }
};

const CELL_COUNT = 20;

export function demonstration(panel, local, draw) {
    const find = selector => panel.querySelector(selector);
    const input = find("input");
    const action = find("button");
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
    // Attitude controller state for the Spacecraft Bus demonstration.
    let angle = 0, target = 0, angularVel = 0, torque = 0, wheelRpm = 1200, wheelSpin = 0, nudgeSign = 1;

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
        input.style.setProperty("--u", ((Number(input.value) - min) / span).toFixed(4));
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
            target = Number(input.value);
            const step = Math.min(.05, dt);
            if (step > 0) {
                const err = target - angle;
                torque = Math.max(-45, Math.min(45, err * 16 - angularVel * 5.4));
                angularVel += torque * step;
                angle += angularVel * step;
                if (Math.abs(err) < .05 && Math.abs(angularVel) < .08) {
                    angle = target;
                    angularVel = 0;
                    torque = 0;
                }
                const targetRpm = 1200 + Math.abs(torque) * 78 + Math.abs(angularVel) * 32;
                wheelRpm += (targetRpm - wheelRpm) * Math.min(1, step * 7);
                wheelSpin += (wheelRpm / 1200) * step * 2.2;
                time += step;
            }
            const errAbs = Math.abs(target - angle);
            const lock = Math.max(0, Math.min(1, 1 - errAbs / 20));
            const locked = errAbs < .5 && Math.abs(angularVel) < 1.2;
            fill.style.transform = "scaleX(" + lock.toFixed(4) + ")";
            fill.style.background = locked ? "#3de085" : "var(--accent)";
            const sign = angle > .05 ? "+" : "";
            a.textContent = sign + angle.toFixed(1) + "°";
            b.textContent = Math.round(wheelRpm).toLocaleString(document.documentElement.lang) + " RPM";
            const stateText = locked
                ? local(["LOCKED", "AGGANCIO", "EINGERASTET"])
                : local(["SLEWING", "ASSETTO", "SCHWENK"]);
            status.textContent = stateText + " · " + local(["ERR", "ERR", "ABW"]) + " " + errAbs.toFixed(1) + "°";
            const tSign = target > 0 ? "+" : "";
            level.textContent = tSign + target + "°";
            return;
        }
        const seconds = Math.min(duration - time, dt * rate);
        time += seconds;
        total += output * seconds / (solar ? 3600 : 8000);
        const progress = Math.max(0, Math.min(1, solar ? total / 340 : time / duration));
        if (solar) {
            const color = batteryColor(progress);
            track.style.setProperty("--charge-color", color);
            track.classList.toggle("full", progress >= .995);
            const exact = progress * CELL_COUNT;
            const fullCount = Math.floor(exact);
            const partial = exact - fullCount;
            for (let i = 0; i < CELL_COUNT; i++) {
                const cell = cells[i];
                if (i < fullCount) {
                    cell.classList.add("on");
                    cell.classList.remove("charging");
                    cell.style.opacity = "1";
                } else if (i === fullCount && (partial > .02 || (fraction > 0 && progress < 1))) {
                    cell.classList.add("on", "charging");
                    cell.style.opacity = String(.28 + .72 * partial);
                } else {
                    cell.classList.remove("on", "charging");
                    cell.style.opacity = "";
                }
            }
        } else {
            fill.style.background = "";
            fill.style.transform = "scaleX(" + progress + ")";
        }
        const digits = n => String(Math.floor(n)).padStart(2, "0");
        const clock = digits(time / 60) + ":" + digits(time % 60);
        status.textContent = clock + " · " + rate + "×" + (solar ? " · " + Math.round(100 * progress) + "%" : "");
        a.textContent = Math.round(output) + (solar ? " W" : " Mb/s");
        b.textContent = solar ? total.toFixed(1) + " Wh" : total.toFixed(2) + " GB";
        level.textContent = input.value + "%";
    }

    function reset() {
        if (key === "bus") {
            // Inject a vivid torque disturbance so the visitor sees the 3D reaction wheels recover.
            nudgeSign *= -1;
            angle = Math.max(-28, Math.min(28, target + nudgeSign * 19));
            angularVel = nudgeSign * 24;
            torque = -nudgeSign * 42;
            wheelRpm = 4200;
            display();
            return;
        }
        time = total = 0;
        display();
    }

    function show(mission, part) {
        const lesson = lessons[part];
        panel.hidden = !lesson;
        if (!lesson) {
            key = null;
            angle = target = angularVel = torque = 0;
            return;
        }
        id = mission;
        panel.dataset.lesson = part;
        find("label").textContent = local(lesson.label);
        find(".sim-first").textContent = local(lesson.first);
        find(".sim-second").textContent = local(lesson.second);
        find(".sim-note").textContent = local(lesson.note);
        action.textContent = local(lesson.action);
        if (part !== key) {
            key = part;
            if (part === "bus") {
                input.min = -25;
                input.max = 25;
                input.step = 1;
                input.value = 0;
                target = 0;
                // Start with a gentle initial stabilization capture on entry.
                angle = 14;
                angularVel = -6;
                torque = -24;
                wheelRpm = 2900;
                time = 0;
                display();
            } else {
                input.min = 0;
                input.max = 100;
                input.step = 1;
                input.value = 100;
                reset();
            }
        } else display();
    }

    input.oninput = () => { display(); draw(); };
    action.onclick = () => { reset(); draw(); };

    return {
        show, tick: display,
        get intensity() { return fraction; },
        get seconds() { return time; },
        get charge() { return total / 340; },
        get angle() { return key === "bus" ? angle * Math.PI / 180 : 0; },
        get target() { return key === "bus" ? target * Math.PI / 180 : 0; },
        get torque() { return key === "bus" ? torque : 0; },
        get rpm() { return key === "bus" ? wheelRpm : 1200; },
        get wheelSpin() { return key === "bus" ? wheelSpin : 0; },
        get locked() { return key === "bus" && Math.abs(target - angle) < .5; }
    };
}
