import {
    WebGLRenderer, Scene, OrthographicCamera, CanvasTexture, SRGBColorSpace, Group, Matrix4,
    Vector3, Vector2, PlaneGeometry, BufferGeometry, Float32BufferAttribute, Mesh, DoubleSide,
    MeshBasicMaterial, MeshStandardMaterial, DirectionalLight, HemisphereLight, Color
} from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const polygons = geometry => geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
const SIZE = 160;
const TEX = 1536;
const PAD = 10;

const RAMP = ['#76dab7','#8ad99c','#c9df81','#97c773','#61ae89','#79cfc1','#ceeee3','#fff9de'].map(c => new Color(c));
const COAST_LAYERS = [
    ['#58bd99', -.015],
    ['#27708b', -.066],
    ['#85dbca', -.079],
    ['#314776', -.122],
    ['#171a39', -.14]
].map(([hex, bottom]) => {
    const c = new Color(hex);
    return [c.r, c.g, c.b, bottom];
});

function bounds(features) {
    let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    for (const {geometry} of features) for (const poly of polygons(geometry)) {
        for (const ring of poly) for (const [x, y] of ring) {
            if (x < west) west = x;
            if (y < south) south = y;
            if (x > east) east = x;
            if (y > north) north = y;
        }
    }
    const w = (east - west) * Math.cos((north + south) * Math.PI / 360);
    const h = north - south;
    const scale = 2 / Math.max(w, h);
    const invW = 1 / (east - west);
    const invH = 1 / (north - south);
    return {
        width: w * scale,
        height: h * scale,
        uv: (x, y) => [(x - west) * invW, (north - y) * invH]
    };
}

function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = TEX;
    return canvas.getContext('2d');
}

// The northernmost sample is the first row in the relief file.
function terrain(data, width, height) {
    const count = SIZE * SIZE;
    const plane = new PlaneGeometry(width, height, SIZE - 1, SIZE - 1);
    const colors = new Float32Array(count * 3);
    const heights = new Float32Array(count);
    const posAttr = plane.attributes.position;
    let maxHeight = 0;
    for (let i = 0; i < count; i++) {
        const d = data[i] / 255;
        const elevation = 5000 * d * d;
        const t = Math.min(6.999, (elevation / 3000) ** .68 * 7);
        const k = t | 0;
        const f = t - k;
        const c0 = RAMP[k], c1 = RAMP[k + 1];
        const o = i * 3;
        colors[o] = c0.r + (c1.r - c0.r) * f;
        colors[o + 1] = c0.g + (c1.g - c0.g) * f;
        colors[o + 2] = c0.b + (c1.b - c0.b) * f;
        const z = Math.min(.255, elevation * .000066);
        heights[i] = z;
        if (z > maxHeight) maxHeight = z;
        posAttr.setZ(i, z);
    }
    plane.setAttribute('color', new Float32BufferAttribute(colors, 3));
    plane.computeVertexNormals();
    function at(u, v) {
        const x = clamp(u, 0, 1) * (SIZE - 1), y = clamp(v, 0, 1) * (SIZE - 1);
        const a = Math.min(SIZE - 2, x | 0), b = Math.min(SIZE - 2, y | 0);
        const i = a + b * SIZE, dx = x - a, dy = y - b;
        return dx + dy < 1
            ? heights[i] * (1 - dx - dy) + heights[i + 1] * dx + heights[i + SIZE] * dy
            : heights[i + SIZE + 1] * (dx + dy - 1) + heights[i + SIZE] * (1 - dx) + heights[i + 1] * (1 - dy);
    }
    return {plane, at, maxHeight};
}

