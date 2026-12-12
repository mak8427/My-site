// Display experiments use idealised conditions. All times are simulated.
const lessons = {
    array: {
        label: ["Sunlight", "Luce solare", "Sonnenlicht"],
        first: ["Power", "Potenza", "Leistung"],
        second: ["Generated", "Energia", "Erzeugt"],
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
        note: [
            "Simulated five-minute contact. The counter assumes uninterrupted transfer with no packet overhead.",
            "Contatto simulato di cinque minuti, senza interruzioni né dati di servizio.",
            "Fünf Minuten simulierter Funkkontakt ohne Unterbrechungen oder Protokolldaten."
        ]
    },
    bus: {
        label: ["Time scale", "Scala temporale", "Zeitraffer"],
        first: ["Orbit speed", "Velocità", "Bahntempo"],
        second: ["Distance", "Distanza", "Strecke"],
        note: [
            "Approximate circular orbit. The three rings illustrate the axes used to keep the camera pointed at Earth.",
            "Orbita circolare approssimata. I tre anelli mostrano gli assi usati per orientare la fotocamera verso la Terra.",
            "Vereinfachte Kreisbahn. Die drei Ringe zeigen die Achsen zur Ausrichtung der Kamera auf die Erde."
        ]
    }
};

export function demonstration(panel, local, draw) {
    const find = selector => panel.querySelector(selector);
    const input = find("input");
    const status = find(".sim-time");
    const fill = find(".sim-fill");
    const a = find(".sim-a"), b = find(".sim-b");
    const level = find(".sim-level");
    let id, key, time, total, fraction, rate;
    function values() {
        const orbit = key === "bus", solar = key === "array";
        // Rounded full-sun irradiance near Earth, an illustrative 1 m² panel.
        const power = 1360 * .25;
        const radius = 6371 + (id ? 786 : 705);
        const speed = Math.sqrt(398600.44/radius);
        const duration = orbit ? 2 * Math.PI * radius / speed : solar ? 3600 : 300;
        fraction = Number(input.value) / 100;
        rate = orbit ? Number(input.value) : solar ? 180 : 15;
        const output = orbit ? speed : fraction * (solar ? power : id ? 490 : 384);
        return { orbit, solar, duration, output };
    }
    function display(dt = 0) {
        if (panel.hidden) return;
        const {orbit, solar, duration, output} = values();
        const seconds = Math.min(duration-time,dt*rate);
        time += seconds;
        total += output * seconds / (orbit ? 1 : solar ? 3600 : 8000);
        const progress = solar ? total/340 : time/duration;
        fill.style.transform = "scaleX(" + Math.min(1,progress) + ")";
        const digits = n => String(Math.floor(n)).padStart(2,"0");
        const clock = digits(time/60) + ":" + digits(time%60);
        status.textContent = clock + " · " + rate + "×" + (solar ? " · " + Math.round(100*progress) + "%" : "");
        a.textContent = orbit ? output.toFixed(2) + " km/s" : Math.round(output) + (solar ? " W" : " Mb/s");
        b.textContent = orbit ? Math.round(total) + " km" : solar ? total.toFixed(1) + " Wh" : total.toFixed(2) + " GB";
        level.textContent = input.value + (orbit ? "×" : "%");
        const span = Number(input.max) - Number(input.min) || 1;
        input.style.setProperty("--u", ((Number(input.value) - Number(input.min)) / span).toFixed(4));
    }
    function reset() {
        time = total = 0;
        display();
    }
    function show(mission, part) {
        const lesson = lessons[part];
        panel.hidden = !lesson;
        if (!lesson) {
            key = null;
            return;
        }
        id = mission;
        panel.dataset.lesson = part;
        find("label").textContent = local(lesson.label);
        find(".sim-first").textContent = local(lesson.first);
        find(".sim-second").textContent = local(lesson.second);
        find(".sim-note").textContent = local(lesson.note);
        if (part !== key) {
            key = part;
            input.min = part === "bus" ? 1 : 0;
            input.max = part === "bus" ? 600 : 100;
            input.value = part === "bus" ? 120 : 100;
            reset();
        } else display();
    }
    input.oninput = () => { display(); draw(); };
    find("button").onclick = () => { reset(); draw(); };
    return {
        show, tick:display,
        get intensity() { return fraction; },
        get seconds() { return time; },
        get charge() { return total/340; }
    };
}
