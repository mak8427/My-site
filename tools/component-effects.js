import {
    BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group,
    Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, SphereGeometry,
    TorusGeometry, Vector3
} from "three";
import { spectra } from "./bands.js";

const tau = 2 * Math.PI;
const v = (...xyz) => new Vector3(...xyz);
const interpolate = (a, b, t) => a.clone().lerp(b, t);
const uniform = value => ({ value });

// One batch of view-facing ribbons for the whole field. Endpoints, spread and
// wave normals live in spacecraft coordinates. The depth test hides rays on
// the far side of the model, including while the visitor turns it by hand.
function field(root, paths, clock, band) {
    const positions = [], directions = [], normals = [], colors = [], params = [], indices = [];
    for (const { start, end, color, index = -1, normal = v(), frequency = 0, offset = 0 } of paths) {
        const segments = frequency ? 128 : 1;
        const axis = end.clone().sub(start).normalize();
        for (let j = 0; j <= segments; j++) {
            const t = j / segments;
            const point = interpolate(start, end, t);
            const base = positions.length / 3;
            for (const side of [-1, 1]) {
                positions.push(...point);
                directions.push(...axis);
                normals.push(...normal);
                colors.push(...new Color(color));
                params.push(t, side, index, offset + frequency);
            }
            if (j) indices.push(base-2, base-1, base, base, base-1, base+1);
        }
    }
    const geometry = new BufferGeometry();
    for (const [name, data] of Object.entries({ position: positions, direction: directions, wave: normals, tint: colors, params })) {
        geometry.setAttribute(name, new Float32BufferAttribute(data, name === "params" ? 4 : 3));
    }
    geometry.setIndex(indices);
    const material = new ShaderMaterial({
        uniforms: { seconds: clock, band, frequency: uniform(9), selectedHue: uniform(new Color()), intensity: uniform(1) },
        transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
        vertexShader: `
            attribute vec3 direction, wave, tint;
            attribute vec4 params;
            uniform float seconds, band, frequency;
            uniform vec3 selectedHue;
            varying vec3 hue;
            varying vec4 beam;
            void main() {
                float t = params.x;
                float chosen = 1. - step(.25, abs(params.z - band));
                float spectral = step(0., params.z);
                float ripple = sin(6.283185 * (mix(params.w,frequency,chosen) * t - seconds * 2.));
                vec3 p = position + wave * ripple * chosen * (.001 + .006 * (1.-t));
                vec4 view = modelViewMatrix * vec4(p,1.);
                vec3 axis = mat3(modelViewMatrix) * direction;
                vec2 across = vec2(-axis.y,axis.x) / max(.0001,length(axis.xy));
                float width = mix(.005, .012, chosen) * length(axis);
                view.xy += across * params.y * max(width, 3.);
                hue = mix(tint,selectedHue,chosen);
                beam = vec4(t, params.y, chosen, mix(params.w, params.z * .081, spectral));
                gl_Position = projectionMatrix * view;
            }`,
        fragmentShader: `
            varying vec3 hue;
            varying vec4 beam;
            uniform float seconds, intensity;
            void main() {
                float t = beam.x, d = abs(beam.y);
                float tip = fract(seconds * .74 + beam.w) * 1.28 - .08;
                float pulse = exp(-abs(t-tip) * (t > tip ? 135. : 17.));
                float core = 1. - smoothstep(.015,.23,d);
                float glow = pow(1.-d,2.);
                float energy = .48 + .42 * beam.z + 1.25 * pulse;
                float fade = smoothstep(0.,.12,t);
                float alpha = min(1., (core + .47 * glow) * energy) * fade * intensity;
                gl_FragColor = vec4(mix(hue,vec3(1.),core * (.13 + .79*pulse)),alpha);
                #include <colorspace_fragment>
            }`
    });
    const ribbons = new Mesh(geometry, material);
    ribbons.renderOrder = 5;
    root.add(ribbons);
    return ribbons;
}

function mesh(root, geometry, material, center) {
    const item = new Mesh(geometry, material);
    item.position.copy(center);
    root.add(item);
    return item;
}

function lit(color, opacity = 1) {
    return new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
}

function ring(root, center, axis, radius, thickness, color) {
    const item = mesh(root, new TorusGeometry(radius, thickness, 8, 80), lit(color), center);
    item.quaternion.setFromUnitVectors(v(0,0,1), axis);
    return item;
}

function metal(color) {
    return new MeshStandardMaterial({ color, metalness: .48, roughness: .35 });
}

function cylinder(root, start, end, a, b, material) {
    const item = mesh(root, new CylinderGeometry(b,a,start.distanceTo(end),40), material, interpolate(start,end,.5));
    item.quaternion.setFromUnitVectors(v(0,1,0), end.clone().sub(start).normalize());
    return item;
}

