import {
    AdditiveBlending, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide,
    Float32BufferAttribute, Group, InstancedMesh, Line, LineBasicMaterial, Matrix4, Mesh,
    MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, ShaderMaterial,
    SphereGeometry, TorusGeometry, Vector3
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
    const positions = [], directions = [], normals = [], colors = [], params = [], ranks = [], indices = [];
    for (const { start, end, color, index = -1, normal = v(), frequency = 0, offset = 0, rank = -1 } of paths) {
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
                ranks.push(rank);
            }
            if (j) indices.push(base-2, base-1, base, base, base-1, base+1);
        }
    }
    const geometry = new BufferGeometry();
    for (const [name, data] of Object.entries({ position: positions, direction: directions, wave: normals, tint: colors, params })) {
        geometry.setAttribute(name, new Float32BufferAttribute(data, name === "params" ? 4 : 3));
    }
    geometry.setAttribute("rank", new Float32BufferAttribute(ranks, 1));
    geometry.setIndex(indices);
    const material = new ShaderMaterial({
        uniforms: { seconds: clock, band, frequency: uniform(9), selectedHue: uniform(new Color()), intensity: uniform(1), cutoff: uniform(2) },
        transparent: true, depthWrite: false, side: DoubleSide, forceSinglePass: true,
        vertexShader: `
            attribute vec3 direction, wave, tint;
            attribute vec4 params;
            attribute float rank;
            uniform float seconds, band, frequency;
            uniform vec3 selectedHue;
            varying vec3 hue;
            varying vec4 beam;
            varying float vRank;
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
                vRank = rank;
                gl_Position = projectionMatrix * view;
            }`,
        fragmentShader: `
            varying vec3 hue;
            varying vec4 beam;
            varying float vRank;
            uniform float seconds, intensity, cutoff;
            void main() {
                if (vRank >= cutoff) discard;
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
    const item = mesh(root, new TorusGeometry(radius, thickness, 6, 42), lit(color), center);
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

// Pushbroom spectral scanner for both Landsat 8 (OLI/TIRS) and Sentinel-2 (MSI).
// Rays fan out from the optical aperture while an animated scan bar sweeps the swath.
function imager(root, id, clock, band) {
    const sensor = id ? v(.294,-.157,.079) : v(-.352,.136,-.078);
    const axis = id ? v(0,-1,0) : v(-.86,-.46,-.22).normalize();
    const rawAcross = id ? v(-.56,0,.83) : v(-.40,.78,.48);
    // Strict Gram-Schmidt orthonormal basis (across, forward, axis) so plane,
    // wireframe border, scan bar, and rays align with zero shear or drift.
    const forward = axis.clone().cross(rawAcross).normalize();
    const across = forward.clone().cross(axis).normalize();
    const reach = id ? .40 : .43;
    const width = id ? .34 : .29;
    const bands = spectra[id];
    const paths = bands.map((entry, index) => {
        const spread = index / (bands.length - 1) - .5;
        const aperture = sensor.clone();
        if (!id && index >= 9) aperture.set(-.34,.152,-.112);
        const start = sensor.clone().addScaledVector(axis, reach).addScaledVector(across, spread * width);
        const wavelength = parseFloat(entry.wavelength);
        return { start, end: aperture.addScaledVector(across, spread * .016), index, color: entry.color,
            normal: across, frequency: 9 * Math.pow(440 / wavelength, .42) };
    });
    const rays = field(root, paths, clock, band);
    const halo = ring(root, sensor, axis, id ? .023 : .014, .0018, 0xffffff);

    // Pushbroom swath footprint & sweeping scan line at the far end of the fan.
    const swathCenter = sensor.clone().addScaledVector(axis, reach);
    const swathDepth = id ? .11 : .085;
    const swath = new Group();
    swath.position.copy(swathCenter);
    // Orthonormal frame aligned identically with (across, forward, axis).
    const matPlane = new MeshBasicMaterial({
        color: 0x58d6ff, transparent: true, opacity: .11, side: DoubleSide, depthWrite: false
    });
    const plane = new Mesh(new PlaneGeometry(width * 1.06, swathDepth), matPlane);
    const m = plane.matrix;
    m.makeBasis(across, forward, axis);
    plane.quaternion.setFromRotationMatrix(m);
    swath.add(plane);

    // Crisp wireframe border around the ground-track swath strip.
    const hw = width * .53, hd = swathDepth * .5;
    const corners = [
        v(-hw, -hd, 0), v(hw, -hd, 0), v(hw, hd, 0), v(-hw, hd, 0), v(-hw, -hd, 0)
    ].map(pt => across.clone().multiplyScalar(pt.x).addScaledVector(forward, pt.y));
    const borderMat = new LineBasicMaterial({ color: 0x7cd8ff, transparent: true, opacity: .52 });
    swath.add(new Line(new BufferGeometry().setFromPoints(corners), borderMat));

    // Travelling luminous pushbroom scan bar sweeping continuously across the swath.
    const scanBarMat = lit(0xffffff, .92);
    const scanBar = new Mesh(new CylinderGeometry(.0024, .0024, swathDepth * 1.08, 12), scanBarMat);
    scanBar.quaternion.setFromUnitVectors(v(0, 1, 0), forward);
    scanBar.renderOrder = 6;
    const scanGlowMat = lit(0x58d6ff, .26);
    const scanGlow = new Mesh(new PlaneGeometry(.028, swathDepth * 1.06), scanGlowMat);
    scanGlow.quaternion.copy(plane.quaternion);
    scanGlow.renderOrder = 5;
    swath.add(scanBar, scanGlow);

    // Secondary cross-track sweep beam from aperture to the moving scan bar.
    const sweepBeamMat = new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .65 });
    const sweepGeom = new BufferGeometry().setFromPoints([v(), v(), v()]);
    const sweepLine = new Line(sweepGeom, sweepBeamMat);
    root.add(swath, sweepLine);

    const tmpA = new Vector3(), tmpB = new Vector3(), tmpOffset = new Vector3();
    const defaultCol = new Color(0x58d6ff);
    return time => {
        const entry = paths[band.value] || paths[0];
        const col = band.color || defaultCol;
        const resp = band.response ?? 1;
        halo.position.copy(entry.end);
        halo.material.color.copy(col);
        halo.material.opacity = .22 + .78 * resp;
        halo.scale.setScalar(1 + .2 * Math.sin(time * 5) * Math.max(.2, resp));
        rays.material.uniforms.frequency.value = 10 * 440 / Math.max(380, band.wavelength || 550);
        rays.material.uniforms.selectedHue.value.copy(col);

        // Smooth ping-pong pushbroom scan across the swath width.
        const sweep = Math.sin(time * 1.65) * .48;
        tmpOffset.copy(across).multiplyScalar(sweep * width);
        scanBar.position.copy(tmpOffset);
        scanGlow.position.copy(tmpOffset);
        scanGlowMat.color.copy(col);
        matPlane.color.copy(col);
        borderMat.color.copy(col);
        sweepBeamMat.color.copy(col);
        sweepBeamMat.opacity = .25 + .55 * Math.max(.25, resp);

        tmpA.copy(swathCenter).add(tmpOffset).addScaledVector(forward, -hd);
        tmpB.copy(swathCenter).add(tmpOffset).addScaledVector(forward, hd);
        const pos = sweepGeom.attributes.position;
        pos.setXYZ(0, tmpA.x, tmpA.y, tmpA.z);
        pos.setXYZ(1, entry.end.x, entry.end.y, entry.end.z);
        pos.setXYZ(2, tmpB.x, tmpB.y, tmpB.z);
        pos.needsUpdate = true;
    };
}

function solar(root, id, clock, band) {
    const center = id ? v(-.106,.008,.08) : v(.116,-.025,.112);
    const long = id ? v(1,0,0) : v(.9205,-.3907,0);
    const short = id ? v(0,.229,.974) : v(.3907,.9205,0);
    const axis = long.clone().cross(short).normalize();
    const sun = id ? v(-.13,-.19,.4) : v(-.19,.45,.21);
    const cols = 12, rows = 2, total = cols * rows;
    const paths = [], hits = [];
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const end = center.clone().addScaledVector(long, (i - (cols - 1) / 2) * .051)
                .addScaledVector(short, (j - .5) * (id ? .13 : .076));
            const offset = (i * .618 + j * .38) % 1;
            const rank = ((i * 7 + j * 13) % total) / total;
            paths.push({ start: end.clone().add(sun), end, color: j ? 0xffde77 : 0xffb44e, offset, rank });
            hits.push({ end, offset, rank });
        }
    }
    // Single batched beam draw call + 4 InstancedMeshes (120 draw calls -> 5 draw calls).
    const beams = field(root, paths, clock, band);
    const spotMesh = new InstancedMesh(new SphereGeometry(.004, 10, 8), lit(0xfff1a8), total);
    const haloMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, depthWrite: false, blending: AdditiveBlending });
    const haloMesh = new InstancedMesh(new TorusGeometry(.012, .0013, 6, 24), haloMat, total);
    const photonMesh = new InstancedMesh(new SphereGeometry(.0052, 10, 8), lit(0xfff3a5), total);
    const glowMat = lit(0xffc346, .22);
    const glowMesh = new InstancedMesh(new SphereGeometry(.0115, 10, 8), glowMat, total);
    root.add(spotMesh, haloMesh, photonMesh, glowMesh);

    const haloQuat = new Quaternion().setFromUnitVectors(v(0, 0, 1), axis);
    const idQuat = new Quaternion();
    const mat4 = new Matrix4(), pos = new Vector3(), scl = new Vector3();
    const zeroMat = new Matrix4().makeScale(0, 0, 0);
    const haloTint = new Color(0xffc950), tmpCol = new Color();

    return (time, flight, demo) => {
        const light = demo.intensity;
        const speed = .55 + .35 * light;
        beams.visible = light > 0;
        if (beams.visible) {
            beams.material.uniforms.cutoff.value = light;
            beams.material.uniforms.intensity.value = .45 + .55 * Math.sqrt(light);
        }
        glowMat.opacity = .14 + .14 * light;
        const pScale = .75 + .35 * Math.sqrt(light);

        for (let i = 0; i < total; i++) {
            const { end, offset, rank } = hits[i];
            const active = light > 0 && rank < light;
            if (!active) {
                spotMesh.setMatrixAt(i, zeroMat);
                haloMesh.setMatrixAt(i, zeroMat);
                photonMesh.setMatrixAt(i, zeroMat);
                glowMesh.setMatrixAt(i, zeroMat);
                continue;
            }
            const fraction = (time * speed + offset) % 1;
            const t = fraction * 1.28 - .08;
            if (t >= 0 && t < 1) {
                pos.copy(end).addScaledVector(sun, 1 - t);
                scl.setScalar(pScale);
                mat4.compose(pos, idQuat, scl);
                photonMesh.setMatrixAt(i, mat4);
                scl.setScalar(1);
                mat4.compose(pos, idQuat, scl);
                glowMesh.setMatrixAt(i, mat4);
            } else {
                photonMesh.setMatrixAt(i, zeroMat);
                glowMesh.setMatrixAt(i, zeroMat);
            }
            const age = (fraction + .15625) % 1;
            const impact = Math.exp(-age * 6) * (.55 + .45 * light);
            scl.setScalar(.45 + 1.1 * impact);
            mat4.compose(end, idQuat, scl);
            spotMesh.setMatrixAt(i, mat4);
            scl.setScalar(.3 + 2.3 * age);
            mat4.compose(end, haloQuat, scl);
            haloMesh.setMatrixAt(i, mat4);
            tmpCol.copy(haloTint).multiplyScalar(impact);
            haloMesh.setColorAt(i, tmpCol);
        }
        spotMesh.instanceMatrix.needsUpdate = true;
        haloMesh.instanceMatrix.needsUpdate = true;
        if (haloMesh.instanceColor) haloMesh.instanceColor.needsUpdate = true;
        photonMesh.instanceMatrix.needsUpdate = true;
        glowMesh.instanceMatrix.needsUpdate = true;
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
    const shell = mesh(root,new SphereGeometry(radius,24,16),metal(0x54b8bf),center);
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

// Interactive 3-axis reaction wheels, star-tracker sightlines, and nadir pointing swath.
function guidance(root, id) {
    const center = id ? v(.305, 0, -.108) : v(-.252, .132, .061);
    const radius = id ? .165 : .125;
    const axes = [v(0, 0, 1), v(0, 1, 0), v(1, 0, 0)];
    const palette = [0x58c8ff, 0xffb85c, 0x49f1c7];

    // Build 3 orthogonal reaction-wheel flywheel assemblies (Pitch / Roll / Yaw).
    const wheels = axes.map((axis, i) => {
        const color = palette[i];
        const holder = new Group();
        holder.position.copy(center);
        holder.quaternion.setFromUnitVectors(v(0, 0, 1), axis);
        root.add(holder);

        // Outer reference ring.
        const guideRing = new Mesh(new TorusGeometry(radius * (1 + i * .06), .0016, 10, 72), lit(color, .55));
        holder.add(guideRing);

        // Spinning flywheel rotor with metallic rim, spokes, and luminous momentum arc.
        const rotor = new Group();
        const wheelR = radius * (.44 + i * .05);
        const rim = new Mesh(new TorusGeometry(wheelR, .0045, 12, 48), metal(0x9cb8d9));
        rim.material.emissive.setHex(color);
        rim.material.emissiveIntensity = .22;
        const arc = new Mesh(new TorusGeometry(wheelR + .007, .0022, 8, 36, Math.PI * .75), lit(color, .95));
        const arc2 = new Mesh(new TorusGeometry(wheelR + .007, .0022, 8, 36, Math.PI * .75), lit(color, .95));
        arc2.rotation.z = Math.PI;
        rotor.add(rim, arc, arc2);
        for (let s = 0; s < 3; s++) {
            const spoke = new Mesh(new CylinderGeometry(.0016, .0016, wheelR * 2, 8), metal(0xd4e4f7));
            spoke.rotation.z = s * Math.PI / 3;
            rotor.add(spoke);
        }
        const hub = new Mesh(new SphereGeometry(.011, 14, 10), metal(0xeaf4ff));
        rotor.add(hub);
        holder.add(rotor);
        return { rotor, rim, arc, arc2, guideRing };
    });

    // Nadir pointing laser + translucent ground-track swath cone projecting downward.
    const nadirDir = id ? v(0, -1, 0) : v(-.85, -.52, 0).normalize();
    const beamLen = id ? .30 : .33;
    const beamEnd = center.clone().addScaledVector(nadirDir, beamLen);
    const beamMat = lit(0x49f1c7, .92);
    const beam = cylinder(root, center, beamEnd, .0024, .0024, beamMat);
    beam.renderOrder = 6;

    const coneMat = new MeshBasicMaterial({
        color: 0x49f1c7, transparent: true, opacity: .13, side: DoubleSide, depthWrite: false
    });
    const cone = new Mesh(new ConeGeometry(radius * .46, beamLen, 32, 1, true), coneMat);
    cone.position.copy(interpolate(center, beamEnd, .5));
    cone.quaternion.setFromUnitVectors(v(0, -1, 0), nadirDir);
    cone.renderOrder = 4;
    root.add(cone);

    // Ground-target crosshair reticle at the nadir footprint.
    const reticleOuter = ring(root, beamEnd, nadirDir, radius * .46, .0022, 0x49f1c7);
    const reticleInner = ring(root, beamEnd, nadirDir, radius * .17, .0018, 0xffffff);
    const targetDot = mesh(root, new SphereGeometry(.0065, 14, 10), lit(0xffffff, .95), beamEnd);

    // Dual-head star-tracker sightlines grouped cleanly on the skyward side (away from Earth).
    const starDirs = [
        id ? v(-.62, .68, .38).normalize() : v(.55, .75, .36).normalize(),
        id ? v(-.38, .84, .18).normalize() : v(.34, .82, .12).normalize()
    ];
    const stars = starDirs.map((dir, i) => {
        const tip = center.clone().addScaledVector(dir, radius * (i === 0 ? 1.72 : 1.48));
        const lineMat = new LineBasicMaterial({ color: 0x9ec8ff, transparent: true, opacity: .5 });
        const line = new Line(new BufferGeometry().setFromPoints([center, tip]), lineMat);
        const star = mesh(root, new SphereGeometry(i === 0 ? .007 : .005, 12, 8), lit(0xeef6ff, .95), tip);
        const glow = mesh(root, new SphereGeometry(i === 0 ? .017 : .011, 12, 8), lit(0x88bfff, .28), tip);
        const sightRing = i === 0 ? ring(root, tip, dir, .022, .0018, 0x9ec8ff) : null;
        root.add(line);
        return { star, glow, lineMat, sightRing };
    });

    const lockColor = new Color(0x3de085);
    const slewColor = new Color(0xffb44e);
    const whiteColor = new Color(0xffffff);
    const curColor = new Color();

    return (time, flight, demo) => {
        const spins = demo.spins || [time * 1.4, time * 1.4, time * 1.4];
        const torques = demo.torques || [0, 0, 0];
        const activeAxis = demo.activeAxis ?? 0;
        const focus = demo.busFocus || "axis";
        const locked = demo.locked;
        curColor.copy(locked ? lockColor : slewColor);

        // Map [roll(Z), pitch(X), yaw(Y)] onto the 3 orthogonal wheel assemblies.
        const order = [0, 2, 1];
        wheels.forEach(({ rotor, rim, arc, arc2, guideRing }, i) => {
            const axisIdx = order[i];
            const torqueLevel = Math.min(1, Math.abs(torques[axisIdx] || 0) / 30);
            const selected = focus === "axis" && axisIdx === activeAxis;
            const dim = focus !== "axis";
            const dir = i === 1 ? -1 : 1;
            rotor.rotation.z = dir * (spins[axisIdx] * 1.35 + time * .7);
            rim.material.emissiveIntensity = (selected ? .36 : dim ? .10 : .16) + .55 * torqueLevel;
            arc.material.opacity = arc2.material.opacity = (selected ? .82 : dim ? .22 : .42) + .25 * torqueLevel;
            guideRing.material.opacity = (selected ? .72 : dim ? .16 : .28) + .25 * torqueLevel;
        });

        const nadirFocus = focus === "nadir";
        beamMat.color.copy(curColor);
        beamMat.opacity = nadirFocus ? 1 : .86;
        coneMat.color.copy(curColor);
        coneMat.opacity = nadirFocus ? .26 : (locked ? .11 : .2);
        reticleOuter.material.color.copy(curColor);
        const pulse = nadirFocus
            ? 1.08 + .1 * Math.sin(time * 7)
            : (locked ? 1 + .05 * Math.sin(time * 3.5) : 1 + .14 * Math.sin(time * 12));
        reticleOuter.scale.setScalar(pulse);
        reticleInner.scale.setScalar(1 + .08 * Math.sin(time * 5));
        targetDot.material.color.copy(locked ? lockColor : whiteColor);

        const starFocus = focus === "star";
        stars.forEach(({ star, glow, lineMat, sightRing }, i) => {
            const twinkle = (starFocus ? 1.25 : .88) + .2 * Math.sin(time * (3.1 + i * 1.3) + i * 2);
            star.scale.setScalar(twinkle);
            glow.scale.setScalar(twinkle * (starFocus ? 1.45 : 1.12));
            lineMat.opacity = starFocus ? .95 : .42;
            if (sightRing) {
                sightRing.material.opacity = starFocus ? .95 : .45;
                sightRing.scale.setScalar(starFocus ? 1.15 + .12 * Math.sin(time * 6) : 1);
            }
        });
    };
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
