# Erzeugt die App-Icons in public/ im Grundform-Stil. Aufruf: python3 scripts/icons.py
# Papier als Fläche, Ultramarin als Kreis, dazu zwei ausklingende Bögen: ein Nachklang.
from PIL import Image, ImageDraw
import os
PAPIER = (251, 250, 247, 255)
ULTRA = (44, 62, 158, 255)
ULTRA_LEISE = (163, 171, 211, 255)
def icon(size, maskable=False, path=''):
    s = size * 4
    im = Image.new('RGBA', (s, s), PAPIER)
    d = ImageDraw.Draw(im)
    k = 0.66 if maskable else 1  # sichere Zone für runde oder Tropfen-Masken
    c = s / 2
    def x(v): return c + (v - 32) / 64 * s * k
    r = 12 / 64 * s * k
    d.ellipse([x(24) - r, x(32) - r, x(24) + r, x(32) + r], fill=ULTRA)
    w = int(3 / 64 * s * k)
    for cx, rr, farbe in [(24, 19, ULTRA), (24, 27, ULTRA_LEISE)]:
        R = rr / 64 * s * k
        d.arc([x(cx) - R, x(32) - R, x(cx) + R, x(32) + R], -44, 44, fill=farbe, width=w)
    im.convert('RGB').resize((size, size), Image.LANCZOS).save(path)
os.makedirs('public', exist_ok=True)
icon(192, path='public/icon-192.png')
icon(512, path='public/icon-512.png')
icon(512, True, 'public/icon-maskable-512.png')
icon(180, True, 'public/apple-touch-icon.png')
