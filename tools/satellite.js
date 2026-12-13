import { buildSun } from "./sun.js";
import { region, sunlight } from "./earth-time.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
    Color, DirectionalLight, Group, HemisphereLight, Mesh, OrthographicCamera, ShaderMaterial,
    SphereGeometry, RepeatWrapping, Texture, TextureLoader, Scene, Vector3, WebGLRenderer
} from "three";

// Decode WebP Earth textures off the main thread via createImageBitmap when available,
// preventing the synchronous main-thread Decode Image freeze on first WebGL upload.
async function loadTexture(url, fallbackLoader) {
    if (typeof createImageBitmap === "function" && !url.startsWith("file:")) {
        try {
            const response = await fetch(url);
            const blob = await response.blob();
            const bitmap = await createImageBitmap(blob, { imageOrientation: "flipY" });
            const texture = new Texture(bitmap);
            texture.flipY = false;
            texture.needsUpdate = true;
            return texture;
        } catch {
            // Fall through to standard TextureLoader (e.g. offline file:// or restricted env).
        }
    }
    return fallbackLoader.loadAsync(url);
}

async function buildEarth() {
    const loader = new TextureLoader();
    const [surface, weather, lights] = await Promise.all([
        loadTexture(new URL("./earth.webp", import.meta.url).href, loader),
        loadTexture(new URL("./clouds.webp", import.meta.url).href, loader),
        loadTexture(new URL("./lights.webp", import.meta.url).href, loader)
    ]);
    surface.wrapS = weather.wrapS = lights.wrapS = RepeatWrapping;
    const material = new ShaderMaterial({
        uniforms: {
            surface: { value: surface }, weather: { value: weather },
            lights: { value: lights }, sunlight: { value: new Vector3() },
            sunrise: { value: 0 }, time: { value: 0 }, horizon: { value: 0 }
        },
        vertexShader: `
            uniform vec3 sunlight;
            varying float exposure;
            varying vec2 coord;
            varying vec3 n;
            void main() {
                exposure = dot(normal, sunlight);
                coord = uv;
                n = normalMatrix * normal;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
            }`,
        fragmentShader: `
            varying float exposure;
            varying vec2 coord;
            varying vec3 n;
            uniform sampler2D surface;
            uniform sampler2D weather;
            uniform sampler2D lights;
            uniform float sunrise;
            uniform float time;
            uniform float horizon;
            void main() {
                if (gl_FragCoord.y < horizon) discard;
                vec3 normal = normalize(n);
                float sun = max(0., exposure);
                float daylight = smoothstep(-.12, .12, exposure);
                vec3 color = texture2D(surface, coord).rgb;
                vec2 wind = coord - vec2(time * .00018, 0.);
                float cloud = texture2D(weather, wind).r;
                float shadow = texture2D(weather, wind + vec2(-.0009, .0014)).r;
                color *= 1.17 - .36 * shadow;
                color = mix(color, vec3(.99, .995, 1.), smoothstep(.02, .94, cloud));
                vec3 night = vec3(.012, .029, .085) + color * vec3(.12, .18, .27);
                float glow = texture2D(lights, coord).r * (1. - .52 * cloud);
                night += vec3(1.75, 1.13, .52) * glow + vec3(0., .15, .55) * glow * glow;
                color = mix(night, color * (.53 + .55 * sqrt(sun)), daylight);
                // Atmospheric scattering brightens the long sight lines at the limb.
                float air = 1. - clamp(normal.z, 0., 1.);
                color += vec3(.018, .067, .15) * (.2 + .8 * daylight);
                color = mix(color, vec3(.25, .53, .9), pow(air, 2.6) * (.26 + .65 * daylight));
                color += vec3(.47, .59, .66) * pow(air, 10.) * (.35 + .65 * daylight);
                if (sunrise > 0.) {
                    float d = distance(normal.xy, vec2(-.42, .908));
                    float flare = exp(-d * 4.8) * pow(air, 1.6);
                    color += vec3(1., .57, .19) * flare * sunrise * 1.85;
                }
                gl_FragColor = vec4(color, 1.);
            }`
    });
    return new Mesh(new SphereGeometry(1, 72, 48), material);
}

