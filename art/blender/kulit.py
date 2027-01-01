"""Skin: head, neck and hands in one small atlas, with brows and beard painted on by place on the face, and eyes."""
import numpy as np, bpy
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
import alat, manusia as M
from lembar import IX, step, unit, rgb

N = 2048
# Where each part of MakeHuman's sheet goes: (u0, v0, u1, v1) there -> (x, y, w, h) in pixels here, v upwards
HEAD = ((.635, .145, 1.0, .822), (8, 8, 1104, 2032)); HAND = ((.355, .0, .77, .205), (1128, 1580, 912, 456)); EYE = (1128, 1080, 480, 480)


def put(uv, box): (a, b, c, d), (x, y, w, h) = box; return np.stack([(x + (uv[..., 0] - a) / (c - a) * w) / N, (y + (uv[..., 1] - b) / (d - b) * h) / N], -1)


def raster(uv, val, size):
    """Values per corner spread over the texels of each quad."""
    out = np.full((size, size, val.shape[-1]), np.nan); p = uv * size - .5
    for q, v in zip(p, val):
        for t in ((0, 1, 2), (0, 2, 3)):
            a, b, c = q[list(t)]; lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, size)
            if (hi <= lo).any(): continue
            X, Y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9: continue
            w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; w0 = 1 - w1 - w2; k = (w0 > -.02) & (w1 > -.02) & (w2 > -.02)
            out[Y[k], X[k]] = w0[k][:, None] * v[t[0]] + w1[k][:, None] * v[t[1]] + w2[k][:, None] * v[t[2]]
    return out


def thinned(name, v, f, uv, tris):
    """Fewer triangles with the same shape and seams."""
    o = alat.mesh(name, v, f, uv.reshape(-1, 2)); bpy.context.view_layer.objects.active = o; o.select_set(True); n = len(f) * 2
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / n); m.use_collapse_triangulate = True; m.use_symmetry = True; m.symmetry_axis = 'X'; bpy.ops.object.modifier_apply(modifier='d')
    me = o.data; me.calc_loop_triangles(); p = alat.G(np.array([x.co for x in me.vertices])); L = np.array([x.loops for x in me.loop_triangles]); V = np.array([l.vertex_index for l in me.loops]); U = np.array([x.uv for x in me.uv_layers[0].data])
    key = np.round(np.concatenate([V[:, None] * 1.0, U * 8192], 1)).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); bpy.data.objects.remove(o); return p[V[first]], U[first], inv[L]


def MOUTH(man):
    """Height of the slit between the lips."""
    return man.base.joint(man.v, 'oris05')[1] - .002 if 'oris05' in man.base.bones else man.base.joint(man.v, 'eye.L')[1] - .068


