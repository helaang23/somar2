#!/usr/bin/env python3
"""Mixes the battle and surroundings sounds from CC0 recordings into src/assets/audio/field.ogg + field.json.

    python3 scripts/sound/build.py <folder with impact/, rpg/, gse/, sfx/>

Needs ffmpeg and numpy. Where the folders come from is written in src/assets/audio/SOURCES.md.
Every blow is laid out like a film mixer would: the hit itself, the body of what was struck, and what it leaves ringing.
"""
import json, os, subprocess, sys
import numpy as np

SR = 32000
SRC = sys.argv[1]
OUT = 'src/assets/audio'
rng = np.random.default_rng(1084)
DIRS = {'i': 'impact/addons/kenney impact sounds', 'r': 'rpg/addons/kenney rpg audio', 'o': 'gse/public/sounds/opengameart', 'f': 'gse/public/sounds/freesound', 's': 'sfx/sounds'}
cache = {}


def rec(name):
    """'i:impact_metal_light_000' -> samples, silence at the front cut away, peak 1."""
    if name in cache: return cache[name]
    k, n = name.split(':')
    d = os.path.join(SRC, DIRS[k])
    path = next(os.path.join(a, f) for a, _, fs in os.walk(d) for f in fs if os.path.splitext(f)[0] == n and f.endswith(('.ogg', '.mp3', '.wav', '.flac')))
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    pk = np.abs(x).max()
    first = int(np.argmax(np.abs(x) > pk * 0.06))
    cache[name] = x[max(0, first - 24):] / pk
    return cache[name]


def band(x, lo=0, hi=0, slope=2):
    """Gentle high- and low-pass without phase smear at the attack."""
    n = len(x) * 2
    f = np.fft.rfftfreq(n, 1 / SR)
    h = np.ones_like(f)
    if lo: h *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** (2 * slope))
    if hi: h *= 1 / np.sqrt(1 + (f / hi) ** (2 * slope))
    return np.fft.irfft(np.fft.rfft(x, n) * h, n)[:len(x)]


def bell(x, at, db, width=1.0):
    n = len(x) * 2
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)
    return np.fft.irfft(np.fft.rfft(x, n) * 10 ** (db / 20 * np.exp(-(np.log2(f / at) / width) ** 2)), n)[:len(x)]


def pitch(x, r):
    t = np.arange(0, len(x) - 1, r)
    return np.interp(t, np.arange(len(x)), x)


def fade(x, hold, tail):
    """Full for `hold` seconds, then dying away over about `tail`."""
    t = np.arange(len(x)) / SR
    return x * np.where(t < hold, 1, np.exp(-np.maximum(0, t - hold) / (tail / 3)))


def cut(x, a, b):
    y = x[int(a * SR):int(b * SR)].copy()
    n = min(len(y) // 4, int(0.012 * SR))
    y[-n:] *= np.linspace(1, 0, n)
    return y


def mix(*parts):
    """(samples, gain, delay seconds)…"""
    parts = [(p + (0,))[:3] for p in parts]
    out = np.zeros(max(len(x) + int(d * SR) for x, _, d in parts))
    for x, g, d in parts:
        i = int(d * SR)
        out[i:i + len(x)] += x * g
    return out


def clear(x, share):
    """A phone's loudspeaker is mute below some 400 Hz: weight moves up until enough of the blow can be heard there."""
    n = len(x) * 2
    f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1)
    S = np.fft.rfft(x, n)
    mids = (f > 500) & (f < 6000)
    shelf = 1 / (1 + (f / 420) ** 3)
    for db in range(0, 31, 2):
        h = 10 ** (-db / 20 * shelf)
        e = np.abs(S * h) ** 2
        if e[mids].sum() > share * e.sum(): break
    return np.fft.irfft(S * h, n)[:len(x)]


