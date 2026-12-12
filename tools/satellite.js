import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
    BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight,
    Group, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, ShaderMaterial, SphereGeometry, TextureLoader,
    Scene, SRGBColorSpace, WebGLRenderer
} from "three";

const metal = (color, metalness = 0.4, roughness = 0.47) =>
    new MeshStandardMaterial({ color, metalness, roughness });
const white = metal(0xe4e6ed, 0.23);
const rim = metal(0xafbbcb, 0.55);
const base = metal(0x252731);
const black = metal(0x0b121e);
const copper = metal(0xdb8832);
const lens = metal(0x18376c, 0.25, 0.15);
const foil = metal(0xef9d35, 0.48);

function texture(size, paint) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    paint(canvas.getContext("2d"));
    const map = new CanvasTexture(canvas);
    map.anisotropy = 4;
    return map;
}

function solarCells() {
    const panel = metal(0xffffff, 0.25, 0.38);
    panel.map = texture(768, ctx => {
        ctx.fillStyle = "#819bd2";
        ctx.fillRect(0, 0, 768, 768);
        const gradient = ctx.createLinearGradient(0, 0, 768, 600);
        gradient.addColorStop(0, "#0b1440");
        gradient.addColorStop(0.5, "#185acb");
        gradient.addColorStop(1, "#162864");
        ctx.fillStyle = gradient;
        for (let x = 0; x < 768; x += 96) {
            for (let y = 0; y < 768; y += 96) {
                ctx.beginPath();
                ctx.roundRect(x + 2, y + 2, 92, 92, 7);
                ctx.fill();
            }
        }
        ctx.fillStyle = "#7aabd280";
        for (let y = 24; y < 768; y += 48) ctx.fillRect(0, y, 768, 2);
    });
    panel.map.colorSpace = SRGBColorSpace;
    return panel;
}

// Three-unit CubeSat with deployed tape antennas and four hinged solar wings.
function buildCubeSat() {
    const cube = new Group();
    const cell = solarCells();
    function plate(w, h, d, x, y, z, material, parent = cube) {
        const part = new Mesh(new BoxGeometry(w, h, d), material);
        part.position.set(x, y, z);
        parent.add(part);
        return part;
    }
    plate(1.5, 1.5, 3.8, 0, 0, 0, foil);
    for (const x of [-1, 1]) {
        for (const y of [-1, 1]) {
            plate(0.1, 0.1, 4.1, x * 0.77, y * 0.77, 0, rim);
            const antenna = plate(0.026, 3, 0.032, 1.64 * x, 1.65 * y, -2.37, base);
            antenna.rotation.z = -x * y * 0.78;
            antenna.rotation.x = -y * 0.32;
        }
    }
    for (let side = 0; side < 4; side++) {
        const panel = new Group();
        panel.rotation.z = side * Math.PI / 2;
        cube.add(panel);
        for (let i = 0; i < 3; i++) {
            plate(1.31, 0.052, 1.13, 0, 0.78, (i - 1) * 1.23, cell, panel);
            const y = 1.46 + i * 1.17;
            plate(1.47, 1.15, 0.055, 0, y, 0.52, rim, panel);
            plate(1.4, 1.08, 0.061, 0, y, 0.52, cell, panel);
            plate(0.86, 0.085, 0.11, 0, y - 0.58, 0.52, copper, panel);
        }
    }
    plate(1.59, 1.59, 0.14, 0, 0, 1.91, white);
    for (const [radius, z, material] of [[0.68, 2, base], [0.56, 2.26, rim], [0.49, 2.42, black], [0.34, 2.45, lens]]) {
        const ring = new Mesh(new CylinderGeometry(radius, radius, 0.32, 32), material);
        ring.rotation.x = Math.PI / 2;
        ring.position.z = z;
        cube.add(ring);
    }
    return cube;
}

async function buildEarth() {
    // The atlas stores land coverage, shaded relief and clouds in separate channels.
    const atlas = await new TextureLoader().loadAsync(new URL("./atlas.webp", import.meta.url).href);
    const material = new ShaderMaterial({
        uniforms: { atlas: { value: atlas }, time: { value: 0 } },
        vertexShader: `
            varying vec2 coord;
            varying vec3 n;
            void main() {
                coord = uv;
                n = normalMatrix * normal;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            }`,
        fragmentShader: `
            varying vec2 coord;
            varying vec3 n;
            uniform sampler2D atlas;
            uniform float time;
            float grid(vec2 p) {
                vec2 width = fwidth(p) + 0.0001;
                vec2 lines = abs(fract(p - 0.5) - 0.5) / width;
                return 1. - smoothstep(.08, .96, min(lines.x, lines.y));
            }
            void main() {
                vec3 normal = normalize(n);
                float sun = clamp(dot(normal, normalize(vec3(-.75, .9, .18))), 0., 1.);
                vec3 data = texture2D(atlas, coord).rgb;
                float land = smoothstep(.16, .86, data.r);
                float high = clamp((data.g - .41) * 3., 0., 1.);
                float air = pow(1. - normal.z, 3.);
                vec3 sea = mix(vec3(.015,.055,.20), vec3(.08,.38,.97), sun);
                vec3 ground = mix(vec3(.16,.33,.68),vec3(.62,.85,1.),sun);
                vec3 rgb = mix(sea, ground + (high - .35) * .32, land);
                float clouds = texture2D(atlas, vec2(fract(coord.x - time * .00053),coord.y)).b;
                rgb = mix(rgb, vec3(.93,.97,1.), clouds * (.32 + .55 * sun));
                rgb += .28 * grid(coord * vec2(36.,18.)) * smoothstep(.05,.4,normal.z);
                rgb += vec3(.39,.66,.96) * air;
                float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453);
                gl_FragColor = vec4(rgb + (grain - .5) * .048, 1.);
            }`
    });
    return new Mesh(new SphereGeometry(1, 160, 96), material);
}

