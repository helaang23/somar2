"""Packs a built set for the game: one small binary of meshes, and its pictures in two sizes.

Layout of a .kit file: 'SKIT', length of the header, the header (JSON), then the arrays it points at, each on a
multiple of four bytes. Near meshes carry texture places; far ones carry their colour per corner, so a man in the
distance is drawn with the same shader as everybody else."""
import json, os, struct
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from manusia import NAMES


def four(W):
    """The four strongest bones of every point, adding up to 255."""
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w = w / w.sum(1, keepdims=True); b = np.floor(w * 255).astype(int); b[:, 0] += 255 - b.sum(1); i[b == 0] = 0; return i.astype(np.uint8), b.astype(np.uint8)


def tri_normals(p, t):
    n = np.zeros_like(p); f = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]); _, same = np.unique(np.round(p * 20000).astype(int), axis=0, return_inverse=True); same = same.ravel(); m = np.zeros((same.max() + 1, 3))
    for k in range(3): np.add.at(m, same[t[:, k]], f)
    n = m[same]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def write(folder, name, lods, skin, pics, bare):
    os.makedirs(folder, exist_ok=True); blob = bytearray(); head = dict(bones=NAMES, meshes=[])
    def put(a): at = len(blob); blob.extend(a.tobytes()); blob.extend(b'\0' * (-len(blob) % 4)); return at
    def soft(im, px): a = np.asarray(im, float) / 255; return np.stack([gaussian_filter(a[..., k], px) for k in range(3)], -1)
    lin = lambda c: np.where(c < .04045, c / 12.92, ((c + .055) / 1.055)**2.4)
    far = {k: (lin(soft(p['col'], 9)), soft(p['nor'], 5), soft(p['orm'], 9)) for k, p in (('kit', pics), ('kulit', bare))}
    def mesh(lod, group, p, uv, t, W, n):
        t = np.asarray(t); t = np.concatenate([t[:, [0, 1, 2]], t[:, [0, 2, 3]]]) if t.shape[1] == 4 else t
        assert np.isfinite(p).all() and np.linalg.norm(n, axis=1).min() > .5, f'{name} {group}: a corner without a normal'
        keep = np.linalg.norm(np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]), axis=1) > 1e-9; t = t[keep]; i, w = four(W); assert len(p) < 65536
        e = dict(lod=lod, group=group, n=len(p), t=len(t) * 3, pos=put(np.round(p * 16000).astype(np.int16)), nrm=put(np.round(n * 127).astype(np.int8)), uv=put(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16)), idx=put(t.astype(np.uint16)), bone=put(i), weight=put(w))
        if lod:
            c, m, o = far['kulit' if group == 'kulit' else 'kit']; s = len(c); v = uv[t]; v = v * .62 + v.mean(1, keepdims=True) * .38; x, y = np.clip((v[..., 0] * s).astype(int), 0, s - 1), np.clip(((1 - v[..., 1]) * s).astype(int), 0, s - 1)
            # A corner takes the mean of the faces around it, so a narrow border does not colour the whole edge
            q = np.concatenate([c[y, x] * o[y, x, :1]**1.2 * .64, m[y, x, 2:3], o[y, x, 1:3]], -1).reshape(-1, 6); a = np.zeros((len(p), 6)); k = np.zeros((len(p), 1)); np.add.at(a, t.ravel(), q); np.add.at(k, t.ravel(), 1)
            e['tone'] = put(np.round(np.clip(a / np.maximum(k, 1), 0, 1) * 255).astype(np.uint8))
        head['meshes'].append(e)
    for lod, l in enumerate(lods):
        for g, (p, uv, q, W, n) in l.items(): mesh(lod, g, p, uv, q, W, n)
        p, uv, t, W = skin[lod]; mesh(lod, 'kulit', p, uv, t, W, tri_normals(p, t))
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(f'{folder}/{name}.kit', 'wb').write(b'SKIT' + struct.pack('<I', len(h)) + h + bytes(blob))
    from concurrent.futures import ThreadPoolExecutor
    def save(a): who, k, im, s = a; (im if im.size[0] == s else im.resize((s, s), Image.BOX)).save(f'{folder}/{who}_{k}_{s}.webp', **(dict(quality=92, method=4) if k == 'col' else dict(lossless=True, quality=60, method=3)))
    with ThreadPoolExecutor(4) as pool: list(pool.map(save, [(who, k, im, s) for who, set_ in ((name, pics), ('kulit', bare)) for k, im in set_.items() for s in (2048, 1024)]))
