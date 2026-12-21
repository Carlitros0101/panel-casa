"""Genera el sonido de la alarma: tres campanadas suaves y una pausa."""
import math, struct, sys, wave
R = 22050
m = [0.0] * int(R * 1.6)
for k, f in enumerate((784, 988, 1175)):
    d = int(R * .22 * k)
    for i in range(int(R * .7)):
        t = i / R
        m[d + i] += min(1, t / .005) * math.exp(-6 * t) * (.45 * math.sin(2 * math.pi * f * t) + .15 * math.sin(4 * math.pi * f * t))
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(R)
    w.writeframes(b''.join(struct.pack('<h', int(max(-1, min(1, x)) * 32000)) for x in m))
