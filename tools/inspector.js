import { Euler, Quaternion, Raycaster, Vector2, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { demonstration } from "./demonstrations.js";
import { flightControls } from "./flight-controls.js";
import { createEffect } from "./component-effects.js";
import { bandSelector } from "./bands.js";
import { missions } from "./instruments.js";

// The NASA mesh has panel boundaries but no cell texture. Use the wing's
// local axes for the illustrative cell pattern so it turns with the model.
function panelSurface(shader) {
    shader.vertexShader = "varying vec2 cells;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        mat2 axes = mat2(.9205, .3907, -.3907, .9205);
        cells = (axes * position.xy - vec2(-.1739,-.0594)) / vec2(.5812,.1625);`
    );
    shader.fragmentShader = "varying vec2 cells;\n" + shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec2 cell = cells * vec2(48., 14.);
        vec2 edge = abs(fract(cell - .5) - .5) / max(fwidth(cell), vec2(.001));
        float wire = 1. - smoothstep(.05, .9, min(edge.x, edge.y));
        float shade = fract(sin(dot(floor(cell), vec2(12.9898,78.233))) * 43758.54);
        diffuseColor.rgb *= .53 + .46 * shade;
        diffuseColor.rgb += vec3(.12,.19,.28) * wire;`
    );
}

// A short sweep follows the selected geometry as the camera turns.
// Use model coordinates so dragging never separates the effect from its part.
function detailSurface(material, panel) {
    const sweep = { value: -1 };
    material.onBeforeCompile = shader => {
        if (panel) panelSurface(shader);
        shader.uniforms.sweep = sweep;
        shader.vertexShader = "varying float scanPosition;\n" + shader.vertexShader.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
            scanPosition = position.x + .28 * position.y;`
        );
        shader.fragmentShader = "varying float scanPosition; uniform float sweep;\n" + shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `float beam = abs(scanPosition - sweep);
            outgoingLight += vec3(.2,.68,1.) * (1. - smoothstep(.0,.038,beam));
            #include <opaque_fragment>`
        );
    };
    material.customProgramCacheKey = () => panel ? "panel-sweep" : "sweep";
    return sweep;
}