// A spectral fan is a diagram of the measured bands. Neither the fan angle
// nor the oscillation period represents a physical optical path or scale.
function imager(root, id, clock, band) {
    const sensor = id ? v(.294,-.157,.079) : v(-.346,.139,-.074);
    const axis = id ? v(0,-1,0) : v(-1,0,0);
    const across = id ? v(-.56,0,.83).normalize() : v(0,1,0);
    const bands = spectra[id];
    const paths = bands.map((entry, index) => {
        const spread = index / (bands.length - 1) - .5;
        const aperture = sensor.clone();
        if (!id && index >= 9) aperture.set(-.33,.16,-.115);
        const start = sensor.clone().addScaledVector(axis,id ? .39 : .5).addScaledVector(across,spread * .34);
        const wavelength = parseFloat(entry.wavelength);
        return { start, end: aperture.addScaledVector(across, spread * .015), index, color: entry.color,
            normal: across, frequency: 9 * Math.pow(440 / wavelength,.42) };
    });
    const rays = field(root, paths, clock, band);
    const halo = ring(root,sensor,axis,id ? .023 : .011,.0017,0xffffff);
    return time => {
        halo.position.copy(paths[band.value].end);
        halo.material.color.copy(band.color);
        halo.material.opacity = .15 + .85 * band.response;
        halo.scale.setScalar(1 + .18 * Math.sin(time*5) * band.response);
        rays.material.uniforms.frequency.value = 10 * 440/band.wavelength;
        rays.material.uniforms.selectedHue.value.copy(band.color);
    };
}

function solar(root, id, clock, band) {
    const center = id ? v(-.106,.008,.08) : v(.116,-.025,.112);
    const long = id ? v(1,0,0) : v(.9205,-.3907,0);
    const short = id ? v(0,.229,.974) : v(.3907,.9205,0);
    const axis = long.clone().cross(short).normalize();
    const sun = id ? v(-.13,-.19,.4) : v(-.19,.45,.21);
    const paths = [], hits = [];
    for (let i=0; i<9; i++) {
        for (let j=0; j<2; j++) {
            const end = center.clone().addScaledVector(long,(i-4)*.067)
                .addScaledVector(short,(j-.5)*(id ? .13 : .076));
            const offset = (i*.618 + j*.38) % 1;
            paths.push({ start: end.clone().add(sun), end, color: j ? 0xffde77 : 0xffb44e, offset });
            const spot = mesh(root, new SphereGeometry(.004,12,8), lit(0xfff1a8), end);
            const halo = ring(root,end,axis,.012,.0013,0xffc950);
            const photon = mesh(root,new SphereGeometry(.005,12,8),lit(0xfff3a5),end);
            const glow = mesh(root,new SphereGeometry(.011,12,8),lit(0xffc346,.2),end);
            hits.push({ spot, halo, offset, photon, glow, end });
        }
    }
    const rays = field(root, paths, clock, band);
    return (time, flight, demo) => {
        const light = demo.intensity;
        rays.visible = light > 0;
        rays.material.uniforms.intensity.value = Math.sqrt(light);
        for (const { spot, halo, offset, photon, glow, end } of hits) {
            const fraction = (time*.74 + offset) % 1;
            const t = fraction * 1.28 - .08;
            photon.visible = glow.visible = light > 0 && t >= 0 && t < 1;
            photon.position.copy(end).addScaledVector(sun,1-t);
            glow.position.copy(photon.position);
            photon.scale.setScalar(Math.sqrt(light));
            glow.material.opacity = light * .23;
            spot.visible = halo.visible = light > 0;
            const age = (fraction + .15625) % 1;
            const impact = Math.exp(-age * 6) * light;
            spot.scale.setScalar(.45 + 1.1 * impact);
            halo.scale.setScalar(.3 + 2.3 * age);
            halo.material.opacity = impact;
        }
    };
}

function downlink(root, id) {
    const center = id ? v(.307,-.148,-.112) : v(-.329,.087,.104);
    const axis = id ? v(0,-1,0) : v(-1,0,0);
    const radius = id ? .067 : .024;
    const face = center.clone().addScaledVector(axis,.009);
    cylinder(root, center.clone().addScaledVector(axis,-.012), face, radius*.86, radius, metal(0x7793b8));
    cylinder(root,face,face.clone().addScaledVector(axis,.002),radius*.86,radius*.86,metal(0xe2edff));
    ring(root,face,axis,radius,.0025,0x68e4ff);
    const packets = Array.from({length: 4}, () => mesh(root,new SphereGeometry(.004,12,8),lit(0x9fefff),face));
    const waves = Array.from({length: 6}, () => ring(root,face,axis,1,.012,0x58d6ff));
    return (time, flight, demo) => {
        packets.forEach((packet,i) => {
            const t = (time*.48 + i*.25) % 1;
            packet.visible = demo.intensity > 0 && demo.seconds < 300;
            packet.position.copy(face).addScaledVector(axis,t*.36);
            packet.scale.setScalar(Math.sin(Math.PI*t)*1.3);
        });
        waves.forEach((wave, i) => {
            wave.visible = demo.intensity > 0 && demo.seconds < 300;
            const t = (time*.33*demo.intensity + i / waves.length) % 1;
            wave.position.copy(face).addScaledVector(axis,t*.34);
            wave.scale.setScalar(radius*.74 + t*.115);
            wave.material.opacity = Math.sin(Math.PI * Math.pow(t,.63));
        });
    };
}