def finish(x, sec, drive=1.4, loud=0.2, floor=70, mids=0.45):
    """Same loudness for every take, a little warmth, no click at either end."""
    x = clear(band(x[:int(sec * SR)], floor), mids)
    x = np.tanh(x / np.abs(x).max() * drive)
    env = np.sqrt(np.convolve(x ** 2, np.ones(1600) / 1600, 'same').max())
    x = x * min(loud / env, 0.97 / np.abs(x).max())
    n = int(min(0.12, sec * 0.3) * SR)
    x[-n:] *= np.linspace(1, 0, n) ** 1.5
    x[:16] *= np.linspace(0, 1, 16)
    return x


pick = lambda a, i: a[i % len(a)]
r = lambda a, b: rng.uniform(a, b)
many = lambda n, f: [f(i) for i in range(n)]
I = lambda n, k: rec(f'i:impact_{n}_{k % 5:03d}')


def ring(i, p):
    """What steel leaves behind: several bright partials taken from different struck metals."""
    pot = pitch(cut(rec(pick(['r:metal_pot_2', 'r:metal_pot_1', 'r:metal_pot_3'], i)), 0, 0.5), p * 1.35)
    bellx = pitch(rec(pick(['o:clang-2', 'o:clang-1', 'o:clang-3'], i)), p * r(2.1, 2.7))
    return mix((fade(band(pot, 1300), 0.01, 0.42), 0.6), (fade(band(bellx, 1100), 0.0, 0.75), 0.75), (fade(band(pitch(rec('o:bell-5'), p * 0.62), 2500), 0, 0.5), 0.12))


def links(i, p, tail=0.13):
    """Mail and buckles shifting: a rustle of links, gone before it turns into a hiss."""
    x = pitch(rec(pick(['o:chain-2', 'o:chain-3', 'o:chain-4'], i)), p)
    return fade(band(x, 700, 6500), 0.015, tail)


def blade(i, p=1.0, scrape=False):
    x = mix((pitch(I('metal_light', i), p * r(0.86, 1.1)), 1.0), (band(rec('r:metal_latch'), 1800), 0.55), (pitch(rec(pick(['o:hammer-3', 'o:hammer-5', 'o:hammer-4'], i)), r(0.8, 1.0)), 0.55),
            (ring(i, p * r(0.9, 1.12)), 0.75, 0.002), (band(I('punch_medium', i), 90, 1500), 0.4))
    if scrape: x = mix((x, 1), (fade(band(pitch(rec(pick(['r:knife_slice', 'r:knife_slice_2'], i)), r(0.9, 1.15)), 1800), 0.1, 0.25), 0.75, 0.02))
    return finish(bell(x, 3200, 2), 0.85, 1.6, 0.2, 140)


def plate(i):
    x = mix((pitch(I('metal_medium', i), r(0.8, 1.0)), 1.0), (band(I('punch_heavy', i), 80, 2500), 0.9), (pitch(I('tin_medium', i), r(1.1, 1.5)), 0.6), (pitch(rec('o:clang-4'), r(0.7, 0.9)), 0.4),
            (fade(band(ring(i + 1, r(0.62, 0.78)), 500), 0, 0.3), 0.5), (links(i, r(0.4, 0.55), 0.09), 0.12, 0.03))
    return finish(bell(x, 1700, 3), 0.55, 1.8, 0.22, 90)


def mail(i):
    x = mix((band(I('punch_medium', i), 90), 1.0), (links(i, r(0.36, 0.5)), 0.6, 0.004), (links(i + 1, r(0.5, 0.66), 0.07), 0.35, 0.035), (fade(pitch(rec(pick(['r:cloth_belt', 'r:cloth_belt_2'], i)), r(0.6, 0.8)), 0.02, 0.15), 0.3, 0.006),
            (pitch(I('metal_light', i + 2), 0.75), 0.4), (pitch(rec('o:slap-1'), 0.75), 0.4))
    return finish(x, 0.5, 1.7, 0.21, 90)


def cloth(i):
    x = mix((I('punch_heavy', i), 1.0), (pitch(rec('o:slap-1'), r(0.55, 0.75)), 0.5), (pitch(rec('r:chop'), r(0.6, 0.85)), 0.32), (pitch(rec(pick(['r:cloth_1', 'r:cloth_2', 'r:drop_leather'], i)), r(0.9, 1.2)), 0.35, 0.02))
    return finish(bell(x, 900, 4), 0.42, 1.8, 0.22, 85)


