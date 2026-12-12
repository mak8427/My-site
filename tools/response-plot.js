import {
    BoxGeometry, BufferGeometry, Color, DataTexture, Float32BufferAttribute, Group,
    LinearFilter, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, ShaderMaterial,
    SphereGeometry, Vector3
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// A display approximation in the visible range and explicit false colour in IR.
const palettes = [
    [[380,0xa634fa],[417,0x6a22d7],[441,0x2410bc],[463,0x0747fa],[489,0x04c9ff],
        [503,0x00ece6],[525,0x06bc63],[539,0x64d610],[565,0xf5fa00],[588,0xffcb00],
        [614,0xff7500],[647,0xff2805],[695,0xff0710],[740,0xcd051d]],
    [[680,0xf44354],[745,0xf780b2],[865,0xc45bff],[945,0x5266ff],[1200,0x0085c7],
        [1380,0x16e9d8],[1600,0xe2ce46],[1950,0xff853a],[2400,0xc51e74]],
    [[10000,0x492599],[10600,0x8e237b],[11200,0xdc3359],[12000,0xff8114],[13000,0xffeda1]]
];

export function wavelengthColor(nm, region) {
    const stops = palettes[region];
    const i = stops.findIndex(([limit]) => nm <= limit);
    if (i < 0) return new Color(stops.at(-1)[1]);
    if (!i) return new Color(stops[0][1]);
    const [a, color] = stops[i-1], [b, next] = stops[i];
    return new Color(color).lerp(new Color(next), (nm-a)/(b-a));
}

export function sensitivity(curve,nm) {
    const i = (nm-curve.start)/curve.step;
    if (i < 0 || i > curve.samples.length-1) return 0;
    const a = Math.floor(i), b = Math.min(curve.samples.length-1, a+1);
    return curve.samples[a] + (i-a)*(curve.samples[b]-curve.samples[a]);
}

// A continuous spectrum across all faces of a bevelled solid. X is linear
// in wavelength. The white trace on its front is measured relative response.
export function responsePlot(scene) {
    const group = new Group();
    const texels = new Uint8Array(1024*4);
    const palette = new DataTexture(texels,1024,1);
    palette.magFilter = palette.minFilter = LinearFilter;
    const surface = new ShaderMaterial({
        uniforms: { palette:{value:palette}, cursor:{value:0}, time:{value:0} },
        vertexShader: `
            varying vec3 p, n;
            void main(){
                p = position;
                n = normalize(normalMatrix * normal);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
            }`,
        fragmentShader: `
            varying vec3 p,n;
            uniform sampler2D palette;
            uniform float cursor,time;
            void main(){
                float x = p.x+.5;
                vec3 normal = normalize(n);
                vec3 rgb = texture2D(palette,vec2(x,.5)).rgb;
                float key = max(0.,dot(normal,normalize(vec3(-.2,.65,.95))));
                float edge = pow(1.-abs(normal.z),2.);
                float glint = exp(-abs(x-cursor)*62.);
                float sheen = pow(.5+.5*cos(x*8. + p.y*.9 - time*.7),12.);
                rgb *= .78 + .22*p.y + .26*key;
                rgb += .28*glint + .12*edge + .065*sheen;
                rgb += vec3(.32)*pow(max(0.,dot(normal,normalize(vec3(-.1,.38,.92)))),22.);
                gl_FragColor = vec4(rgb,1.);
            }`
    });
    const slab = new Mesh(new RoundedBoxGeometry(1,1,1,4,.037),surface);
    const trace = new Line(new BufferGeometry(),new LineBasicMaterial({ color:0xffffff }));
    const shade = new Mesh(new BufferGeometry(), new MeshBasicMaterial({
        color:0x101031, transparent:true, opacity:.28, depthWrite:false
    }));
    const reader = new Group();
    const white = new MeshBasicMaterial({color:0xffffff});
    const marker = new Mesh(new SphereGeometry(1,20,16),white);
    const guide = new Mesh(new BoxGeometry(1,1,1),white);
    const bridge = new Mesh(new BoxGeometry(1,1,1),white);
    reader.add(guide,bridge);
    group.add(slab,trace,shade,reader,marker);
    let pitch = .42, u = .5, response = 0, region = -1;
    function build(curve, zone, min, max) {
        if (zone !== region) {
            region = zone;
            for (let i=0; i<1024; i++) {
                const c = wavelengthColor(max-(max-min)*i/1023,zone).convertLinearToSRGB();
                texels.set([255*c.r,255*c.g,255*c.b,255],i*4);
            }
            palette.needsUpdate = true;
        }
        const crest = [], positions = [], indices = [];
        const at = nm => (max-nm)/(max-min)-.5;
        const points = curve.samples.map((_,i) => curve.start + i*curve.step)
            .filter(nm => nm > min && nm < max).reverse();
        [max,...points,min].forEach((nm,i) => {
            const x = at(nm), y = -.42 + sensitivity(curve,nm)*.84;
            crest.push(new Vector3(x,y,.514));
            positions.push(x,-.45,.508,x,y,.508);
            const b = i*2;
            if (i) indices.push(b-2,b,b+1,b-2,b+1,b-1);
        });
        shade.geometry.dispose();
        shade.geometry = new BufferGeometry();
        shade.geometry.setAttribute("position",new Float32BufferAttribute(positions,3));
        shade.geometry.setIndex(indices);
        trace.geometry.dispose();
        trace.geometry = new BufferGeometry().setFromPoints(crest);
        scene.add(group);
    }
    function sample(x, y) {
        u = x;
        response = y;
    }
    function render(bounds, viewportHeight, visible, phase, time) {
        group.visible = visible;
        if (!visible) return;
        const width = bounds.width*.9 - 18;
        const room = Math.max(45,bounds.height*.46 - 82);
        const height = Math.min(room*.82,width*.24);
        const depth = height*.58;
        const rise = Math.min(1,(phase-.6)/.4);
        group.position.set(bounds.left+bounds.width/2,viewportHeight-bounds.bottom+49+room/2,4200);
        group.rotation.set(pitch+(1-rise)*.45,-.08,0,"YXZ");
        group.scale.set(1,rise,1);
        surface.uniforms.cursor.value = u;
        surface.uniforms.time.value = time;
        slab.scale.set(width,height,depth);
        trace.scale.copy(slab.scale);
        shade.scale.copy(slab.scale);
        reader.position.x = marker.position.x = (u-.5)*width;
        marker.position.y = height*(-.42+.84*response);
        marker.position.z = depth*.53 + 1;
        marker.scale.setScalar(Math.min(6,height*.069));
        guide.position.z = depth*.52;
        guide.scale.set(2,height*1.05,2);
        bridge.position.y = height*.522;
        bridge.scale.set(2,2,depth*1.05);
    }
    return {
        build, sample, render,
        tilt(delta) { pitch = Math.max(-.68,Math.min(.94,pitch+delta)); },
        hide() { scene.remove(group); }
    };
}
