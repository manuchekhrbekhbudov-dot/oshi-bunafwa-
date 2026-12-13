"""GANJ — мусиқии асил (~120 BPM) ва садоҳо, ҳамзамон бо scene.js.
python3 audio.py  →  out/audio.wav  (48 kHz, стерео, 26.0 с)
Ҳамаи садоҳо аз сифр синтез мешаванд (бе намунаҳои бегона).
"""
import os
import wave
import numpy as np

SR = 48000
DUR = 26.0
N = int(SR * DUR)
BPM = 120
BEAT = 60 / BPM
rng = np.random.default_rng(7)  # доимӣ — ҳар бор якхела

L = np.zeros(N)
R = np.zeros(N)


def add(sig, t0, gain=1.0, pan=0.0):
    i = int(t0 * SR)
    if i >= N:
        return
    sig = sig[: N - i]
    l = gain * np.sqrt((1 - pan) / 2) * np.sqrt(2)
    r = gain * np.sqrt((1 + pan) / 2) * np.sqrt(2)
    L[i:i + len(sig)] += sig * l
    R[i:i + len(sig)] += sig * r


def tt(d):
    return np.arange(int(d * SR)) / SR


def env(d, a=0.005, r=None):
    x = tt(d)
    e = np.minimum(1, x / max(a, 1e-4))
    if r is not None:
        e *= np.exp(-x / r)
    return e


def lp(sig, k):
    """Филтри одии паст (якқутба)."""
    out = np.empty_like(sig)
    acc = 0.0
    a = k
    for i in range(len(sig)):
        acc += a * (sig[i] - acc)
        out[i] = acc
    return out


def note(f):
    return 440.0 * 2 ** ((f - 69) / 12)


# ---------------- мусиқӣ ----------------
# Аккордҳо (ҳар 2 сония): Am – F – C – G
CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55, 60], [55, 59, 62]]
BASS = [45, 41, 48, 43]


def pad(midis, d):
    x = tt(d)
    s = np.zeros_like(x)
    for m in midis:
        f = note(m + 12)
        for k, amp in ((1, 1), (2, 0.35), (3, 0.15)):
            s += amp * np.sin(2 * np.pi * f * k * x + 0.3 * np.sin(2 * np.pi * 0.25 * x))
    a = np.minimum(1, x / 0.35) * np.minimum(1, (d - x) / 0.35)
    return s * a / len(midis)


def kick():
    x = tt(0.32)
    f = 45 + 95 * np.exp(-x * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-x * 9)


def hat(d=0.05):
    n = rng.standard_normal(int(d * SR))
    n = np.diff(np.concatenate([[0], n]))  # «баланд»
    return n * np.exp(-tt(d) * 70)


def clap():
    n = rng.standard_normal(int(0.18 * SR))
    e = np.exp(-tt(0.18) * 22)
    return lp(n, 0.35) * e


def bass(m, d):
    x = tt(d)
    f = note(m)
    s = np.tanh(1.6 * np.sin(2 * np.pi * f * x)) * 0.8 + 0.2 * np.sin(2 * np.pi * 2 * f * x)
    return s * np.minimum(1, x / 0.01) * np.exp(-x * 2.2)


def pluck(m, d=0.35):
    x = tt(d)
    f = note(m)
    return (np.sin(2 * np.pi * f * x) + 0.3 * np.sin(2 * np.pi * 2 * f * x)) * np.exp(-x * 9) * np.minimum(1, x / 0.003)


for bar in range(13):  # 13 × 2 с = 26 с
    t0 = bar * 2.0
    c = bar % 4
    add(pad(CHORDS[c], 2.05), t0, 0.10 if t0 < 3 else 0.085, pan=0.0)
    for b in range(4):
        tb = t0 + b * BEAT
        if tb >= 25.0:
            continue
        intro = tb < 3.0
        add(kick(), tb, 0.30 if intro else 0.55)
        if not intro:
            add(bass(BASS[c], BEAT * 0.9), tb, 0.20)
            if b in (1, 3):
                add(clap(), tb, 0.16)
        for h in (0.25, 0.75):
            th = tb + h * BEAT * 2 / 2
            if th < 25.0 and tb >= 1.0:
                add(hat(), tb + h * BEAT, 0.05 if intro else 0.08, pan=0.35)
    # мелодияи сабук аз сонияи 11
    if 11 <= t0 < 24:
        arp = CHORDS[c] + [CHORDS[c][0] + 12]
        for k in range(8):
            add(pluck(arp[k % len(arp)] + 12), t0 + k * BEAT / 2, 0.05, pan=-0.3 if k % 2 else 0.3)
# аккорди охир
add(pad(CHORDS[0], 2.6), 23.4, 0.10)

# ---------------- садоҳо (ҳамзамон бо scene.js) ----------------