def wood(i):
    x = mix((I('wood_medium', i), 1.0), (pitch(I('plank_medium', i), r(0.85, 1.1)), 0.8), (pitch(rec(pick(['o:wood_chop-4', 'o:wood_chop-2', 'o:wood_chop-3'], i)), r(0.7, 0.95)), 0.8), (pitch(I('metal_light', i), r(0.7, 0.9)), 0.22), (band(I('punch_heavy', i), 80, 900), 0.5))
    return finish(bell(x, 1100, 6), 0.5, 1.8, 0.23, 85, 0.4)


SHOTS = [('o:arrow-1', 0.53), ('o:arrow-1', 1.11), ('o:arrow-1', 2.13), ('o:arrow-2', 0.63), ('o:arrow-2', 1.70), ('o:arrow-2', 2.17)]


def bow(i):
    n, at = pick(SHOTS, i)
    x = fade(cut(rec(n), at, at + 0.42), 0.05, 0.3)
    return finish(mix((x, 1), (fade(pitch(rec('o:spring-4'), r(0.5, 0.6)), 0, 0.16), 0.3)), 0.42, 1.3, 0.16, 110)


def crossbow(i):
    n, at = pick(SHOTS, i + 1)
    x = mix((rec('s:mechanical-latch-heavy'), 0.6), (I('wood_medium', i), 0.8, 0.012), (fade(cut(rec(n), at, at + 0.3), 0.03, 0.18), 0.9, 0.012), (pitch(rec('o:spring-4'), 0.8), 0.3, 0.014))
    return finish(x, 0.4, 1.7, 0.2, 90)


def whiz(i):
    x = pitch(rec(pick(['s:swish-hard', 's:swish-medium', 's:swish-soft'], i)), r(0.5, 0.75))
    return finish(mix((x, 1), (band(pitch(rec('s:whoosh-fast-soft'), r(0.9, 1.2)), 900), 0.5)), 0.34, 1.1, 0.13, 300)


def swing(i):
    a = pitch(rec(pick(['s:whoosh-fast-hard', 's:whoosh-fast-medium', 's:swish-hard'], i)), r(0.72, 0.95))
    return finish(mix((a, 1), (fade(band(pitch(rec('r:knife_slice'), r(0.8, 1)), 2500), 0.02, 0.16), 0.1, 0.05)), 0.38, 1.1, 0.15, 160)


def stick(i):
    x = mix((pitch(rec(pick(['o:wood_chop-2', 'o:wood_chop-5', 'o:wood_chop-4'], i)), r(0.95, 1.25)), 1), (I('wood_light', i), 0.7), (band(I('punch_medium', i), 120, 1600), 0.4), (fade(pitch(rec('o:spring-3'), 0.6), 0, 0.12), 0.18, 0.01))
    return finish(x, 0.3, 1.5, 0.19, 120)


def hoof(i):
    x = mix((pitch(I('wood_light', i), r(0.8, 1.0)), 0.8), (I('punch_medium', i), 0.9), (rec(f'i:footstep_grass_{i % 5:03d}'), 0.7), (band(rec('o:dig-1'), 500), 0.22, 0.012))
    return finish(band(bell(x, 900, 8), 0, 3800), 0.24, 1.7, 0.2, 95, 0.35)


def step(i):
    x = mix((rec(f'r:footstep_{i % 10}'), 1), (rec(f'i:footstep_grass_{i % 5:03d}'), 0.5))
    return finish(band(x, 0, 6000), 0.32, 1.3, 0.13, 120, 0.35)


