"""Builds a set: packs its sheets into one atlas, writes the textures, the game's mesh file and a still to look at."""
import sys, os, json, importlib, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from PIL import Image
import alat
from lembar import *

def pack(sizes, W, pad=6):
    """Shelves, tallest first. Returns places and the height used."""
    at = {}; x = y = shelf = 0
    for k, (w, h) in sorted(sizes.items(), key=lambda s: (-s[1][1], s[0])):
        if x + w + 2 * pad > W: x = 0; y += shelf; shelf = 0
        at[k] = (x + pad, y + pad); x += w + 2 * pad; shelf = max(shelf, h + 2 * pad)
    return at, y + shelf

def mirrored(s, parts):
    """Pieces that are not on the man's middle mirror about their own."""
    c = getattr(s, 'about', None)
    if c is None or not s.mirror: return parts
    n = len(parts) // 2; return parts[:n] + [(p + [2 * c, 0, 0], uv, q, w[:, SWAP], e) for p, uv, q, w, e in parts[n:]]

def main(name, out, size=2048, look=True):
    t0 = time.time(); mod = importlib.import_module(name); man, sheets = mod.build()
    for s in sheets:  # the shield is modelled about its own centre line
        if getattr(s, 'about', None) is not None and s.mirror: pass
    slots = {}
    for s in sheets: slots.setdefault(s.slot or s.name, s)
    sizes = {k: s.px for k, s in slots.items()}; lo, hi = .3, 1.6
    for _ in range(18):  # the largest scale that still fits the square
        k = (lo + hi) / 2; z = {n: (max(8, int(w * k)), max(8, int(h * k))) for n, (w, h) in sizes.items()}; lo, hi = (k, hi) if pack(z, size)[1] <= size else (lo, k)
    z = {n: (max(8, int(w * lo)), max(8, int(h * lo))) for n, (w, h) in sizes.items()}; at, used = pack(z, size); print('skala', round(lo, 3), 'terpakai', used, 'lembar', len(slots))
    col = np.zeros((size, size, 3)); nor = np.zeros((size, size, 3)); nor[:] = (.5, .5, 0); orm = np.ones((size, size, 3)) * (1, .8, 0); full = np.zeros((size, size), bool)
    for n, s in slots.items():
        s.px = z[n]; t = s.texels(); x, y = at[n]; w, h = z[n]; P = 6; idx = np.ix_(np.clip(np.arange(-P, h + P), 0, h - 1), np.clip(np.arange(-P, w + P), 0, w - 1)); Y = slice(size - y - h - P, size - y + P); X = slice(x - P, x + w + P); fl = lambda a: a[idx][::-1]
        if Y.start < 0: raise SystemExit('atlas')
        col[Y, X] = fl(t['col']); nor[Y, X] = np.stack([fl(t['nor'][..., 0]) * .5 + .5, fl(t['nor'][..., 1]) * .5 + .5, fl(t['mask'])], -1); orm[Y, X] = np.stack([fl(t['ao']), fl(t['rough']), fl(t['metal'])], -1); full[Y, X] = True
    print('tekstur', round(time.time() - t0, 1))
    def gather(step):
        out_ = {}
        for s in sheets:
            n = s.slot or s.name; x, y = at[n]; w, h = z[n]
            for p, uv, q, W, e in mirrored(s, s.parts(step)): out_.setdefault(s.group, []).append((p, (uv * [w, h] + [x, y]) / size, q, W, e))
        for g, l in out_.items():
            o = 0; Q = []
            for p, _, q, _, _ in l: Q.append(q + o); o += len(p)
            out_[g] = (np.concatenate([a[0] for a in l]), np.concatenate([a[1] for a in l]), np.concatenate(Q), np.concatenate([a[3] for a in l]), np.concatenate([a[4] for a in l]))
        return out_
    lods = [gather(1), gather(2)]; print('segitiga', [{g: len(q) * 2 for g, (_, _, q, _, _) in l.items()} for l in lods], [sum(len(q) * 2 for _, _, q, _, _ in l.values()) for l in lods])
    os.makedirs(out, exist_ok=True); im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im(col).save(f'{out}/{name}_col.png'); im(nor).save(f'{out}/{name}_nor.png'); im(orm).save(f'{out}/{name}_orm.png')
    import kulit
    sk = kulit.meshes(man); print('kulit', [len(x[2]) for x in sk], round(time.time() - t0, 1)); pics = kulit.face_paint(man, 'middleage_lightskinned_male_diffuse.png', '#35261b', 'pendek')
    for k, a in pics.items(): im(a).save(f'{out}/kulit_{k}.png')
    np.savez(f'{out}/{name}.npz', **{f'{i}_{g}_{k}': a for i, l in enumerate(lods) for g, v in l.items() for k, a in zip('puqwn', v)}, **{f'{i}_kulit_{k}': a for i, v in enumerate(sk) for k, a in zip('puqw', v)})
    import kemas; kemas.write(f'{out}/game', name, lods, sk, dict(col=im(col), nor=im(nor), orm=im(orm)), {k: im(a) for k, a in pics.items()})
    print('jadi', round(time.time() - t0, 1)); return man, lods

if __name__ == '__main__': main(sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 2048)