function propulsion(root, id, clock, band) {
    const center = id ? v(.305,0,-.116) : v(-.252,.132,.063);
    const radius = id ? .069 : .049;
    const shell = mesh(root,new SphereGeometry(radius,48,32),metal(0x54b8bf),center);
    shell.material.emissive.setHex(0x063e45);
    for (const n of [v(1,0,0),v(0,1,0),v(0,0,1)]) ring(root,center,n,radius,.002,0xb4e9f2);
    // Keep this schematic set of four control axes aligned with the keyboard
    // while the spacecraft and its internal tank rotate beneath it.
    const controls = new Group();
    controls.position.copy(center);
    root.add(controls);
    const paths = [], jets = [];
    for (const axis of [v(1,0,0), v(-1,0,0), v(0,1,0), v(0,-1,0)]) {
        const at = distance => axis.clone().multiplyScalar(distance);
        const start = at(radius), valve = at(radius*1.35);
        const throat = at(radius*1.86), nozzle = at(radius*2.35);
        cylinder(controls,start,throat,.003,.003,metal(0x54c5ce));
        paths.push({start,end:throat,color:0x9ffff4});
        mesh(controls,new SphereGeometry(.007,16,12),metal(0xf7b15b),valve);
        cylinder(controls,throat,nozzle,.006,.014,metal(0xc3d4eb));
        const rim = ring(controls,nozzle,axis,.014,.0018,0x88cbea);
        const material = new ShaderMaterial({
            transparent:true, depthWrite:false,
            uniforms:{seconds:clock},
            vertexShader: `varying vec2 coord;
                void main() {
                    coord = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
                }`,
            fragmentShader: `varying vec2 coord;
                uniform float seconds, intensity;
                void main() {
                    float f = pow(1.-coord.y,1.8);
                    float pulse = .9 + .1*sin(40.*coord.y - seconds * 25.);
                    gl_FragColor = vec4(mix(vec3(.11,.52,1.),vec3(.85,1.,1.),f),pulse*f);
                }`
        });
        const jet = mesh(controls,new CylinderGeometry(.034,.009,1,32,1,true),material,nozzle);
        jet.quaternion.setFromUnitVectors(v(0,1,0),axis);
        jet.renderOrder = 4;
        jets.push({jet,nozzle,axis,rim});
    }
    field(controls,paths,clock,band);
    return (time, flight) => {
        controls.quaternion.copy(root.quaternion).invert();
        shell.material.emissiveIntensity = flight.fuel;
        for (const {jet,nozzle,axis,rim} of jets) {
            const power = -(axis.x*flight.thrust.x + axis.y*flight.thrust.y);
            jet.visible = power > 0;
            rim.material.color.setHex(jet.visible ? 0xffffff : 0x88cbea);
            if (!jet.visible) continue;
            jet.scale.y = radius * power * (2.9 + .12 * Math.sin(time*32));
            jet.position.copy(nozzle).addScaledVector(axis,jet.scale.y / 2);
        }
    };
}

// Three reference circles show the axes of attitude control.
function guidance(root,id) {
    const center = id ? v(.305,0,-.108) : v(-.252,.132,.061);
    const radius = id ? .19 : .132;
    const axes = [v(0,0,1),v(0,1,0),v(1,0,0)];
    const dots = axes.map((axis,i) => {
        const color = [0x6bbaff,0xffb85c,0x49f1c7][i];
        ring(root,center,axis,radius,.00085,color).material.opacity = .68;
        return mesh(root,new SphereGeometry(.004,16,12),lit(color),center);
    });
    return (time,flight,demo) => dots.forEach((dot,i) => {
        const t = demo.seconds / 120 * (.75 + i*.12) + 2*i;
        dot.position.copy(center).addScaledVector(axes[(i+1)%3],radius*Math.cos(t))
            .addScaledVector(axes[(i+2)%3],radius*Math.sin(t));
    });
}

const builders = { payload: imager, array: solar, antenna: downlink, tank: propulsion, bus: guidance };

export function createEffect(scene,id,key) {
    const root = new Group();
    const clock = uniform(0), band = uniform(-2);
    const animate = builders[key](root,id,clock,band);
    scene.add(root);
    return {
        setBand(index, wavelength, response, color) {
            Object.assign(band, { value:index, wavelength, response, color });
        },
        render(craft, time, visible, flight, demo) {
            root.visible = visible;
            if (!visible) return;
            root.position.copy(craft.position);
            root.quaternion.copy(craft.quaternion);
            root.scale.copy(craft.scale);
            clock.value = time;
            animate(time, flight, demo);
        },
        dispose() {
            scene.remove(root);
            root.traverse(item => {
                item.geometry?.dispose();
                item.material?.dispose();
            });
        }
    };
}