def fall(i):
    x = mix((rec(pick(['o:ground_slam-4', 'o:ground_slam-1', 'o:ground_slam-5'], i)), 1), (I('punch_heavy', i), 0.6), (links(i, 0.42, 0.2), 0.3, 0.05), (links(i + 1, 0.5), 0.2, 0.17), (pitch(I('metal_medium', i), 0.8), 0.35, 0.09 + 0.02 * i), (rec('r:cloth_belt'), 0.2, 0.04), (I('tin_medium', i), 0.3, 0.2))
    return finish(bell(x, 900, 3), 0.75, 1.6, 0.2, 80)


def crash(i):
    x = mix((rec('s:cinematic-slam-big'), 1), (I('mining', i), 0.6), (I('plank_medium', i), 0.7, 0.04), (I('wood_heavy', i), 0.6, 0.11), (pitch(rec('o:wood_chop-1'), 0.7), 0.5, 0.02), (pitch(rec('o:clang-3'), 0.8), 0.2, 0.03))
    return finish(bell(x, 900, 7, 1.4), 1.7, 1.8, 0.25, 60, 0.3)


def hammer(i):
    x = mix((rec(pick(['o:hammer-3', 'o:hammer-5', 'o:hammer-4'], i)), 1), (pitch(rec(pick(['o:clang-1', 'o:clang-2'], i)), r(1.5, 1.8)), 0.8), (I('metal_medium', i), 0.6), (ring(i, 0.8), 0.3))
    return finish(x, 1.1, 1.4, 0.19, 140)


# Only breath and effort, no made-up voices
EFFORT = [('f:gasp-1', 0.72), ('f:gasp-2', 0.55), ('o:roar-4', 1.12), ('o:roar-5', 1.18), ('o:roar-4', 1.3), ('f:gasp-1', 0.82), ('o:breath-1', 0.8), ('o:roar-5', 1.36)]


def grunt(i):
    n, p = EFFORT[i]
    x = fade(pitch(rec(n), p), 0.14, 0.4)
    return finish(bell(x, 1300, 3), min(0.5, len(x) / SR), 1.2, 0.15, 130)


def heart():
    x = pitch(rec('o:heartbeat-1'), 1.25)
    return finish(np.tanh(x * 6) + 0.3 * np.tanh(x * 6) ** 3, 0.75, 2.2, 0.26, 45, 0.03)


crowd = rec('o:crowd-1')


def voices(sec, at, spread, n):
    """The one crowd laid over itself at other pitches and moments: a host instead of a room."""
    out = np.zeros(int(sec * SR))
    for k in range(n):
        y = pitch(crowd[int(((at + k * 1.7) % 9) * SR):][:int(sec * SR * 1.3)], 1 + (k - n / 2) * spread)[:len(out)]
        out[:len(y)] += y
    return out


def cry(i):
    sec = 2.4
    x = band(voices(sec, 1 + i * 2.3, 0.045, 7), 180)
    t = np.linspace(0, 1, len(x))
    x *= np.minimum(1, t / 0.16) ** 1.4 * np.where(t < 0.5, 1, np.exp(-(t - 0.5) * 5)) * (1 + 0.25 * np.sin(t * 9 + i))
    x = mix((np.tanh(x / np.abs(x).max() * 2.6), 1), (band(rec('s:boom-hit-soft'), 60), 0.14))
    return finish(bell(x, 1500, 4), sec, 1.3, 0.2, 130)


def loop(x, over=0.8):
    """Head and tail laid over each other, so it goes round without a seam."""
    n = int(over * SR)
    k = np.linspace(0, np.pi / 2, n)
    y = x[:-n].copy()
    y[:n] = y[:n] * np.sin(k) + x[-n:] * np.cos(k)
    return y


def level(x, rms):
    x = x * rms / np.sqrt((x ** 2).mean())
    return np.tanh(x / 0.9) * 0.9


def war():
    """Fighting heard from inside it, some way off."""
    sec = 13
    x = mix((band(voices(sec, 0, 0.05, 5), 200, 2600), 0.35))
    far = [blade(i, r(0.8, 1.1)) for i in range(6)] + [wood(i) for i in range(4)] + [plate(i) for i in range(3)] + [mail(i) for i in range(2)]
    for _ in range(95):
        y = band(far[rng.integers(len(far))], 250, r(1500, 4200))
        i = rng.integers(0, len(x) - len(y))
        x[i:i + len(y)] += y * r(0.25, 1.0) ** 1.6 * 2.2
    return level(loop(x), 0.1)


