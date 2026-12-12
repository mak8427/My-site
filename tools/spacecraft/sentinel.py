"""Illustrative Sentinel-2, based on the Copernicus S2 Mission schematic
and ESA's deployed spacecraft views. Coordinates in approximate metres.
Run in Blender from the repository root to regenerate the two output files.
"""
from pathlib import Path
from math import cos, sin, tau
from random import Random

import bpy
from mathutils import Vector, Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = Random(82)
materials = []


def material(name, color, metallic=.28, roughness=.42):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = roughness
    m.diffuse_color = (*color, 1)
    materials.append(m)
    return len(materials)-1


gold = material("Thermal insulation", (.91, .54, .12), .49)
foil = material("Pale foil", (1, .78, .38), .51)
bronze = material("Amber seams", (.46, .22, .048))
silver = material("Aluminium", (.72, .78, .88), .4)
dark = material("Graphite", (.019, .025, .049))
black = material("Aperture", (.002, .004, .011))
indigo = material("Photovoltaic cells", (.01, .025, .118), .15)
blue = material("Cell string", (.021, .04, .173), .17)
grid = material("Busbars", (.17, .245, .44))
white = material("Ceramic", (.94, .94, .95), .05)

vertices, faces, slots = [], [], []


def face(points, mat):
    start = len(vertices)
    vertices.extend(points)
    faces.append(tuple(range(start, len(vertices))))
    slots.append(mat)


def solid(base, offset, mat):
    top = [Vector(v)+Vector(offset) for v in base]
    face(base[::-1], mat)
    face(top, mat)
    for i, v in enumerate(base):
        face([base[i-1], v, top[i], top[i-1]], mat)


def box(x, y, z, w, d, h, mat):
    solid([(x+a*w/2, y+b*d/2, z-h/2) for a,b in
           ((-1,-1),(1,-1),(1,1),(-1,1))],(0,0,h),mat)


def tube(a, b, r, mat, n=12):
    delta = Vector(b)-Vector(a)
    rotation = delta.to_track_quat('Z','Y')
    solid([Vector(a)+rotation @ Vector((r*cos(tau*i/n),r*sin(tau*i/n),0))
           for i in range(n)],delta,mat)


def finish(name, transform=Matrix.Identity(4)):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    for m in materials:
        mesh.materials.append(m)
    for polygon, slot in zip(mesh.polygons,slots):
        polygon.material_index = slot
    mesh.transform(transform)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    vertices.clear()
    faces.clear()
    slots.clear()


# Three hinged sections, each with a pair of photovoltaic fields.
for i in range(3):
    x = -1.05 - i*1.83
    box(x,0,0,1.76,.063,2.44,silver)
    for sign in (-1,1):
        z = sign*.604
        box(x,0,z,1.685,.076,1.143,dark)
        for k in range(14):
            xx = x-.764+k*.1175
            box(xx,-.04,z,.111,.012,1.1,indigo if (i+k)%3 else blue)
        for k in range(1,8):
            box(x,-.047,z-.55+k*.1375,1.635,.003,.006,grid)
        for xx in (x-.75,x+.75):
            box(xx,-.05,sign*1.191,.12,.028,.05,dark)
    for z in (-.96,0,.96):
        tube((x+.91,0,z-.088),(x+.91,0,z+.088),.071,dark)
        box(x+.88,-.057,z,.168,.03,.072,silver)
# Turn the array on its hinge to keep the cells in view from the imaging side.
finish("Solar array", Matrix.Translation((0,-.55,.18)) @ Matrix.Rotation(1.34,4,'X'))

