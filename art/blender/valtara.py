"""First full set: a footman of the Valtara Empire. Ridge helm, mail under bronze lamellar, leather strips, tall oval shield."""
import numpy as np
from scipy.ndimage import map_coordinates
from lembar import *
from badan_prajurit import Man
import manusia as M

PI = np.pi
BRASS, BRASS_HI, IRON, LEATHER, DARK = '#a3814c', '#cfb07a', '#9a9c9d', '#5b3b26', '#3b281b'


def brass(c, tone=BRASS): t = plate(c, tone, .04, 0); n = c['cloud']; g = np.clip(step(n(22) * .6 + n(5) * .4, .3, 1.9) * .6, 0, 1)[..., None]; t['col'] = t['col'] * (1 - g) + rgb('#4b3a22') * g; t['rough'] = t['rough'] + .25 * g[..., 0]; return t


def strip(name, pts, wide, skin, paint, px, cut, group='zirah', thick=True, mirror=True, bulge=0.0, normal=None):
    """A strap along a path: `pts` from its lower end up, `wide` a width or one per point, `normal` which way it faces."""
    P = np.asarray(pts, float); n = len(P); T = unit(np.gradient(P, axis=0)); N = np.broadcast_to(np.asarray(normal, float), P.shape); N = unit(N - T * (N * T).sum(1, keepdims=True)); S_ = np.cross(T, N); w = np.broadcast_to(wide, (n,))
    k = np.linspace(-.5, .5, 9); G = P[:, None] + S_[:, None] * (k[None] * w[:, None])[..., None] + N[:, None] * ((.25 - k**2)[None] * 4 * bulge)[..., None]
    return Sheet(name, G, px, paint, skin, cut, mirror=mirror, double=thick, group=group)


def resample(P, n): s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(0, s[-1], n); return np.stack([np.interp(t, s, P[:, k]) for k in range(3)], -1)


def hem(t, c, wide=.012, tone=BRASS, metal=1.0, ends=True):
    """Bound edge along the top and bottom."""
    d = np.minimum(c['y'], c['y'].max() - c['y']) if ends else c['y']; k = step(d, wide, wide * .8); b = brass(c, tone) if metal else leather(c, tone); b['h'] = b['h'] + .0012 * np.sqrt(np.clip(1 - ((d - wide / 2) / (wide / 2))**2, 0, 1)); return over(t, b, k)


