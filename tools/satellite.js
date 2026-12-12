import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
    Color, DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, ShaderMaterial,
    SphereGeometry, RepeatWrapping, TextureLoader, Scene, Vector3, WebGLRenderer
} from "three";

async function buildEarth() {
    const loader = new TextureLoader();
    const [surface, weather] = await Promise.all([
        loader.loadAsync(new URL("./earth.webp", import.meta.url).href),
        loader.loadAsync(new URL("./clouds.webp", import.meta.url).href)
    ]);
    surface.wrapS = weather.wrapS = RepeatWrapping;
    const material = new ShaderMaterial({
        uniforms: {
            surface: { value: surface }, weather: { value: weather },
            time: { value: 0 }, horizon: { value: 0 }
        },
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
            uniform sampler2D surface;
            uniform sampler2D weather;
            uniform float time;
            uniform float horizon;
            void main() {
                if (gl_FragCoord.y < horizon) discard;
                vec3 normal = normalize(n);
                vec3 light = normalize(vec3(-.54, .74, .65));
                float sun = max(0., dot(normal, light));
                float daylight = smoothstep(-.16, .24, dot(normal, light));
                vec3 color = texture2D(surface, coord).rgb;
                vec2 wind = coord - vec2(time * .00018, 0.);
                float cloud = texture2D(weather, wind).r;
                float shadow = texture2D(weather, wind + vec2(-.0009, .0014)).r;
                color *= 1.17 - .36 * shadow;
                color = mix(color, vec3(.99, .995, 1.), smoothstep(.02, .94, cloud));
                color *= .17 + daylight * (.35 + .57 * sqrt(sun));
                // Atmospheric scattering brightens the long sight lines at the limb.
                float air = 1. - clamp(normal.z, 0., 1.);
                color += vec3(.018, .067, .15) * (.2 + .8 * daylight);
                color = mix(color, vec3(.25, .53, .9), pow(air, 2.6) * (.26 + .65 * daylight));
                color += vec3(.47, .59, .66) * pow(air, 10.) * (.35 + .65 * daylight);
                gl_FragColor = vec4(color, 1.);
            }`
    });
    return new Mesh(new SphereGeometry(1, 112, 64), material);
}

export async function start(canvas, context, pause) {
    const renderer = new WebGLRenderer({ canvas, context, alpha: true });
    // Keep software rasterizers and high-density displays within a pixel budget.
    const info = context.getExtension("WEBGL_debug_renderer_info");
    const software = info && /swiftshader|llvmpipe|software/i.test(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
    const pixels = software ? 480000 : 2400000;
    const scene = new Scene();
    const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 10000);
    camera.position.z = 5000;
    const [earth, landsat, sentinel, aqua] = await Promise.all([
        buildEarth(),
        new GLTFLoader().loadAsync(new URL("./landsat.glb", import.meta.url).href),
        new GLTFLoader().loadAsync(new URL("./sentinel-2.glb", import.meta.url).href),
        new GLTFLoader().loadAsync(new URL("./aqua.glb", import.meta.url).href)
    ]);
    const models = [earth, landsat.scene, sentinel.scene, aqua.scene];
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

    let contextLost = false;
    let elapsed = 0, last = 0, frame = 0, visible = false, paused = false;
    let width, height, progress = 0;
    const profile = document.querySelector("#profile");
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const orbits = ["#landsat-orbit", "#sentinel-orbit"].map(selector => {
        const path = document.querySelector(selector);
        return {
            path,
            point: path.parentNode.querySelector("circle"),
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
    let handoff = 0, scrollOffset = 0;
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
            point.setAttribute("transform", `translate(${rx * Math.cos(angle + 1.1)} ${ry * Math.sin(angle + 1.1)})`);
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

    // Transit from margin to margin only in the whitespace between sections.
    // The two craft pass at different scroll positions to avoid crossing each other.
    function flyBy(index) {
        const side = index === 1 ? 1 : -1;
        const center = viewportHeight * (index === 1 ? .43 : .65);
        const span = Math.min(470, viewportHeight * .48);
        let direction = side;
        let y = center + Math.sin(elapsed * .12 + index) * 16;
        let scale = 0;
        // Each vehicle crosses at alternating dividers for a slower, longer pass.
        for (let i = index; i < borders.length - 1; i += 2) {
            const border = borders[i];
            if (border < center - span) {
                direction *= -1;
                continue;
            }
            if (border <= center + span) {
                const t = (center + span - border) / (2 * span);
                direction *= Math.cos(t * Math.PI);
                scale = Math.sin(t * Math.PI);
                const lift = Math.sin(t * Math.PI * 2) * Math.min(24, width * .02);
                y = mix(y, border + lift, ease(scale * 3.6));
            }
            break;
        }
        const offset = Math.min(90, gutter / 2);
        const edgeSize = width <= 760 ? 0 : Math.min(90, gutter * .93);
        const passSize = Math.min(154, Math.max(106, width * .12));
        return {
            x: viewportWidth / 2 + direction * (viewportWidth / 2 - offset),
            y,
            size: mix(edgeSize, passSize, scale) * (index === 1 ? 1 : .77)
        };
    }

    // Track a point on each instrument bus in model coordinates, including user rotation.
    const labels = [...profile.querySelectorAll(".mission")];
    const bus = [new Vector3(-.25, .085, 0), new Vector3(.308, -.037, .008), new Vector3(.26, .21, 0)];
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
        const pad = index === 3 ? (mobile ? 28 : 35) : (mobile ? 46 : 57);
        let dx = side * Math.max(pad + 12, size * (mobile ? .4 : .25));
        let dy = (above ? -1 : 1) * Math.max(38, Math.min(89, size * .32));
        if (cruising) {
            const margin = Math.min(x, viewportWidth - x);
            if (margin < gutter + 12) {
                if (gutter < pad * 2) {
                    label.hidden = true;
                    return;
                }
                dx = 0;
                dy = size * .53 + 15;
            } else {
                dx = (x > viewportWidth * .5 ? -1 : 1) * (size * .55 + 40);
                dy = -12;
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
        label.style.transform = `translate(${x}px,${y}px)`;
        label.style.setProperty("--leader", Math.hypot(dx, dy));
        label.style.setProperty("--angle", Math.atan2(dy, dx) + "rad");
        label.style.setProperty("--dx", dx + "px");
        label.style.setProperty("--dy", dy + "px");
    }

    function placeSatellite(index, angle) {
        // Aqua takes over the second path at the edge of the screen.
        const vehicle = index === 2 && handoff > .5 ? 3 : index;
        const model = models[vehicle];
        const start = heroOrbit(index, angle);
        const cruise = flyBy(index);
        const a = angle + (paused ? 0 : scrollOffset * .00043);
        const finishX = end.x + end.size * .67 * Math.cos(a);
        const finishY = end.y + end.size * (.32 * Math.sin(a) - .18 * Math.cos(a));
        // Follow the last divider before turning into the final orbit.
        const mobile = width <= 760;
        const across = mobile ? ease((arrival - .5) * 2) : ease(arrival * 1.8);
        const descent = mobile ? ease(arrival * 2) : ease((arrival - .56) / .44);
        const approach = mobile ? cruise.y : mix(cruise.y, borders.at(-1), ease(arrival * 5));
        const x = mix(mix(start.x, cruise.x, flight), finishX, across);
        const y = mix(start.y, mix(approach, finishY, descent), flight);
        const size = mix(mix(start.size, cruise.size, flight), end.size * (index === 1 ? .42 : .28),
            Math.min(across, descent)) * (index === 2 ? Math.abs(1 - 2 * handoff) : 1);
        model.scale.setScalar(size);
        // The far half of the final orbit passes behind the planet.
        model.position.set(x, viewportHeight - y, arrival === 1 && Math.sin(a) < 0 ? -1200 : 1200);
        labelSatellite(vehicle, model, size, arrival > .85);
        const scale = size / positions[index];
        mounts[index].style.setProperty("--position",
            `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale})`);
    }

    function draw() {
        const travel = paused ? 0 : scrollOffset / height;
        const phase = elapsed * .05 + travel * .78;
        const orbit = elapsed * (2 * Math.PI / 144) + progress * Math.PI * .34;
        const mobile = width <= 760;
        satellite.rotation.set(-.32 + .13 * Math.sin(phase) + angles[1].x,
            .54 + .21 * Math.sin(phase * .72) + angles[1].y,
            -.12 + .15 * Math.sin(phase * 1.3), "ZXY");
        second.rotation.set(.48 + .12 * Math.cos(phase) + angles[2].x,
            -.45 + .18 * Math.sin(phase) + angles[2].y, .82 + .13 * Math.sin(phase * .62), "ZXY");
        aqua.scene.rotation.set(.19 + .15 * Math.cos(phase) + angles[2].x,
            -.53 + .22 * Math.sin(phase) + angles[2].y, .5 + phase * .32, "ZXY");
        const inactive = labels[handoff > .5 ? 1 : 2];
        if (!inactive.hidden) inactive.hidden = true;
        placeSatellite(1, (mobile ? -1.32 : -.61) + orbit);
        placeSatellite(2, (mobile ? 2.02 : 2.53) + orbit);
        planet.rotation.set(-.24 + angles[0].x + .57 * progress,
            -1.82 + angles[0].y + .009 * elapsed + travel * .85, -.15 - .17 * progress, "ZXY");
        planet.material.uniforms.time.value = elapsed;
        const opening = heroTop + height > 0;
        planet.visible = opening || end.y - end.size / 2 < viewportHeight;
        planet.material.uniforms.horizon.value = opening
            ? Math.max(0, viewportHeight - heroTop - height) * renderer.getPixelRatio() : 0;
        if (!opening) {
            planet.scale.setScalar(end.size / 2);
            planet.position.set(end.x, viewportHeight - end.y, 0);
        }
        satellite.visible = !paused || opening;
        second.visible = satellite.visible && handoff <= .5;
        aqua.scene.visible = satellite.visible && handoff > .5;
        renderer.render(scene, camera);
    }
    function scrollScene() {
        scrollOffset = window.scrollY;
        const rect = hero.getBoundingClientRect();
        heroTop = rect.top;
        heroLeft = rect.left;
        const landingRect = landing.getBoundingClientRect();
        end = { x: landingRect.left + landingRect.width / 2,
            y: landingRect.top + landingRect.height / 2, size: landingRect.width };
        sections.forEach((section, i) => borders[i] = section.getBoundingClientRect().top);
        gutter = sections[0].getBoundingClientRect().left;
        progress = paused ? 0 : clamp(scrollOffset / height);
        flight = ease((progress - .38) / .55);
        handoff = ease((progress - .78) / .22) * ease((borders.at(-1) - viewportHeight * .85) / 180);
        arrival = width <= 760
            ? clamp((viewportHeight - end.y + end.size * .4) / end.size)
            : clamp((viewportHeight - borders.at(-1)) / Math.min(490, viewportHeight * .74));
        // On scroll use the untransformed control boxes recorded at resize.
        const lift = height * progress * .24;
        protectedAreas = progress < .4 ? controlBounds.map(({left,right,top,bottom}, i) => {
            const offset = heroTop - (i < introCount ? lift : 0);
            return { left, right, top: top + offset, bottom: bottom + offset };
        }) : [];
        const rise = height * .32 * progress;
        const zoom = 1 + .43 * progress;
        const radius = positions[0] * zoom / 2;
        planet.scale.setScalar(radius);
        planet.position.set(heroLeft + width / 2, viewportHeight - heroTop - mounts[0].offsetTop + rise - radius, 0);
        mounts[0].style.setProperty("--rise", -rise + "px");
        mounts[0].style.setProperty("--zoom", zoom);
        profile.style.setProperty("--lift", lift + "px");
        profile.style.setProperty("--visibility", Math.max(0, 1 - progress * 2.5));
        profile.classList.toggle("departed", progress >= .4);
        profile.classList.toggle("in-flight", heroTop + height < 110);

    }
    function resize() {
        if (reduce.matches || contextLost || !canvas.clientWidth || !canvas.clientHeight) return;
        width = hero.clientWidth;
        height = hero.clientHeight;
        const widthBefore = viewportWidth, heightBefore = viewportHeight;
        viewportWidth = canvas.clientWidth;
        viewportHeight = canvas.clientHeight;
        const ratio = Math.min(devicePixelRatio, 1.75, Math.sqrt(pixels / (viewportWidth * viewportHeight)));
        if (viewportWidth !== widthBefore || viewportHeight !== heightBefore || renderer.getPixelRatio() !== ratio) {
            renderer.setDrawingBufferSize(viewportWidth, viewportHeight, ratio);
        }
        camera.right = viewportWidth;
        camera.left = camera.bottom = 0;
        camera.top = viewportHeight;
        camera.updateProjectionMatrix();
        mounts.forEach((mount, i) => positions[i] = mount.offsetWidth);
        const top = hero.getBoundingClientRect().top;
        const lift = parseFloat(profile.style.getPropertyValue("--lift")) || 0;
        controlBounds = controls.map((el, i) => {
            const rect = el.getBoundingClientRect();
            const offset = top - (i < introCount ? lift : 0);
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
        const idle = flight === 1 && arrival === 0;
        if (!scrolled && (now - last < (idle ? 65 : 15) || (idle && width <= 760))) return;
        const moved = scrolled;
        if (scrolled) {
            scrollScene();
            scrolled = false;
        }
        if (labels.some(label => label.matches(":hover, :focus-within"))) {
            last = now;
            if (!moved) return;
        } else {
            elapsed += Math.min(0.1, (now - last) / 1000);
        }
        last = now;
        draw();
    }
    function resetLabels() {
        for (const label of labels) {
            label.hidden = label.classList.contains("aqua");
            label.removeAttribute("style");
        }
    }
    function update() {
        cancelAnimationFrame(frame);
        if (contextLost) return;
        if (visible && !paused && !document.hidden && !reduce.matches) {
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
    resize();
    const observer = new ResizeObserver(resize);
    [canvas, hero, ...mounts, ...controls, ...sections].forEach(el => observer.observe(el));
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        update();
    }).observe(canvas);
    pause.addEventListener("click", () => {
        paused = !paused;
        pause.setAttribute("aria-pressed", String(paused));
        update();
    });
    [...mounts, landing].forEach((mount, index) => {
        const i = mount === landing ? 0 : index;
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
        contextLost = true;
        update();
        profile.classList.remove("departed", "in-flight");
        observer.disconnect();
        resetLabels();
        canvas.hidden = pause.hidden = true;
        canvas.classList.remove("ready");
    });
    document.addEventListener("visibilitychange", update);
    reduce.addEventListener("change", () => {
        update();
        if (!reduce.matches) resize();
    });
    update();
    canvas.classList.add("ready");
}