# Bus and imaging instrument, with faceted thermal blankets and taped seams.
box(.77,.37,0,1.75,3.37,1.76,bronze)
for y,depth in [(-.55,1.54),(1.14,1.8)]:
    box(.77,y,0,1.81,depth,1.83,gold)
    for side in (-1,1):
        box(.77,y+side*depth/2,0,1.835,.032,1.862,foil)
        box(.77+side*.89,y,.91,.048,depth,.065,silver)
    box(.77,y,.932,1.62,depth-.08,.04,bronze)
    for row in range(7):
        x=.77+(row-3)*.255
        y0=y-depth/2-.022
        edge=[(x+a*.127,y0,b*.895) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1))]
        mid=(x+rng.uniform(-.115,.115), y0-rng.uniform(.012,.065),rng.uniform(-.8,.8))
        for j in range(4):
            face([edge[j-1],edge[j],mid],rng.choice([foil,gold,gold,gold]))
        if row%2==0:
            box(x,y0-.046,0,.017,.024,1.8,bronze)
    for j in range(5):
        box(1.69,y+(j-2)*depth/5,0,.035,.021,1.8,foil)
box(.72,-.55,-1.035,1.42,1.3,.28,foil)
box(.72,-.55,-1.20,1.22,1.16,.058,dark)
tube((.7,-.55,-1.21),(.7,-.55,-1.29),.47,silver,24)
tube((.7,-.55,-1.29),(.7,-.55,-1.30),.425,black,32)
# Concentric baffle and inset glass on the visible face of the imager.
tube((.7,-.55,-1.30),(.7,-.55,-1.31),.345,bronze,32)
tube((.7,-.55,-1.31),(.7,-.55,-1.32),.318,dark,32)
tube((.7,-.55,-1.32),(.7,-.55,-1.33),.253,black,32)
tube((.7,-.55,-1.33),(.7,-.55,-1.34),.191,indigo,32)
for x in (.19,1.21):
    for y in (-1.02,-.08):
        tube((x,y,-1.23),(x,y,-1.26),.035,silver,8)
tube((.82,1.15,-.93),(.82,1.15,-1.20),.67,dark,28)
tube((.82,1.15,-1.20),(.82,1.15,-1.23),.69,silver,28)
tube((.82,1.15,-1.23),(.82,1.15,-1.24),.605,white,28)
for i in range(12):
    x = .82 + .646*cos(tau*i/12)
    y = 1.15 + .646*sin(tau*i/12)
    tube((x,y,-1.23),(x,y,-1.25),.025,dark,8)
tube((-.08,-.55,.18),(-.32,-.55,.18),.19,dark)
finish("Instrument and platform")

for x,y in [(1.26,-.94),(.22,.39),(.49,1.46),(1.17,1.46)]:
    for z,r,h,m in [(.94,.21,.048,silver),(.99,.158,.18,dark),
                    (1.17,.19,.09,silver),(1.26,.15,.026,white)]:
        tube((x,y,z),(x,y,z+h),r,m)
box(.74,.67,1.016,.71,.83,.16,foil)
for x in (.47,.82):
    tube((x,.6,1.09),(x,.42,1.32),.153,silver)
    tube((x,.42,1.32),(x,.39,1.36),.128,dark)
    tube((x,.39,1.36),(x,.38,1.37),.089,black)
for y in (-.62,.084,1.83):
    tube((1.48,y,.93),(1.48,y,1.37),.026,silver)
    tube((1.48,y,.94),(1.48,y,1.08),.068,bronze)
for x in (.18,.44):
    box(x,-.84,1.04,.205,.28,.19,silver)
    tube((x,-.96,1.04),(x,-1.086,1.117),.089,black)
finish("Zenith deck")

objects = list(bpy.context.scene.objects)
points = [v.co.copy() for o in objects for v in o.data.vertices]
center = Vector([(min(v[i] for v in points)+max(v[i] for v in points))/2 for i in range(3)])
scale = .47/max((v-center).length for v in points)
for o in objects:
    o.data.transform(Matrix.Scale(scale,4) @ Matrix.Translation(-center))
print("BUS", (Vector((.77,0,0))-center)*scale)
bpy.ops.wm.save_as_mainfile(filepath=str(Path('tools/spacecraft/sentinel-2.blend').resolve()))
bpy.ops.export_scene.gltf(filepath=str(Path('assets/orbit/sentinel-2.glb').resolve()),export_format='GLB')