def torso_pieces(m):
    S = []; off = lambda a, y: .016 + .0 * y
    flare = lambda lo, k, amp, f, ph: (lambda a, y: .016 + np.clip(.95 - y, 0, 1) * k + np.clip(.95 - y, 0, 1)**1.2 * amp * (np.cos(a * f + ph + 2 * np.sin(a * 1.7)) + .35 * np.cos(a * f * 2.3 + ph * 2)))
    # Wool tunic: only the skirt and the collar show
    low = m.torso(.53, .99, 0, (70, 120), (6, 9)); a = np.linspace(0, PI, 120)[None]; y = low[..., 1]; r0 = m.torso(.93, .99, 0, (6, 120), (1, 6)).mean(0); dirs = unit(r0 * [1, 0, 1]); rad = np.linalg.norm(r0 * [1, 0, 1], axis=-1)[None] * np.ones((70, 1)); rad = np.maximum(rad, np.linalg.norm(low * [1, 0, 1], axis=-1) * .98)
    rad = rad + flare(0, .16, .052, 9.0, .6)(a, y); P = dirs[None] * rad[..., None]; P[..., 1] = y - .018 * np.cos(a * 5 + 1) * np.clip(.7 - y, 0, .3) / .2; P[:, 0, 0] = P[:, -1, 0] = 0
    tunic = P
    # Mail: knee-free skirt, over the shoulders to the neck
    P = m.torso(.655, 1.53, off, (110, 110), (2.5, 4)); y = P[..., 1]; a = np.linspace(0, PI, 110)[None]; d = P * [1, 0, 1]; base = P[np.argmin(np.abs(y[:, 0] - .95))] * [1, 0, 1]; k = np.clip(.95 - y, 0, 1)[..., None]
    rb = np.maximum(np.linalg.norm(d, axis=-1), np.linalg.norm(base, axis=-1)[None]); f = np.where(y < .95, rb + k[..., 0] * .13 + k[..., 0]**1.1 * .03 * np.cos(a * 8 + 1.1 + 1.5 * np.sin(a * 2.1)), np.linalg.norm(d, axis=-1)); P = unit(d) * f[..., None] + P * [0, 1, 0]; P[:, 0, 0] = P[:, -1, 0] = 0
    # The tunic keeps inside the mail as far as the mail reaches
    rm = np.stack([np.interp(tunic[:, 0, 1], P[:, 0, 1], np.interp(np.linspace(0, 1, 120), np.linspace(0, 1, 110), np.linalg.norm(q * [1, 0, 1], axis=-1)) if 0 else 0) for q in P[:1]]) if 0 else np.stack([np.interp(tunic[:, 0, 1], P[:, 0, 1], np.linalg.norm(P[:, j] * [1, 0, 1], axis=-1)) for j in np.linspace(0, 109, 120).round().astype(int)], 1)
    rt = np.linalg.norm(tunic * [1, 0, 1], axis=-1); free = step(tunic[..., 1], .665, .60); rt = np.minimum(rt, rm - .009) * (1 - free) + np.maximum(rt, rm - .004) * free; tunic = unit(tunic * [1, 0, 1]) * rt[..., None] + tunic * [0, 1, 0]; tunic[:, 0, 0] = tunic[:, -1, 0] = 0
    S.append(Sheet('tunik', tunic, (760, 400), lambda c: hem(wool(c, dirt=.28), c, .014, '#b89a5c', 0, False), m.skirt(), (9, 37), double=True, group='kain'))
    S.append(Sheet('rantai', P, (900, 1180), lambda c: mail(c, rust=.18), m.skirt(.98), (20, 15), double=False))
    # Bronze lamellar from the hips to the arm holes
    n = (90, 110); a = np.linspace(0, PI, n[1]); top = 1.405 - .105 * np.exp(-((a - PI * .5) / .55)**2) - .012 * np.exp(-(a / .35)**2); Q = m.torso(.9, 1.42, .029, (130, n[1]), (5, 6), shoulder=1.43); yq = Q[:, 0, 1]
    P = np.zeros(n + (3,)); t = np.linspace(0, 1, n[0])
    for j in range(n[1]):
        yy = .9 + (top[j] - .9) * t
        for c_ in range(3): P[:, j, c_] = np.interp(yy, yq, Q[:, j, c_])
        P[:, j, 1] = yy
    def lam(c):
        # Plates keep level rows although the top edge is cut in a curve
        c = dict(c); c['y'] = c['p'][..., 1] - .9; c['x'] = c['u'] * c['x'][:, -1].mean(); t = lamellar(c); edge = np.minimum((1 - c['v']) * (top.mean() - .9), 9); b = leather(c, '#4a2f20'); b['h'] = b['h'] + .0065 + .0012 * np.sqrt(np.clip(1 - ((edge - .008) / .008)**2, 0, 1)); t = over(t, b, step(edge, .0165, .0155))
        st = (np.abs(edge - .0125) < .0006) & (np.mod(c['x'] / .007, 1) < .6); t['col'] = np.where(st[..., None], rgb('#c9b083'), t['col']); return t
    S.append(Sheet('lamelar', P, (900, 780), lam, m.wear, (14, 23), double=True))
    # Shoulder straps with brass ends
    y0 = [np.array([.108, yy, 0]) for yy in np.linspace(1.33, 1.40, 4)]; ang = np.radians(np.linspace(8, 172, 26)); D = np.stack([0 * ang, np.sin(ang), np.cos(ang)], -1); O = np.zeros_like(D) + [.108, 1.335, 0]; r = m.rays(m.whole, O[None], D[None])[0]; path = O + D * (r + .031)[:, None]; path = resample(path, 40)
    nor = D.copy(); nor = np.stack([np.interp(np.linspace(0, 1, 40), np.linspace(0, 1, 26), nor[:, k]) for k in range(3)], -1) + [.18, 0, 0]
    def strapt(c):
        t = leather(c); e = np.minimum(c['u'], 1 - c['u']) * .052; t['h'] = t['h'] + .0008 * step(e, .002, .006); s = (np.abs(e - .0045) < .0007) & (np.mod(c['y'] / .008, 1) < .6); t['col'] = np.where(s[..., None], rgb('#c9b083'), t['col'])
        b = brass(c); b['h'] = b['h'] + .0016; yy = np.minimum(c['y'], c['y'].max() - c['y']); t = over(t, b, step(yy, .05, .049) * step(e, .003, .004)); return rivets(t, np.hypot(c['x'] - .026, yy - .025), .0062, .004, BRASS_HI)
    S.append(strip('tali_bahu', path, .052, m.wear, strapt, (150, 900), (12, 3), bulge=.002, normal=nor))
    # Leather strips hang below the plates and from the shoulders
    def lash(c):
        t = leather(c, '#64412a'); w = c['x'].max(); e = np.minimum(c['x'], w - c['x']); t['h'] = t['h'] + .0009 * step(e, .0015, .005); g = (np.abs(e - .004) < .0006); t['col'] = np.where(g[..., None], t['col'] * .55, t['col']); b = brass(c); b['h'] = b['h'] + .0014; t = over(t, b, step(c['y'], .026, .0252) * step(e, .0018, .003))
        for yy in (.013, .055, .095): t = rivets(t, np.hypot(c['x'] - w / 2, c['y'] - yy), .005, .003, BRASS_HI)
        return t
    R = m.torso(.84, .95, .0, (20, 220), (4, 8)); belt = R[-4]; aa = np.linspace(0, PI, 220)
    for i in range(9):
        c0 = (i + .5) / 9 * PI; j = int(c0 / PI * 219); b = belt[j]; d = unit(b * [1, 0, 1]); L = .165 + .006 * (i % 2); s = np.linspace(1, 0, 12); drop = s * L; outw = .031 + .0035 * (i % 2) + drop * .19; P = (b * [1, 0, 1])[None] + d * outw[:, None] + np.stack([0 * s, .925 - drop, 0 * s], -1)
        S.append(strip(f'pteruges{i}', P, np.linspace(.047, .05, 12)[::-1], m.skirt(), lash, (150, 480), (5, 2), bulge=.003, normal=d)); S[-1].slot = 'pteruges'
    for i in range(7):
        c0 = np.radians(-82 + i * 27); d = np.array([np.cos(c0) * .8 + .12, .0, np.sin(c0)]); d = unit(d); o = np.array([.168, 1.405, 0]); dd = np.stack([np.array([d[0] * np.sin(t), np.cos(t), d[2] * np.sin(t)]) for t in np.radians(np.linspace(12, 100, 7))]); r = m.rays(m.whole, (np.zeros_like(dd) + o)[None], dd[None])[0]; P = o + dd * (r + .0245)[:, None]
        tail = P[-1] + np.outer(np.linspace(.01, .085, 5), unit(np.array([d[0] * .22, -1, d[2] * .18]))); P = resample(np.concatenate([P, tail])[::-1], 14); N = np.concatenate([dd, np.repeat(d[None], 5, 0)])[::-1]; N = np.stack([np.interp(np.linspace(0, 1, 14), np.linspace(0, 1, 12), N[:, k]) for k in range(3)], -1)
        S.append(strip(f'bahu{i}', P, np.linspace(.03, .046, 14)[::-1], lambda p: m.skin(p, 40), lash, (150, 480), (6, 2), bulge=.003, normal=N)); S[-1].slot = 'pteruges'
    # War belt
    def belt_(c):
        t = leather(c, DARK, '#6b4a33'); w = c['y'].max(); e = np.minimum(c['y'], w - c['y']); t['h'] = t['h'] + .0012 * step(e, .001, .005); p_ = .052; fx = (np.mod(c['x'] / p_, 1) - .5) * p_; b = brass(c); rr = np.maximum(np.abs(fx) / .019, np.abs(c['y'] - w / 2) / .0135); b['h'] = b['h'] + .0026 - .001 * step(rr, .55, .7) + .0009 * np.cos(np.hypot(fx, c['y'] - w / 2) / .0026); t = over(t, b, step(rr, 1.0, .96)); return t
    P = m.torso(.905, .948, 0, (8, 160), (1, 7), ); d = unit(P * [1, 0, 1]); P = P * [1, 0, 1] + d * .0405 + np.stack([0 * P[..., 0], np.linspace(.905, .948, 8)[:, None] * np.ones((1, 160)), 0 * P[..., 0]], -1); S.append(Sheet('sabuk', P, (900, 74), belt_, m.skirt(.9), (2, 17), double=False))
    z = P[4, 0, 2]; th = np.linspace(0, 2 * PI, 33); ph = np.linspace(0, 2 * PI, 9); rr = np.stack([np.stack([(.030 + .0052 * np.cos(p_)) * np.sign(np.cos(th)) * np.abs(np.cos(th))**.6, .9265 + (.030 + .0052 * np.cos(p_)) * np.sign(np.sin(th)) * np.abs(np.sin(th))**.6, z + .004 + .0045 * np.sin(p_) + 0 * th], -1) for p_ in ph], 0)
    S.append(Sheet('gesper', rr[::-1], (300, 60), lambda c: brass(c, BRASS_HI), m.skirt(.9), (7, 17), mirror=False))
    return S


