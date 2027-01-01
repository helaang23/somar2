"""Cuts surfaces to the body: rings of rays from inside it, pushed out by the thickness worn under each piece."""
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
import manusia as M
from lembar import IX, step, unit

class Man:
    def __init__(self, targets, fists=('L', 'R')):
        b = self.base = M.Base(); v, W = M.stand(b, b.shaped(targets), fists); v = v - [0, 0, .028]
        arms = W[:, [IX[x + s] for s in 'LR' for x in ('upperArm', 'foreArm', 'hand')]].sum(1)
        ok = b.group == 'body'; self.faces = b.faces[ok]; self.uvf = b.uvf[ok]
        v = M.relax(self.faces, v, np.clip(1 - np.abs(arms - .5) * 2.2, 0, 1) * (v[:, 1] > 1.2), 14)
        self.v, self.W, self.arms = v, W, arms; tri = lambda keep: BVHTree.FromPolygons([Vector(p) for p in v], [tuple(map(int, f)) for f in self.faces[keep]])
        fa = arms[self.faces].mean(1); hd = W[:, IX['head']][self.faces].mean(1); lg = {s: W[:, [IX['thigh' + s], IX['shin' + s], IX['foot' + s]]].sum(1)[self.faces].mean(1) for s in 'L'}
        self.trunk = tri((fa < .55) & (hd < .6)); self.whole = tri(hd < .6); self.armL = tri((fa > .25) & (v[self.faces][:, :, 0].mean(1) > 0)); self.head = tri(hd > .3); self.legL = tri((lg['L'] > .35))
        body = np.unique(self.faces); self.tree = cKDTree(v[body]); self.near = W[body]

    def skin(self, p, k=12):
        """Weights of the body beneath, evened out."""
        d, i = self.tree.query(p, k=k); w = 1 / (d + .012)**2; return np.einsum('ij,ijk->ik', w / w.sum(1, keepdims=True), self.near[i])

    def wear(self, p, k=40):
        """Clothes on the trunk: a hanging arm close by must not drag them, only the shoulder moves them."""
        W = self.skin(p, k); a = step(p[:, 1], 1.22, 1.38) * step(np.abs(p[:, 0]), .10, .17)
        for b in ('foreArm', 'hand', 'upperArm', 'thigh', 'shin'):
            for s in 'LR': W[:, IX[b + s]] *= a if b == 'upperArm' else 0
        y = p[:, 1]; lost = W.sum(1) < .15; W[lost] = 0; c = step(y, .98, 1.16); W[lost, IX['hips']] = 1 - c[lost]; W[lost, IX['chest']] = c[lost]; return W / W.sum(1, keepdims=True)

    def skirt(self, top=.97):
        """Cloth below the belt follows the thighs, least in the middle."""
        def f(p):
            W = np.zeros((len(p), len(IX))); y, x = p[:, 1], p[:, 0]; k = np.clip((top - y) * 3.6, 0, .82) * step(np.abs(x), 0.0, .09); up = self.wear(p, 24); s = step(y, top - .05, top + .05)[:, None]
            W[:, IX['hips']] = 1 - k; W[np.arange(len(p)), np.where(x >= 0, IX['thighL'], IX['thighR'])] = k
            return W * (1 - s) + up * s
        return f

    def only(self, bone):
        def f(p): W = np.zeros((len(p), len(IX))); W[:, IX[bone]] = 1; return W
        return f

    def rays(self, tree, o, d, far=.5):
        """Farthest hit along each ray."""
        o = np.broadcast_to(o, d.shape); out = np.full(d.shape[:-1], np.nan)
        for k in np.ndindex(out.shape):
            v = Vector(unit(d[k])); h = tree.ray_cast(Vector(o[k]) + v * far, -v, far)
            if h[0] is not None: out[k] = far - h[3]
        # Gaps take what is beside them
        for _ in range(60):
            bad = np.isnan(out)
            if not bad.any(): break
            q = np.pad(out, 1, constant_values=np.nan); nb = np.stack([q[:-2, 1:-1], q[2:, 1:-1], q[1:-1, :-2], q[1:-1, 2:]]); m = np.where(np.isnan(nb).all(0), np.nan, np.nansum(nb, 0) / np.maximum((~np.isnan(nb)).sum(0), 1)); out = np.where(bad, m, out)
        return out

    def torso(self, lo, hi, off, n=(60, 70), smooth=(2, 2), shoulder=1.375, lean=72):
        """Left half of the trunk from height `lo`, over the shoulder when `hi` passes it. a=0 is the breastbone, pi the spine."""
        nv, nu = n; a = np.linspace(0, np.pi, nu); cyl = np.array([[0, 1.0]])
        L1 = min(hi, shoulder) - lo; L2 = .2 if hi > shoulder else 0; t = np.linspace(0, L1 + L2, nv)
        y = np.minimum(lo + t, min(hi, shoulder)); e = np.radians(lean) * np.clip((t - L1) / max(L2, 1e-6), 0, 1) if L2 else np.zeros(nv)
        sa, ca = np.sin(a), np.cos(a); D = np.stack([np.outer(np.cos(e), sa), np.repeat(np.sin(e)[:, None], nu, 1), np.outer(np.cos(e), ca)], -1); O = np.zeros_like(D); O[..., 1] = y[:, None]
        low = self.rays(self.trunk, O, D); wide = self.rays(self.whole, O, D); k = step(t, L1 - .01, L1 + .05)[:, None] if L2 else 0; r = low * (1 - k) + np.fmin(wide, low + .09) * k
        r = gaussian_filter(np.concatenate([r[:, ::-1], r, r[:, ::-1]], 1), smooth, mode='nearest')[:, nu:2 * nu]
        o = off(a[None, :], y[:, None]) if callable(off) else off; P = O + D * (r + o)[..., None]; P[:, 0, 0] = 0; P[:, -1, 0] = 0; return P

    def limb(self, tree, axis, off, n=(50, 48), smooth=(1.5, 1.5), start=0.0, far=.16):
        """A tube round a path of points; `start` turns the seam (0: seam at the back)."""
        nv, nu = n; A = np.asarray(axis, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(A, axis=0), axis=1))]; t = np.linspace(0, s[-1], nv); C = np.stack([np.interp(t, s, A[:, k]) for k in range(3)], -1)
        T = unit(gaussian_filter(np.gradient(C, axis=0), (nv * .05, 0), mode='nearest')); side = np.array([1.0, 0, 0]); F = unit(np.cross(side[None], T)); S_ = np.cross(T, F)
        a = np.linspace(-np.pi, np.pi, nu) + start; D = F[:, None] * np.cos(a)[None, :, None] + S_[:, None] * np.sin(a)[None, :, None]
        r = self.rays(tree, np.repeat(C[:, None], nu, 1), D, far); r = gaussian_filter(np.concatenate([r[:, :-1]] * 3, 1), smooth, mode='nearest')[:, nu - 1:2 * nu - 1]; r = np.concatenate([r[:, :1] * 0 + r[:, :1], r[:, 1:]], 1); r[:, -1] = r[:, 0]
        o = off(a[None, :], t[:, None]) if callable(off) else off; return C[:, None] + D * (r + o)[..., None]
