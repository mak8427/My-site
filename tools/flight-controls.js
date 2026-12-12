import { Vector2 } from "three";

// A bounded, screen-relative demonstration. The display frame follows the
// camera so W always moves up, even after the spacecraft has been rotated.
export function flightControls(panel, resume) {
    const buttons = [...panel.querySelectorAll("[data-thrust]")];
    const directions = { w: [0,1], a: [-1,0], s: [0,-1], d: [1,0] };
    const held = new Map();
    const velocity = new Vector2(), position = new Vector2(), thrust = new Vector2();
    const gauge = panel.querySelector("meter");
    const amount = panel.querySelector("output");
    let fuel = 1;

    function updateKeys() {
        const keys = new Set(held.values());
        thrust.set(0,0);
        for (const button of buttons) {
            const key = button.dataset.thrust;
            const on = keys.has(key) && fuel > 0;
            button.classList.toggle("firing", on);
            if (on) {
                thrust.x += directions[key][0];
                thrust.y += directions[key][1];
            }
        }
        thrust.normalize();
    }
    function release(input) {
        if (held.delete(input)) updateKeys();
    }
    function press(input, key) {
        if (panel.hidden || !fuel || held.has(input)) return;
        resume();
        held.set(input, key);
        updateKeys();
    }
    function clear() {
        held.clear();
        updateKeys();
    }
    function readout() {
        const value = Math.ceil(fuel * 100);
        if (gauge.value === value) return;
        gauge.value = value;
        amount.value = value + "%";
    }
    function reset() {
        clear();
        position.set(0,0);
        velocity.set(0,0);
        fuel = 1;
        readout();
    }
    function tick(dt) {
        if (panel.hidden) return;
        if (thrust.lengthSq()) {
            fuel = Math.max(0, fuel - dt / 32);
            readout();
            if (!fuel) clear();
        }
        velocity.addScaledVector(thrust, dt * .64).clampLength(0, .34);
        position.addScaledVector(velocity, dt);
        // Keep the cutaway in reach and cancel outward motion at the edge.
        for (const axis of ["x","y"]) {
            if (Math.abs(position[axis]) > .235) {
                position[axis] = Math.sign(position[axis]) * .235;
                velocity[axis] = 0;
            }
        }
    }

    function keyFor(event) {
        const letter = event.key.toLowerCase();
        if (Object.hasOwn(directions, letter)) return letter;
        if (event.key === " " || event.key === "Enter") return event.target.dataset?.thrust;
    }
    document.addEventListener("keydown", event => {
        if (panel.hidden || event.altKey || event.ctrlKey || event.metaKey ||
            event.target.closest("header, input, select, textarea, [contenteditable]")) return;
        const key = keyFor(event);
        if (!key) return;
        event.preventDefault();
        if (!event.repeat) press(event.code, key);
    });
    document.addEventListener("keyup", event => release(event.code));
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    for (const button of buttons) {
        button.addEventListener("pointerdown", event => {
            if (event.button !== 0) return;
            button.setPointerCapture(event.pointerId);
            press(event.pointerId, button.dataset.thrust);
        });
        for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
            button.addEventListener(type, event => release(event.pointerId));
        }
        // Screen readers can dispatch click without a pointer or key event.
        button.addEventListener("click", event => {
            if (event.detail !== 0) return;
            press(button,button.dataset.thrust);
            setTimeout(() => release(button), 160);
        });
    }
    panel.querySelector(".reset-flight").onclick = () => {
        reset();
        resume();
    };
    return {
        show(active) {
            panel.hidden = !active;
            reset();
        },
        tick, clear, position, thrust, get fuel() { return fuel; }
    };
}