// Build the cut edges around islands and holes in layers, following the terrain.
function coast(outline, {uv, width, height}, at) {
    const pos = [], colors = [], edge = new Path2D();
    for (const f of outline.features) for (const poly of polygons(f.geometry)) for (const ring of poly) {
        let prevU, prevV, hasPrev = false;
        for (const pt of ring) {
            const [u, v] = uv(pt[0], pt[1]);
            if (!hasPrev) {
                edge.moveTo(u * TEX, v * TEX);
                prevU = u; prevV = v; hasPrev = true;
                continue;
            }
            edge.lineTo(u * TEX, v * TEX);
            const du = u - prevU, dv = v - prevV;
            const steps = Math.ceil(Math.hypot(du, dv) * SIZE * 1.6);
            let px = (prevU - .5) * width, py = (.5 - prevV) * height, pz = at(prevU, prevV);
            for (let n = 1; n <= steps; n++) {
                const frac = n / steps;
                const su = prevU + du * frac, sv = prevV + dv * frac;
                const qx = (su - .5) * width, qy = (.5 - sv) * height, qz = at(su, sv);
                const shade = .77 + .21 * Math.sin(Math.atan2(qy - py, qx - px) + .7);
                let top0 = pz, top1 = qz;
                for (let l = 0; l < 5; l++) {
                    const [cr, cg, cb, bottom] = COAST_LAYERS[l];
                    const r = cr * shade, g = cg * shade, b = cb * shade;
                    pos.push(
                        px, py, top0, qx, qy, top1, px, py, bottom,
                        qx, qy, top1, qx, qy, bottom, px, py, bottom
                    );
                    colors.push(
                        r, g, b, r, g, b, r, g, b,
                        r, g, b, r, g, b, r, g, b
                    );
                    top0 = bottom; top1 = bottom;
                }
                px = qx; py = qy; pz = qz;
            }
            prevU = u; prevV = v;
        }
        edge.closePath();
    }
    const sides = new BufferGeometry();
    sides.setAttribute('position', new Float32BufferAttribute(pos, 3));
    sides.setAttribute('color', new Float32BufferAttribute(colors, 3));
    return {sides, edge};
}

