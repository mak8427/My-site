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

const regions = [
    { min:380, max:740, ticks:[740,625,590,565,520,500,435,380] },
    { min:680, max:2400, ticks:[2400,2000,1600,1200,900,680] },
    { min:10000, max:13000, ticks:[13000,12500,12000,11500,11000,10500,10000] }
];

export function bandSelector(scene, container, scan, local, change, draw) {
    const list = container.querySelector(".band-picker");
    const result = container.querySelector(".band-value");
    const note = container.querySelector(".band-note");
    const tabs = [...container.querySelectorAll("[data-region]")];
    const control = scan.querySelector("input");
    const readout = scan.querySelector(".response");
    const ticks = scan.querySelector(".ticks");
    const dragArea = scan.querySelector(".prism");
    const plot = responsePlot(scene);
    let active = -1, id, region, manual, locked, phase, drag;
    const peak = index => {
        const {start,step,samples} = curves[id][index];
        return start+step*samples.indexOf(Math.max(...samples));
    };
    function nearest(nm) {
        // Prefer narrow colour channels unless the visitor selects PAN.
        let best, score = -Infinity;
        curves[id].forEach((curve,i) => {
            if ((!id && i === 7) || (region === 2) !== (!id && i >= 9)) return;
            const candidate = sensitivity(curve,nm) - Math.abs(peak(i)-nm)*.00001;
            if (candidate > score) {
                best = i;
                score = candidate;
            }
        });
        return best;
    }
    function select(index) {
        active = index;
        list.value = index;
        const band = spectra[id][active];
        const sensor = id ? "S2A · MSI" : index < 9 ? "OLI" : "TIRS";
        const wavelength = typeof band.wavelength === "number"
            ? band.wavelength.toLocaleString(document.documentElement.lang, { useGrouping: false })
            : band.wavelength;
        result.textContent = sensor + "  /  " + wavelength + " nm  /  " + band.resolution + " m";
        const { min,max } = regions[region];
        plot.build(curves[id][index],region,min,max);
    }
    function sample(nm) {
        const {min,max} = regions[region];
        const index = locked ? active : nearest(nm);
        if (index !== active) select(index);
        const response = sensitivity(curves[id][active],nm);
        const label = local(["Response", "Risposta", "Empfindlichkeit"]);
        const text = nm + " nm  ·  " + spectra[id][active].label + "  " + label + " " + Math.round(response*100) + "%";
        const u = (max - nm) / (max - min);
        control.value = nm;
        control.setAttribute("aria-valuetext", text);
        control.style.setProperty("--u", u.toFixed(4));
        readout.textContent = text;
        plot.sample(u, response);
        const color = wavelengthColor(nm,region);
        scan.style.setProperty("--light", "#" + color.getHexString());
        change(active,nm,response,color);
    }
    function zone(index) {
        region = index;
        active = -1;
        const range = regions[index];
        control.min = range.min;
        control.max = range.max;
        tabs.forEach((tab,i) => {
            tab.hidden = i === 2 && !!id;
            tab.setAttribute("aria-pressed", i === index);
        });
        note.textContent = region
            ? local(["Infrared in false colour · white line shows relative sensitivity", "Infrarosso in falsi colori · la linea bianca indica la sensibilità relativa", "Infrarot in Falschfarben · weiße Linie zeigt relative Empfindlichkeit"])
            : local(["Visible spectrum · white line shows relative sensitivity", "Spettro visibile · la linea bianca indica la sensibilità relativa", "Sichtbares Spektrum · weiße Linie zeigt relative Empfindlichkeit"]);
        ticks.replaceChildren();
        range.ticks.forEach(nm => {
            const label = document.createElement("span");
            label.style.left = 100*(range.max-nm)/(range.max-range.min) + "%";
            label.textContent = nm;
            ticks.append(label);
        });
    }
    function sweep() {
        const {min,max} = regions[region];
        const x = 1 - Math.abs(1 - phase % 2);
        sample(Math.round(max - x*(max-min)));
    }
    function show(mission, visible) {
        container.hidden = scan.hidden = !visible;
        if (!visible) {
            active = -1;
            drag = null;
            plot.hide();
            return;
        }
        id = mission;
        list.replaceChildren();
        spectra[id].forEach((band, index) => {
            const option = document.createElement("option");
            option.value = index;
            option.textContent = band.label + " · " + local(band.name);
            list.append(option);
        });
        if (active < 0) {
            manual = locked = false;
            phase = .21;
            zone(0);
            sweep();
        } else {
            const previous = active, nm = Number(control.value);
            zone(region);
            select(previous);
            sample(nm);
        }
    }
    list.onchange = () => {
        const index = +list.value, nm = peak(index);
        manual = locked = true;
        zone(nm > 3000 ? 2 : nm > 740 ? 1 : 0);
        select(index);
        sample(nm);
        draw();
    };
    tabs.forEach((tab,i) => tab.onclick = () => {
        manual = locked = false;
        phase = .21;
        zone(i);
        sweep();
        draw();
    });
    control.oninput = () => {
        manual = true;
        sample(Number(control.value));
        draw();
    };
    scan.querySelector("button").onclick = () => {
        manual = locked = false;
        const {min,max} = regions[region];
        phase = (max-Number(control.value))/(max-min);
        sweep();
        draw();
    };
    function pick(x) {
        const {min,max} = regions[region];
        const rect = dragArea.getBoundingClientRect();
        const fraction = Math.max(0, Math.min(1,(x-rect.left-9)/(rect.width-18)));
        sample(Math.round(max - fraction*(max-min)));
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
        plot.tilt((event.clientY-drag)*.012);
        drag = event.clientY;
        pick(event.clientX);
        draw();
    };
    dragArea.onlostpointercapture = () => drag = null;
    function update(dt) {
        if (!manual && !container.hidden) {
            phase += dt/12;
            sweep();
        }
    }
    return { show, update, render:plot.render };
}
