"""Render transparent metallic marks from the symbols used in the timeline."""
import bpy
from math import sin, cos, tau, radians
from mathutils import Vector
from pathlib import Path

folder = Path(__file__).parent
out = folder.parents[1] / 'assets' / 'marks'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 320
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 96
scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.33, .39, .55)
bpy.ops.object.camera_add(location=(0, 0, 9))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 2.26


def light(x, y, z, energy, size, height, color):
    bpy.ops.object.light_add(type='AREA', location=(x,y,z))
    obj = bpy.context.object
    obj.rotation_euler = (-obj.location).to_track_quat('-Z', 'Y').to_euler()
    obj.data.shape = 'RECTANGLE'
    obj.data.size = size
    obj.data.size_y = height
    obj.data.energy = energy
    obj.data.color = color


light(-1.3,1.9,4,490,5,1.15,(1,.96,.89))
light(2,-3,1,340,4,.65,(.51,.7,1))
light(1,1,-2,500,3,.8,(.52,.71,1))
light(3,.2,3,210,.5,4,(.85,.94,1))


def metal(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb,1)
    b.inputs['Metallic'].default_value = .9
    b.inputs['Roughness'].default_value = .245
    return m


silver = metal('Titanium', (.7,.78,.9))
blue = metal('Blue anodised aluminium', (.09,.32,.88))
ice = metal('Ice blue', (.16,.65,1))
amber = metal('Copper', (1,.45,.17))


def render(name):
    scene.render.filepath = str(out / (name+'.webp'))
    bpy.ops.render.render(write_still=True)
    for obj in list(scene.objects):
        if obj.type in ('CURVE','MESH'):
            bpy.data.objects.remove(obj, do_unlink=True)


def stroke(points, radius, material, loop=False):
    data = bpy.data.curves.new('Line', 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = radius
    data.bevel_resolution = 6
    spline = data.splines.new('POLY')
    spline.points.add(len(points)-1)
    for p, xyz in zip(spline.points, points):
        p.co = (*xyz,1)
    spline.use_cyclic_u = loop
    curve = bpy.data.objects.new('Line', data)
    scene.collection.objects.link(curve)
    curve.data.materials.append(material)


def ball(x,y,z,r,material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=r,location=(x,y,z))
    bpy.ops.object.shade_smooth()
    bpy.context.object.data.materials.append(material)


angles = [tau*i/192 for i in range(192)]
stroke([(.73*cos(t), .73*sin(t), 0) for t in angles], .082, silver, True)
stroke([(.89*cos(t)-.185*sin(t), .62*cos(t)+.265*sin(t), -.8*sin(t)) for t in angles], .068, blue, True)
ball(.64,.73,.12,.19,ice)
render('orbit')

# A custom neural-network motif for the volunteer journal club.
layers = [[(-.77,y,.2) for y in (-.43,.43)], [(0,y,0) for y in (-.82,0,.82)], [(.77,y,.1) for y in (-.43,.43)]]
for a,b in zip(layers,layers[1:]):
    for start in a:
        for end in b:
            stroke([start,end],.043,silver)
for layer in layers:
    for pt in layer:
        ball(*pt,.187,amber if layer == layers[1] else ice)
render('network')

for name in ('goettingen','gwdg','turin'):
    bpy.ops.import_curve.svg(filepath=str(folder / (name+'.svg')))
    curves = [o for o in scene.objects if o.type=='CURVE']
    corners = [o.matrix_world @ Vector(v) for o in curves for v in o.bound_box]
    low, high = [Vector([f(v[i] for v in corners) for i in range(3)]) for f in (min,max)]
    scale = 1.94 / max(high-low)
    for i, obj in enumerate(curves):
        data = obj.data
        data.materials.clear()
        mat = silver if name == 'turin' or (name=='goettingen' and i) else ice
        data.materials.append(mat)
        for spline in data.splines:
            for pt in spline.bezier_points:
                pt.co = (pt.co - (low+high)*.5)*scale
                pt.handle_left = (pt.handle_left - (low+high)*.5)*scale
                pt.handle_right = (pt.handle_right - (low+high)*.5)*scale
        data.extrude = .009 if name=="turin" else .083
        data.bevel_depth = .001 if name=="turin" else .023
        data.bevel_resolution = 4
        data.resolution_u = 8
        obj.rotation_euler = (radians(10),radians(-14),radians(-2))
    render(name)

# Two-layer metallic emblem for Machine Learning Journal Club Torino:
# brushed gold square plaque with embossed dark-bronze ML / JC monogram.
gold = metal('Brushed gold', (.94, .64, .18))
gold.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .92
gold.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .25
bronze = metal('Dark bronze', (.11, .09, .08))
bronze.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = .88
bronze.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .28

bpy.ops.import_curve.svg(filepath=str(folder / 'mljc-plaque.svg'))
plaque = [o for o in scene.objects if o.type == 'CURVE']
bpy.ops.import_curve.svg(filepath=str(folder / 'mljc-letters.svg'))
letters = [o for o in scene.objects if o.type == 'CURVE' and o not in plaque]
corners = [o.matrix_world @ Vector(v) for o in plaque for v in o.bound_box]
low, high = [Vector([f(v[i] for v in corners) for i in range(3)]) for f in (min, max)]
center = (low + high) * .5
scale = 1.88 / max(high - low)
for group, mat, extrude, bevel, z_shift in (
    (plaque, gold, .07, .022, 0.0),
    (letters, bronze, .045, .010, .062),
):
    for obj in group:
        data = obj.data
        data.materials.clear()
        data.materials.append(mat)
        for spline in data.splines:
            for pt in spline.bezier_points:
                pt.co = (pt.co - center) * scale + Vector((0, 0, z_shift))
                pt.handle_left = (pt.handle_left - center) * scale + Vector((0, 0, z_shift))
                pt.handle_right = (pt.handle_right - center) * scale + Vector((0, 0, z_shift))
        data.extrude = extrude
        data.bevel_depth = bevel
        data.bevel_resolution = 4
        data.resolution_u = 8
        obj.rotation_euler = (radians(10), radians(-14), radians(-2))
render('mljc')