def limb_pieces(m):
    S = []; A = lambda *y: [[np.interp(t, [.89, 1.127, 1.43], [.22, .205, .172]), t, -.012] for t in y]; n_arm = lambda p: m.skin(p, 16)
    # Long tunic sleeve, pushed into folds at the elbow
    P = m.limb(m.armL, A(.872, 1.0, 1.127, 1.25, 1.33), lambda a, t: .007 + .0035 * np.exp(-((t - .258) / .05)**2) * np.cos(t / .0085 * 1.0 + np.cos(a) * 2.2) + .003 * np.exp(-((t - .393) / .08)**2) * np.cos(t / .013 + np.sin(a) * 3), (90, 60), (2, 2), PI / 2)
    S.append(Sheet('lengan', P, (420, 520), lambda c: wool(c), n_arm, (16, 9), group='kain'))
    # Mail sleeve to just above the elbow
    P = m.limb(m.armL, [[.198, 1.165, -.012], [.19, 1.25, -.012], [.172, 1.36, -.008], [.145, 1.425, -.005], [.11, 1.44, -.004]], lambda a, t: .019 + .010 * (1 - step(t, 0, .1)) + .003 * np.cos(a * 3 + t * 40) * (1 - step(t, .0, .16)), (60, 60), (3, 2.5), PI / 2, .14)
    S.append(Sheet('lengan_rantai', P, (640, 560), lambda c: mail(c, rust=.18), lambda p: m.skin(p, 24), (8, 11), double=False))
    # Forearm guard: leather with iron splints
    P = m.limb(m.armL, A(.893, .96, 1.02, 1.09), .0115, (40, 60), (2, 2), PI / 2)
    def splint(c):
        X = c['x'][:, -1].mean(); t = leather(c); w = X / 9; fx = (np.mod(c['u'] * 9, 1) - .5) * w; yy = c['y']; Y = yy.max(); s = plate(c, '#8f9294', .05, .3); s['h'] = s['h'] + .0021 * np.sqrt(np.clip(1 - (fx / (.0062))**2, 0, 1)) + .0006; t = over(t, s, step(np.abs(fx), .0063, .0058) * step(yy, .012, .014) * step(Y - yy, .012, .014))
        for q in (.0195, Y - .0195): t = rivets(t, np.hypot(fx, yy - q), .0034, .002, BRASS_HI)
        for q in (.034, Y - .05): d = np.abs(yy - q); b = leather(c, DARK); b['h'] = b['h'] + .0032 - .0006 * (d / .006)**2; t = over(t, b, step(d, .0068, .006))
        return hem(t, c, .007, '#4a2f20', 0)
    S.append(Sheet('pelindung_lengan', P, (420, 420), splint, n_arm, (6, 11)))
    # Trousers, wound with cloth below the knee
    L = lambda *y: [[np.interp(t, [.08, .48, .92], [.1, .099, .095]), t, np.interp(t, [.08, .2, .48, .92], [-.045, -.04, -.005, .0])] for t in y]
    P = m.limb(m.legL, L(.235, .35, .5, .7, .86), lambda a, t: .002 + .009 * step(t, .03, .07) + .0045 * np.exp(-((t - .265) / .05)**2) * np.cos(t / .0105 + np.cos(a * 1) * 2.6) + .004 * step(t, .32, .5) * np.cos(a * 4 + t * 9), (110, 64), (2.5, 2), 0, .2)
    def legs(c):
        t = wool(c, '#6d5f4c', 0); y = c['y']; w = .043; X = c['x'].max(); s = y / w + c['x'] / X; f = np.mod(s, 1); b = wool(c, '#a3967f', 0, coarse=.0014); b['h'] = b['h'] + .0028 * (1 - f) + .0006 * np.sin(c['x'] / X * 30 + np.floor(s) * 2) * f; b['col'] = b['col'] * (1 - .38 * step(f, .93, 1.0) - .2 * step(f, .07, .0))[..., None]
        b2 = leather(c, DARK); top = np.abs(y - .205); b2['h'] = b2['h'] + .0045 - .001 * (top / .007)**2; t = over(t, b, step(y, .212, .208)); return over(t, b2, step(top, .0075, .0068))
    def legw(p):
        W = m.skin(p, 24); W[:, [IX[q] for q in ('thighR', 'shinR', 'footR')]] = 0; W[:, IX['handL']] = W[:, IX['foreArmL']] = W[:, IX['handR']] = W[:, IX['foreArmR']] = 0; W[:, IX['hips']] += 1e-3; return W / np.maximum(W.sum(1, keepdims=True), 1e-6)
    S.append(Sheet('celana', P, (480, 760), legs, legw, (18, 9), group='kain'))
    # Boots: one skin from the calf round the heel to the toes
    f = m.v[np.unique(m.faces)]; f = f[(f[:, 0] > .02) & (f[:, 1] < .1)]; zt, zh = f[:, 2].max(), f[:, 2].min(); cx = f[:, 0].mean()
    path = [[cx + .010, .037, zt - .030], [cx + .009, .040, zt - .06], [cx + .004, .05, zt - .115], [cx, .064, zh + .095], [.1, .105, zh + .058], [.1, .15, -.05], [.1, .21, -.047], [.1, .27, -.042]]
    P = m.limb(m.legL, path, lambda a, t: .0095 + .004 * step(t, .3, .36) + .0025 * np.exp(-((t - .27) / .04)**2) * np.cos(t / .007), (80, 60), (3, 4), 0, .15)
    # Rings evened out, then the toe closes in a round cap whose rings shrink forwards
    P[:14, :-1] = gaussian_filter(P[:14, :-1], (2, 2, 0), mode=('nearest', 'wrap', 'nearest')); P[:14, -1] = P[:14, 0]; c0 = P[0].mean(0); D0 = (P[0] - c0) * [1, 1, 0]; cap = [c0 + D0 * np.cos(q) + np.array([0, -.010 * np.sin(q)**2, .034 * np.sin(q)]) for q in np.linspace(PI / 2, .1, 10)]; P = np.concatenate([np.array(cap), P]); P[:30] = gaussian_filter(P[:30], (1.6, 0, 0), mode='nearest'); P[..., 1] = np.maximum(P[..., 1], .004)
    def boot(c):
        t = leather(c, '#4d3322', '#87654a'); py = c['p'][..., 1]; s = step(py, .0165, .0135); b = leather(c, '#2b1d14'); b['h'] = b['h'] + .003; t = over(t, b, s); st = (np.abs(py - .0195) < .0009) & (np.mod((c['x'] + c['y']) / .007, 1) < .6); t['col'] = np.where(st[..., None], rgb('#b79d74'), t['col'])
        m_ = np.clip(step(py, .09, .0) * .75 * (1 + .35 * c['cloud'](16)), 0, .8)[..., None]; t['col'] = t['col'] * (1 - m_) + rgb('#66553d') * m_; t['rough'] = t['rough'] + .2 * m_[..., 0]
        d = np.abs(py - .15); q = leather(c, '#33221a'); q['h'] = q['h'] + .004 - .001 * (d / .008)**2; t = over(t, q, step(d, .0085, .0078)); d2 = np.abs(py - .225); q['h'] = q['h'] * 1; return over(t, q, step(d2, .0085, .0078))
    S.append(Sheet('bot', P, (420, 520), boot, legw, (19, 11)))
    return S