export class Board {
    constructor(container, select, hover) {
        this.container = container;
        this.select = select;
        this.hover = hover;
        this.scene = new Scene();
        this.camera = new OrthographicCamera(-1, 1, 1, -1, .1, 30);
        this.camera.position.z = 5;
        this.group = new Group();
        this.scene.add(this.group);
        const sun = new DirectionalLight(0xfff6db, 2.1);
        sun.position.set(-3, 4, 5);
        this.scene.add(sun, new HemisphereLight(0xfaffff, 0xd4e4ff, 1.66));
        const canvas = document.createElement('canvas');
        try {
            const context = canvas.getContext('webgl2', {alpha: true, antialias: true, stencil: false, powerPreference: 'default'});
            if (context) this.renderer = new WebGLRenderer({canvas, context, alpha: true, antialias: true});
        } catch { /* The same province paths are available without WebGL. */ }
        this.canvas = this.renderer ? canvas : document.createElement('canvas');
        this.flat = this.renderer ? null : this.canvas.getContext('2d');
        this.canvas.dataset.renderer = this.renderer ? 'three' : 'canvas';
        container.append(this.canvas);
        this.baseFaces = surface();
        this.faces = surface();
        this.texture = new CanvasTexture(this.faces.canvas);
        this.texture.colorSpace = SRGBColorSpace;
        this.texture.anisotropy = this.renderer ? Math.min(4, this.renderer.capabilities.getMaxAnisotropy()) : 1;
        // Reuse compiled materials across province switches to avoid shader recompilation.
        this.topMaterial = new MeshStandardMaterial({
            map: this.texture, alphaTest: .36, vertexColors: true, flatShading: true, roughness: 1
        });
        this.topMaterial.customProgramCacheKey = () => 'comune-relief-top';
        // Keep found tiles gold regardless of the natural altitude colour.
        this.topMaterial.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>',
                'if (diffuseColor.b > 0.3 && diffuseColor.r > 0.3) diffuseColor.rgb *= vColor.rgb;');
        };
        this.sideMaterial = new MeshBasicMaterial({side: DoubleSide, vertexColors: true});
        this.marker = document.querySelector('#marker');
        this.markerLabel = this.marker.querySelector('span');
        this.compass = document.querySelector('#compass');
        this._invMatrix = new Matrix4();
        this._v0 = new Vector3();
        this._v1 = new Vector3();
        this._v2 = new Vector2();
        this._prevHighlights = [];
        this._dirty = new Set();
        this.found = new Set();
        this.dpr = 0;
        this.reset();
        this.bind();
        this._observer = new ResizeObserver(() => this.resize());
        this._observer.observe(container);
    }

    load(regions, outline, relief, entries, found) {
        for (const mesh of this.group.children) mesh.geometry.dispose();
        this.group.clear();
        this.bounds = bounds(regions.features);
        const {width, height, uv} = this.bounds;
        this.shapes = new Map();
        this.shapeBounds = new Map();
        for (const {properties, geometry} of regions.features) {
            const path = new Path2D();
            let minX = TEX, minY = TEX, maxX = 0, maxY = 0;
            for (const poly of polygons(geometry)) for (const ring of poly) {
                for (let i = 0; i < ring.length; i++) {
                    const [u, v] = uv(ring[i][0], ring[i][1]);
                    const tx = u * TEX, ty = v * TEX;
                    if (tx < minX) minX = tx;
                    if (ty < minY) minY = ty;
                    if (tx > maxX) maxX = tx;
                    if (ty > maxY) maxY = ty;
                    if (i === 0) path.moveTo(tx, ty);
                    else path.lineTo(tx, ty);
                }
                path.closePath();
            }
            const code = properties.istatCode;
            this.shapes.set(code, path);
            this.shapeBounds.set(code, [minX, minY, maxX, maxY]);
        }
        this.entries = entries;
        const {plane, at, maxHeight} = terrain(relief, width, height);
        this.at = at;
        this.maxHeight = maxHeight;
        const {sides, edge} = coast(outline, this.bounds, at);
        this.edge = edge;
        this.top = new Mesh(plane, this.topMaterial);
        this.group.add(this.top, new Mesh(sides, this.sideMaterial));
        this.found = new Set(found);
        this.selected = null;
        this.hot = null;
        this._prevHighlights = [];
        this._dirty.clear();
        this.marker.hidden = true;
        this.reset();
        this._paintBase();
        this.resize();
    }

    _fillColor(code) {
        if (this.found.has(code)) return '#ffb522';
        if (this.flat) return '#76d3ac';
        const light = 240 + Number(code) % 16;
        return 'rgb(' + light + ',' + light + ',' + light + ')';
    }

    _paintBase() {
        const ctx = this.baseFaces;
        ctx.clearRect(0, 0, TEX, TEX);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.1;
        ctx.strokeStyle = '#1b4554';
        for (const [code, path] of this.shapes) {
            ctx.fillStyle = this._fillColor(code);
            ctx.fill(path, 'evenodd');
            ctx.stroke(path);
        }
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = '#d5ffe2';
        ctx.stroke(this.edge);
        const out = this.faces;
        out.clearRect(0, 0, TEX, TEX);
        out.drawImage(ctx.canvas, 0, 0);
        this._prevHighlights = [];
        this._dirty.clear();
        this.texture.needsUpdate = true;
        this.schedule();
    }

    _paddedBox(code) {
        const b = this.shapeBounds.get(code);
        const x0 = Math.max(0, Math.floor(b[0]) - PAD);
        const y0 = Math.max(0, Math.floor(b[1]) - PAD);
        const x1 = Math.min(TEX, Math.ceil(b[2]) + PAD);
        const y1 = Math.min(TEX, Math.ceil(b[3]) + PAD);
        return [x0, y0, x1 - x0, y1 - y0];
    }

    markFound(code) {
        this.found.add(code);
        const path = this.shapes?.get(code);
        if (!path) return;
        const [x, y, w, h] = this._paddedBox(code);
        const ctx = this.baseFaces;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.1;
        ctx.fillStyle = '#ffb522';
        ctx.fill(path, 'evenodd');
        ctx.strokeStyle = '#1b4554';
        ctx.stroke(path);
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = '#d5ffe2';
        ctx.stroke(this.edge);
        ctx.restore();
        this._dirty.add(code);
    }

    clearFound() {
        this.found.clear();
        if (this.shapes) this._paintBase();
    }

    paint() {
        if (!this.shapes) return;
        const dirty = new Set(this._dirty);
        for (const code of this._prevHighlights) dirty.add(code);
        if (this.hot) dirty.add(this.hot);
        if (this.selected) dirty.add(this.selected);
        this._dirty.clear();
        if (!dirty.size) {
            this.schedule();
            return;
        }
        const ctx = this.faces;
        const base = this.baseFaces.canvas;
        for (const code of dirty) {
            if (!this.shapeBounds.has(code)) continue;
            const [x, y, w, h] = this._paddedBox(code);
            ctx.clearRect(x, y, w, h);
            ctx.drawImage(base, x, y, w, h, x, y, w, h);
        }
        const nextHighlights = [];
        for (const code of [this.hot, this.selected]) {
            if (!code || !this.shapes.has(code) || nextHighlights.includes(code)) continue;
            nextHighlights.push(code);
            const path = this.shapes.get(code);
            if (!this.found.has(code)) {
                const [x, y, w, h] = this._paddedBox(code);
                ctx.save();
                ctx.beginPath();
                ctx.rect(x, y, w, h);
                ctx.clip();
                ctx.lineJoin = 'round';
                ctx.lineWidth = 3.1;
                ctx.fillStyle = '#ffdf72';
                ctx.fill(path, 'evenodd');
                ctx.strokeStyle = '#1b4554';
                ctx.stroke(path);
                ctx.lineWidth = 4.5;
                ctx.strokeStyle = '#d5ffe2';
                ctx.stroke(this.edge);
                ctx.restore();
            }
            ctx.lineJoin = 'round';
            ctx.strokeStyle = this.found.has(code) ? '#fff1ab' : '#fffad4';
            ctx.lineWidth = 6;
            ctx.stroke(path);
        }
        this._prevHighlights = nextHighlights;
        this.texture.needsUpdate = true;
        this.schedule();
    }

    reset() {
        this.yaw = -.12;
        this.tilt = .64;
        this.zoom = 1;
        this.pan = new Vector2();
        this.schedule();
    }

    resize() {
        const {clientWidth: w, clientHeight: h} = this.container;
        if (!w || !h) return;
        const maxDpr = w < 640 ? 1.5 : 1.75;
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(1800000 / (w * h)));
        if (w === this.w && h === this.h && dpr === this.dpr) {
            this.schedule();
            return;
        }
        this.w = w; this.h = h; this.dpr = dpr;
        if (this.renderer) {
            this.renderer.setPixelRatio(dpr);
            this.renderer.setSize(w, h, false);
        } else {
            this.canvas.width = Math.round(w * dpr);
            this.canvas.height = Math.round(h * dpr);
        }
        this.schedule();
    }

    schedule() {
        if (this.frame) return;
        this.frame = requestAnimationFrame(() => {
            this.frame = 0;
            if (this.top && this.w) this.draw();
        });
    }

    draw() {
        const {width, height} = this.bounds;
        const {w, h, camera, pan, yaw, tilt} = this;
        const scale = Math.min(w * .90 / (width + .09 * height), h * .84 / (height * .84 + .12 * width + .12)) * this.zoom;
        this.scale = scale;
        camera.left = -w / (2 * scale); camera.right = -camera.left;
        camera.top = h / (2 * scale); camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
        this.group.rotation.set(-tilt, 0, yaw, 'XYZ');
        this.group.position.set(pan.x / scale, -pan.y / scale, 0);
        this.compass.style.transform = 'rotate(' + (-yaw) + 'rad)';
        if (this.renderer) this.renderer.render(this.scene, camera);
        else {
            const c = this.flat;
            c.setTransform(this.canvas.width / w, 0, 0, this.canvas.height / h, 0, 0);
            c.clearRect(0, 0, w, h);
            c.translate(w / 2 + pan.x, h / 2 + pan.y);
            c.scale(scale, scale * Math.cos(tilt));
            c.rotate(-yaw);
            c.drawImage(this.faces.canvas, -width / 2, -height / 2, width, height);
        }
        if (this.selected) {
            const {x, y} = this.position(this.selected);
            this.marker.style.left = clamp(x, 60, w - 60) + 'px';
            this.marker.style.top = clamp(y, 54, h - 6) + 'px';
            this.marker.style.transform = 'translate(-50%,-100%)';
            this.marker.hidden = x < 0 || x > w || y < 0 || y > h;
        }
    }

    position(code) {
        const {lng, lat} = this.entries.get(code).focusPoint;
        const {width, height, uv} = this.bounds;
        const [u, v] = uv(lng, lat);
        const point = this._v0.set((u - .5) * width, (.5 - v) * height, this.renderer ? this.at(u, v) : 0);
        this.group.updateMatrixWorld();
        point.applyMatrix4(this.group.matrixWorld);
        return {x: this.w / 2 + point.x * this.scale, y: this.h / 2 - point.y * this.scale};
    }

    focus(code, reveal = false) {
        this.selected = code;
        this.marker.hidden = !code;
        if (code) {
            this.markerLabel.textContent = this.found.has(code) ? this.entries.get(code).officialName : '?';
            if (reveal && this.scale) {
                const p = this.position(code);
                if (p.x < 45 || p.y < 60 || p.x > this.w - 45 || p.y > this.h - 45) {
                    this.pan.x += this.w / 2 - p.x;
                    this.pan.y += this.h / 2 - p.y;
                }
            }
        }
        this.paint();
    }

    hit(x, y) {
        if (!this.top || !this.scale) return;
        const {width, height} = this.bounds;
        let u, v;
        if (this.renderer) {
            this.group.updateMatrixWorld();
            const inv = this._invMatrix.copy(this.group.matrixWorld).invert();
            const wx = (x - this.w / 2) / this.scale;
            const wy = (this.h / 2 - y) / this.scale;
            const o = this._v0.set(wx, wy, 5).applyMatrix4(inv);
            const e = this._v1.set(wx, wy, -5).applyMatrix4(inv);
            const dx = e.x - o.x, dy = e.y - o.y, dz = e.z - o.z;
            if (Math.abs(dz) < 1e-6) return;
            const tTop = (this.maxHeight - o.z) / dz;
            const tBot = -o.z / dz;
            let hitT = -1;
            if (this.maxHeight <= 1e-5) {
                hitT = tBot;
            } else {
                const steps = 48;
                let prevT = tTop;
                for (let s = 0; s <= steps; s++) {
                    const t = tTop + (tBot - tTop) * s / steps;
                    const su = (o.x + dx * t) / width + .5;
                    const sv = .5 - (o.y + dy * t) / height;
                    if (su >= 0 && su <= 1 && sv >= 0 && sv <= 1 && o.z + dz * t <= this.at(su, sv)) {
                        let lo = prevT, hi = t;
                        for (let k = 0; k < 6; k++) {
                            const mid = (lo + hi) * .5;
                            const mu = (o.x + dx * mid) / width + .5;
                            const mv = .5 - (o.y + dy * mid) / height;
                            if (mu >= 0 && mu <= 1 && mv >= 0 && mv <= 1 && o.z + dz * mid <= this.at(mu, mv)) hi = mid;
                            else lo = mid;
                        }
                        hitT = hi;
                        break;
                    }
                    prevT = t;
                }
            }
            if (hitT < 0) return;
            u = (o.x + dx * hitT) / width + .5;
            v = .5 - (o.y + dy * hitT) / height;
        } else {
            const p = this._v2.set((x - this.w / 2 - this.pan.x) / this.scale, (y - this.h / 2 - this.pan.y) / (this.scale * Math.cos(this.tilt)));
            const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
            const rx = p.x * cos - p.y * sin;
            const ry = p.x * sin + p.y * cos;
            u = .5 + rx / width; v = .5 + ry / height;
        }
        if (u < 0 || u > 1 || v < 0 || v > 1) return;
        const tx = u * TEX, ty = v * TEX;
        for (const [code, b] of this.shapeBounds) {
            if (tx < b[0] || tx > b[2] || ty < b[1] || ty > b[3]) continue;
            if (this.faces.isPointInPath(this.shapes.get(code), tx, ty, 'evenodd')) return code;
        }
    }

    magnify(factor, x = this.w / 2, y = this.h / 2) {
        const zoom = clamp(this.zoom * factor, .65, 6);
        const ratio = zoom / this.zoom;
        this.pan.x = (this.pan.x - x + this.w / 2) * ratio + x - this.w / 2;
        this.pan.y = (this.pan.y - y + this.h / 2) * ratio + y - this.h / 2;
        this.zoom = zoom;
        this.schedule();
    }

    bind() {
        const el = this.container, touches = new Map();
        const position = e => {
            const r = el.getBoundingClientRect();
            return new Vector2(e.clientX - r.left, e.clientY - r.top);
        };
        let moved = false, pan = false, origin, timer;
        const clear = () => {
            clearTimeout(timer);
            if (this.hot) { this.hot = null; this.hover(null); this.paint(); }
        };
        el.onpointerdown = e => {
            clear();
            el.setPointerCapture(e.pointerId);
            origin = position(e);
            touches.set(e.pointerId, origin);
            moved = touches.size > 1;
            pan = e.button !== 0 || e.shiftKey;
        };
        el.onpointermove = e => {
            const p = position(e), last = touches.get(e.pointerId);
            if (!last) {
                clearTimeout(timer);
                if (e.pointerType === 'mouse') timer = setTimeout(() => {
                    const code = this.hit(p.x, p.y);
                    if (this.hot !== code) { this.hot = code; this.hover(code); this.paint(); }
                }, 65);
                return;
            }
            if (!moved && origin.distanceTo(p) < 4) return;
            moved = true;
            const delta = p.clone().sub(last);
            if (touches.size === 2) {
                const other = [...touches.values()].find(v => v !== last);
                this.magnify(p.distanceTo(other) / Math.max(1, last.distanceTo(other)), other.x, other.y);
                this.pan.addScaledVector(delta, .5);
            } else if (pan || this.zoom > 1.3 && !e.altKey) this.pan.add(delta);
            else {
                this.yaw = (this.yaw + delta.x * .008) % TAU;
                this.tilt = clamp(this.tilt + delta.y * .006, .02, 1.18);
            }
            touches.set(e.pointerId, p);
            this.schedule();
        };
        el.onpointerup = e => {
            if (touches.has(e.pointerId) && !moved) {
                const p = position(e);
                this.select(this.hit(p.x, p.y));
            }
            touches.delete(e.pointerId);
        };
        el.onlostpointercapture = el.onpointercancel = e => touches.delete(e.pointerId);
        el.onpointerleave = clear;
        el.oncontextmenu = e => e.preventDefault();
        el.onwheel = e => {
            e.preventDefault();
            const p = position(e);
            this.magnify(Math.exp(clamp(-e.deltaY * .0018, -.4, .4)), p.x, p.y);
        };
        el.onkeydown = e => {
            if (e.key === 'Home') this.reset();
            else if (e.key === '+' || e.key === '=') this.magnify(1.25);
            else if (e.key === '-') this.magnify(.8);
            else if (e.key.startsWith('Arrow')) {
                this.yaw += e.key === 'ArrowLeft' ? -.13 : e.key === 'ArrowRight' ? .13 : 0;
                this.tilt = clamp(this.tilt + (e.key === 'ArrowUp' ? -.1 : e.key === 'ArrowDown' ? .1 : 0), .02, 1.18);
                this.schedule();
            } else return;
            e.preventDefault();
        };
    }
}
