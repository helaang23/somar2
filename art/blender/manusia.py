"""The human body every soldier is built on: MakeHuman's CC0 base mesh, shaped by its CC0 targets and stood on the
game's own skeleton (src/game/CharacterSkeleton.ts). Axes here are the game's: +Y up, +Z ahead, +X the man's left; metres."""
import json, os
import numpy as np

SRC = os.environ.get('MAKEHUMAN', '')  # folder holding base.obj, default_weights.mhw, default.mhskel, tg/*.target
BONES = {  # name: (parent, x, y, z), as in CharacterSkeleton.ts
    'hips': (None, 0, .95, 0), 'spine': ('hips', 0, 1.06, 0), 'chest': ('spine', 0, 1.25, 0), 'neck': ('chest', 0, 1.5, -.01), 'head': ('neck', 0, 1.6, .005),
    'upperArmL': ('chest', .175, 1.43, 0), 'foreArmL': ('upperArmL', .205, 1.127, 0), 'handL': ('foreArmL', .22, .89, 0), 'shield': ('foreArmL', .2185, .98, 0),
    'bow': ('handL', .22, .81, 0), 'nock': ('bow', .22, .81, -.17), 'arrow': ('nock', .22, .81, -.17),
    'upperArmR': ('chest', -.175, 1.43, 0), 'foreArmR': ('upperArmR', -.205, 1.127, 0), 'handR': ('foreArmR', -.22, .89, 0), 'weapon': ('handR', -.22, .81, 0),
    'thighL': ('hips', .095, .92, 0), 'shinL': ('thighL', .099, .48, 0), 'footL': ('shinL', .1, .08, 0),
    'thighR': ('hips', -.095, .92, 0), 'shinR': ('thighR', -.099, .48, 0), 'footR': ('shinR', -.1, .08, 0),
    'cape1': ('chest', 0, 1.46, -.125), 'cape2': ('cape1', 0, 1.02, -.17)}
NAMES = list(BONES)
AT = {n: np.array(b[1:], float) for n, b in BONES.items()}


def game_bone(mh):
    """Which of the game's bones carries a MakeHuman bone."""
    side = mh[-1] if mh[-2:] in ('.L', '.R') else ''
    b = mh.split('.')[0]
    for start, to in (('upperarm', 'upperArm'), ('lowerarm', 'foreArm'), ('wrist', 'hand'), ('metacarpal', 'hand'), ('finger', 'hand'), ('upperleg', 'thigh'), ('lowerleg', 'shin'), ('foot', 'foot'), ('toe', 'foot')):
        if b.startswith(start): return to + side
    if b in ('root', 'pelvis', 'spine05'): return 'hips'
    if b in ('spine04', 'spine03'): return 'spine'
    if b in ('spine02', 'spine01', 'breast', 'clavicle', 'shoulder01'): return 'chest'
    if b.startswith('neck'): return 'neck'
    return 'head'


def rot(axis, a):
    x, y, z = axis / np.linalg.norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])