def helm(m):
    S = []; only = m.only('head'); C = np.array([0, 1.655, .012]); head = m.v[np.unique(m.faces)]; w = m.W[np.unique(m.faces), IX['head']]; q = head[(w > .9) & (head[:, 1] > 1.66)]; zc = (q[:, 2].max() + q[:, 2].min()) / 2; C[2] = zc; rx = np.abs(q[np.abs(q[:, 2] - zc) < .03][:, 0]).max() + .013; rz = (q[:, 2].max() - q[:, 2].min()) / 2 + .011; ry = head[:, 1].max() - C[1] + .014
    n = (60, 90); e = np.linspace(0, PI / 2 * .999, n[0]); a = np.linspace(0, PI, n[1]); E_, A_ = np.meshgrid(e, a, indexing='ij'); rr = np.cos(E_)**.86; P = np.stack([rx * rr * np.sin(A_), np.sin(E_) * ry, rz * rr * np.cos(A_)], -1) + C; P[:, 0, 0] = P[:, -1, 0] = 0
    # The crown is drawn up into the ridge
    P[..., 1] += .010 * np.exp(-(P[..., 0] / .02)**2) * step(E_, .5, 1.2)
    def bowl(c):
        t = plate(c, '#a4a7a9', .02, .2); p = c['p']; y = p[..., 1] - C[1]; x = np.abs(p[..., 0]); az = np.arctan2(p[..., 0], p[..., 2] - C[2])
        b = brass(c); b['h'] = b['h'] + .0032; ridge = step(x, .0175, .0165) ; t = over(t, b, ridge); b2 = dict(b); r = np.hypot(x, p[..., 2] - C[2])
        for q in (PI * .5,): d = np.abs(az - q) * np.maximum(r, .01); t = over(t, b2, step(d, .0125, .0117))
        b3 = brass(c, BRASS_HI); b3['h'] = b3['h'] + .0044 + .0007 * np.cos(y / .0024); t = over(t, b3, step(y, .0265, .0255)); s = np.cumsum(np.linalg.norm(np.gradient(p, axis=1), axis=-1), axis=1)[:1]
        t = rivets(t, np.hypot(np.mod(s + .011, .022) - .011, y - .0135), .0036, .0026, '#ead09a'); arc = c['y']
        t = rivets(t, np.hypot(x - .0125, np.mod(arc, .02) - .01) + 9 * (y < .03), .0026, .002, '#ead09a'); return t
    S.append(Sheet('helm', P, (720, 560), bowl, only, (12, 17), double=True, group='helm'))
    # Ridge crest
    t = np.linspace(.12, PI - .02, 60); mid = np.stack([0 * t, np.sin(t) * (ry + .0055) + C[1] + .009 * step(np.sin(t), .5, .95), np.cos(t) * np.abs(np.cos(t))**(-.14) * (rz + .004) + C[2]], -1); nr = unit(mid - C); prof = [(-.0045, -.006), (-.0036, .009), (-.0016, .0135), (.0016, .0135), (.0036, .009), (.0045, -.006)]
    G = np.stack([mid + [1, 0, 0] * np.array([x] * 3) + nr * h for x, h in prof], 1); S.append(Sheet('jengger', G[:, ::-1], (60, 560), lambda c: brass(c, BRASS_HI), only, (17, 6), mirror=False, group='helm'))
    # Cheek guard, hinged at the brow band
    n = (50, 40); v, u = np.meshgrid(np.linspace(0, 1, n[0]), np.linspace(0, 1, n[1]), indexing='ij'); a0 = np.radians(44 + 18 * (1 - v)**1.3 - 15 * np.exp(-((v - .33) / .2)**2)); a1 = np.radians(104 - 34 * (1 - v)**1.6); az = a0 + (a1 - a0) * u; yy = 1.541 + (1.662 - 1.541) * v; d = np.stack([np.sin(az), 0 * az, np.cos(az)], -1); o = np.stack([0 * az, yy, 0 * az + C[2] - .0], -1); r = m.rays(m.head, o, d, .3); r = gaussian_filter(r, (7, 7), mode='nearest'); rr = 1 / np.sqrt((np.sin(az) / (rx + .001))**2 + (np.cos(az) / (rz + .001))**2); r = np.maximum(r + .009, rr * (.93 + .07 * v)); P = o + d * r[..., None]
    def cheek(c):
        t = brass(c); e = np.minimum(np.minimum(c['u'], 1 - c['u']) * c['x'].max(), np.minimum(c['v'], 1 - c['v']) * c['y'].max()); t['h'] = t['h'] + .0016 * step(e, .0075, .006) + .0006 * step(e, .0, .002); cx, cy = c['x'].max() * .5, c['y'].max() * .55; q = np.hypot(c['x'] - cx, c['y'] - cy); th = np.arctan2(c['x'] - cx, c['y'] - cy); ray = .5 + .5 * np.cos(th * 12); t['h'] = t['h'] + .0017 * step(q, .0115, .0105) + .0011 * ray * step(q, .0235 , .0225) * step(q, .0125, .0135)
        return rivets(t, np.minimum(np.hypot(c['x'] - .008, c['y'] - c['y'].max() + .008), np.hypot(c['x'] - c['x'].max() + .008, c['y'] - c['y'].max() + .008)), .0034, .0024, '#ead09a')
    S.append(Sheet('pipi', P, (300, 420), cheek, only, (9, 6), double=True, group='helm'))
    # Neck guard, flaring to the nape
    n = (26, 50); v, u = np.meshgrid(np.linspace(0, 1, n[0]), np.linspace(0, 1, n[1]), indexing='ij'); az = np.radians(106 + 74 * u); s = 1 - v; yy = 1.662 - .078 * s * (.72 + .28 * u); k = 1 + .02 * s + .30 * s**2.2; P = np.stack([rx * k * np.sin(az), yy, rz * k * np.cos(az) + C[2]], -1); P[:, -1, 0] = 0
    def nape(c): t = plate(c, '#a4a7a9', .02, .25); t['h'] = t['h'] + .0011 * np.cos(np.clip(c['y'] / .012, 0, 99) * PI * 2) * step(c['y'], .016, .022) * step(c['y'].max() - c['y'], .01, .016); return hem(t, c, .009, BRASS, 1.0, False)
    S.append(Sheet('tengkuk', P, (360, 210), nape, only, (6, 9), double=True, group='helm')); return S


