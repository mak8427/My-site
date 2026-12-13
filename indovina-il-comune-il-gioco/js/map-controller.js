import {
    WebGLRenderer, Scene, OrthographicCamera, CanvasTexture, SRGBColorSpace, Group, Raycaster,
    Vector3, Vector2, PlaneGeometry, BufferGeometry, Float32BufferAttribute, Mesh, DoubleSide,
    MeshBasicMaterial, MeshStandardMaterial, DirectionalLight, HemisphereLight, Color
} from 'three';

const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const polygons = geometry => geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
const SIZE = 160;
const TEX = 1536;

function bounds(features) {
    let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
    for (const {geometry} of features) for (const poly of polygons(geometry)) {
        for (const ring of poly) for (const [x, y] of ring) {
            west = Math.min(west, x);
            south = Math.min(south, y);
            east = Math.max(east, x);
            north = Math.max(north, y);
        }
    }
    const w = (east - west) * Math.cos((north + south) * Math.PI / 360);
    const h = north - south;
    const scale = 2 / Math.max(w, h);
    return {
        width:w*scale, height:h*scale,
        uv: (x,y) => [(x-west)/(east-west), (north-y)/(north-south)]
    };
}

function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = TEX;
    return canvas.getContext('2d');
}

// The northernmost sample is the first row in the relief file.
function terrain(data, width, height) {
    const plane = new PlaneGeometry(width, height, SIZE-1, SIZE-1);
    const colors = [];
    const ramp = ['#76dab7','#8ad99c','#c9df81','#97c773','#61ae89','#79cfc1','#ceeee3','#fff9de'].map(c => new Color(c));
    const heights = new Float32Array(SIZE * SIZE);
    for (let i=0; i<heights.length; i++) {
        const elevation = 5000 * (data[i]/255)**2;
        const t = Math.min(6.999, (elevation/3000)**.68 * 7);
        const k = Math.floor(t);
        ramp[k].clone().lerp(ramp[k+1], t-k).toArray(colors, i*3);
        heights[i] = Math.min(.255, elevation*.000066);
        plane.attributes.position.setZ(i, heights[i]);
    }
    plane.setAttribute('color', new Float32BufferAttribute(colors,3));
    plane.computeVertexNormals();
    function at(u,v) {
        const x = clamp(u,0,1)*(SIZE-1), y = clamp(v,0,1)*(SIZE-1);
        const a = Math.min(SIZE-2,Math.floor(x)), b = Math.min(SIZE-2,Math.floor(y));
        const i = a + b*SIZE, dx = x-a, dy = y-b;
        return dx+dy<1 ? heights[i]*(1-dx-dy)+heights[i+1]*dx+heights[i+SIZE]*dy :
            heights[i+SIZE+1]*(dx+dy-1)+heights[i+SIZE]*(1-dx)+heights[i+1]*(1-dy);
    }
    return {plane, at};
}

// Build the cut edges around islands and holes in layers, following the terrain.
function coast(outline, {uv,width,height}, at) {
    const pos = [], colors = [], edge = new Path2D();
    for (const f of outline.features) for (const poly of polygons(f.geometry)) for (const ring of poly) {
        let prev;
        for (const pt of ring) {
            const [u,v] = uv(...pt);
            if (!prev) {
                edge.moveTo(u*TEX,v*TEX);
                prev = [u,v];
                continue;
            }
            edge.lineTo(u*TEX,v*TEX);
            const [a,b] = prev;
            const steps = Math.ceil(Math.hypot(u-a,v-b)*SIZE*1.6);
            const point = (s,t) => [(s-.5)*width,(.5-t)*height,at(s,t)];
            let p = point(a,b);
            for (let n=1;n<=steps;n++) {
                const q = point(a+(u-a)*n/steps,b+(v-b)*n/steps);
                const shade = .77 + .21*Math.sin(Math.atan2(q[1]-p[1],q[0]-p[0])+.7);
                const layer = (z0, z1, bottom, color) => {
                    const c = new Color(color).multiplyScalar(shade);
                    pos.push(p[0],p[1],z0, q[0],q[1],z1, p[0],p[1],bottom,
                             q[0],q[1],z1, q[0],q[1],bottom, p[0],p[1],bottom);
                    for(let j=0;j<6;j++) colors.push(c.r,c.g,c.b);
                };
                layer(p[2],q[2],-.015,'#58bd99');
                layer(-.015,-.015,-.066,'#27708b');
                layer(-.066,-.066,-.079,'#85dbca');
                layer(-.079,-.079,-.122,'#314776');
                layer(-.122,-.122,-.14,'#171a39');
                p=q;
            }
            prev=[u,v];
        }
        edge.closePath();
    }
    const sides = new BufferGeometry();
    sides.setAttribute('position',new Float32BufferAttribute(pos,3));
    sides.setAttribute('color',new Float32BufferAttribute(colors,3));
    return {sides,edge};
}