export function createInspector({ links, scene, camera, renderer, models, sun, draw, onOpenChange }) {
    const notes = document.querySelector("#inspector");
    const find = selector => notes.querySelector(selector);
    const stage = find(".viewer-stage");
    const story = find(".viewer-info");
    const pins = find(".pins");
    const busPins = find(".bus-pins");
    const page = document.querySelectorAll("main, footer, .skip, #scroll-ruler");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const loader = new GLTFLoader();
    const cached = new Map();
    const ray = new Raycaster();
    const focus = new Vector3();
    const projected = new Vector3();
    const orientation = new Quaternion();
    const attitude = new Quaternion();
    const attitudeEuler = new Euler();
    const limit = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
    const local = words => words[({ it: 1, de: 2 })[document.documentElement.lang] || 0];
    let id, mission, detail, detailMeshes = [], selected, animation, drag, bounds, closing, returnFocus;
    let pinPads = [], busPinPads = [], cachedBusAnchors = [];
    let zoom, approach, phase, previous, ticket = 0, hoveredPart = "";
    let scanSpace = 0;
    const departure = new Vector2();

    const demo = demonstration(find(".experiment"),local,draw);
    const play = find("#effect-playback");
    const bands = bandSelector(scene, find(".spectrum"), find(".scan"), local,
        (...values) => effect?.setBand(...values), draw);
    let effect, effectFrame, lastEffect, elapsed, paused;

    const flight = flightControls(find(".flight-board"), () => {
        if (paused) {
            paused = false;
            playLabel();
            startEffect();
        }
    });

    function stopEffect() {
        flight.show(false);
        cancelAnimationFrame(effectFrame);
        effect?.dispose();
        effect = null;
    }
    function playLabel() {
        play.setAttribute("aria-label", local(paused
            ? ["Play demonstration", "Riproduci animazione", "Animation abspielen"]
            : ["Pause demonstration", "Pausa animazione", "Animation pausieren"]));
        play.setAttribute("aria-pressed", String(paused));
    }
    function tickEffect(now) {
        if (!effect || paused || closing) return;
        effectFrame = requestAnimationFrame(tickEffect);
        if (now - lastEffect < 30) return;
        const dt = Math.min(.1, (now - lastEffect) / 1000);
        elapsed += dt;
        flight.tick(dt);
        demo.tick(dt);
        lastEffect = now;
        bands.update(dt);
        draw();
    }
    function startEffect() {
        cancelAnimationFrame(effectFrame);
        if (!effect || paused || phase < 1) return;
        lastEffect = performance.now();
        effectFrame = requestAnimationFrame(tickEffect);
    }
    play.onclick = () => {
        flight.clear();
        paused = !paused;
        playLabel();
        startEffect();
    };

    // Interactive 3D callout points on the Spacecraft Bus view: Roll/Pitch/Yaw
    // reaction-wheel rings plus clickable Star tracker and Nadir lock sensors.
    function busCenter(missionId) {
        return missionId ? [.305, 0, -.108] : [-.252, .132, .061];
    }
    function busAnchors(missionId) {
        const c = busCenter(missionId);
        const r = missionId ? .165 : .125;
        const add = (dx, dy, dz) => [c[0] + dx, c[1] + dy, c[2] + dz];
        const star = missionId ? [-.62, .68, .38] : [.55, .75, .36];
        const sLen = Math.hypot(...star);
        const nadir = missionId ? [0, -1, 0] : [-.85, -.52, 0];
        const nLen = Math.hypot(...nadir);
        const bLen = missionId ? .30 : .33;
        return [
            { mode: "axis", axis: 0, color: "#58c8ff", label: ["Roll", "Rollio", "Rollen"],
              point: add(missionId ? -.52 * r : -.72 * r, missionId ? .86 * r : .70 * r, missionId ? .22 * r : 0) },
            { mode: "axis", axis: 1, color: "#49f1c7", label: ["Pitch", "Beccheggio", "Nicken"],
              point: add(missionId ? .48 * r : 0, missionId ? .96 * r : 1.12 * r, missionId ? -.35 * r : 0) },
            { mode: "axis", axis: 2, color: "#ffb85c", label: ["Yaw", "Imbardata", "Gieren"],
              point: add(missionId ? -.48 * r : .85 * r, missionId ? -.65 * r : 0, missionId ? .72 * r : .62 * r) },
            { mode: "star", axis: -1, color: "#9ec8ff", label: ["Star tracker", "Sensore stellare", "Sternsensor"],
              point: add(star[0] / sLen * 1.72 * r, star[1] / sLen * 1.72 * r, star[2] / sLen * 1.72 * r) },
            { mode: "nadir", axis: -1, color: "#3de085", label: ["Nadir lock", "Puntamento nadir", "Nadir-Sperre"],
              point: add(nadir[0] / nLen * bLen, nadir[1] / nLen * bLen, nadir[2] / nLen * bLen) }
        ];
    }

    function measurePinPads() {
        pinPads = Array.from(pins.children, pin => (pin.firstElementChild?.offsetWidth || 96) / 2 + 2);
    }
    function measureBusPinPads() {
        if (!busPins) return;
        busPinPads = Array.from(busPins.children, el => (el.firstElementChild?.offsetWidth || 74) / 2 + 8);
    }
    function buildBusPins() {
        if (!busPins) return;
        busPins.replaceChildren();
        cachedBusAnchors = busAnchors(id);
        cachedBusAnchors.forEach((item, idx) => {
            const el = document.createElement("button");
            el.type = "button";
            el.className = "bus-pin interactive";
            el.dataset.idx = idx;
            el.dataset.mode = item.mode;
            el.dataset.axis = item.axis;
            el.style.setProperty("--pin-color", item.color);
            const tag = document.createElement("span");
            tag.textContent = local(item.label);
            el.append(tag);
            el.addEventListener("click", () => demo.setBusFocus(item.mode, item.axis));
            busPins.append(el);
        });
        measureBusPinPads();
    }

    function positionBusPins(craft) {
        if (!busPins || busPins.hidden) return;
        craft.updateMatrixWorld();
        const items = cachedBusAnchors;
        const { width, height, left, top } = bounds;
        const frameW = Math.min(width, Math.max(460, height * 1.28));
        const frameL = (width - frameW) / 2;

        // Project bus center so every callout radiates outward without crossing the craft.
        projected.fromArray(busCenter(id)).applyMatrix4(craft.matrixWorld);
        const cx = projected.x - left, cy = camera.top - projected.y - top;
        const rx = Math.min(frameW * .41, Math.max(150, height * .36));
        const ry = Math.min(height * .40, Math.max(140, height * .38));

        const nodes = [];
        const children = busPins.children;
        for (let k = 0; k < children.length; k++) {
            const el = children[k];
            const idx = +el.dataset.idx;
            const item = items[idx];
            projected.fromArray(item.point).applyMatrix4(craft.matrixWorld);
            const x = projected.x - left, y = camera.top - projected.y - top;
            const halfW = busPinPads[k] || 45;
            const ang = Math.atan2(y - cy, x - cx);
            const tx = limit(cx + Math.cos(ang) * rx, frameL + halfW, frameL + frameW - halfW);
            const ty = limit(cy + Math.sin(ang) * ry, 24, height - 42);
            nodes.push({ el, item, x, y, tx, ty, halfW });
        }

        // Resolve any pairwise label overlap gently so pills stay cleanly separated.
        for (let pass = 0; pass < 4; pass++) {
            for (let i = 0; i < nodes.length; i++) {
                for (let j = i + 1; j < nodes.length; j++) {
                    const a = nodes[i], b = nodes[j];
                    const ox = (a.halfW + b.halfW + 10) - Math.abs(a.tx - b.tx);
                    const oy = 38 - Math.abs(a.ty - b.ty);
                    if (ox > 0 && oy > 0) {
                        const push = (oy / 2) + 2;
                        if (a.ty <= b.ty) {
                            a.ty = limit(a.ty - push, 24, height - 42);
                            b.ty = limit(b.ty + push, 24, height - 42);
                        } else {
                            a.ty = limit(a.ty + push, 24, height - 42);
                            b.ty = limit(b.ty - push, 24, height - 42);
                        }
                    }
                }
            }
        }

        for (const { el, item, x, y, tx, ty } of nodes) {
            const dx = tx - x, dy = ty - y;
            el.style.transform = "translate(" + x + "px," + y + "px)";
            el.style.setProperty("--dx", dx + "px");
            el.style.setProperty("--dy", dy + "px");
            el.style.setProperty("--length", Math.hypot(dx, dy) + "px");
            el.style.setProperty("--angle", Math.atan2(dy, dx) + "rad");
            const active = item.mode === "axis"
                ? (demo.busFocus === "axis" && demo.activeAxis === item.axis)
                : demo.busFocus === item.mode;
            el.setAttribute("aria-pressed", String(active));
        }
    }

    // Project local anchors through exactly the same transform as the visible mesh.
    // The labels fan out above and below the spacecraft, leaving the points clear.
    function positionPins(craft) {
        craft.updateMatrixWorld();
        const { width, height, left, top } = bounds;
        const subtle = selected > 0;
        pins.classList.toggle("subtle", subtle);
        for (const pin of pins.children) {
            const index = +pin.dataset.part;
            const skip = subtle && index === selected;
            pin.hidden = skip;
            if (skip) continue;
            projected.fromArray(mission.parts[index].point).applyMatrix4(craft.matrixWorld);
            const x = projected.x - left, y = camera.top - projected.y - top;
            const outOfStage = subtle && (x < 16 || x > width - 16 || y < 16 || y > height - 16);
            pin.hidden = outOfStage;
            if (outOfStage) continue;
            pin.classList.toggle("hovered", subtle && mission.parts[index].key === hoveredPart);
            if (subtle) {
                pin.style.transform = "translate(" + x + "px," + y + "px)";
                pin.style.setProperty("--dx", "0px");
                pin.style.setProperty("--dy", "-24px");
                continue;
            }
            const pad = pinPads[index - 1] || 50;
            const slots = id ? [1,2,0,4,3] : [0,1,2,3,4];
            const slot = slots[index - 1];
            const frameW = Math.min(width, Math.max(520, height * 1.42));
            const frameL = (width - frameW) / 2;
            const anchor = frameL + frameW * [.09,.5,.91,.16,.84][slot];
            const dx = limit(anchor, pad, width - pad) - x;
            const dy = (slot < 3 ? .07 : .84) * height - y;
            pin.style.transform = "translate(" + x + "px," + y + "px)";
            pin.style.setProperty("--dx", dx + "px");
            pin.style.setProperty("--dy", dy + "px");
            pin.style.setProperty("--length", Math.hypot(dx, dy) + "px");
            pin.style.setProperty("--angle", Math.atan2(dy, dx) + "rad");
        }
    }

    // Called after the orbit poses have been calculated and before the single
    // scene render. Interpolate from the actual click position, even mid-pass.
    function frame() {
        const [earth] = models;
        const origin = models[id + 1], other = models[2 - id];
        const craft = detail || origin;
        const t = approach;
        const { left, top, width, height } = bounds;
        const scanning = mission.parts[selected].key === "payload";
        const available = height * (1 - scanSpace * .46);
        const size = Math.min(width * 1.03, available * 1.16) * zoom;
        const scale = origin.scale.x * (1 - t) + size * t;
        projected.copy(focus).applyQuaternion(orientation).multiplyScalar(scale);
        const x = left + width / 2 - projected.x + (flight.position.x + departure.x * (1-phase)) * width;
        const y = camera.top - top - available * .47 - projected.y + (flight.position.y + departure.y * (1-phase)) * height;
        if (detail) origin.visible = false;
        craft.position.set(origin.position.x * (1 - t) + x * t, origin.position.y * (1 - t) + y * t,
            origin.position.z * (1 - t) + 2300 * t);
        craft.scale.setScalar(scale);
        craft.quaternion.slerpQuaternions(origin.quaternion, orientation, t);
        if (mission.parts[selected].key === "bus" && (demo.roll || demo.pitch || demo.yaw)) {
            attitudeEuler.set(demo.pitch * phase, demo.yaw * phase, demo.roll * phase, "YXZ");
            attitude.setFromEuler(attitudeEuler);
            craft.quaternion.premultiply(attitude);
        }
        other.scale.multiplyScalar(1 - t);
        other.visible = t < 1;
        if (earth.visible) {
            const shift = (earth.position.y + earth.scale.x - camera.top * .09) * t;
            earth.position.y -= shift;
            sun.position.y -= shift;
        }
        effect?.render(craft, elapsed, phase > .72, flight, demo);
        bands.render(bounds,camera.top,scanning && phase > .6,phase,elapsed);
        if (detail) {
            const key = mission.parts[selected].key;
            const prevKey = mission.parts[previous].key;
            const cutaway = key === "tank";
            for (let i = 0; i < detailMeshes.length; i++) {
                const mesh = detailMeshes[i];
                const transparent = cutaway || mesh.userData.transparent;
                if (mesh.material.transparent !== transparent) {
                    mesh.material.transparent = transparent;
                    mesh.material.needsUpdate = true;
                }
                mesh.material.depthWrite = !cutaway && mesh.userData.depthWrite;
                mesh.material.opacity = cutaway ? 1 - (mesh.userData.part === "bus" ? .92 : .80) * phase : mesh.userData.opacity;
                const active = mesh.userData.part === key;
                const old = mesh.userData.part === prevKey;
                const hovered = selected > 0 && !active && mesh.userData.part === hoveredPart;
                const fade = (previous && !old ? 1 - phase : 0) + (selected && !active ? phase : 0);
                const light = (old ? 1 - phase : 0) + (active ? phase + Math.sin(phase * Math.PI) : 0);
                mesh.material.color.copy(mesh.userData.base).multiplyScalar(1 - (hovered ? .42 : .78) * fade);
                mesh.material.emissiveIntensity = .42 * light + (hovered ? .22 : 0);
                mesh.userData.sweep.value = active ? (phase - .5) * 1.17 : -1;
            }
        }
        if (!pins.hidden) positionPins(craft);
        if (busPins && !busPins.hidden) positionBusPins(craft);
    }

    function measure() {
        bounds = stage.getBoundingClientRect();
        measurePinPads();
        measureBusPinPads();
    }
    new ResizeObserver(() => {
        if (notes.hidden) return;
        measure();
        draw();
    }).observe(stage);

    function describe() {
        const part = mission.parts[selected];
        play.hidden = !selected;
        playLabel();
        bands.show(id, part.key === "payload");
        demo.show(id,part.key);
        find("#craft-source").textContent = local(mission.source);
        find("#craft-name").textContent = mission.name;
        find("#part-name").textContent = selected ? local(part.name) : "";
        find("#part-info").textContent = local(part.text);
        find("#part-fact").textContent = part.fact ? local(part.fact) : "";
        find(".part-nav").hidden = !selected;
        find("#mission-link").hidden = !!selected;
        const zoomLabels = [["Zoom out","Riduci","Verkleinern"],["Zoom in","Ingrandisci","Vergrößern"]];
        notes.querySelectorAll("[data-zoom]").forEach((el, i) => el.setAttribute("aria-label", local(zoomLabels[i])));
        for (const pin of pins.children) {
            const item = mission.parts[pin.dataset.part];
            pin.querySelector("span").textContent = local(item.short || item.name);
            pin.setAttribute("aria-label", local(item.name));
        }
        measurePinPads();
        if (busPins && part.key === "bus") buildBusPins();
    }

    function transition(index, leaving = false) {
        if (closing && !leaving) return;
        cancelAnimationFrame(animation);
        departure.copy(flight.position);
        const initialSpace = scanSpace;
        stopEffect();
        previous = selected;
        selected = index;
        closing = leaving;
        drag = null;
        hoveredPart = "";
        pins.hidden = true;
        if (busPins) busPins.hidden = true;
        elapsed = paused ? 1.07 : 0;
        phase = 0;
        if (selected) {
            const key = mission.parts[index].key;
            effect = createEffect(scene, id, key);
            flight.show(key === "tank");
        }
        if (!leaving) {
            describe();
            story.scrollTop = 0;
            story.classList.remove("reveal");
            if (approach === 1) {
                void story.offsetWidth;
                story.classList.add("reveal");
            }
        }
        const part = mission.parts[index];
        const from = orientation.clone(), origin = focus.clone();
        const target = new Quaternion().setFromEuler(new Euler(...part.pose, "ZYX"));
        const center = part.point ? new Vector3(...(part.focus || part.point)) : new Vector3();
        const start = performance.now(), oldZoom = zoom, distance = approach;
        const duration = leaving ? 620 : distance === 1 ? 740 : 930;
        function step(now) {
            const t = reduce.matches ? 1 : limit((now - start) / duration);
            phase = t * t * (3 - 2 * t);
            scanSpace = initialSpace + ((part.key === "payload" ? 1 : 0) - initialSpace) * phase;
            approach = distance + ((leaving ? 0 : 1) - distance) * phase;
            // Keep the user's final orientation as the camera pulls back.
            if (!leaving) orientation.slerpQuaternions(from, target, phase);
            focus.lerpVectors(origin, center, phase);
            zoom = oldZoom + ((part.zoom || 1) - oldZoom) * phase;
            if (distance < 1 || leaving) {
                document.body.style.setProperty("--page-opacity", limit(1 - approach * 2.8));
                notes.style.setProperty("--notes-opacity", limit((approach - .54) * 2.2));
            }
            if (leaving && t === 1) return finish();
            if (t === 1) pins.hidden = false;
            if (t === 1 && busPins && part.key === "bus") busPins.hidden = false;
            draw();
            if (t < 1) animation = requestAnimationFrame(step);
            else startEffect();
        }
        step(start);
    }

    function loadDetail(index) {
        if (!cached.has(index)) {
            const request = loader.loadAsync(missions[index].url).then(({ scene: model }) => {
                const meshes = [];
                for (const part of model.children) {
                    part.traverse(mesh => {
                        if (!mesh.isMesh) return;
                        mesh.material = mesh.material.clone();
                        const panel = !index && /solarpanel-(face|[1-7])$/.test(mesh.material.name);
                        mesh.userData.sweep = detailSurface(mesh.material, panel);
                        mesh.material.emissive.setHex(0x176087);
                        mesh.userData.base = mesh.material.color.clone();
                        const { transparent, opacity, depthWrite } = mesh.material;
                        Object.assign(mesh.userData, { transparent, opacity, depthWrite });
                        mesh.userData.part = part.name;
                        meshes.push(mesh);
                    });
                }
                model.userData.meshes = meshes;
                return model;
            }).catch(() => {
                cached.delete(index);
                return null;
            });
            cached.set(index, request);
        }
        return cached.get(index);
    }

    async function open(index) {
        if (!notes.hidden) return;
        const version = ++ticket;
        id = index;
        returnFocus = links[index].matches(":focus-visible");
        mission = missions[index];
        paused = document.querySelector("#pause").getAttribute("aria-pressed") === "true";
        closing = false;
        selected = approach = scanSpace = 0;
        zoom = 1;
        focus.set(0, 0, 0);
        orientation.copy(models[index + 1].quaternion);
        find("#mission-link").href = links[index].href;
        stage.setAttribute("aria-label", mission.name + " · 3D");
        pins.replaceChildren();
        mission.parts.forEach((part, i) => {
            if (!i) return;
            const pin = document.createElement("button");
            pin.dataset.part = i;
            pin.append(document.createElement("span"));
            pin.addEventListener("click", () => {
                stage.focus({ preventScroll: true });
                transition(i);
            });
            pin.addEventListener("pointerenter", () => {
                if (!selected) return;
                hoveredPart = part.key;
                draw();
            });
            pin.addEventListener("pointerleave", () => {
                if (hoveredPart === part.key) {
                    hoveredPart = "";
                    draw();
                }
            });
            pins.append(pin);
        });
        links[id].setAttribute("aria-expanded", "true");
        onOpenChange(true);
        notes.hidden = false;
        document.body.classList.add("exploring");
        page.forEach(el => el.inert = true);
        measure();
        stage.focus({ preventScroll: true });
        transition(0);
        // Keep the orbit mesh moving even on slow connections. Both versions
        // use the same normalized coordinates, so the detail swap preserves pose.
        const loaded = await loadDetail(index);
        if (!loaded || version !== ticket || closing) return;
        if (renderer?.compileAsync) {
            try { await renderer.compileAsync(loaded, camera, scene); } catch {}
            if (version !== ticket || closing) return;
        }
        detail = loaded;
        detailMeshes = loaded.userData.meshes || [];
        scene.add(detail);
        draw();
    }

    function finish() {
        ticket++;
        bands.show(id,false);
        demo.show(id,null);
        stopEffect();
        cancelAnimationFrame(animation);
        if (detail) scene.remove(detail);
        if (busPins) busPins.hidden = true;
        detail = drag = null;
        detailMeshes = [];
        notes.hidden = true;
        document.body.classList.remove("exploring");
        document.body.style.removeProperty("--page-opacity");
        page.forEach(el => el.inert = false);
        links[id].setAttribute("aria-expanded", "false");
        onOpenChange(false);
        if (returnFocus && !links[id].parentElement.hidden) links[id].focus({ preventScroll: true });
    }
    function close(immediate = false) {
        if (notes.hidden) return;
        if (immediate) finish();
        else if (!closing) transition(0, true);
    }
    function rotate(dx, dy) {
        if (closing || approach < 1) return;
        cancelAnimationFrame(animation);
        if (phase < 1) {
            scanSpace = mission.parts[selected].key === "payload" ? 1 : 0;
            phase = 1;
            startEffect();
        }
        pins.hidden = false;
        if (busPins) busPins.hidden = mission.parts[selected].key !== "bus";
        const turn = new Quaternion().setFromEuler(new Euler(dy, dx, 0, "YXZ"));
        orientation.premultiply(turn).normalize();
        draw();
    }
    function changeZoom(factor) {
        if (closing || approach < 1) return;
        cancelAnimationFrame(animation);
        if (phase < 1) {
            scanSpace = mission.parts[selected].key === "payload" ? 1 : 0;
            phase = 1;
            startEffect();
        }
        pins.hidden = false;
        if (busPins) busPins.hidden = mission.parts[selected].key !== "bus";
        zoom = limit(zoom * factor, .65, selected ? 3.4 : 1.45);
        draw();
    }
    stage.addEventListener("pointerdown", event => {
        if (closing || approach < 1 || event.button || !event.isPrimary || event.target.closest("button, .scan")) return;
        stage.setPointerCapture(event.pointerId);
        drag = { x: event.clientX, y: event.clientY, moved: false };
    });
    stage.addEventListener("pointermove", event => {
        if (drag && stage.hasPointerCapture(event.pointerId)) {
            const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
            if (!drag.moved && Math.hypot(dx,dy) < 4) return;
            drag = { x: event.clientX, y: event.clientY, moved: true };
            hoveredPart = "";
            rotate(dx * .009, dy * .009);
            return;
        }
        if (closing || approach < 1 || !selected || !detail || event.target.closest("button, .scan")) return;
        ray.setFromCamera(new Vector2(2 * event.clientX / camera.right - 1, 1 - 2 * event.clientY / camera.top), camera);
        const hit = ray.intersectObject(detail)[0];
        const partKey = hit?.object.userData.part || "";
        const nextHover = partKey && partKey !== mission.parts[selected].key ? partKey : "";
        if (nextHover !== hoveredPart) {
            hoveredPart = nextHover;
            stage.style.cursor = hoveredPart ? "pointer" : "";
            draw();
        }
    });
    stage.addEventListener("pointerleave", () => {
        if (hoveredPart) {
            hoveredPart = "";
            stage.style.cursor = "";
            draw();
        }
    });
    stage.addEventListener("pointerup", event => {
        const pick = drag && !drag.moved && event.isPrimary;
        drag = null;
        if (!pick || !detail) return;
        ray.setFromCamera(new Vector2(2 * event.clientX / camera.right - 1, 1 - 2 * event.clientY / camera.top), camera);
        const hit = ray.intersectObject(detail)[0];
        const i = hit && mission.parts.findIndex(part => part.key === hit.object.userData.part);
        if (i > 0) transition(i);
    });
    stage.addEventListener("pointercancel", () => drag = null);
    stage.addEventListener("keydown", event => {
        if (event.target.closest(".scan")) return;
        const axis = { ArrowRight:[1,0], ArrowLeft:[-1,0], ArrowUp:[0,-1], ArrowDown:[0,1] }[event.key];
        if (!axis) return;
        event.preventDefault();
        rotate(axis[0] * .18, axis[1] * .18);
    });
    stage.addEventListener("wheel", event => {
        if (event.ctrlKey) return;
        event.preventDefault();
        changeZoom(Math.exp(-event.deltaY * .001));
    }, { passive: false });
    find("[data-zoom=in]").onclick = () => changeZoom(1.2);
    find("[data-zoom=out]").onclick = () => changeZoom(1/1.2);
    find(".overview").onclick = () => {
        stage.focus({ preventScroll: true });
        transition(0);
    };
    find(".next").onclick = () => transition(selected % (mission.parts.length - 1) + 1);
    find(".dismiss").onclick = () => close();
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !document.querySelector("nav.open")) close();
    }, true);
    document.querySelector("select").addEventListener("change", () => {
        if (notes.hidden) return;
        describe();
        draw();
    });
    document.querySelector("header").addEventListener("click", event => {
        if (event.target.closest("a")) close(true);
    });
    return { open, frame, close };
}