def crest(m, C):
    return []


class Flat:
    """Noise laid straight over a round piece instead of running round it."""
    def __init__(self, X, Y): self.c = [(Y + .5) * 1000, (X + .5) * 1000]; self.n = Cloud((1000, 1000), 77)
    def __call__(self, px, py=None): return map_coordinates(self.n(px, py), self.c, order=1, mode='wrap')


def shield(m):
    """Tall oval of planks under painted linen: sun face, long boss, bronze rim."""
    B = m.only('shield'); at = np.array([.2185, .98, .0]); hw, hh = .285, .47; S = []
    n = (70, 60); r = np.linspace(0, 1, n[0]); th = np.linspace(0, PI, n[1]); R_, T_ = np.meshgrid(r, th, indexing='ij'); k = (np.abs(np.sin(T_) / hw)**2.5 + np.abs(np.cos(T_) / hh)**2.5)**(-1 / 2.5); x, y = R_ * k * np.sin(T_), R_ * k * np.cos(T_); z = .075 * (1 - (x / hw)**2) + .012 * (1 - (y / hh)**2) - .035
    P = np.stack([x, y, z], -1)
    # u runs round from the top, v outwards: seen from the front that is mirrored, so walk it the other way
    P = P[:, ::-1]
    def face(c):
        p = c['p'] - at; X, Y = p[..., 0], p[..., 1]; rad = np.hypot(X, Y); th = np.arctan2(X, Y); t = wool(dict(c, x=X * 1.0, y=Y), '#cfc6b6', 1.0, coarse=.0016); n_ = c['cloud']; gold = rgb('#d6b264'); dark = rgb('#2b1b2e'); col = t['col']; mk = np.ones_like(rad)
        def put(w, tone): nonlocal col, mk; w = np.clip(w, 0, 1); col = col * (1 - w[..., None]) + tone * w[..., None]; mk = mk * (1 - w)
        aa = .0008; s = lambda d: step(d, aa, -aa); beam = np.abs(np.mod(th / (PI / 8) + .5, 1) - .5) * (PI / 8); L1 = .205; w1 = (1 - (rad - .1) / (L1 - .1)) * .0195; put(s(beam * rad - w1) * step(rad, .1, .102), gold); beam2 = np.abs(np.mod(th / (PI / 8), 1) - .5) * (PI / 8); w2 = (1 - (rad - .1) / (.155 - .1)) * .012; put(s(beam2 * rad - w2) * step(rad, .1, .102), gold * .82)
        put(s(np.abs(rad - .093) - .0075), gold); kk = (np.abs(np.sin(th) / hw)**2.5 + np.abs(np.cos(th) / hh)**2.5)**(-1 / 2.5); e = kk - rad; put(s(np.abs(e - .034) - .0045), gold); put(s(np.abs(e - .046) - .0016), gold * .8)
        scr = np.zeros_like(rad); rg = np.random.default_rng(5)
        for _ in range(34): a0, b0 = rg.uniform(-.25, .25), rg.uniform(-.42, .42); q = rg.uniform(0, PI); l = rg.uniform(.02, .1); u_ = (X - abs(a0)) * np.cos(q) + (Y - b0) * np.sin(q); w_ = -(X - abs(a0)) * np.sin(q) + (Y - b0) * np.cos(q); scr = np.maximum(scr, step(np.abs(w_), .0011, .0003) * step(np.abs(u_), l / 2, l / 3))
        wr = np.clip(step(n_(26) * .5 + n_(6) * .5, 1.05, 1.6) * .8 + scr, 0, 1); put(wr, rgb('#8d6b49')); t['h'] = t['h'] - .0009 * wr + .0004 * np.cos(X / .0405 * PI)**40 * -1; t['col'] = col; t['mask'] = mk; t['rough'] = .62 + .2 * wr
        b = brass(c); d = e - .008; b['h'] = b['h'] + .0045 * np.sqrt(np.clip(1 - (d / .0095)**2, 0, 1)); t = over(t, b, step(e, .0168, .0158)); arc = np.cumsum(np.hypot(np.gradient(kk * np.sin(th), axis=1), np.gradient(kk * np.cos(th), axis=1)), axis=1)[-1:]; return rivets(t, np.hypot(np.mod(arc, .058) - .029, e - .0085), .0036, .003, '#ead09a')
    place = lambda P: P + at + [.0, .0, .045]
    S.append(Sheet('perisai', place(P), (820, 700), face, B, (7, 25), group='perisai')); k_ = S[-1]; k_.centre = at
    Q = P[:, ::-1] * [1, 1, 1] - [0, 0, .009]
    def back(c): X, Y = c['p'][..., 0] - at[0], c['p'][..., 1] - at[1]; t = wood(dict(c, x=X, y=Y, cloud=Flat(X, Y)), '#8a6742'); g = np.mod(X / .0715 + .5, 1) * .0715; t['h'] = t['h'] - .0015 * step(np.minimum(g, .0715 - g), .0014, .0004); t['col'] = t['col'] * (1 - .6 * step(np.minimum(g, .0715 - g), .002, .0005))[..., None] * (.9 + .1 * np.sin(np.floor(X / .0715 + .5) * 9))[..., None]; return t
    S.append(Sheet('perisai_dalam', place(Q), (420, 360), back, B, (4, 25), group='perisai'))
    # Boss
    r = np.linspace(0, 1, 40); R_, T_ = np.meshgrid(r, th, indexing='ij'); q = .088 * R_; z = np.where(R_ < .72, .008 + .052 * np.sqrt(np.clip(1 - (R_ / .72)**2, 0, 1))**.9, .006) + .052 - .004 * R_; P2 = np.stack([q * np.sin(T_), q * np.cos(T_), z], -1)[:, ::-1]
    def boss(c): t = brass(c, BRASS_HI); rr = np.hypot(c['p'][..., 0] - at[0], c['p'][..., 1] - at[1]); th = np.arctan2(c['p'][..., 0] - at[0], c['p'][..., 1] - at[1]); t['h'] = t['h'] + .0006 * np.cos(rr / .0045 * PI) * step(rr, .05, .03); return rivets(t, np.hypot((np.mod(th / (PI / 5), 1) - .5) * (PI / 5) * rr, rr - .0755), .0048, .003, '#f0d9a4')
    S.append(Sheet('umbo', place(P2), (420, 260), boss, B, (8, 13), group='perisai'))
    for nm, yy, w in (('gagang', -.045, .03), ('tali_lengan', .075, .05)):
        s = np.linspace(-1, 1, 15); path = np.stack([s * .085, 0 * s + yy, -.0 + .028 - .055 * (1 - s**2)], -1); S.append(strip(nm, place(path), w, B, lambda c: hem(leather(c), c, .004, DARK, 0), (80, 260), (7, 2), 'perisai', True, False, .0, [0, 0, -1]))
    for s_ in S: # the right half mirrors about the shield's own middle, not the man's
        s_.about = at[0]
    return S


