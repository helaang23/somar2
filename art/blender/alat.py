"""Small helpers over bpy: meshes from arrays, cameras, light, still renders."""
import bpy, numpy as np
from mathutils import Vector

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.render.threads_mode = 'AUTO'
    return s

B = lambda p: np.column_stack([p[:, 0], -p[:, 2], p[:, 1]])  # game axes -> Blender
G = lambda p: np.column_stack([p[:, 0], p[:, 2], -p[:, 1]])

def mesh(name, v, faces, uv=None, smooth=True, mat=None):
    me = bpy.data.meshes.new(name); me.from_pydata(B(np.asarray(v)).tolist(), [], [list(map(int, f)) for f in faces])
    if uv is not None:
        l = me.uv_layers.new(name='UV'); l.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons)); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o

def studio(size=(700, 1000), samples=24, view='AgX'):
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = size; s.cycles.samples = samples; s.cycles.use_denoising = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.32, .35, .4, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    for loc, e, sz, c in (((2.2, -3, 3.4), 260, 1.6, (1, .95, .87)), ((-3, -1.5, 2), 70, 3, (.8, .88, 1)), ((.5, 3, 3), 160, 1.5, (1, 1, 1))):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = sz; l.color = c; o = bpy.data.objects.new('l', l); s.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, 1.1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
    return o

def shoot(cam, at, frm, lens, out):
    cam.location = frm; cam.data.lens = lens; cam.rotation_euler = (Vector(at) - Vector(frm)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.render.filepath = out; bpy.ops.render.render(write_still=True)
