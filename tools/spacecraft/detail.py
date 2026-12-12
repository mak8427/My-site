"""Export named, pickable subsystems for the optional Three.js close-up."""
from pathlib import Path
import bpy
import bmesh
from math import sin, cos, tau
from mathutils import Matrix

root = Path(__file__).resolve().parents[2]
folder = root / 'tools' / 'spacecraft'
dest = root / 'assets' / 'orbit'


def export(name, classify):
    parts = {k: [] for k in ('array', 'payload', 'bus')}
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH':
            continue
        mesh = obj.data
        by_part = {key: set() for key in parts}
        for face in mesh.polygons:
            material = mesh.materials[face.material_index].name
            by_part[classify(obj.name, material, face.center)].add(face.index)
        for key, keep in by_part.items():
            if not keep:
                continue
            cut = mesh.copy()
            bm = bmesh.new()
            bm.from_mesh(cut)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context='FACES')
            bm.to_mesh(cut)
            bm.free()
            piece = bpy.data.objects.new(key, cut)
            bpy.context.collection.objects.link(piece)
            parts[key].append(piece)
        bpy.data.objects.remove(obj, do_unlink=True)
    for key, pieces in parts.items():
        bpy.ops.object.select_all(action='DESELECT')
        for piece in pieces:
            piece.select_set(True)
        bpy.context.view_layer.objects.active = pieces[0]
        if len(pieces) > 1:
            bpy.ops.object.join()
        pieces[0].name = key
    bpy.ops.export_scene.gltf(filepath=str(dest / (name+'-detail.glb')), export_format='GLB')


def landsat(obj, material, p):
    if 'solarpanel' in material or p.x > -.171 and p.y < -.10:
        return 'array'
    return 'payload' if p.y > .025 else 'bus'


bpy.ops.wm.open_mainfile(filepath=str(folder / 'landsat.blend'))
export('landsat', landsat)

# Reuse the procedural Sentinel source without writing over the orbital asset.
source = (folder / 'sentinel.py').read_text().split('objects = list(')[0]
exec(source)
for i in range(3):
    x = -1.05 - i*1.83
    for side in (-1,1):
        for j in range(14):
            box(x-.764+j*.1175,-.047,side*.604,.004,.004,1.1,grid)
        for z in (.08,1.14):
            box(x,-.05,side*z,1.635,.008,.01,foil)
        box(x+.81,.05,side*.59,.06,.085,1.18,dark)
    for z in (-.96,0,.96):
        tube((x+.91,0,z-.112),(x+.91,0,z+.112),.041,foil)
finish('Panel details', Matrix.Translation((0,-.55,.18)) @ Matrix.Rotation(1.34,4,'X'))

# Foil seams and edge rails on the thermal blankets.
for sy, length in [(-.55,1.54),(1.14,1.8)]:
    for side in (-1,1):
        x=.77+side*.913
        for z in (-.884,.884):
            box(x,sy,z,.044,length,.047,silver)
        for j in range(8):
            y=sy-length/2+length*(j+.5)/8
            for k in range(5):
                z=(k-2)*.34
                border = [(x,y+u*length/16,z+v*.17) for u,v in ((-1,-1),(1,-1),(1,1),(-1,1))]
                center=(x+side*rng.uniform(.012,.049),y+rng.uniform(-.06,.06),z+rng.uniform(-.11,.11))
                for n in range(4):
                    tri=[border[n-1],border[n],center]
                    face(tri if side>0 else tri[::-1],rng.choice([gold,gold,foil]))
        for z in (-.57,.57):
            box(x+side*.05,sy,z,.012,length,.029,bronze)
    for x in (-.066,1.61):
        box(x,sy,-.93,.06,length,.035,silver)
        for i in range(7):
            y=sy+(i-3)*length/7
            tube((x,y,-.945),(x,y,-.963),.022,dark,8)
    for y in [sy-length/2+.055,sy+length/2-.055]:
        box(.77,y,-.928,1.62,.038,.03,bronze)
for i in range(20):
    x=.7+.448*cos(i*tau/20)
    y=-.55+.448*sin(i*tau/20)
    tube((x,y,-1.286),(x,y,-1.301),.015,dark,8)
for i in range(16):
    x=.7+.37*cos(i*tau/16)
    y=-.55+.37*sin(i*tau/16)
    tube((x,y,-1.298),(x,y,-1.307),.012,silver,8)
for x in (.12,1.36):
    for j in range(7):
        tube((x,-1.01+j*.147,-1.14),(x,-1.01+j*.147,-1.2),.029,bronze,8)
for j in range(12):
    box(.82,1.15+(j-5.5)*.084,-1.243,.99,.005,.009,silver)
finish('Finishing details')
objects = list(bpy.context.scene.objects)
points = [v.co.copy() for o in objects for v in o.data.vertices]
center = Vector([(min(v[i] for v in points)+max(v[i] for v in points))/2 for i in range(3)])
scale = .47/max((v-center).length for v in points)
for o in objects:
    o.data.transform(Matrix.Scale(scale,4) @ Matrix.Translation(-center))


def sentinel(obj, material, p):
    if obj in ('Solar array','Panel details'):
        return 'array'
    return 'payload' if p.y < (.22-center.y)*scale else 'bus'


export('sentinel-2', sentinel)
