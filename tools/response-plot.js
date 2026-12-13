import {
    BoxGeometry, BufferAttribute, BufferGeometry, Color, DataTexture, Group,
    LinearFilter, Line, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
    ShaderMaterial, SphereGeometry, Uint16BufferAttribute
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Continuous display palette: physical visible approximation (380-740 nm)
// transitioning seamlessly into false-colour NIR, SWIR, and Thermal IR.
const visibleStops = [
    [380, 0x9b30ff], [415, 0x6724de], [440, 0x2618c9], [465, 0x0b52ff],
    [490, 0x04c9ff], [505, 0x00ece4], [525, 0x08be64], [542, 0x66d812],
    [568, 0xf5fa00], [590, 0xffca00], [615, 0xff7400], [648, 0xff2808],
    [695, 0xff0916], [740, 0xcf0828]
];
const irStops = [
    [740, 0xcf0828], [790, 0xe82e6b], [865, 0xc458ff], [945, 0x5c68ff],
    [1150, 0x0892d6], [1380, 0x16e9d8], [1610, 0xe2ce46], [1950, 0xff853a],
    [2450, 0xc51e74]
];
const thermalStops = [
    [10000, 0x5324a6], [10650, 0x9c217d], [11250, 0xde3557],
    [12000, 0xff8218], [12900, 0xfff0a6]
];

function lerpStops(stops, nm) {
    const i = stops.findIndex(([limit]) => nm <= limit);
    if (i < 0) return new Color(stops.at(-1)[1]);
    if (!i) return new Color(stops[0][1]);
    const [a, c0] = stops[i - 1], [b, c1] = stops[i];
    return new Color(c0).lerp(new Color(c1), (nm - a) / (b - a));
}

export function wavelengthColor(nm) {
    if (nm <= 740) return lerpStops(visibleStops, nm);
    if (nm <= 3000) return lerpStops(irStops, nm);
    return lerpStops(thermalStops, nm);
}

export function sensitivity(curve, nm) {
    const i = (nm - curve.start) / curve.step;
    if (i < 0 || i > curve.samples.length - 1) return 0;
    const a = Math.floor(i), b = Math.min(curve.samples.length - 1, a + 1);
    return curve.samples[a] + (i - a) * (curve.samples[b] - curve.samples[a]);
}

// A continuous spectrum across all faces of a bevelled solid.
// The GPU shader pans smoothly through the full [0, 1] electromagnetic ribbon
// using uniforms (viewStart, viewSpan) without re-uploading the palette texture.
export function responsePlot(scene) {
    const group = new Group();
    const TEX_W = 2048;
    const texels = new Uint8Array(TEX_W * 4);
    const palette = new DataTexture(texels, TEX_W, 1);
    palette.magFilter = palette.minFilter = LinearFilter;
    const surface = new ShaderMaterial({
        uniforms: {
            palette: { value: palette },
            viewStart: { value: 0 },
            viewSpan: { value: .45 },
            cursor: { value: .5 },
            time: { value: 0 },
            thermalBreak: { value: -1 }
        },
        vertexShader: `
            varying vec3 p, n;
            void main(){
                p = position;
                n = normalize(normalMatrix * normal);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
            }`,
        fragmentShader: `
            varying vec3 p, n;
            uniform sampler2D palette;
            uniform float viewStart, viewSpan, cursor, time, thermalBreak;
            void main(){
                float x = p.x + .5;
                float s = clamp(viewStart + x * viewSpan, 0., 1.);
                vec3 normal = normalize(n);
                vec3 rgb = texture2D(palette, vec2(s, .5)).rgb;
                float key = max(0., dot(normal, normalize(vec3(-.2, .65, .95))));
                float edge = pow(1. - abs(normal.z), 2.);
                float glint = exp(-abs(x - cursor) * 58.);
                float sheen = pow(.5 + .5 * cos(s * 18. + p.y * .9 - time * .7), 12.);
                rgb *= .78 + .22 * p.y + .26 * key;
                rgb += .28 * glint + .12 * edge + .065 * sheen;
                rgb += vec3(.32) * pow(max(0., dot(normal, normalize(vec3(-.1, .38, .92)))), 22.);
                if (thermalBreak > 0.) {
                    float gap = abs(s - thermalBreak);
                    rgb *= smoothstep(.001, .009, gap);
                }
                gl_FragColor = vec4(rgb, 1.);
            }`
    });

    const slab = new Mesh(new RoundedBoxGeometry(1, 1, 1, 4, .037), surface);
    // Pre-allocate reusable GPU buffers (BufferAttribute wraps arrays directly without copying).
    const MAX_GHOST_VERTS = 4096;
    const MAX_TRACE_VERTS = 512;
    const ghostArr = new Float32Array(MAX_GHOST_VERTS * 3);
    const ghostAttr = new BufferAttribute(ghostArr, 3);
    const ghostGeom = new BufferGeometry();
    ghostGeom.setAttribute("position", ghostAttr);
    ghostGeom.setDrawRange(0, 0);
    const ghosts = new LineSegments(ghostGeom, new LineBasicMaterial({
        color: 0xffffff, transparent: true, opacity: .28
    }));
    ghosts.frustumCulled = false;

    const traceArr = new Float32Array(MAX_TRACE_VERTS * 3);
    const traceAttr = new BufferAttribute(traceArr, 3);
    const traceGeom = new BufferGeometry();
    traceGeom.setAttribute("position", traceAttr);
    traceGeom.setDrawRange(0, 0);
    const trace = new Line(traceGeom, new LineBasicMaterial({ color: 0xffffff }));
    trace.frustumCulled = false;

    const shadeArr = new Float32Array(MAX_TRACE_VERTS * 2 * 3);
    const shadeAttr = new BufferAttribute(shadeArr, 3);
    const shadeIdx = new Uint16Array((MAX_TRACE_VERTS - 1) * 6);
    for (let i = 1; i < MAX_TRACE_VERTS; i++) {
        const b = i * 2, o = (i - 1) * 6;
        shadeIdx[o] = b - 2; shadeIdx[o + 1] = b; shadeIdx[o + 2] = b + 1;
        shadeIdx[o + 3] = b - 2; shadeIdx[o + 4] = b + 1; shadeIdx[o + 5] = b - 1;
    }
    const shadeGeom = new BufferGeometry();
    shadeGeom.setAttribute("position", shadeAttr);
    shadeGeom.setIndex(new Uint16BufferAttribute(shadeIdx, 1));
    shadeGeom.setDrawRange(0, 0);
    const shade = new Mesh(shadeGeom, new MeshBasicMaterial({
        color: 0x0b0e24, transparent: true, opacity: .32, depthWrite: false
    }));
    shade.frustumCulled = false;
    const reader = new Group();
    const white = new MeshBasicMaterial({ color: 0xffffff });
    const marker = new Mesh(new SphereGeometry(1, 20, 16), white);
    const guide = new Mesh(new BoxGeometry(1, 1, 1), white);
    const bridge = new Mesh(new BoxGeometry(1, 1, 1), white);
    reader.add(guide, bridge);
    group.add(slab, ghosts, shade, trace, reader, marker);

    let pitch = .42, u = .5, response = 0, builtKey = -1;

    function setRibbon(missionKey, sToNm, thermalBreak = -1) {
        if (missionKey === builtKey) return;
        builtKey = missionKey;
        for (let i = 0; i < TEX_W; i++) {
            const s = i / (TEX_W - 1);
            const c = wavelengthColor(sToNm(s)).convertLinearToSRGB();
            texels.set([255 * c.r, 255 * c.g, 255 * c.b, 255], i * 4);
        }
        palette.needsUpdate = true;
        surface.uniforms.thermalBreak.value = thermalBreak;
    }

    function updateWindow(allCurves, activeIndex, viewStart, viewSpan, sToNm, nmToS) {
        surface.uniforms.viewStart.value = viewStart;
        surface.uniforms.viewSpan.value = viewSpan;
        const sEnd = viewStart + viewSpan;
        const sToX = s => (s - viewStart) / viewSpan - .5;

        // Helper: extract exact clipped vertices locked to the curve's true measured
        // wavelengths so curves glide smoothly with zero resampling wiggle during pan.
        function clipCurve(curve) {
            const raw = [];
            for (let i = 0; i < curve.samples.length; i++) {
                const nm = curve.start + i * curve.step;
                const s = nmToS(nm);
                raw.push([sToX(s), -.42 + curve.samples[i] * .84]);
            }
            const clipped = [];
            for (let i = 0; i < raw.length - 1; i++) {
                let [x0, y0] = raw[i], [x1, y1] = raw[i + 1];
                if (x1 < -.5 || x0 > .5) continue;
                if (x0 < -.5 && x1 > x0) {
                    const t = (-.5 - x0) / (x1 - x0);
                    y0 = y0 + (y1 - y0) * t;
                    x0 = -.5;
                }
                if (x1 > .5 && x1 > x0) {
                    const t = (.5 - x0) / (x1 - x0);
                    y1 = y0 + (y1 - y0) * t;
                    x1 = .5;
                }
                if (!clipped.length) clipped.push([x0, y0]);
                else {
                    const last = clipped.at(-1);
                    if (Math.abs(last[0] - x0) > 1e-6 || Math.abs(last[1] - y0) > 1e-6) clipped.push([x0, y0]);
                }
                clipped.push([x1, y1]);
            }
            return clipped;
        }

        // Draw faint outlines of all bands currently visible inside the sliding window.
        let gCount = 0;
        for (let idx = 0; idx < allCurves.length; idx++) {
            if (idx === activeIndex) continue;
            const curve = allCurves[idx];
            const cStart = nmToS(curve.start);
            const cEnd = nmToS(curve.start + (curve.samples.length - 1) * curve.step);
            if (cEnd < viewStart - .005 || cStart > sEnd + .005) continue;
            const pts = clipCurve(curve);
            for (let i = 0; i < pts.length - 1; i++) {
                if (gCount + 2 > MAX_GHOST_VERTS) break;
                const o = gCount * 3;
                ghostArr[o] = pts[i][0]; ghostArr[o + 1] = pts[i][1]; ghostArr[o + 2] = .509;
                ghostArr[o + 3] = pts[i + 1][0]; ghostArr[o + 4] = pts[i + 1][1]; ghostArr[o + 5] = .509;
                gCount += 2;
            }
        }
        ghostAttr.needsUpdate = true;
        ghostGeom.setDrawRange(0, gCount);

        // Draw active band's bold crisp white trace and translucent under-fill using its
        // exact measured vertices + flat baseline extensions to the slab edges.
        const curve = allCurves[activeIndex];
        const pts = clipCurve(curve);
        const full = [];
        if (!pts.length) {
            full.push([-.5, -.42], [.5, -.42]);
        } else {
            if (pts[0][0] > -.5 + 1e-5) full.push([-.5, -.42], [pts[0][0], -.42]);
            for (const pt of pts) full.push(pt);
            const end = pts.at(-1);
            if (end[0] < .5 - 1e-5) full.push([end[0], -.42], [.5, -.42]);
        }
        const n = Math.min(full.length, MAX_TRACE_VERTS);
        for (let i = 0; i < n; i++) {
            const [x, y] = full[i];
            const to = i * 3;
            traceArr[to] = x; traceArr[to + 1] = y; traceArr[to + 2] = .515;
            const so = i * 6;
            shadeArr[so] = x; shadeArr[so + 1] = -.45; shadeArr[so + 2] = .508;
            shadeArr[so + 3] = x; shadeArr[so + 4] = y; shadeArr[so + 5] = .508;
        }
        traceAttr.needsUpdate = true;
        traceGeom.setDrawRange(0, n);
        shadeAttr.needsUpdate = true;
        shadeGeom.setDrawRange(0, n > 1 ? (n - 1) * 6 : 0);
        if (!group.parent) scene.add(group);
    }

    function sample(x, y) {
        u = x;
        response = y;
    }

    function render(bounds, viewportHeight, visible, phase, time) {
        group.visible = visible;
        if (!visible) return;
        const width = Math.min(1060, bounds.width * .9) - 18;
        const room = Math.max(45, Math.min(310, bounds.height * .46 - 82));
        const height = Math.min(room * .82, width * .24, 240);
        const depth = height * .58;
        const rise = Math.min(1, (phase - .6) / .4);
        group.position.set(bounds.left + bounds.width / 2, viewportHeight - bounds.bottom + 49 + room / 2, 4200);
        group.rotation.set(pitch + (1 - rise) * .45, -.08, 0, "YXZ");
        group.scale.set(1, rise, 1);
        surface.uniforms.cursor.value = u;
        surface.uniforms.time.value = time;
        slab.scale.set(width, height, depth);
        ghosts.scale.copy(slab.scale);
        trace.scale.copy(slab.scale);
        shade.scale.copy(slab.scale);
        reader.position.x = marker.position.x = (u - .5) * width;
        marker.position.y = height * (-.42 + .84 * response);
        marker.position.z = depth * .53 + 1;
        marker.scale.setScalar(Math.min(6, height * .069));
        guide.position.z = depth * .52;
        guide.scale.set(2, height * 1.05, 2);
        bridge.position.y = height * .522;
        bridge.scale.set(2, 2, depth * 1.05);
    }

    return {
        setRibbon, updateWindow, sample, render,
        tilt(delta) { pitch = Math.max(-.68, Math.min(.94, pitch + delta)); },
        hide() { scene.remove(group); }
    };
}
