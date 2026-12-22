# The site's music: a 16-bar loop (A major, 96 BPM, light swing) as three stems that sound.ts mixes per room.
# Everything is written round a circle (tails wrap to the start), so the loop has no seam. Run: python3 tools/make-music.py
import subprocess, sys, wave
from pathlib import Path
import numpy as np

SR, BPM, BARS = 44100, 96, 16
STEP = 60 / BPM / 4
N = round(BARS * 16 * STEP * SR)
PRE, POST = 0.1, 0.2  # copies of the loop's end and start round it, so an encoder's padding cannot open a gap
rng = np.random.default_rng(16)
OUT = Path(__file__).resolve().parent.parent / 'public/media/music'
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
bus = lambda: np.zeros((2, N))

def put(b, x, bar, step, pan=0.0, gain=1.0):
    at = (bar * 16 + step + (0.16 if step % 2 else 0)) * STEP + rng.normal(0, 0.003)  # swing, and a hand that is not a clock
    i = (round(at * SR) + np.arange(len(x))) % N
    a = (pan + 1) * np.pi / 4
    np.add.at(b[0], i, x * gain * np.cos(a) * 1.414), np.add.at(b[1], i, x * gain * np.sin(a) * 1.414)

F = np.fft.rfftfreq(N, 1 / SR)
def eq(b, lo=0, hi=0, order=2):
    g = np.ones_like(F)
    if lo: g *= 1 / np.sqrt(1 + (lo / np.maximum(F, 1e-3)) ** (2 * order))
    if hi: g *= 1 / np.sqrt(1 + (F / hi) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(b) * g, N)
def room(b, secs, wet, lo=250, hi=5200):
    t = np.arange(int(secs * 1.5 * SR)) / SR
    ir = np.zeros((2, N)); ir[:, :len(t)] = rng.normal(size=(2, len(t))) * np.exp(-6.9 * t / secs) * np.minimum(1, t / 0.012)
    ir /= np.sqrt((ir ** 2).sum(1, keepdims=True))
    return b + wet * eq(np.fft.irfft(np.fft.rfft(b) * np.fft.rfft(ir), N), lo, hi)
def echo(b, steps, fb, wet):
    out, d = b.copy(), eq(b, 300, 3800)
    for k in range(1, 6): d = np.roll(d[::-1], round(steps * STEP * SR), 1); out += wet * fb ** (k - 1) * d
    return out
T = lambda s: np.arange(int(s * SR)) / SR
fade = lambda x, s=0.02: x * np.minimum(1, np.arange(len(x))[::-1] / (s * SR))

def epiano(m, dur, v):
    t, f = T(dur + 0.5), hz(m)
    bark = (0.8 + 1.9 * v) * np.exp(-t * 2.6)
    x = np.sin(2 * np.pi * f * t + bark * np.sin(2 * np.pi * f * t + 0.2)) + 0.35 * np.sin(2 * np.pi * f * 1.003 * t)
    x += 0.28 * v * np.sin(2 * np.pi * f * 7 * t) * np.exp(-t * 11)  # the tine
    return fade(x * np.exp(-t * (0.9 + f / 900)) * np.minimum(1, t / 0.004) * np.clip(1 - (t - dur) / 0.45, 0, 1)) * v
def pad(m, dur):
    t, f = T(dur + 1.2), hz(m)
    x = sum(np.sin(2 * np.pi * f * d * h * t + p) / h ** 1.7 for h in (1, 2, 3, 4) for d, p in ((0.9975, 0), (1.0025, 2)))
    return fade(x * np.minimum(1, t / 0.9) * np.clip(1 - (t - dur) / 1.2, 0, 1))
def kalimba(m, v):
    t, f = T(1.6), hz(m)
    return fade(v * np.minimum(1, t / 0.0015) * (np.sin(2 * np.pi * f * t) * np.exp(-t * 4.2) + 0.3 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 7) + 0.14 * np.sin(2 * np.pi * f * 3 * t) * np.exp(-t * 11) + 0.4 * v * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 26)))
def bass(m, dur, v):
    t, f = T(dur + 0.08), hz(m)
    x = sum(a * np.sin(2 * np.pi * f * h * t) * np.exp(-t * d) for h, a, d in ((1, 1, 1.2), (2, 0.55, 2.4), (3, 0.28, 4), (4, 0.12, 7)))
    return fade(np.tanh(1.1 * x) * np.minimum(1, t / 0.006) * np.clip(1 - (t - dur) / 0.08, 0, 1)) * v
def kick(v):
    t = T(0.3)
    return fade(v * (np.sin(2 * np.pi * (56 * t + 70 / 34 * (1 - np.exp(-34 * t)))) * np.exp(-t * 15) + 0.12 * rng.normal(size=len(t)) * np.exp(-t * 300)))
def noise(v, decay, secs): t = T(secs); return v * rng.normal(size=len(t)) * np.exp(-t * decay) * np.minimum(1, t / 0.001)

