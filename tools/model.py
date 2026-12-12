"""Generate the optical satellite in Blender. Blender Z is up, -Y faces the viewer."""
import bpy
import math
from pathlib import Path
from mathutils import Vector

assets = Path(__file__).resolve().parents[1] / "assets/orbit"
bpy.ops.wm.read_factory_settings(use_empty=True)


def finish(name, hex_color, metal=0.36, roughness=0.4):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [int(hex_color[i:i+2], 16) / 255 for i in (0, 2, 4)] + [1]
    mat.metallic = metal
    mat.roughness = roughness
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = roughness
    return mat


silver = finish("Titanium", "9eaac2", .57)
ceramic = finish("Ceramic", "edf0fb", .17)
graphite = finish("Graphite", "090c13")
carbon = finish("Carbon", "020308")
gold = finish("Thermal blanket", "ec7509", .47)
amber = finish("Anodized copper", "813004", .43)
glass = finish("Optical glass", "031549", .22, .09)
cell = finish("Photovoltaic", "02136a", .28, .3)
wire = finish("Busbar", "42588f")


def detail(name, material, bevel=0):
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(material)
    if bevel:
        mod = obj.modifiers.new("Machined edge", 'BEVEL')
        mod.width = bevel
        mod.segments = 2
    return obj


def box(name, pos, size, material, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = detail(name, material, bevel)
    for vertex in obj.data.vertices:
        for i in range(3):
            vertex.co[i] *= size[i]
    return obj


def rod(name, a, b, radius, material, sides=20):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=(b-a).length, location=(a+b)*.5)
    obj = detail(name, material)
    obj.rotation_euler = (b-a).to_track_quat('Z', 'Y').to_euler()
    return obj


def barrel(z, length, radius, material):
    rod("Optics", (0, 0, z-length/2), (0, 0, z+length/2), radius, material, 48)


box("Instrument bus", (0,0,0), (2,1.96,2.1), gold, .095)
for z in (-1.04, -.77, .87, 1.07):
    box("Deck", (0,0,z), (2.12,2.08,.07), silver, .025)
for side in [-1,1]:
    box("Equipment rack", (.46*side,-.99,.04), (.76,.11,1.15), graphite, .04)
    box("Heat exchanger", (.46*side,-1.06,.04), (.68,.12,1.04), ceramic, .03)
    for j in range(10):
        box("Fin", (.46*side,-1.13,-.37+j*.09), (.54,.065,.037), silver)
    for end in [-1,1]:
        box("Strut", (side*.988,end*.98,0), (.1,.1,2.22), ceramic, .02)
        rod("Truss", (side*1.022,.88*end,-.68), (side*1.022,-.88*end,.81), .037, silver, 8)
        rod("Support", (side*1.39,0,0), (side*2.08,0,end*.91), .045, silver)
    for radius, start, stop, material in [(.42,1,1.13,graphite),(.33,1.13,1.36,ceramic),(.18,1.36,2.16,amber),(.24,1.58,1.82,gold)]:
        rod("Drive", (side*start,0,0), (side*stop,0,0), radius, material)
    for j in range(3):
        x = side*(2.89+1.77*j)
        box("Solar panel", (x,0,0),(1.72,.083,2.12),silver,.025)
        box("Cells", (x,0,0),(1.64,.088,2.04),cell)
        for k in range(-4,5):
            box("Conductor", (x+k*.183,0,0),(.012,.091,2.04),wire)
        for k in range(-5,6):
            box("Conductor", (x,0,k*.186),(1.64,.092,.012),wire)
        for edge in [-1,1]:
            box("Latch", (x-side*.87,0,edge*.65),(.11,.12,.19),gold)
            box("Rail", (x,0,edge*1.055),(1.76,.11,.056),graphite)
    rod("Telemetry", (side*.85,-.83,1.1),(side*.85,-.83,1.96),.024, graphite)
    rod("Feed", (side*.85,-.83,1.75),(side*.85,-.83,2.01),.05, silver)
    box("Receiver", (side*.73,.52,1.26),(.45,.65,.34),graphite,.055)
    rod("Star tracker", (side*.73,.52,1.4),(side*.73,.52,1.64),.19,gold)
    rod("Tracker aperture", (side*.73,.52,1.63),(side*.73,.52,1.69),.15,carbon)

for band in [(-1.22,.31,.94,graphite),(-1.42,.11,.95,gold),(-1.71,.56,.82,ceramic),
             (-2,.11,.86,silver),(-2.18,.32,.76,graphite),(-2.38,.13,.81,ceramic),
             (-2.46,.06,.75,carbon),(-2.50,.071,.54,glass),(-2.55,.03,.35,carbon)]:
    barrel(*band)
for i in range(12):
    a = 2*math.pi*i/12
    rod("Baffle brace",(.825*math.cos(a),.825*math.sin(a),-1.92),
        (.825*math.cos(a),.825*math.sin(a),-1.51),.031,silver,8)
barrel(1.34,.5,.18,graphite)
bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=.18, radius2=.71, depth=.35, location=(0,0,1.72))
detail("Reflector",ceramic,.035)
barrel(2.07,.42,.028,silver)
barrel(2.33,.16,.083,gold)
# Keep the separate hardware in the editable master. Batch by material for WebGL.
bpy.ops.wm.save_as_mainfile(filepath=str(assets.parents[1] / "tools/satellite.blend"))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
bpy.ops.export_scene.gltf(filepath=str(assets / "imager.glb"),export_format='GLB',export_texcoords=False)