export async function start(canvas, context, pause) {
    const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 10000);
    camera.position.z = 5000;
    const [earth, imager] = await Promise.all([
        buildEarth(),
        new GLTFLoader().loadAsync(new URL("./imager.glb", import.meta.url).href)
    ]);
    const models = [earth, imager.scene, buildCubeSat()];
    const mounts = [...document.querySelectorAll(".model")];
    const angles = models.map(() => ({ x: 0, y: 0 }));
    const positions = [];
    scene.add(...models, new HemisphereLight(0xfafcff, 0x92b5ff, 1.1));
    function light(color, power, x, y, z) {
        const source = new DirectionalLight(new Color(color), power);
        source.position.set(x, y, z);
        scene.add(source);
    }
    light(0xfff6e8, 3.15, -4, 6, 3);
    light(0x78baff, 4.5, 0, -3, -3);
    light(0xffffff, 1.4, 4, 2, 0);

    let elapsed = 0, last = 0, frame = 0, visible = false, paused = false;
    const orbitPoint = document.querySelector("#orbit-point");
    const crossingPoint = document.querySelector("#crossing-point");
    function onOrbit(node, rx, ry, angle) {
        node.setAttribute("cx", 800 + rx * Math.cos(angle));
        node.setAttribute("cy", 440 + ry * Math.sin(angle));
    }
    function draw() {
        onOrbit(orbitPoint, 846, 304, -.38 + elapsed * .044);
        onOrbit(crossingPoint, 1020, 316, -1.99 - elapsed * .029);
        const phase = elapsed * 0.15;
        const [planet, satellite, cube] = models;
        planet.rotation.set(-0.09 + angles[0].x, -1.38 + angles[0].y + 0.016 * elapsed, -0.15, "ZXY");
        planet.material.uniforms.time.value = elapsed;
        satellite.rotation.set(-0.54 + 0.16 * Math.sin(phase) + angles[1].x,
            0.39 + 0.21 * Math.sin(phase * 0.72) + angles[1].y,
            -0.34 + 0.09 * Math.sin(phase * 1.3), "ZXY");
        cube.rotation.set(0.54 + 0.15 * Math.cos(phase) + angles[2].x,
            -0.55 + 0.29 * Math.sin(phase) + angles[2].y, 0.5 + phase * .24, "ZXY");
        // Project short orbital passes around the text, keeping the instruments in view.
        models.forEach((model, index) => {
            const { x, y, size } = positions[index];
            const arc = index === 1 ? Math.sin(phase * .86) : -Math.sin(phase * 1.16);
            const offset = index ? size * arc : 0;
            model.position.set(x + offset * .06, y + offset * .09, index * 1200);
        });
        renderer.render(scene, camera);
    }
    function resize() {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const scale = Math.min(devicePixelRatio, 2, 2450 / rect.width);
        renderer.setSize(rect.width * scale, rect.height * scale, false);
        camera.right = rect.width;
        camera.left = camera.bottom = 0;
        camera.top = rect.height;
        camera.updateProjectionMatrix();
        mounts.forEach((mount, i) => {
            const box = mount.getBoundingClientRect();
            const size = box.width;
            positions[i] = { x: box.left - rect.left + size / 2, y: rect.bottom - box.top - size / 2, size };
            models[i].scale.setScalar(size / [2, 15.4, 10.1][i]);
        });
        draw();
    }
    function tick(now) {
        frame = requestAnimationFrame(tick);
        if (now - last < 32) return;
        elapsed += Math.min(0.08, (now - last) / 1000);
        last = now;
        draw();
    }
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
        cancelAnimationFrame(frame);
        if (visible && !paused && !document.hidden && !reduce.matches) frame = requestAnimationFrame(tick);
        pause.hidden = reduce.matches;
        canvas.hidden = reduce.matches;
    }
    canvas.hidden = false;
    resize();
    const observer = new ResizeObserver(resize);
    [canvas, ...mounts].forEach(el => observer.observe(el));
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        update();
    }).observe(canvas);
    pause.addEventListener("click", () => {
        paused = !paused;
        pause.setAttribute("aria-pressed", String(paused));
        update();
    });
    mounts.forEach((mount, i) => {
        mount.addEventListener("pointerdown", event => mount.setPointerCapture(event.pointerId));
        mount.addEventListener("pointermove", event => {
            if (!mount.hasPointerCapture(event.pointerId)) return;
            angles[i].y += event.movementX * 0.008;
            angles[i].x += event.movementY * 0.008;
            draw();
        });
        mount.addEventListener("dblclick", () => {
            angles[i] = { x: 0, y: 0 };
            draw();
        });
    });
    canvas.addEventListener("webglcontextlost", () => {
        paused = true;
        update();
        observer.disconnect();
        canvas.hidden = pause.hidden = true;
        canvas.classList.remove("ready");
    });
    document.addEventListener("visibilitychange", update);
    reduce.addEventListener("change", update);
    update();
    canvas.classList.add("ready");
}