def noise_sweep(d, f0, f1, gain=1.0):
    n = rng.standard_normal(int(d * SR))
    k = np.linspace(f0, f1, len(n))
    out = np.empty_like(n)
    acc = 0.0
    for i in range(len(n)):
        acc += k[i] * (n[i] - acc)
        out[i] = acc
    x = tt(d)
    return out * np.sin(np.pi * x / d) * gain


def ding(f, d=0.8, gain=1.0):
    x = tt(d)
    s = np.sin(2 * np.pi * f * x) + 0.4 * np.sin(2 * np.pi * f * 2.01 * x) + 0.15 * np.sin(2 * np.pi * f * 3.02 * x)
    return s * np.exp(-x * 5) * np.minimum(1, x / 0.004) * gain


def click():
    x = tt(0.03)
    n = rng.standard_normal(len(x))
    return (0.6 * n + np.sin(2 * np.pi * 2400 * x)) * np.exp(-x * 220)


def bell(f=880, d=2.0):
    x = tt(d)
    s = np.zeros_like(x)
    for ratio, amp, dec in ((1, 1, 1.6), (2.0, 0.5, 2.2), (2.76, 0.35, 3.0), (5.4, 0.2, 5.0), (0.5, 0.25, 1.2)):
        s += amp * np.sin(2 * np.pi * f * ratio * x) * np.exp(-x * dec)
    return s * np.minimum(1, x / 0.003)


def tone_sweep(d, f0, f1):
    x = tt(d)
    f = np.linspace(f0, f1, len(x))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * x / d)


# 1. танга: дурахш ва наздикшавӣ
add(ding(1568, 1.2, 0.5) + ding(2093, 1.2, 0.3), 0.35, 0.25, pan=0.2)
add(ding(1760, 1.0, 0.4), 1.5, 0.18, pan=-0.2)
add(noise_sweep(0.75, 0.01, 0.35), 2.3, 0.35)
# 2. чоп: «45 такси» — ҳар ҳарф
TYPE_START, TYPE_STEP, SEND_AT = 3.55, 0.13, 4.92
for i in range(8):
    add(click(), TYPE_START + i * TYPE_STEP, 0.35, pan=0.1)
add(noise_sweep(0.3, 0.3, 0.02), SEND_AT - 0.05, 0.45)  # фиристодан
add(click(), SEND_AT - 0.1, 0.4)
add(ding(1318.5, 0.6, 0.6) + ding(1760, 0.6, 0.4), 5.58, 0.32)  # ҷавоби бот
add(ding(2093, 0.5, 0.5), 5.88, 0.18)  # «Сабт шуд»
# 3. чек: скан ва шинохт
add(tone_sweep(1.0, 500, 1500) * 0.25 + noise_sweep(1.0, 0.05, 0.2) * 0.4, 8.2, 0.35)
add(ding(1568, 0.7, 0.6) + ding(2349, 0.7, 0.35), 9.42, 0.3)
# 4. ҳисобот: пур шудани доира
add(tone_sweep(1.5, 300, 900) * 0.3, 11.35, 0.25)
add(ding(1318.5, 0.9, 0.5) + ding(1975.5, 0.9, 0.3), 12.85, 0.3)
# 5. офтоб ва пасандоз
add(noise_sweep(0.9, 0.01, 0.12), 14.55, 0.35)
add(tone_sweep(1.5, 600, 1200) * 0.18, 15.8, 0.3)
add(ding(1760, 1.0, 0.5) + ding(2637, 1.0, 0.25), 17.3, 0.3)
# 6. зангӯла — ду зарба, огоҳиҳо
add(bell(880), 18.99, 0.3, pan=-0.1)
add(bell(880), 19.38, 0.24, pan=0.1)
add(ding(1046.5, 0.4, 0.6) + ding(1568, 0.4, 0.4), 19.32, 0.28)
add(ding(1174.7, 0.4, 0.6) + ding(1760, 0.4, 0.4), 20.17, 0.28)
# 7. логотип
add(noise_sweep(0.5, 0.02, 0.3), 21.85, 0.3)
add(ding(1046.5, 1.6, 0.5) + ding(1568, 1.6, 0.4) + ding(2093, 1.6, 0.3), 22.15, 0.3)
add(ding(2637, 1.0, 0.3), 22.75, 0.15)

# ---------------- микс ----------------
mix = np.stack([L, R], axis=1)
fade = np.ones(N)
fi = int(0.02 * SR)
fo = int(1.2 * SR)
fade[:fi] = np.linspace(0, 1, fi)
fade[-fo:] = np.linspace(1, 0, fo)
mix *= fade[:, None]
mix = np.tanh(mix * 1.1)  # маҳдудкунандаи нарм
mix *= 0.89 / np.max(np.abs(mix))  # ≈ −1 dBFS
os.makedirs('out', exist_ok=True)
with wave.open('out/audio.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype('<i2').tobytes())
print(f'out/audio.wav — {DUR} с, {SR} Hz')