def face_paint(man, src, hair, beard, seed=3):
    """Albedo, normal and roughness for one complexion."""
    b = man.base; W = man.W; f, uv = man.faces, b.vt[man.uvf]; rng = np.random.default_rng(seed); big = np.asarray(Image.open(f'{M.SRC}/tekstur/{src}').convert('RGB'), float)[::-1] / 255
    def crop(box): (a, c, d, e), (_, _, w, h) = box; X, Y = np.meshgrid(a + (np.arange(w) + .5) / w * (d - a), c + (np.arange(h) + .5) / h * (e - c)); s = big.shape[0]; q = [Y * s - .5, X * s - .5]; return np.stack([map_coordinates(gaussian_filter(big[..., k], .6), q, order=1, mode='nearest') for k in range(3)], -1)
    col = np.ones((N, N, 3)) * rgb('#c79a7c')
    for box in (HEAD, HAND): x, y, w, h = box[1]; col[y:y + h, x:x + w] = crop(box)
    hd = (W[:, IX['head']] + W[:, IX['neck']])[f].min(1) > .1; pos = raster(put(uv[hd], HEAD), man.v[f[hd]], N); P = np.where(np.isnan(pos), 9, pos); x, y, z = np.abs(P[..., 0]), P[..., 1], P[..., 2]
    eye = b.joint(man.v, 'eye.L'); ex, ey = eye[0], eye[1]; n = lambda s: (lambda q: q / q.std())(gaussian_filter(rng.standard_normal((N, N)), s))
    warm = np.exp(-((x / .05)**2 + ((y - ey + .035) / .028)**2)) * (z < 5); col = col * (1 - .2 * warm[..., None] * np.array([.1, .75, .8])); col = col * np.array([.9, .83, .78]) * (1 + .022 * n(9) + .016 * n(1.6))[..., None]
    hc = rgb(hair); h = np.zeros((N, N)); gu = np.gradient(P, axis=1); flat = z < 5
    def strands(mask, flow, dens, length, dark):
        """Hairs half a millimetre wide, laid along `flow` (up the face, across it)."""
        nonlocal col, h; rg = np.random.default_rng(seed + int(length * 10)); img = np.zeros((N, N)); L = np.argwhere(mask > .04); cnt = int(len(L) * dens * .035); pick = L[rg.integers(0, len(L), cnt)]; ang = np.arctan2(flow[1], -flow[0]) + rg.normal(0, .28, cnt); sgn = np.where(pick[:, 0] > HEAD[1][1] + HEAD[1][3] * .515, 1, -1); ok = rg.random(cnt) < mask[pick[:, 0], pick[:, 1]]; ln = length * rg.uniform(.6, 1.3, cnt)
        for t_ in np.linspace(0, 1, int(length) + 2): X = np.clip((pick[ok, 1] + np.cos(ang[ok]) * ln[ok] * t_).round().astype(int), 0, N - 1); Y = np.clip((pick[ok, 0] + sgn[ok] * np.sin(ang[ok]) * ln[ok] * t_).round().astype(int), 0, N - 1); img[Y, X] = np.maximum(img[Y, X], 1 - .5 * t_)
        q = np.clip(gaussian_filter(img, .55) * 1.5, 0, 1); tone = (.75 + .5 * gaussian_filter(rg.random((N, N)), 2))[..., None]; col = col * (1 - (q * dark)[..., None]) + hc * tone * (q * dark)[..., None]; h = h + q * .00016
    t = (x - ex + .019) / .042; brow = ey + .0155 + .0062 * np.sin(np.clip(t, 0, 1) * 2.1) - .005 * np.clip(t - .6, 0, 1); wide = .0058 * np.clip(1 - np.clip(t, 0, 1)**2.2 * .7, 0, 1); m = step(np.abs(y - brow), wide, wide * .3) * step(t, -.05, .15) * step(t, 1.06, .85) * flat * (z > eye[2] - .03)
    col = col * (1 - .55 * m[..., None]) + hc * .55 * m[..., None]; strands(m, (.45, .9), 3.5, 12, .9)
    # A dark line of lashes and the shade they throw
    lash = np.exp(-(((y - ey) / .0075)**2 + ((x - ex) / .0165)**2)**3) * flat * (z > eye[2] - .012); col = col * (1 - .42 * lash[..., None])
    my = MOUTH(man); low = my - .05
    edge = .008 * gaussian_filter(rng.standard_normal((N, N)), 14) * 50 * .35
    jaw = np.clip(step(y, my + .006, my - .012) + step(x + edge, .052, .066) * step(y, ey - .004, ey - .03), 0, 1) * step(y, low - .03, low + .012) * flat * step(z, -.015, .03); lip = np.exp(-((x / .026)**4 + ((y - my) / .0088)**4)); tache = step(np.abs(y - my - .0135), .0085, .003) * step(x, .030, .018); area = gaussian_filter(np.clip(np.maximum(jaw, tache) * (1 - lip), 0, 1), 9)
    k = {'cukur': .12, 'pendek': .5, 'lebat': .85}[beard]; sh = (.62 * k * area)[..., None]; col = col * (1 - sh) + (hc * .75 + col * .25) * sh; strands(area, (-.9, .35), 1.2 + 4 * k, 4 + 12 * k, .45 + .4 * k)
    lum = col.mean(-1); d = gaussian_filter(lum, 1.6) - gaussian_filter(lum, 10); h = h + d * .0018 + n(1.3) * .000014
    px = .00019; gx = np.gradient(h, axis=1) / px; gy = np.gradient(h, axis=0) / px; nz = 1 / np.sqrt(1 + gx**2 + gy**2); nor = np.stack([-gx * nz * .5 + .5, -gy * nz * .5 + .5, 0 * nz], -1)
    oily = np.exp(-((x / .018)**2 + ((y - ey + .01) / .05)**2)) * (z < 5); rough = .56 - .13 * oily - .2 * lip * (z < 5) + .2 * area * k + .04 * n(3); ao = np.clip(1 - 9 * np.clip(gaussian_filter(lum, 18) - gaussian_filter(lum, 4), 0, .06), .5, 1)
    e = EYE; im = np.asarray(Image.open(f'{M.SRC}/tekstur/brown_eye.png').convert('RGB').crop((0, int(.42 * 1024), int(.58 * 1024), 1024) if Image.open(f'{M.SRC}/tekstur/brown_eye.png').size[0] == 1024 else tuple(int(q * Image.open(f'{M.SRC}/tekstur/brown_eye.png').size[0]) for q in (0, .42, .58, 1))).resize((e[2], e[3]), Image.LANCZOS), float)[::-1] / 255
    Y, X = np.mgrid[0:e[3], 0:e[2]] / e[2] - .5; lid = np.clip(.62 + 1.1 * (-Y) + .0, .35, 1); im = im * np.array([1.0, .93, .88]); im = im * np.array([1, 1.12, 1.15])**(np.hypot(X, Y) < .2)[..., None]; s_ = (slice(e[1], e[1] + e[3]), slice(e[0], e[0] + e[2])); col[s_] = np.clip(im * lid[..., None] * .92, 0, 1); rough[s_] = .12; nor[s_] = (.5, .5, 0); ao[s_] = 1
    return dict(col=np.clip(col, 0, 1)[::-1], nor=np.clip(nor, 0, 1)[::-1], orm=np.stack([ao, np.clip(rough, .05, 1), 0 * ao], -1)[::-1])