export async function start(canvas, context, pause) {
    const renderer = new WebGLRenderer({ canvas, context, alpha: true, powerPreference: "high-performance" });
    // Skip synchronous gl.getProgramInfoLog/getShaderInfoLog validation stalls on every shader compile.
    renderer.debug.checkShaderErrors = false;
    // Keep software rasterizers bounded while staying >= 1x crisp on ultrawide GPUs.
    const info = context.getExtension("WEBGL_debug_renderer_info");
    const software = info && /swiftshader|llvmpipe|software/i.test(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    const pixels = software ? 380000 : 5600000;
    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 10000);
    camera.position.z = 5000;
    const [earth, landsat, sentinel] = await Promise.all([
        buildEarth(),
        new GLTFLoader().loadAsync(new URL("./landsat.glb", import.meta.url).href),
        new GLTFLoader().loadAsync(new URL("./sentinel-2.glb", import.meta.url).href)
    ]);
    // Lazy-build the 3D Sun mesh & noise shaders only when the user nears #contact.
    const sun = new Group();
    let sunMesh = null;
    scene.add(sun);
    const models = [earth, landsat.scene, sentinel.scene];
    const mounts = [...document.querySelectorAll(".model")];
    const angles = mounts.map(() => ({ x: 0, y: 0 }));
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

    let view;
    let lastMinute = -1;
    function updateClock() {
        const minute = Math.floor(Date.now() / 60000);
        if (minute === lastMinute) return;
        lastMinute = minute;
        const now = new Date();
        view = region(now);
        sunlight(now, earth.material.uniforms.sunlight.value);
    }

    let contextLost = false, inspecting = false;
    let elapsed = 0, last = 0, frame = 0, visible = false, paused = false;
    let width, height, framing, progress = 0;
    const profile = document.querySelector("#profile");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const orbits = ["#landsat-orbit", "#sentinel-orbit"].map(selector => {
        const path = document.querySelector(selector);
        const point = path.parentNode.querySelector("circle");
        point.removeAttribute("transform");
        return {
            path,
            point,
            shear: path.parentNode.transform.baseVal.getItem(0).matrix.b,
            ry: path.ry.baseVal.value
        };
    });
    const hero = profile.querySelector(".scene");
    const sections = [...document.querySelectorAll("main .block")];
    const landing = document.querySelector(".landing");
    const [planet, satellite, second] = models;
    const clamp = value => Math.max(0, Math.min(1, value));
    function ease(value) {
        const t = clamp(value);
        return t * t * (3 - 2 * t);
    }
    const mix = (a, b, t) => a + (b - a) * t;
    let scrollOffset = 0;
    let passSize, sunrise;
    let viewportWidth, viewportHeight, heroLeft, heroTop, flight, arrival, gutter, end;
    const borders = [];
    const controls = [...profile.querySelectorAll(".intro > *, .scene-footer > *")];
    const introCount = profile.querySelectorAll(".intro > *").length;
    let protectedAreas = [], controlBounds = [];
    function heroOrbit(index, angle) {
        const { rx, ry, shear, point } = orbits[index - 1];
        const u = rx * Math.cos(angle);
        const v = ry * Math.sin(angle);
        // Lift the approaching wing over the corner of the name on wide screens.
        const ascension = Math.max(0, -Math.sin(angle));
        const approach = Math.max(0, (index === 1 ? -1 : 1) * Math.cos(angle));
        const clearance = width <= 760 ? 32 * ascension
            : -height * .13 * ascension * approach * (index === 1 ? 1.65 : 1);
        const x = width * (800 + u) / 1600;
        const y = height * (400 + v + shear * u) / 900 + clearance;
        if (flight === 0) {
            const px = (rx * Math.cos(angle + 1.1)).toFixed(1);
            const py = (ry * Math.sin(angle + 1.1)).toFixed(1);
            point.style.transform = `translate3d(${px}px,${py}px,0)`;
        }
        const size = positions[index];
        const perspective = .53 + .65 * Math.abs(Math.sin(angle));
        // Reduce apparent size near the title and controls on compact screens.
        const projected = Math.min(size, size * perspective, 2.35 * y);
        let diameter = projected;
        for (const rect of protectedAreas) {
            const dx = Math.max(0, rect.left - heroLeft - x, heroLeft + x - rect.right);
            const dy = Math.max(0, rect.top - heroTop - y, heroTop + y - rect.bottom);
            diameter = Math.min(diameter, 2.15 * Math.max(0, Math.hypot(dx, dy) - 5));
        }
        // The diagonal solar wing clears the upper right corner of the heading.
        if (width > 760) {
            const upperRight = index === 1 ? ease((x / width - .68) * 8) : 0;
            diameter = Math.max(diameter, projected * mix(.26, 1, upperRight));
        }
        return { x: heroLeft + x, y: heroTop + y, size: diameter };
    }

    let docScrollHeight = 1, globeOffsetTop = 0;
    const labelPads = [60, 60];
    function measureLabelPads() {
        const mobile = width <= 760;
        labels.forEach((label, i) => {
            const w = label.firstElementChild?.offsetWidth || 0;
            labelPads[i] = w ? w / 2 + 8 : (mobile ? 48 : 64);
        });
    }

    // Calm, steady margin cruising while reading: anchored comfortably near the
    // content column on ultrawide monitors and clear of the right scroll ruler.
    function flyBy(index) {
        const side = index === 1 ? 1 : -1;
        const scrollRatio = clamp(scrollOffset / docScrollHeight);
        const baseY = viewportHeight * (index === 1 ? .54 : .44);
        const drift = (scrollRatio - .5) * viewportHeight * (index === 1 ? -.14 : .14);
        const float = Math.sin(elapsed * .35 + index * 2.1) * 7;
        const marginPad = side > 0 && viewportWidth >= 1200 ? 170 : 112;
        const distFromContent = Math.min(200, gutter * .46);
        const fromEdge = gutter > 260
            ? Math.max(marginPad, gutter - distFromContent)
            : Math.min(116, Math.max(54, gutter * .56));
        const edgeSize = width <= 760 ? 0 : Math.min(144, gutter * 1.18);
        return {
            x: viewportWidth / 2 + side * (viewportWidth / 2 - fromEdge),
            y: Math.max(150, Math.min(viewportHeight - 170, baseY + drift + float)),
            bank: flight * (1 - arrival) * .85,
            size: edgeSize * (index === 1 ? 1 : .92)
        };
    }

    // Track a point on each instrument bus in model coordinates, including user rotation.
    const labels = [...profile.querySelectorAll(".mission")];
    const lastLabelVec = [{ dx: NaN, dy: NaN }, { dx: NaN, dy: NaN }];
    const bus = [new Vector3(-.292, .139, .095), new Vector3(.382, -.105, -.04)];
    const pin = new Vector3();
    function labelSatellite(index, model, size, inOrbit) {
        const label = labels[index - 1];
        pin.copy(bus[index - 1]).multiplyScalar(size).applyQuaternion(model.quaternion).add(model.position);
        const x = pin.x;
        const y = viewportHeight - pin.y;
        const hidden = (paused && heroTop + height <= 0) || size < 49
            || y < 74 || y > viewportHeight - 14 || x < 5 || x > viewportWidth - 5
            || (inOrbit && model.position.z < 0 && Math.hypot(x - end.x, y - end.y) < end.size * .5);
        if (hidden) {
            if (!label.hidden) label.hidden = true;
            return;
        }
        const mobile = width <= 760;
        const cruising = flight > .5 && !inOrbit;
        const side = index === 1 ? -1 : 1;
        const above = inOrbit ? y < end.y : y < heroTop + height * .42;
        const pad = labelPads[index - 1] || (mobile ? 48 : 64);
        let dx = side * Math.max(pad + 12, size * (mobile ? .4 : .25));
        let dy = (above ? -1 : 1) * Math.max(38, Math.min(89, size * .32));
        if (cruising) {
            const margin = Math.min(model.position.x, viewportWidth - model.position.x);
            if (margin < gutter + 12) {
                if (gutter < pad * 2 + 8) {
                    label.hidden = true;
                    return;
                }
                dx = model.position.x - x;
                dy = viewportHeight - model.position.y - y + size * .53 + 15;
            } else {
                dx = (x > viewportWidth * .5 ? -1 : 1) * (size * .55 + 40);
                dy = index === 1 ? 18 : (mobile ? 5 : -18);
            }
        }
        dx = Math.min(viewportWidth - x - pad, Math.max(pad - x, dx));
        dy = Math.min(viewportHeight - 19 - y, Math.max(85 - y, dy));
        // Reserve the entire leader and nameplate while the introduction is visible.
        const obstructed = () => protectedAreas.some(rect =>
            Math.max(x, x + dx + pad) > rect.left && Math.min(x, x + dx - pad) < rect.right
            && Math.max(y, y + dy + 17) > rect.top && Math.min(y, y + dy - 17) < rect.bottom);
        if (obstructed()) {
            dx = Math.min(viewportWidth - x - pad, Math.max(pad - x, -dx));
        }
        if (obstructed()) {
            label.hidden = true;
            return;
        }
        if (label.hidden) label.hidden = false;
        label.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
        const prevVec = lastLabelVec[index - 1];
        if (Math.abs(dx - prevVec.dx) > .5 || Math.abs(dy - prevVec.dy) > .5) {
            prevVec.dx = dx;
            prevVec.dy = dy;
            label.style.setProperty("--leader", Math.hypot(dx, dy).toFixed(1));
            label.style.setProperty("--angle", Math.atan2(dy, dx).toFixed(4) + "rad");
            label.style.setProperty("--dx", dx.toFixed(1) + "px");
            label.style.setProperty("--dy", dy.toFixed(1) + "px");
        }
    }

    // The camera looks along -Z. Sentinel's aperture points along its local -Y,
    // so pitch it toward the viewer before applying the small independent turns.
    const attitudes = [
        { pitch: 0, roll: -.21, speed: .24 },
        { pitch: -Math.PI / 2, roll: .49, speed: -.20 }
    ];
    function placeSatellite(index, angle, travel) {
        const model = models[index];
        const { pitch, roll, speed } = attitudes[index - 1];
        const turn = elapsed * speed + travel * .72;
        model.rotation.set(
            pitch + angles[index].x - .16 * Math.sin(turn * .83),
            angles[index].y + .24 * Math.sin(turn),
            roll + .105 * Math.sin(turn * 1.17),
            "ZYX"
        );
        const start = heroOrbit(index, angle);
        let x = start.x, y = start.y, size = start.size;
        const a = angle + (paused ? 0 : scrollOffset * .00043);
        if (flight > 0) {
            const cruise = flyBy(index);
            // Turn the long solar wings along the margins as the craft get closer.
            model.rotation.z += cruise.bank * (index === 1 ? -.78 : .78);
            const finishX = end.x + end.size * .67 * Math.cos(a);
            const finishY = end.y + end.size * (.32 * Math.sin(a) - .18 * Math.cos(a));
            const mobile = width <= 760;
            const across = mobile ? ease((arrival - .5) * 2) : ease((arrival - .2) / .4);
            const descent = mobile ? ease(arrival * 2) : ease((arrival - .6) / .4);
            const approach = mobile ? cruise.y : mix(cruise.y, borders.at(-1), ease(arrival * 5));
            x = mix(mix(start.x, cruise.x, flight), finishX, across);
            y = mix(start.y, mix(approach, finishY, descent), flight);
            size = mix(mix(start.size, cruise.size, flight), end.size * (index === 1 ? .42 : .28),
                Math.min(across, descent));
        }
        model.scale.setScalar(size);
        // The far half of the final orbit passes behind the planet.
        model.position.set(x, viewportHeight - y, arrival === 1 && Math.sin(a) < 0 ? -1200 : 1200);
        labelSatellite(index, model, size, arrival > .85);
        const scale = size / positions[index];
        mounts[index].style.setProperty("--position",
            `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`);
    }

    function draw() {
        const travel = paused ? 0 : scrollOffset / height;
        const orbit = elapsed * (2 * Math.PI / 144) + progress * Math.PI * .34;
        const mobile = width <= 760;
        placeSatellite(1, (mobile ? -1.32 : -.61) + orbit, travel);
        placeSatellite(2, (mobile ? 2.02 : 2.53) + orbit, travel);
        updateClock();
        const opening = heroTop + height > 0;
        // Put the region halfway down the visible cap, then center the same
        // region on the complete globe at Contact. Drag remains additive.
        const tilt = opening ? framing * (1 - progress * .65) : 0;
        const pan = opening ? progress * .85 : (1 - ease(arrival)) * .85;
        planet.rotation.set(view.latitude - tilt + angles[0].x,
            -Math.PI / 2 - view.longitude + angles[0].y + pan + .055 * Math.sin(elapsed * .065),
            -.15 * progress, "ZXY");
        planet.material.uniforms.time.value = elapsed;
        planet.material.uniforms.sunrise.value = opening ? 0 : sunrise;
        sun.visible = !opening && end.y - end.size < viewportHeight && end.y + end.size > 0;
        if (sun.visible) {
            if (!sunMesh) {
                sunMesh = buildSun();
                sun.add(sunMesh);
            }
            const distance = end.size * mix(.35, .513, sunrise);
            sun.scale.setScalar(end.size * .111);
            sun.position.set(end.x - .42 * distance, viewportHeight - end.y + .908 * distance, -2000);
            sunMesh.rotation.y = elapsed * .048;
            sunMesh.material.uniforms.time.value = elapsed;
        }
        planet.visible = opening || end.y - end.size / 2 < viewportHeight;
        planet.material.uniforms.horizon.value = opening
            ? Math.max(0, viewportHeight - heroTop - height) * renderer.getPixelRatio() : 0;
        if (!opening) {
            planet.scale.setScalar(end.size / 2);
            planet.position.set(end.x, viewportHeight - end.y, 0);
        }
        satellite.visible = !paused || opening;
        second.visible = satellite.visible;
        const orbitY = planet.position.y;
        if (inspecting && inspector) inspector.frame();
        renderer.render(scene, camera);
        planet.position.y = orbitY;
    }
    let heroDocTop = 0, landingDocX = 0, landingDocY = 0, landingSize = 0;
    const sectionDocTops = [];
    function scrollScene() {
        scrollOffset = window.scrollY;
        heroTop = heroDocTop - scrollOffset;
        end = { x: landingDocX, y: landingDocY - scrollOffset, size: landingSize };
        for (let i = 0; i < sectionDocTops.length; i++) borders[i] = sectionDocTops[i] - scrollOffset;
        progress = paused ? 0 : ease(scrollOffset / height);
        flight = ease((progress - .38) / .55);
        arrival = width <= 760
            ? clamp((viewportHeight - end.y + end.size * .4) / end.size)
            : clamp((viewportHeight - borders.at(-1)) / Math.min(490, viewportHeight * .74));
        sunrise = paused ? 1 : ease((viewportHeight - end.y + end.size * .5) / end.size);
        // On scroll use the untransformed control boxes recorded at resize.
        const lift = height * progress * .24;
        protectedAreas = progress < .4 ? controlBounds.map(({left,right,top,bottom}, i) => {
            const offset = heroTop - (i < introCount ? lift : 0);
            return { left, right, top: top + offset, bottom: bottom + offset };
        }) : [];
        // Lift the horizon once the introductory controls have cleared it.
        const rise = height * .32 * ease((progress - .22) / .78);
        const zoom = 1 + .43 * progress;
        const radius = positions[0] * zoom / 2;
        planet.scale.setScalar(radius);
        planet.position.set(heroLeft + width / 2, viewportHeight - heroTop - globeOffsetTop + rise - radius, 0);
        mounts[0].style.setProperty("--rise", -rise + "px");
        mounts[0].style.setProperty("--zoom", zoom);
        profile.style.setProperty("--lift", lift + "px");
        profile.style.setProperty("--visibility", Math.max(0, 1 - progress * 2.5));
        profile.classList.toggle("departed", progress >= .4);
        profile.classList.toggle("in-flight", heroTop + height < 110);
    }
    let lastLayoutKey = "";
    function resize(force = false) {
        if (reduce.matches || contextLost || !canvas.clientWidth || !canvas.clientHeight) return;
        const nextW = hero.clientWidth, nextH = hero.clientHeight;
        const nextVW = canvas.clientWidth, nextVH = canvas.clientHeight;
        const nextDocH = document.documentElement.scrollHeight;
        const layoutKey = `${nextW}:${nextH}:${nextVW}:${nextVH}:${nextDocH}`;
        if (!force && layoutKey === lastLayoutKey) return;
        lastLayoutKey = layoutKey;
        width = nextW;
        height = nextH;
        passSize = Math.min(154, Math.max(90, width * .12),
            parseFloat(getComputedStyle(sections[0]).paddingBottom) * 1.56);
        const widthBefore = viewportWidth, heightBefore = viewportHeight;
        viewportWidth = nextVW;
        viewportHeight = nextVH;
        const area = Math.max(1, viewportWidth * viewportHeight);
        const ratio = software
            ? Math.min(1, Math.sqrt(pixels / area))
            : Math.min(devicePixelRatio, 1.5, Math.max(1, Math.sqrt(pixels / area)));
        if (viewportWidth !== widthBefore || viewportHeight !== heightBefore || renderer.getPixelRatio() !== ratio) {
            renderer.setDrawingBufferSize(viewportWidth, viewportHeight, ratio);
        }
        camera.right = viewportWidth;
        camera.left = camera.bottom = 0;
        camera.top = viewportHeight;
        camera.updateProjectionMatrix();
        const sy = window.scrollY;
        const heroRect = hero.getBoundingClientRect();
        heroDocTop = heroRect.top + sy;
        heroLeft = heroRect.left;
        const landingRect = landing.getBoundingClientRect();
        landingDocX = landingRect.left + landingRect.width / 2;
        landingDocY = landingRect.top + sy + landingRect.height / 2;
        landingSize = landingRect.width;
        sections.forEach((section, i) => sectionDocTops[i] = section.getBoundingClientRect().top + sy);
        gutter = sections[0].getBoundingClientRect().left;
        docScrollHeight = Math.max(1, nextDocH - viewportHeight);
        globeOffsetTop = mounts[0].offsetTop;
        mounts.forEach((mount, i) => positions[i] = mount.offsetWidth);
        const cap = Math.min(height, viewportHeight - profile.offsetTop) - globeOffsetTop;
        framing = Math.asin(clamp(1 - cap / positions[0]));
        measureLabelPads();
        const lift = parseFloat(profile.style.getPropertyValue("--lift")) || 0;
        controlBounds = controls.map((el, i) => {
            const rect = el.getBoundingClientRect();
            const offset = heroRect.top - (i < introCount ? lift : 0);
            return { left: rect.left, right: rect.right, top: rect.top - offset, bottom: rect.bottom - offset };
        });
        orbits.forEach(({path}, i) => {
            const rx = (width <= 760 ? 814 : 668) + i * 30;
            orbits[i].rx = rx;
            path.setAttribute("rx", rx);
        });
        scrollScene();
        draw();
    }
    let scrolled = false;
    window.addEventListener("scroll", () => {
        if (contextLost) return;
        if (paused && !reduce.matches) {
            scrollScene();
            draw();
        } else scrolled = true;
    }, { passive: true });
    function tick(now) {
        frame = requestAnimationFrame(tick);
        const moving = scrolled || window.scrollY !== scrollOffset;
        const idle = flight === 1 && arrival === 0;
        if (!moving && (now - last < (idle ? 65 : 15) || (idle && width <= 760))) return;
        if (moving) {
            scrollScene();
            scrolled = false;
        }
        if (labels.some(label => label.matches(":hover, :focus-within"))) {
            last = now;
            if (!moving) return;
        } else {
            elapsed += Math.min(0.1, (now - last) / 1000);
        }
        last = now;
        draw();
    }
    function resetLabels() {
        for (const label of labels) {
            label.hidden = false;
            label.removeAttribute("style");
        }
    }
    function update() {
        cancelAnimationFrame(frame);
        if (contextLost) return;
        if (visible && !paused && !inspecting && !document.hidden && !reduce.matches) {
            scrolled = true;
            frame = requestAnimationFrame(tick);
        }
        if (reduce.matches) {
            profile.classList.remove("departed", "in-flight");
            resetLabels();
        }
        profile.classList.toggle("paused", paused);
        pause.hidden = reduce.matches;
        canvas.hidden = reduce.matches;
    }
    canvas.hidden = false;
    profile.classList.add("discover");
    canvas.classList.add("ready");
    resize(true);
    const observer = new ResizeObserver(() => resize(false));
    [canvas, hero, sections[0], landing].forEach(el => observer.observe(el));
    document.querySelector("header select")?.addEventListener("change", () => requestAnimationFrame(() => resize(true)));
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        update();
    }).observe(canvas);
    pause.addEventListener("click", () => {
        paused = !paused;
        pause.setAttribute("aria-pressed", String(paused));
        update();
    });
    const links = labels.map(label => label.querySelector("a"));
    // Lazy-initialize the 3D inspector on first click instead of allocating at startup.
    let inspector = null;
    let pending = 0;
    async function openInspector(index) {
        const request = ++pending;
        if (!inspector) {
            profile.setAttribute("aria-busy", "true");
            let createInspector;
            try {
                ({ createInspector } = await import("./inspector.js"));
            } catch {
                if (request === pending) location.assign(links[index].href);
                return;
            } finally {
                profile.removeAttribute("aria-busy");
            }
            if (request !== pending || reduce.matches || contextLost) return;
            inspector = createInspector({
                links, scene, camera, renderer, models, sun, draw,
                onOpenChange(open) {
                    inspecting = open;
                    if (open && profile.classList.contains("discover")) {
                        profile.classList.remove("discover");
                        measureLabelPads();
                    }
                    update();
                    if (!open) resize(true);
                }
            });
        }
        inspector.open(index);
    }
    document.querySelector("header").addEventListener("click", () => pending++);
    document.addEventListener("keydown", event => {
        if (event.key === "Escape") pending++;
    });
    // Pre-compile the 3D Sun mesh during browser idle time so scrolling to #contact never drops a frame.
    const idleWarmup = window.requestIdleCallback || (fn => setTimeout(fn, 1400));
    idleWarmup(() => {
        if (contextLost || sunMesh) return;
        sunMesh = buildSun();
        sun.add(sunMesh);
        if (renderer.compileAsync) renderer.compileAsync(sunMesh, camera, scene).catch(() => {});
    });
    links.forEach((link, index) => {
        link.setAttribute("aria-controls", "inspector");
        link.setAttribute("aria-expanded", "false");
        link.addEventListener("click", event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || reduce.matches || contextLost) return;
            event.preventDefault();
            openInspector(index);
        });
    });
    [...mounts, landing].forEach((mount, index) => {
        const i = mount === landing ? 0 : index;
        let press;
        mount.addEventListener("pointerdown", event => {
            if (!event.isPrimary || event.button !== 0 || reduce.matches || contextLost) return;
            press = { x: event.clientX, y: event.clientY, moved: false };
            mount.setPointerCapture(event.pointerId);
        });
        mount.addEventListener("pointermove", event => {
            if (!press || !mount.hasPointerCapture(event.pointerId)) return;
            const dx = event.clientX - press.x, dy = event.clientY - press.y;
            if (!press.moved && Math.hypot(dx, dy) < 6) return;
            press = { x: event.clientX, y: event.clientY, moved: true };
            angles[i].y += dx * .008;
            angles[i].x += dy * .008;
            draw();
        });
        mount.addEventListener("pointercancel", () => press = null);
        mount.addEventListener("pointerup", event => {
            if (!press || !event.isPrimary) return;
            const tap = !press.moved;
            press = null;
            if (i && tap) openInspector(i - 1);
        });
        mount.addEventListener("dblclick", () => {
            angles[i] = { x: 0, y: 0 };
            draw();
        });
    });
    canvas.addEventListener("webglcontextlost", () => {
        contextLost = true;
        inspector?.close(true);
        update();
        profile.classList.remove("departed", "in-flight", "discover");
        observer.disconnect();
        resetLabels();
        canvas.hidden = pause.hidden = true;
        canvas.classList.remove("ready");
    });
    document.addEventListener("visibilitychange", update);
    reduce.addEventListener("change", () => {
        if (reduce.matches) inspector?.close(true);
        update();
        if (!reduce.matches) resize(true);
    });
    update();
}
