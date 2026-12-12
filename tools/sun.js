import { Mesh, ShaderMaterial, SphereGeometry } from "three";

// Sample the photosphere in object space so the grain turns with the sphere.
const vertexShader = `
    varying vec3 surface;
    varying vec3 facing;
    void main() {
        surface = normal;
        facing = normalMatrix * normal;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    }`;

const noise = `
    float hash(vec3 p) {
        p = fract(p * vec3(.1031, .1030, .0973));
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
    }
    float grain(vec3 p) {
        vec3 cell = floor(p);
        vec3 t = fract(p);
        t = t * t * (3. - 2. * t);
        vec3 x = vec3(1.,0.,0.), y = x.yxz, z = x.yzx;
        return mix(
            mix(mix(hash(cell),hash(cell+x),t.x),mix(hash(cell+y),hash(cell+x+y),t.x),t.y),
            mix(mix(hash(cell+z),hash(cell+x+z),t.x),mix(hash(cell+y+z),hash(cell+1.),t.x),t.y),
            t.z);
    }`;

export function buildSun() {
    const uniforms = { time: { value: 0 } };
    const geometry = new SphereGeometry(1, 64, 40);
    const sun = new Mesh(geometry, new ShaderMaterial({
        uniforms, vertexShader,
        fragmentShader: `
            uniform float time;
            varying vec3 surface;
            varying vec3 facing;
            ${noise}
            void main() {
                vec3 p = normalize(surface);
                float mu = max(0., normalize(facing).z);
                float flow = grain(p * 4. + time * .06);
                float cells = grain(p * 17. + 2.7 * flow + time * .12);
                float heat = .28 * flow + .45 * cells + .27 * grain(p * 36. - flow);
                float light = clamp(.72 * mu + heat - .25, 0., 1.);
                vec3 color = mix(vec3(1., .32, .025), vec3(1., .93, .41), light);
                color = mix(color, vec3(1.,1.,.91), smoothstep(.62, 1., light));
                gl_FragColor = vec4(color, 1.);
            }`
    }));

    // A larger transparent shell draws the corona outside the opaque mesh.
    // Both meshes are depth tested against Earth and the passing satellites.
    const corona = new Mesh(geometry, new ShaderMaterial({
        vertexShader, uniforms, transparent: true, depthWrite: false,
        fragmentShader: `
            uniform float time;
            varying vec3 facing;
            ${noise}
            void main() {
                vec2 p = normalize(facing).xy * 2.8;
                float r = length(p);
                if (r < .995) discard;
                float h = max(0., r - 1.);
                vec3 ray = vec3(p / r, time * .038);
                float wisps = grain(ray * 6. + h * .85) * .65 + grain(ray * 29.) * .35;
                float opacity = exp(-12. * h) * .65 + exp(-h * 2.8) * (wisps * wisps + .18);
                vec3 glow = mix(vec3(1.,.89,.36),vec3(1.,.34,.04),smoothstep(0., .48, h));
                gl_FragColor = vec4(glow, min(1., opacity) * (1. - smoothstep(1., 1.8, h)));
            }`
    }));
    corona.scale.setScalar(2.8);
    sun.add(corona);
    return sun;
}