# IV V iii vi, answered by ii iii IV V and, the second time round, a walk home. (root, voicing), one a bar
D, E, Cs, Fs, B, A = (38, [57, 61, 64, 66]), (40, [56, 59, 61, 64]), (37, [56, 59, 64, 66]), (42, [57, 61, 64, 68]), (35, [57, 61, 62, 66]), (33, [56, 59, 61, 64])
Es, A69 = (40, [57, 59, 62, 66]), (33, [57, 59, 61, 66])
CHORDS = [D, E, Cs, Fs, B, Cs, D, Es, D, E, Cs, Fs, B, Es, A, A69]
COMP = [[(0, 5, .8), (6, 3, .5), (11, 4, .62)], [(0, 4, .7), (5, 3, .45), (10, 5, .6)]]
TUNE = [
    [(0, 76), (3, 78), (6, 81), (10, 78)], [(2, 76), (6, 71), (8, 73)], [(0, 76), (3, 80), (6, 83), (11, 80)], [(0, 81), (6, 78), (10, 76)],
    [(2, 78), (4, 76), (6, 74), (10, 73)], [(0, 76), (6, 80), (12, 76)], [(0, 78), (3, 81), (6, 85), (10, 81)], [(0, 83), (8, 78)],
    [(4, 88), (6, 85), (8, 81), (12, 78)], [(2, 80), (6, 83), (10, 76)], [(0, 83), (3, 80), (6, 76), (10, 80), (12, 83)], [(0, 85), (6, 81), (12, 78)],
    [(0, 78), (3, 81), (6, 85), (9, 83), (12, 81)], [(0, 83), (6, 78), (10, 81)], [(0, 80), (6, 85), (8, 83), (12, 76)], [(0, 81), (10, 76), (13, 78)],
]

keys, soft, tune, low, kicks, snare, hats = (bus() for _ in range(7))
for i, (root, notes) in enumerate(CHORDS):
    for step, ln, v in COMP[i % 2]:
        for k, m in enumerate(notes): put(keys, epiano(m, ln * STEP, v * rng.uniform(.85, 1)), i, step + 0.05 * k, (k - 1.5) * .22)
    for k, m in enumerate(notes): put(soft, pad(m, 15 * STEP), i, 0, (-.6, .6, -.3, .3)[k])
    up = root + 12 if root < 40 else root  # stay where a laptop speaker can follow
    for step, m, ln, v in ((0, up, 5, 1), (6, up, 2, .7), (10, up + 7, 3, .75), (14, up + 12 if i % 4 == 3 else up, 1.6, .6)): put(low, bass(m, ln * STEP, v), i, step)
    for step, v in ((0, 1), (7, .5), (10, .8)): put(kicks, kick(v), i, step)
    for step, v in ((4, .8), (12, .9)) + (((15, .3),) if i % 4 == 3 else ()):
        t = T(.16); put(snare, noise(.5 * v, 30, .16) + v * .5 * np.sin(2 * np.pi * 196 * t) * np.exp(-t * 34), i, step, .08)
    for step in range(16):
        put(hats, noise((.55, .2, .8, .25)[step % 4] * rng.uniform(.8, 1.1), 24 if step == 14 and i % 2 else 70, .16), i, step, .3)
    for step, m in TUNE[i]: put(tune, kalimba(m, rng.uniform(.7, .95)), i, step, rng.uniform(-.25, .25))

trem = 1 + .16 * np.sin(2 * np.pi * 128 * np.arange(N) / N + np.array([[0], [np.pi]]))  # whole cycles, so it wraps too
unit = lambda x: x / np.sqrt((x ** 2).mean())
stems = {
    'keys': room(eq(unit(keys) * trem, 190, 9000) + .3 * eq(unit(soft), 240, 2600), 1.8, .26, hi=7500) * .056,
    'groove': (eq(unit(low), 60, 2200) * .76 + eq(unit(kicks), 48, 7000) * .5 + room(eq(unit(snare), 170, 9000) * .44 + eq(unit(hats), 5500, 12000) * .4, .5, .3, hi=9000)) * .05,
    'tune': room(echo(eq(unit(tune), 300, 12000), 3, .42, .34), 1.6, .24, hi=8000) * .048,
}
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    mix = sum(stems.values()); print('loop %.6f s, mix peak %.2f' % (N / SR, abs(mix).max()))
    scale = 1.3
    for name, x in {**stems, 'mix': mix}.items():
        x = np.concatenate([x[:, -round(PRE * SR):], x, x[:, :round(POST * SR)]], 1) * scale
        if name == 'groove': x = x.mean(0, keepdims=True)
        assert abs(x).max() < 1, (name, abs(x).max())
        wav = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp') / f'{name}.wav'
        with wave.open(str(wav), 'wb') as w: w.setnchannels(len(x)), w.setsampwidth(2), w.setframerate(SR), w.writeframes((x.T * 32767).astype('<i2').tobytes())
        if name != 'mix': subprocess.run(['afconvert', '-f', 'm4af', '-d', 'aac', '-b', {'keys': '80000', 'groove': '56000', 'tune': '72000'}[name], str(wav), str(OUT / f'{name}.m4a')], check=True)
