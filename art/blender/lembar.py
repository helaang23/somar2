"""Sheets: a piece of kit is a finely sampled surface with a relief on it. The game gets a light mesh of it; everything
finer (rings, plates, stitches, folds, rivets) goes into a normal map computed from the relief itself. Most pieces are
made for the man's left side and mirrored, so both sides share their texels."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from manusia import NAMES

IX = {n: i for i, n in enumerate(NAMES)}
SWAP = [IX[n[:-1] + ('R' if n[-1] == 'L' else 'L')] if n[:-1] + ('R' if n[-1:] == 'L' else 'L') in IX and n[-1] in 'LR' else i for i, n in enumerate(NAMES)]
unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rgb = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0


class Cloud:
    """Soft noise by size in pixels, the same every time."""
    def __init__(self, shape, seed): self.shape = shape; self.r = np.random.default_rng(seed)
    def __call__(self, px, py=None):
        # On a small piece wide noise would be one flat step, not clouds
        py = min(py or px, self.shape[0] / 6); px = min(px, self.shape[1] / 6); n = self.r.standard_normal(self.shape); n = gaussian_filter(n, (py or px, px), mode='wrap'); return n / (n.std() + 1e-9)


def face_normals(P):
    """Normals of a grid; where it closes on itself or meets its mirror image, both sides agree."""
    n = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0)))
    if np.allclose(P[:, 0], P[:, -1], atol=1e-6): m = unit(n[:, 0] + n[:, -1]); n[:, 0] = n[:, -1] = m
    for c in (0, -1):
        if np.abs(P[:, c, 0]).max() < 1e-6: n[:, c, 0] = 0
    # Where a row shrinks to a point it has no direction of its own and takes that of the ring beside it
    for r, by in ((0, 1), (-1, -2)):
        if np.ptp(P[r], axis=0).max() < 1e-6: m = n[by].mean(0); n[r] = m * [0 if abs(P[r, 0, 0]) < 1e-6 else 1, 1, 1]
    return unit(n)


class Sheet:
    """`P[v][u]`: points, v upwards and u to the man's left seen from outside. `skin(points) -> weights`."""
    def __init__(self, name, P, px, paint, skin, cut=(8, 8), mirror=True, both=False, flip=False, group='zirah', double=False, pad=None, slot=None):
        self.__dict__.update(name=name, P=np.asarray(P, float), px=px, paint=paint, skin=skin, cut=cut, mirror=mirror, flip=flip, group=group, double=double, slot=slot)

    def low(self, nv, nu):
        n, m = self.P.shape[:2]; c = np.meshgrid(np.linspace(0, n - 1, nv), np.linspace(0, m - 1, nu), indexing='ij')
        return np.stack([map_coordinates(self.P[..., k], c, order=1) for k in range(3)], -1)

    def texels(self):
        """Relief and paint at every texel: albedo (sRGB), normal, AO, roughness, metalness, dye mask."""
        w, h = self.px; n, m = self.P.shape[:2]
        vv, uu = np.meshgrid((np.arange(h) + .5) / h, (np.arange(w) + .5) / w, indexing='ij')
        c = [vv * (n - 1), uu * (m - 1)]
        H = np.stack([map_coordinates(self.P[..., k], c, order=3, mode='nearest') for k in range(3)], -1)
        L = self.low(*self.cut); NL = face_normals(L); TL = unit(np.gradient(L, axis=1)); BL = unit(np.gradient(L, axis=0))
        cl = [vv * (self.cut[0] - 1), uu * (self.cut[1] - 1)]
        s = lambda A: np.stack([map_coordinates(A[..., k], cl, order=1, mode='nearest') for k in range(3)], -1)
        N = unit(s(NL)); T = s(TL); T = unit(T - N * (T * N).sum(-1, keepdims=True)); Bt = np.cross(N, T)
        # metres across and up, for reliefs that are measured in rings and stitches
        X = np.cumsum(np.linalg.norm(np.gradient(H, axis=1), axis=-1), axis=1); Y = np.cumsum(np.linalg.norm(np.gradient(H, axis=0), axis=-1), axis=0)
        t = self.paint(dict(u=uu, v=vv, x=X, y=Y, p=H, cloud=Cloud((h, w), abs(hash_of(self.name)) % 9999), px=X[:, -1].mean() / w))
        nh = face_normals(H); D = H + nh * t['h'][..., None]; nd = face_normals(D)
        nx, ny, nz = [(nd * A).sum(-1) for A in (T, Bt, N)]
        nn = unit(np.stack([nx, ny, np.maximum(nz, .15)], -1))
        r = t['h']; ao = np.ones_like(r); pm = X[:, -1].mean() / w
        for rad, k in ((.0012, .5), (.004, .32), (.012, .16)):
            b = gaussian_filter(r, max(.6, rad / pm), mode='nearest'); ao -= k * np.clip((b - r) / (rad * .55), 0, 1)
        ones = np.ones_like(r); g = lambda k, d: np.broadcast_to(t.get(k, d) * ones if np.ndim(t.get(k, d)) < 2 else t[k], r.shape)
        return dict(col=np.clip(t['col'], 0, 1), nor=nn, ao=np.clip(ao * g('ao', 1.0), .08, 1), rough=np.clip(g('rough', .8), .05, 1), metal=np.clip(g('metal', 0.), 0, 1), mask=np.clip(g('mask', 0.), 0, 1))

    def parts(self, step=1):
        """Meshes for one level of detail: (points, uv 0..1, quads, weights, normals). Both sides of a surface are drawn by the game."""
        nv, nu = [max(2, (c - 1) // step + 1) for c in self.cut]
        L = self.low(nv, nu); v, u = np.meshgrid(np.linspace(0, 1, nv), np.linspace(0, 1, nu), indexing='ij')
        i = np.arange(nv * nu).reshape(nv, nu); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        p = L.reshape(-1, 3); uv = np.stack([u, v], -1).reshape(-1, 2); W = self.skin(p); W = W / W.sum(1, keepdims=True)
        if self.flip: q = q[:, ::-1]
        N = face_normals(L).reshape(-1, 3); out = [(p, uv, q, W, N)]
        if self.mirror: out += [(a * [-1, 1, 1], b, c[:, ::-1], d[:, SWAP], e * [-1, 1, 1]) for a, b, c, d, e in list(out)]
        return out


def hash_of(s):
    h = 7
    for c in s: h = (h * 131 + ord(c)) % 1000003
    return h


# ---- Reliefs ---------------------------------------------------------------------------------

def mail(c, ring=.0094, wire=.0011, base='#8d8a84', dark='#15120f', rust=.25):
    """Riveted rings, each through four others."""
    x, y = c['x'], c['y']; px, py = ring * .82, ring * .56; R = ring * .5
    h = np.full(x.shape, -.0016); who = np.zeros_like(x); k0 = np.floor(y / py)
    for dj in (-1, 0, 1, 2):
        j = k0 + dj; odd = np.mod(j, 2); i0 = np.floor(x / px - odd * .5 + .5)
        for di in (-1, 0, 1):
            i = i0 + di; dx = x - (i + odd * .5) * px; dy = (y - j * py) / .86; r = np.hypot(dx, dy); d = r - R
            lean = np.where(odd > 0, 1, -1) * dy * .42
            z = np.where(np.abs(d) < wire, np.sqrt(np.maximum(wire**2 - d**2, 0)) * (.9) + lean, -1)
            better = z > h; h = np.where(better, z, h); who = np.where(better, np.mod(i * 12.9898 + j * 78.233, 1.0), who)
    on = step(h, -.0015, -.0004); n = c['cloud']; old = np.clip(n(60) * .5 + n(14) * .3, -1, 1)
    col = rgb(dark) + (rgb(base) * (.82 + .3 * who + .09 * old)[..., None] - rgb(dark)) * on[..., None]
    r = np.clip(step(old, .15, 1.0) * rust * 1.6, 0, 1)[..., None] * on[..., None]; col = col * (1 - r) + rgb('#5d4330') * r
    return dict(h=h, col=col, rough=.42 + .2 * (1 - who) + .25 * r[..., 0] + .4 * (1 - on), metal=on * (1 - .55 * r[..., 0]))


def lamellar(c, w=.027, t=.041, base='#967850', edge='#cdb07e', lace='#4b2f22', top=None):
    """Rows of overlapping plates, each row climbing over the one below, laced through pairs of holes."""
    x, y = c['x'], c['y']; j = np.floor(y / t); fy = y / t - j; xx = x / w + np.mod(j, 2) * .5; i = np.floor(xx); fx = xx - i; who = np.mod(np.sin(i * 12.99 + j * 78.23) * 43758.5, 1.0)
    # rounded upper corners; each plate lies over its neighbour
    cx = np.abs(fx - .5) * 2; top_r = np.clip(1 - np.clip((fy - .72) / .28, 0, 1)**2 * .0 - cx**6, 0, 1)
    edge_x = np.minimum(fx, 1 - fx) * w; edge_y = np.minimum(fy, 1 - fy) * t; e = np.minimum(edge_x, edge_y)
    bevel = step(e, 0, .0016); h = bevel * .0011 + .0013 * fx * .8 + .0019 * (1 - fy) + .0016 * (1 - (2 * fx - 1)**2)
    n = c['cloud']; h += n(5) * .00005 + n(18) * .00012
    col = rgb(base)[None, None] * (.84 + .26 * who + .07 * n(30))[..., None]; hi = np.clip(step(e, .0026, .0006) * bevel * .8 + .0, 0, 1)[..., None]; col = col * (1 - hi) + rgb(edge) * hi
    metal = np.full(x.shape, 1.0); rough = .34 + .14 * who + .05 * n(9)
    grime = np.clip(step(n(40) * .6 + n(10) * .4, .2, 1.6) * .6 + (1 - bevel) * .9, 0, 1)[..., None]; col = col * (1 - grime * .55) + rgb('#2b2015') * grime * .55; rough = rough + grime[..., 0] * .25
    # lacing: two stitches near the top of each plate and one in the middle
    for fxx, fyy, rx, ry in ((.27, .8, .0017, .0052), (.73, .8, .0017, .0052), (.5, .42, .0045, .0015)):
        dx = (fx - fxx) * w / rx; dy = (fy - fyy) * t / ry; d = dx**2 + dy**2; s = d < 1
        h = np.where(s, .0042 + .0012 * np.sqrt(np.maximum(1 - d, 0)) + .0019 * (1 - fy), h); k = s[..., None]; col = np.where(k, rgb(lace) * (.9 + .2 * who)[..., None], col); metal = np.where(s, 0, metal); rough = np.where(s, .8, rough)
    return dict(h=h, col=col, rough=rough, metal=metal)


def wool(c, tone='#c9bfae', mask=1.0, folds=None, coarse=.0011, dirt=.0):
    x, y = c['x'], c['y']; n = c['cloud']; k = max(coarse, c['px'] * 3.2); a = np.sin(x / k * np.pi * 2); b = np.sin(y / k * np.pi * 2 + np.pi * (np.floor(x / k) % 2))
    h = (a * .5 + b * .5) * .00010 + n(4) * .00006 + n(22) * .0004
    col = rgb(tone)[None, None] * (.9 + .035 * a * b + .05 * n(34) + .03 * n(3))[..., None]
    d = np.clip(dirt * (1 - step(y, 0, .16)) * (1 + .5 * n(20)), 0, .8)[..., None]; col = col * (1 - d) + rgb('#5a4630') * d
    return dict(h=h, col=col, rough=.93, metal=0., mask=mask * (1 - d[..., 0]))


def leather(c, tone='#5b3b26', worn='#94694a', grain=1.0):
    n = c['cloud']; g = n(1.6) * .5 + n(4) * .6; h = -np.abs(g) * .00014 * grain + n(40) * .0002; w = np.clip(step(n(26) * .6 + n(6) * .4, .2, 2.0), 0, 1)[..., None]
    col = rgb(tone)[None, None] * (.92 + .1 * n(18) + .05 * g)[..., None]; col = col * (1 - w * .5) + rgb(worn) * w * .5
    return dict(h=h, col=col, rough=.62 - .12 * w[..., 0], metal=0.)


def plate(c, tone='#9fa2a4', dull=.0, rust=.15):
    n = c['cloud']; d = n(9) * .00009 + n(24) * .00022; scr = np.abs(n(1, 14)) * .00001
    col = rgb(tone)[None, None] * (.93 + .05 * n(50) + .03 * n(4))[..., None]; r = np.clip(step(n(30) * .6 + n(7) * .5, .5, 2.2) * rust * 2, 0, 1)[..., None]
    return dict(h=d - scr, col=col * (1 - r) + rgb('#5b4433') * r, rough=.3 + .05 * n(12) + .35 * r[..., 0] + dull, metal=1 - .6 * r[..., 0])


def wood(c, tone='#7a5636', along='y'):
    x, y = (c['x'], c['y']) if along == 'y' else (c['y'], c['x']); n = c['cloud']; s = n(2, 90) if along == 'y' else n(90, 2); q = n(7, 160) if along == 'y' else n(160, 7)
    return dict(h=s * .00009 + q * .0001, col=rgb(tone)[None, None] * (.9 + .1 * s + .09 * q)[..., None], rough=.72, metal=0.)


def over(a, b, m):
    """Lays relief `b` on `a` where `m` is 1."""
    o = {}
    for k in ('h', 'col', 'rough', 'metal', 'mask'):
        d = 0.; A, B_ = a.get(k, d), b.get(k, d); w = m[..., None] if k == 'col' else m; o[k] = A * (1 - w) + B_ * w
    return o


def rivets(t, dist, r=.0032, high=.0022, tone='#c9a25c', metal=1.0):
    """Domed heads wherever `dist` (metres to the nearest rivet) is small."""
    s = dist < r; h = np.sqrt(np.maximum(1 - (dist / r)**2, 0)) * high; t = dict(t); t['h'] = t['h'] + h
    k = step(dist, r, r * .75); t['col'] = t['col'] * (1 - k[..., None]) + rgb(tone) * k[..., None]; t['metal'] = t['metal'] * (1 - k) + metal * k; t['rough'] = t['rough'] * (1 - k) + .32 * k
    t['mask'] = t.get('mask', 0.) * (1 - k); ring = np.exp(-((dist - r * 1.15) / (r * .22))**2); t['col'] = t['col'] * (1 - .5 * ring[..., None]); return t
