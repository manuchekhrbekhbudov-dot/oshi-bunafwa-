"""Садоҳои пахш (tap) ва «тайёр» — ҳамзамон бо scene.js. python3 sfx.py → out/sfx.wav"""
import os, wave
import numpy as np
SR, DUR = 48000, 30.0
N = int(SR * DUR)
out = np.zeros(N)
rng = np.random.default_rng(3)
def tt(d): return np.arange(int(d * SR)) / SR
def add(sig, t0, g):
    i = int(t0 * SR); sig = sig[: N - i]; out[i:i + len(sig)] += sig * g
def tap():
    x = tt(0.06); return (0.5 * rng.standard_normal(len(x)) + np.sin(2 * np.pi * 1800 * x)) * np.exp(-x * 120)
def ding(f, d=0.9):
    x = tt(d); return (np.sin(2*np.pi*f*x) + .4*np.sin(2*np.pi*f*2.01*x)) * np.exp(-x*5) * np.minimum(1, x/0.004)
def whoosh(d=0.5):
    n = rng.standard_normal(int(d*SR)); acc = 0.0; o = np.empty_like(n); k = np.linspace(0.02, 0.25, len(n))
    for i in range(len(n)): acc += k[i]*(n[i]-acc); o[i] = acc
    return o * np.sin(np.pi*tt(d)/d)
for t in (6.2, 10.2, 15.3, 17.0): add(tap(), t, 0.6)          # пахшҳо
add(whoosh(), 7.25, 0.5); add(whoosh(), 20.25, 0.5)            # Telegram мебарояд / мефарояд
add(ding(1318.5) + ding(1760)*.6, 11.2, 0.22)                   # бот ҷавоб дод
add(ding(1568) + ding(2349)*.5, 18.3, 0.28)                     # сабти ном тамом
add(ding(1046.5, 1.4) + ding(1568, 1.4)*.6, 20.95, 0.25)        # хуш омадед
add(ding(1760, 1.2) + ding(2637, 1.2)*.4, 23.8, 0.2)            # «Парол лозим нест»
add(ding(1046.5, 1.6) + ding(1568, 1.6)*.5 + ding(2093, 1.6)*.3, 26.15, 0.25)
os.makedirs('out', exist_ok=True)
s = np.stack([out, out], 1); s *= 0.9 / max(1e-9, np.abs(s).max())
with wave.open('out/sfx.wav', 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((s * 32767).astype('<i2').tobytes())
print('out/sfx.wav')