export class Board {
    constructor(container, select, hover) {
        this.container = container;
        this.select = select;
        this.hover = hover;
        this.scene = new Scene();
        this.camera = new OrthographicCamera(-1,1,1,-1,.1,30);
        this.camera.position.z=5;
        this.group = new Group();
        this.scene.add(this.group);
        const sun = new DirectionalLight(0xfff6db,2.1);
        sun.position.set(-3,4,5);
        this.scene.add(sun,new HemisphereLight(0xfaffff,0xd4e4ff,1.66));
        this.ray = new Raycaster();
        const canvas = document.createElement('canvas');
        try {
            const context=canvas.getContext('webgl2',{alpha:true,antialias:true});
            if (context) this.renderer = new WebGLRenderer({canvas, context, alpha:true, antialias:true});
        } catch { /* The same province paths are available without WebGL. */ }
        this.canvas = this.renderer ? canvas : document.createElement('canvas');
        this.flat = this.renderer ? null : this.canvas.getContext('2d');
        this.canvas.dataset.renderer = this.renderer ? 'three' : 'canvas';
        container.append(this.canvas);
        this.faces = surface();
        this.texture = new CanvasTexture(this.faces.canvas);
        this.texture.colorSpace = SRGBColorSpace;
        this.texture.anisotropy = this.renderer ? Math.min(4, this.renderer.capabilities.getMaxAnisotropy()) : 1;
        this.marker = document.querySelector('#marker');
        this.compass = document.querySelector('#compass');
        this.reset();
        this.bind();
        new ResizeObserver(()=>this.resize()).observe(container);
    }