def sword(m):
    B = m.only('weapon'); o = np.array([-.22, .81, 0]); S = []
    n = (80, 21); v, u = np.meshgrid(np.linspace(0, 1, n[0]), np.linspace(-1, 1, n[1]), indexing='ij'); L = .74; w = .0235 * (1 - .22 * v) * np.where(v < .88, 1, np.sqrt(np.clip(1 - ((v - .88) / .12)**2, 0, 1)) * .98 + .02); zf = lambda x: .0029 * (1 - np.abs(x)**2.2) * (1 - .3 * v)
    for sd in (1, -1):
        P = np.stack([u * w * sd, .062 + v * L, zf(u) * sd], -1) + o
        def steel(c): t = plate(c, '#dfe2e4', .02, .03); X = (c['u'] - .5) * 2; t['h'] = t['h'] - .0009 * np.sqrt(np.clip(1 - (X / .3)**2, 0, 1)) * step(.8 - c['v'], .0, .05); e = step(np.abs(X), .8, .86); t['col'] = t['col'] * (1 + .12 * e)[..., None]; t['rough'] = t['rough'] - .07 * e + .03 * np.abs(c['cloud'](50, 1)); return t
        S.append(Sheet(f'bilah{sd}', P, (130, 1000), steel, B, (9, 5), mirror=False, group='pedang')); S[-1].slot = 'bilah'
    def turn(name, prof, px, paint, cut, sx=1.0, sz=1.0):
        p = np.array(prof, float); p = np.stack([np.interp(np.linspace(0, 1, 50), np.linspace(0, 1, len(p)), p[:, k]) for k in (0, 1)], -1); a = np.linspace(-PI, PI, 33); P = np.stack([np.outer(p[:, 0] * sx, np.sin(a)), np.repeat(p[:, 1:2], 33, 1), np.outer(p[:, 0] * sz, np.cos(a))], -1) + o; S.append(Sheet(name, P, px, paint, B, cut, mirror=False, group='pedang'))
    turn('gagang_pedang', [(.0135, -.052), (.0155, -.03), (.016, 0), (.015, .03), (.0135, .046)], (160, 200), lambda c: (lambda t: dict(t, h=t['h'] + .0011 * np.abs(np.sin(c['y'] / .0052 * PI + c['u'] * PI)), col=t['col'] * (.6 + .4 * np.abs(np.sin(c['y'] / .0052 * PI + c['u'] * PI)))[..., None]))(leather(c, '#3a2519')), (4, 9), .8, 1.0)
    turn('pelindung', [(.004, .044), (.046, .045), (.049, .052), (.046, .059), (.004, .062)], (300, 90), lambda c: brass(c, BRASS_HI), (6, 13), 1.0, .32)
    turn('pomel', [(.001, -.086), (.014, -.084), (.0225, -.071), (.0215, -.058), (.012, -.051)], (200, 110), lambda c: brass(c, BRASS_HI), (6, 11), 1.0, .72); return S


