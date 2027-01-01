"""Stills of a built set in Blender, straight from the files the game gets. potret.py <folder> <name> <out.png> [view...]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, alat
from PIL import Image
d, name, out = sys.argv[1:4]; views = sys.argv[4:] or ['depan', 'serong', 'belakang']; Z = np.load(f'{d}/{name}.npz'); SKIN = os.environ.get('KULIT', ''); DYE = tuple(float(x) for x in os.environ.get('WARNA', '.110,.030,.140').split(','))
alat.fresh()
def tex(nt, f, data): t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f); t.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return t
def material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; L = nt.links.new; p = nt.nodes['Principled BSDF']; c, n, o = tex(nt, f'{d}/{name}_col.png', 0), tex(nt, f'{d}/{name}_nor.png', 1), tex(nt, f'{d}/{name}_orm.png', 1)
    sn = nt.nodes.new('ShaderNodeSeparateColor'); L(n.outputs[0], sn.inputs[0]); so = nt.nodes.new('ShaderNodeSeparateColor'); L(o.outputs[0], so.inputs[0]); cn = nt.nodes.new('ShaderNodeCombineColor'); L(sn.outputs[0], cn.inputs[0]); L(sn.outputs[1], cn.inputs[1])
    mth = lambda op, a, b=None: (lambda q: ([L(a, q.inputs[0]) if hasattr(a, 'links') else setattr(q.inputs[0], 'default_value', a)], [L(b, q.inputs[1]) if hasattr(b, 'links') else setattr(q.inputs[1], 'default_value', b)] if b is not None else 0, setattr(q, 'operation', op), q.outputs[0])[-1])(nt.nodes.new('ShaderNodeMath'))
    X = mth('SUBTRACT', mth('MULTIPLY', sn.outputs[0], 2.0), 1.0); Y = mth('SUBTRACT', mth('MULTIPLY', sn.outputs[1], 2.0), 1.0); z = mth('SQRT', mth('MAXIMUM', mth('SUBTRACT', 1.0, mth('ADD', mth('MULTIPLY', X, X), mth('MULTIPLY', Y, Y))), .01)); L(mth('ADD', mth('MULTIPLY', z, .5), .5), cn.inputs[2])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.uv_map = 'UV'; L(cn.outputs[0], nm.inputs['Color']); L(nm.outputs[0], p.inputs['Normal'])
    dy = nt.nodes.new('ShaderNodeMix'); dy.data_type = 'RGBA'; dy.blend_type = 'MULTIPLY'; L(sn.outputs[2], dy.inputs[0]); L(c.outputs[0], dy.inputs[6]); dy.inputs[7].default_value = (*[x * 1.8 for x in DYE], 1); ao = nt.nodes.new('ShaderNodeMix'); ao.data_type = 'RGBA'; ao.blend_type = 'MULTIPLY'; ao.inputs[0].default_value = 1; L(dy.outputs[2], ao.inputs[6]); L(so.outputs[0], ao.inputs[7]); L(ao.outputs[2], p.inputs['Base Color']); L(so.outputs[1], p.inputs['Roughness']); L(so.outputs[2], p.inputs['Metallic'])
    return m
lod = os.environ.get('LOD', '0'); skip = os.environ.get('TANPA', '').split(',')
kit = material(name); bare = material('kulit')
for g in ('zirah', 'kain', 'helm', 'perisai', 'pedang', 'sarung', 'kulit'):
    if g in skip: continue
    v, uv, q = Z[f'{lod}_{g}_p'], Z[f'{lod}_{g}_u'], Z[f'{lod}_{g}_q']
    if g == 'pedang': v = (v - [-.22, .81, 0]) @ np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0.0]]) + [-.22, .81, 0]
    if g == 'perisai': v = (v - [.2185, .98, 0]) @ np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0.0]]) + [.2185, .98, 0]
    alat.mesh(g, v, q, uv[q].reshape(-1, 2), mat=bare if g == 'kulit' else kit)
if 0:
    k = bpy.data.materials.new('kulit'); k.use_nodes = True; t = tex(k.node_tree, SKIN, 0); b = k.node_tree.nodes['Principled BSDF']; k.node_tree.links.new(t.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .5; alat.mesh('kulit', Z['kulit_v'], Z['kulit_f'], Z['kulit_uv'].reshape(-1, 2), mat=k)
V = {'depan': ((0, -4.9, 1.1), (0, 0, .93), 85), 'serong': ((3.1, -3.7, 1.35), (0, 0, .93), 85), 'kanan': ((-3.1, -3.7, 1.35), (0, 0, .93), 85), 'belakang': ((-1.2, 4.7, 1.3), (0, 0, .93), 85), 'dada': ((-.8, -2.0, 1.45), (0, 0, 1.22), 85), 'kepala': ((-.62, -1.15, 1.66), (0, 0, 1.64), 85), 'kepala2': ((.95, -.75, 1.7), (0, 0, 1.64), 85), 'kaki': ((-.9, -1.8, .5), (0, 0, .35), 85), 'pinggang': ((-.5, -1.6, 1.0), (0, 0, .88), 85), 'tangan': ((-1.1, -.7, .95), (-.2, 0, .93), 85)}
W = int(os.environ.get('LEBAR', 560)); cam = alat.studio((W, int(W * 1.6)), int(os.environ.get('SAMPEL', 24))); pics = []
for i, w in enumerate(views): f, at, lens = V[w]; bpy.context.scene.render.resolution_y = int(W * (1.6 if w in ('depan', 'serong', 'kanan', 'belakang') else 1.25)); alat.shoot(cam, at, f, lens, f'{out}.{i}.png'); pics.append(Image.open(f'{out}.{i}.png').convert('RGB'))
S = Image.new('RGB', (W * len(pics), max(p.height for p in pics))); [S.paste(p, (i * W, 0)) for i, p in enumerate(pics)]; S.save(out); [os.remove(f'{out}.{i}.png') for i in range(len(pics))]
