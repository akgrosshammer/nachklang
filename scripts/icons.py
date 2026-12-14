# Erzeugt die App-Icons in public/. Aufruf: python3 scripts/icons.py
from PIL import Image, ImageDraw
import os
ACC = (31, 79, 209)
def icon(size, maskable=False, path=''):
    s = size * 4
    im = Image.new('RGBA', (s, s), (255, 255, 255, 255) if maskable else (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if maskable:
        d.rectangle([0, 0, s, s], fill=ACC)
        pad = s * 0.18
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * 0.22, fill=ACC)
        pad = 0
    c = s / 2
    w = s * 0.034 * (0.64 if maskable else 1)
    # drei ausklingende Bögen: ein Nachklang
    for i, (r, a) in enumerate([(0.12, 255), (0.22, 200), (0.32, 130)]):
        rr = s * r * (0.64 if maskable else 1)
        d.arc([c - rr - s * 0.08, c - rr, c + rr - s * 0.08, c + rr], -55, 55, fill=(255, 255, 255, a), width=int(w))
    dot = s * 0.05 * (0.64 if maskable else 1)
    d.ellipse([c - s * 0.08 - dot, c - dot, c - s * 0.08 + dot, c + dot], fill='white')
    im.resize((size, size), Image.LANCZOS).save(path)
os.makedirs('public', exist_ok=True)
icon(192, path='public/icon-192.png')
icon(512, path='public/icon-512.png')
icon(512, True, 'public/icon-maskable-512.png')
icon(180, True, 'public/apple-touch-icon.png')