def between(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v = np.cross(a, b); n = np.linalg.norm(v)
    return np.eye(3) if n < 1e-9 else rot(v, np.arctan2(n, a @ b))


class Base:
    """Base mesh with groups, UVs and bone weights, before shaping."""
    def __init__(self):
        v, vt, faces, uvf, group = [], [], [], [], []
        g = ''
        for line in open(f'{SRC}/base.obj'):
            p = line.split()
            if not p: continue
            if p[0] == 'v': v.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
            elif p[0] == 'g': g = p[1]
            elif p[0] == 'f':
                c = [x.split('/') for x in p[1:]]
                faces.append([int(x[0]) - 1 for x in c]); uvf.append([int(x[1]) - 1 for x in c]); group.append(g)
        self.v = np.array(v); self.vt = np.array(vt); self.faces = np.array(faces); self.uvf = np.array(uvf); self.group = np.array(group)
        w = json.load(open(f'{SRC}/default_weights.mhw'))['weights']
        self.mh = {n: (np.array([int(a) for a, _ in l], int), np.array([b for _, b in l], float)) for n, l in w.items()}
        k = json.load(open(f'{SRC}/default.mhskel')); self.bones = k['bones']; self.joints = k['joints']

    def shaped(self, targets):
        v = self.v.copy()
        for name, k in targets.items():
            for line in open(f'{SRC}/tg/{name}.target'):
                if line[0] == '#' or not line.strip(): continue
                i, x, y, z = line.split(); v[int(i)] += k * np.array([float(x), float(y), float(z)])
        return v

    def joint(self, v, bone, end='head'):
        return v[self.joints[self.bones[bone][end]]].mean(0)


def curl(base, v, side, angles, thumb):
    """Closes the fingers: bend at each of the three joints, and how the thumb folds over."""
    s = '.' + side; v = v.copy()
    W = lambda names: sum_w(base, names, len(v))
    j = lambda b, e='head': base.joint(v0, b, e)
    v0 = v.copy()
    across = j('finger5-1' + s) - j('finger2-1' + s)
    along = j('finger3-1' + s) - j('wrist' + s)
    palm = np.cross(along, across); palm /= np.linalg.norm(palm)
    if (base.joint(v0, 'finger1-3' + s, 'tail') - j('finger3-1' + s)) @ palm < 0: palm = -palm  # the thumb side of the flat hand faces the palm
    for f in range(2, 6):
        for k in range(3):
            names = [f'finger{f}-{i + 1}{s}' for i in range(k, 3)]
            at = base.joint(v, names[0]); d = base.joint(v, names[0], 'tail') - at
            ax = np.cross(d, palm) if k == 0 else axis
            if k == 0: axis = ax
            R = rot(axis, np.radians(angles[k])); w = W(names)[:, None]
            v = v + w * ((v - at) @ R.T + at - v)
    for k in range(3):
        names = [f'finger1-{i + 1}{s}' for i in range(k, 3)]
        at = base.joint(v, names[0]); d = base.joint(v, names[0], 'tail') - at
        fold = along / np.linalg.norm(along); tgt = palm * .55 + (j('finger5-1' + s) - j('finger2-1' + s)) / np.linalg.norm(across) * .9 + fold * (.25 if k == 0 else -.25)
        ax = np.cross(d, tgt); R = rot(ax, np.radians(thumb[k])); w = W(names)[:, None]
        v = v + w * ((v - at) @ R.T + at - v)
    return v


def sum_w(base, names, n):
    w = np.zeros(n)
    for b in names:
        i, k = base.mh.get(b, (np.array([], int), np.array([]))); w[i] += k
    return np.clip(w, 0, 1)


def stand(base, v, fists=('R',)):
    """Poses a shaped mesh onto the game's bind pose; returns vertices in metres and the weight table (verts x bones)."""
    for s in 'LR': v = curl(base, v, s, (62, 88, 58) if s in fists else (14, 20, 14), (34, 46, 58) if s in fists else (4, 8, 8))
    body = v[:13380]
    lo, hi = body[:, 1].min(), body[:, 1].max()
    k = 1.8 / (hi - lo)
    v = (v - [0, lo, 0]) * k
    J = lambda b, e='head': base.joint(v, b, e)
    pelvis = (J('upperleg01.L') + J('upperleg01.R')) / 2
    v = v - [0, 0, pelvis[2] * .6 + J('foot.L')[2] * .4]
    n = len(v); W = np.zeros((n, len(NAMES)))
    for b, (i, w) in base.mh.items(): W[i, NAMES.index(game_bone(b))] += w
    bare = W.sum(1) < 1e-6; W[bare, NAMES.index('hips')] = 1
    W /= W.sum(1, keepdims=True)
    T = {}
    # Trunk: heights slide onto the game's joints, nothing leans
    ys = np.array([0, J('upperleg01.L')[1], J('spine04')[1], J('spine02')[1], J('neck01')[1], J('head')[1], 1.8])
    yt = np.array([0, .92, 1.06, 1.25, 1.497, 1.6, 1.8])
    trunk = lambda p: np.column_stack([p[:, 0], np.interp(p[:, 1], ys, yt), p[:, 2]])
    out = np.zeros_like(v)
    for b in ('hips', 'spine', 'chest', 'neck'): out += W[:, [NAMES.index(b)]] * trunk(v)
    # The head keeps its own proportions
    out += W[:, [NAMES.index('head')]] * (v + [0, 1.6 - J('head')[1], 0])
    def limb(bone, a, b, a2, b2, keep=None):
        d, d2 = b - a, b2 - a2; R = between(d, d2); s = np.linalg.norm(d2) / np.linalg.norm(d); u = d / np.linalg.norm(d)
        q = v - a; q = q + np.outer(q @ u, u) * (s - 1)
        p = q @ R.T + a2
        if keep is not None: p = keep(q, R, a2)
        return W[:, [NAMES.index(bone)]] * p, R
    for s in 'LR':
        j = {x: AT[x + s] for x in ('upperArm', 'foreArm', 'hand', 'thigh', 'shin', 'foot')}; e = '.' + s
        o, _ = limb('upperArm' + s, J('upperarm01' + e), J('lowerarm01' + e), j['upperArm'], j['foreArm']); out += o
        o, R = limb('foreArm' + s, J('lowerarm01' + e), J('wrist' + e), j['foreArm'], j['hand']); out += o
        # The hand hangs with its palm to the thigh and its knuckles ahead
        a = J('wrist' + e); m = J('finger3-1' + e) - a; R1 = between(m, np.array([0, -1, 0.0]))
        ac = (J('finger2-1' + e) - J('finger5-1' + e)) @ R1.T; R2 = rot(np.array([0, 1.0, 0]), np.arctan2(-ac[0], ac[2]))
        # (turning the wrist carries half of the turn into the forearm)
        out += W[:, [NAMES.index('hand' + s)]] * ((v - a) @ (R2 @ R1).T + j['hand'])
        o, _ = limb('thigh' + s, J('upperleg01' + e), J('lowerleg01' + e), j['thigh'], j['shin']); out += o
        o, _ = limb('shin' + s, J('lowerleg01' + e), J('foot' + e), j['shin'], j['foot']); out += o
        a = J('foot' + e); m = J('toe2-1' + e) - a; R = rot(np.array([0, 1.0, 0]), -np.arctan2(m[0], m[2]) + (.12 if s == 'L' else -.12))
        out += W[:, [NAMES.index('foot' + s)]] * ((v - a) @ R.T * [1, j['foot'][1] / a[1], 1] + j['foot'])
    return out, W


def relax(faces, v, where, rounds=12, k=.5):
    """Evens out the folds skinning leaves, only where `where` (0..1 per vertex) asks for it."""
    n = len(v); a = np.concatenate([faces[:, [i, (i + 1) % 4]] for i in range(4)]); a = np.concatenate([a, a[:, ::-1]])
    cnt = np.bincount(a[:, 0], minlength=n)[:, None].clip(1)
    for _ in range(rounds):
        m = np.column_stack([np.bincount(a[:, 0], v[a[:, 1], c], n) for c in range(3)]) / cnt
        v = v + (where[:, None] * k) * (m - v)
    return v