def meshes(man, budgets=(5200, 1100)):
    """Two levels of the bare parts, already in this atlas: (points, uv, triangles, weights)."""
    b = man.base; W = man.W; f, uv = man.faces, b.vt[man.uvf]; h = (W[:, IX['head']] + W[:, IX['neck']])[f].min(1); hands = (W[:, IX['handL']] + W[:, IX['handR']])[f].min(1); top = man.v[f][:, :, 1].min(1)
    a = (h > .1) & (top > 1.455) & (uv[:, :, 0].min(1) > .636); c = (hands > .03) & (uv[:, :, 1].max(1) < .206) & (uv[:, :, 0].min(1) > .35); out = []; alat.fresh(); q = unit(np.ones(3))
    used = np.unique(np.concatenate([f[a].ravel(), f[c].ravel()])); tree = cKDTree(man.v[used])
    for lod, n in enumerate(budgets):
        bits = [thinned('kepala', man.v, f[a], put(uv[a], HEAD), n * .62), thinned('tangan', man.v, f[c], put(uv[c], HAND), n * .38)]
        for s in 'LR':
            g = b.group == f'helper-{s.lower()}-eye'; e = b.faces[g]; c0 = man.v[np.unique(e)]; mid = (c0.max(0) + c0.min(0)) / 2; r = (c0.max(0) - c0.min(0)).max() / 2; th = np.linspace(0, 1.25, 6 if lod == 0 else 3); ph = np.linspace(0, 2 * np.pi, 17 if lod == 0 else 9); T_, Q_ = np.meshgrid(th, ph, indexing='ij'); d = np.stack([np.sin(T_) * np.cos(Q_), np.sin(T_) * np.sin(Q_), np.cos(T_)], -1); p = (mid + d * r * (1 + .035 * np.exp(-(T_ / .35)**2))[..., None]).reshape(-1, 3); u = np.stack([(EYE[0] + EYE[2] * (.5 + d[..., 0] * .5)) / N, (EYE[1] + EYE[3] * (.5 + d[..., 1] * .5)) / N], -1).reshape(-1, 2)
            i = np.arange(len(p)).reshape(T_.shape); t = np.concatenate([np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:]], -1).reshape(-1, 3), np.stack([i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 3)]); bits.append((p, u, t))
        o = 0; T = []
        for p, _, t in bits: T.append(t + o); o += len(p)
        p = np.concatenate([x[0] for x in bits]); w = man.skin(p, 4); wb = W[used][tree.query(p)[1]]; head_eye = np.zeros(len(p), bool); head_eye[len(bits[0][0]) + len(bits[1][0]):] = True; wb[head_eye] = 0; wb[head_eye, IX['head']] = 1; out.append((p, np.concatenate([x[1] for x in bits]), np.concatenate(T), wb))
    return out