def scabbard(m):
    lo, hi = np.array([.262, .335, -.30]), np.array([.232, .955, .02]); k = np.linspace(0, 1, 60)[:, None]; C = lo + (hi - lo) * k; T = unit(hi - lo); Sx = unit(np.cross(T, [1.0, 0, 0])); F = np.cross(Sx, T); a = np.linspace(-PI, PI, 33); w = np.interp(k[:, 0], [0, .03, .08, 1], [.002, .019, .0235, .0275]); d = np.interp(k[:, 0], [0, .05, 1], [.002, .0085, .0105])
    P = C[:, None] + Sx * (np.sin(a)[None] * w[:, None])[..., None] + F * (np.cos(a)[None] * d[:, None])[..., None]
    def paint(c):
        t = leather(c, '#4a1f22', '#7a4338'); y, Y = c['y'], c['y'].max(); b = brass(c); b['h'] = b['h'] + .0013; t = over(t, b, step(y, .085, .084)); t = over(t, b, step(Y - y, .05, .049))
        for q in (Y - .115, Y - .30): d_ = np.abs(y - q); t = over(t, b, step(d_, .0125, .0118))
        return t
    return [Sheet('sarung', P, (240, 900), paint, m.only('hips'), (7, 9), mirror=False, group='sarung')]


def skin_part(m):
    """Head, neck and hands, straight from the body, with their own painted skin."""
    W = m.W; h = W[:, IX['head']] + W[:, IX['neck']]; hands = W[:, IX['handL']] + W[:, IX['handR']]; f = m.faces; keep = (h[f].min(1) > .15) & (m.v[f][:, :, 1].min(1) > 1.44) | (hands[f].min(1) > .02); return f[keep], m.uvf[keep]


def build():
    m = Man({'caucasian-male-young': .8, 'caucasian-male-old': .2, 'universal-male-young-averagemuscle-averageweight': .3, 'universal-male-young-maxmuscle-averageweight': .7, 'chin-width-incr': .35, 'chin-prominent-incr': .2, 'nose-hump-incr': .35, 'nose-scale-depth-incr': .2, 'l-cheek-bones-incr': .5, 'r-cheek-bones-incr': .5, 'eyebrows-trans-forward': .5, 'head-age-incr': .25})
    return m, torso_pieces(m) + limb_pieces(m) + helm(m) + shield(m) + sword(m) + scabbard(m)