def fire():
    x = np.tile(rec('o:campfire-2'), 1)
    y = band(rec('o:campfire-1'), 160)[:int(9 * SR)]
    y[:len(x)] += band(x, 300) * 0.7
    return level(loop(y), 0.07)


def sea():
    y = np.zeros(int(11 * SR))
    for k, n in enumerate(['o:ocean_wave-1', 'o:ocean_wave-4', 'o:ocean_wave-2', 'o:ocean_wave-3', 'o:ocean_wave-1', 'o:ocean_wave-4']):
        x = band(pitch(rec(n), r(0.7, 0.9)), 90)
        i = int(k * 1.7 * SR)
        m = min(len(x), len(y) - i)
        y[i:i + m] += x[:m]
    return level(loop(y + band(rng.normal(size=len(y)), 200, 900) * 0.05), 0.08)


talk = lambda lo, hi, rms, at: level(loop(band(voices(12, at, 0.03, 2), lo, hi)), rms)

SOUNDS = {
    'blade': many(8, blade), 'parry': many(5, lambda i: blade(i, 1.12, True)), 'plate': many(6, plate), 'mail': many(6, mail), 'cloth': many(6, cloth), 'wood': many(7, wood),
    'bow': many(6, bow), 'crossbow': many(3, crossbow), 'whiz': many(5, whiz), 'swing': many(6, swing), 'stick': many(5, stick), 'hoof': many(6, hoof), 'step': many(8, step),
    'fall': many(4, fall), 'crash': many(3, crash), 'hammer': many(4, hammer), 'grunt': many(8, grunt), 'heart': [heart()], 'cry': many(4, cry),
    'neigh': [finish(pitch(rec('o:horse-1'), p), 1.5, 1.1, 0.16, 200) for p in (0.92, 1.05)],
    'draw': [finish(mix((band(pitch(rec('r:knife_slice'), p), 900), 1), (fade(band(ring(0, p), 1500), 0, 0.5), 0.25, 0.12)), 0.6, 1.2, 0.14, 300) for p in (0.72, 0.82)],
    'bird': [finish(cut(rec(n), a, b), b - a, 1, 0.1, 700) for n, a, b in (('o:bird-1', 0.1, 2.0), ('o:bird-1', 2.2, 4.9), ('o:bird-3', 0.05, 2.0), ('o:bird-3', 1.9, 3.3))],
    'gull': [finish(cut(rec(n), 0, 1.6), 1.6, 1, 0.1, 400) for n in ('o:seagull-1', 'o:seagull-2')],
    '~war': [war()], '~fire': [fire()], '~sea': [sea()], '~wind': [level(loop(band(rec('o:wind-4'), 90, 1800)), 0.06)],
    '~crowd': [talk(180, 3200, 0.06, 0)], '~tavern': [talk(150, 2200, 0.08, 4)],
}

GAP = int(0.03 * SR)
line, index, at = [], [], 0
for name, takes in SOUNDS.items():
    for x in takes:
        index.append([name.lstrip('~'), at, len(x), 1 if name[0] == '~' else 0])
        line += [x, np.zeros(GAP)]
        at += len(x) + GAP
all_ = np.clip(np.concatenate(line), -1, 1).astype(np.float32)
os.makedirs(OUT, exist_ok=True)
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-fflags', '+bitexact', '-c:a', 'libvorbis', '-q:a', '3', f'{OUT}/field.ogg'], input=all_.tobytes(), check=True)
json.dump({'rate': SR, 'takes': index}, open(f'{OUT}/field.json', 'w'), separators=(',', ':'))
print(f'{len(index)} takes, {len(all_) / SR:.1f} s, {os.path.getsize(OUT + "/field.ogg") // 1024} KB')
if len(sys.argv) > 2: all_.tofile(sys.argv[2])