    load(regions, outline, relief, entries, found) {
        this.group.children.forEach(mesh=>{mesh.geometry.dispose();mesh.material.dispose()});
        this.group.clear();
        this.bounds = bounds(regions.features);
        const {width,height,uv} = this.bounds;
        this.shapes = new Map();
        for (const {properties, geometry} of regions.features) {
            const path = new Path2D();
            for(const poly of polygons(geometry)) for(const ring of poly) {
                ring.forEach(([x,y],i)=>{
                    const [u,v]=uv(x,y);
                    if (i===0) path.moveTo(u*TEX,v*TEX);
                    else path.lineTo(u*TEX,v*TEX);
                });
                path.closePath();
            }
            this.shapes.set(properties.istatCode,path);
        }
        this.entries=entries;
        const {plane,at}=terrain(relief,width,height);
        this.at=at;
        const {sides,edge}=coast(outline,this.bounds,at);
        this.edge=edge;
        this.top = new Mesh(plane,new MeshStandardMaterial({
            map:this.texture,alphaTest:.36,vertexColors:true,flatShading:true,roughness:1
        }));
        // Keep found tiles gold regardless of the natural altitude colour.
        this.top.material.onBeforeCompile = shader => {
            shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
                'if (diffuseColor.b > 0.3 && diffuseColor.r > 0.3) diffuseColor.rgb *= vColor.rgb;');
        };
        this.group.add(this.top,new Mesh(sides,new MeshBasicMaterial({side:DoubleSide,vertexColors:true})));
        this.found=new Set(found);
        this.selected=null;
        this.hot=null;
        this.reset();
        this.paint();
        this.resize();
    }

    paint() {
        const ctx=this.faces;
        ctx.clearRect(0,0,TEX,TEX);
        ctx.lineJoin='round';
        ctx.lineWidth=3.1;
        for(const [code,path] of this.shapes) {
            const light = 240 + Number(code)%16;
            ctx.fillStyle=this.found.has(code) ? '#ffb522' : this.hot===code || this.selected===code ?
                '#ffdf72' : this.flat ? '#76d3ac' : 'rgb('+light+','+light+','+light+')';
            ctx.fill(path,'evenodd');
            ctx.strokeStyle='#1b4554';
            ctx.stroke(path);
        }
        ctx.lineWidth=4.5;
        ctx.strokeStyle='#d5ffe2';
        ctx.stroke(this.edge);
        for (const code of [this.hot,this.selected]) {
            if (!this.shapes.has(code)) continue;
            ctx.strokeStyle = this.found.has(code) ? '#fff1ab' : '#fffad4';
            ctx.lineWidth = 6;
            ctx.stroke(this.shapes.get(code));
        }
        this.texture.needsUpdate=true;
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
        const {clientWidth:w,clientHeight:h} = this.container;
        if(!w||!h) return;
        this.w=w; this.h=h;
        const dpr=Math.min(window.devicePixelRatio,2,Math.sqrt(2300000/(w*h)));
        if(this.renderer) {
            this.renderer.setPixelRatio(dpr);
            this.renderer.setSize(w,h,false);
        } else {
            this.canvas.width=w*dpr; this.canvas.height=h*dpr;
        }
        this.schedule();
    }

    schedule() {
        if(this.frame) return;
        this.frame=requestAnimationFrame(()=>{
            this.frame=0;
            if(this.top&&this.w) this.draw();
        });
    }

    draw() {
        const {width,height}=this.bounds;
        const {w,h,camera,pan,yaw,tilt}=this;
        const scale=Math.min(w*.90/(width+.09*height),h*.84/(height*.84+.12*width+.12))*this.zoom;
        this.scale=scale;
        camera.left=-w/(2*scale); camera.right=-camera.left;
        camera.top=h/(2*scale); camera.bottom=-camera.top;
        camera.updateProjectionMatrix();
        this.group.rotation.set(-tilt,0,yaw,'XYZ');
        this.group.position.set(pan.x/scale,-pan.y/scale,0);
        this.compass.style.transform='rotate('+(-yaw)+'rad)';
        if (this.renderer) this.renderer.render(this.scene,camera);
        else {
            const c=this.flat;
            c.setTransform(this.canvas.width/w,0,0,this.canvas.height/h,0,0);
            c.clearRect(0,0,w,h);
            c.translate(w/2+pan.x,h/2+pan.y);
            c.scale(scale,scale*Math.cos(tilt));
            c.rotate(-yaw);
            c.drawImage(this.faces.canvas,-width/2,-height/2,width,height);
        }
        if(this.selected) {
            const {x,y}=this.position(this.selected);
            this.marker.style.left=clamp(x,60,w-60)+'px';
            this.marker.style.top=clamp(y,54,h-6)+'px';
            this.marker.style.transform='translate(-50%,-100%)';
            this.marker.hidden=x<0||x>w||y<0||y>h;
        }
    }

    position(code) {
        const {lng,lat}=this.entries.get(code).focusPoint;
        const {width,height,uv}=this.bounds;
        const [u,v]=uv(lng,lat);
        const point=new Vector3((u-.5)*width,(.5-v)*height,this.renderer?this.at(u,v):0);
        this.group.updateMatrixWorld();
        point.applyMatrix4(this.group.matrixWorld);
        return {x:this.w/2+point.x*this.scale,y:this.h/2-point.y*this.scale};
    }

    focus(code, reveal=false) {
        this.selected=code;
        this.marker.hidden=!code;
        if(code) {
            this.marker.querySelector('span').textContent=this.found.has(code)?this.entries.get(code).officialName:'?';
            if(reveal&&this.scale) {
                const p=this.position(code);
                if(p.x<45||p.y<60||p.x>this.w-45||p.y>this.h-45) this.pan.add(new Vector2(this.w/2-p.x,this.h/2-p.y));
            }
        }
        this.paint();
    }

    hit(x,y) {
        if (!this.top||!this.scale) return;
        let u,v;
        if(this.renderer) {
            this.ray.setFromCamera(new Vector2(2*x/this.w-1,1-2*y/this.h),this.camera);
            const hit=this.ray.intersectObject(this.top)[0];
            if(!hit) return;
            u=hit.uv.x; v=1-hit.uv.y;
        } else {
            const p=new Vector2((x-this.w/2-this.pan.x)/this.scale,(y-this.h/2-this.pan.y)/(this.scale*Math.cos(this.tilt)));
            p.rotateAround(new Vector2(),this.yaw);
            u=.5+p.x/this.bounds.width; v=.5+p.y/this.bounds.height;
        }
        for(const [code,path] of this.shapes) if(this.faces.isPointInPath(path,u*TEX,v*TEX,'evenodd')) return code;
    }

    magnify(factor,x=this.w/2,y=this.h/2) {
        const zoom=clamp(this.zoom*factor,.65,6);
        const ratio=zoom/this.zoom;
        this.pan.x=(this.pan.x-x+this.w/2)*ratio+x-this.w/2;
        this.pan.y=(this.pan.y-y+this.h/2)*ratio+y-this.h/2;
        this.zoom=zoom;
        this.schedule();
    }

    bind() {
        const el=this.container, touches=new Map();
        const position=e=>{
            const r=el.getBoundingClientRect();
            return new Vector2(e.clientX-r.left,e.clientY-r.top);
        };
        let moved=false, pan=false, origin, timer;
        const clear=()=>{
            clearTimeout(timer);
            if(this.hot){this.hot=null;this.hover(null);this.paint()}
        };
        el.onpointerdown=e=>{
            clear();
            el.setPointerCapture(e.pointerId);
            origin=position(e);
            touches.set(e.pointerId,origin);
            moved=touches.size>1;
            pan=e.button!==0||e.shiftKey;
        };
        el.onpointermove=e=>{
            const p=position(e),last=touches.get(e.pointerId);
            if(!last) {
                clearTimeout(timer);
                if(e.pointerType==='mouse') timer=setTimeout(()=>{
                    const code=this.hit(p.x,p.y);
                    if(this.hot!==code){this.hot=code;this.hover(code);this.paint()}
                },65);
                return;
            }
            if(!moved&&origin.distanceTo(p)<4) return;
            moved=true;
            const delta=p.clone().sub(last);
            if(touches.size===2) {
                const other=[...touches.values()].find(v=>v!==last);
                this.magnify(p.distanceTo(other)/Math.max(1,last.distanceTo(other)),other.x,other.y);
                this.pan.addScaledVector(delta,.5);
            } else if(pan||this.zoom>1.3&&!e.altKey) this.pan.add(delta);
            else {
                this.yaw=(this.yaw+delta.x*.008)%TAU;
                this.tilt=clamp(this.tilt+delta.y*.006,.02,1.18);
            }
            touches.set(e.pointerId,p);
            this.schedule();
        };
        el.onpointerup=e=>{
            if(touches.has(e.pointerId)&&!moved){
                const p=position(e);
                this.select(this.hit(p.x,p.y));
            }
            touches.delete(e.pointerId);
        };
        el.onlostpointercapture=el.onpointercancel=e=>touches.delete(e.pointerId);
        el.onpointerleave=clear;
        el.oncontextmenu=e=>e.preventDefault();
        el.onwheel=e=>{
            e.preventDefault();
            const p=position(e);
            this.magnify(Math.exp(clamp(-e.deltaY*.0018,-.4,.4)),p.x,p.y);
        };
        el.onkeydown=e=>{
            if(e.key==='Home') this.reset();
            else if(e.key==='+'||e.key==='=') this.magnify(1.25);
            else if(e.key==='-') this.magnify(.8);
            else if(e.key.startsWith('Arrow')){
                this.yaw+=e.key==='ArrowLeft'?-.13:e.key==='ArrowRight'?.13:0;
                this.tilt=clamp(this.tilt+(e.key==='ArrowUp'?-.1:e.key==='ArrowDown'?.1:0),.02,1.18);
                this.schedule();
            } else return;
            e.preventDefault();
        };
    }
}
