# Draws the wood, stone, plaster, sandpaper and garden pictures used in the laboratory. All of them are made
# here from mathematics, so none needs a licence.   python3 scripts/make-pictures.py   (needs numpy and Pillow)
import pathlib
import numpy as np
from PIL import Image, ImageFilter

OUT = pathlib.Path(__file__).parent.parent / 'src' / 'assets'
OUT.mkdir(exist_ok=True)


def noise(w, h, fx, fy, seed, tile=True):
    """Smooth noise with fx by fy bumps across the picture. It repeats at the edges."""
    r = np.random.default_rng(seed)
    g = r.random((fy, fx))
    x = np.arange(w) * fx / w
    y = np.arange(h) * fy / h
    x0, y0 = x.astype(int), y.astype(int)
    u, v = x - x0, y - y0
    u, v = u * u * (3 - 2 * u), (v * v * (3 - 2 * v))[:, None]
    a = g[y0 % fy][:, x0 % fx]
    b = g[y0 % fy][:, (x0 + 1) % fx]
    c = g[(y0 + 1) % fy][:, x0 % fx]
    d = g[(y0 + 1) % fy][:, (x0 + 1) % fx]
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v


def cloud(w, h, fx, fy, seed, octaves=5, fall=0.5):
    t, a, s = 0, 1, 0
    for o in range(octaves):
        k = 2**o
        if fx * k > w or fy * k > h:
            break
        t = t + a * noise(w, h, fx * k, fy * k, seed + o)
        s += a
        a *= fall
    return t / s


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def save(name, rgb, q=88):
    im = Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype('uint8'))
    im.save(OUT / name, 'WEBP', quality=q, method=6)
    print(name, im.size, (OUT / name).stat().st_size // 1024, 'KB')


def wood(w, h, seed, light, mid, dark, rings=9, wander=0.35, pores=0.5, figure=1.0):
    """Long grain running left to right: growth rings cut at a slant, fine fibres, and short dark pores."""
    y = np.linspace(0, 1, h, endpoint=False)[:, None] * np.ones((1, w))
    bend = cloud(w, h, 2, 3, seed, 3) * wander + cloud(w, h, 4, 10, seed + 20, 3) * 0.05
    ring = (y + bend) * rings
    f = ring - np.floor(ring)
    # A slow pale to dark change, then a quick return, as in a real growth ring.
    late = f**2.2 * (1 - np.clip((f - 0.93) / 0.07, 0, 1))
    broad = cloud(w, h, 2, 5, seed + 40, 3)
    fibre = cloud(w, h, 6, h // 3, seed + 60, 2)
    fine = cloud(w, h, 24, h // 2, seed + 70, 1)
    t = 0.18 + 0.42 * late * figure + 0.3 * (broad - 0.5) + 0.42 * (fibre - 0.5) + 0.18 * (fine - 0.5)
    rgb = np.where((t < 0.5)[..., None], mix(light, mid, t * 2), mix(mid, dark, t * 2 - 1))
    p = noise(w, h, w // 18, h // 2, seed + 90)
    p = np.clip((p - 0.8) / 0.2, 0, 1) * (0.35 + 0.65 * late)
    return rgb * (1 - pores * 0.6 * p[..., None])


C = lambda s: np.array([int(s[i : i + 2], 16) / 255 for i in (1, 3, 5)])

# Bench top: seven glued teak boards with a satin finish.
W, H = 1536, 816
top = np.zeros((H, W, 3))
n = 7
for i in range(n):
    a, b = H * i // n, H * (i + 1) // n
    r = np.random.default_rng(900 + i)
    piece = wood(W, 160, 100 + i * 7, C('#b88355'), C('#99653d'), C('#5f3a20'), rings=3 + 2 * r.random(), wander=0.9, pores=0.5)[: b - a]
    piece = np.roll(piece, int(r.integers(W)), 1) * (0.9 + 0.2 * r.random())
    piece[0] *= 0.55
    piece[-1] *= 0.75
    top[a:b] = piece
wear = cloud(W, H, 5, 3, 77, 4)
top *= (0.94 + 0.12 * wear)[..., None]
save('benchtop.webp', top, 84)

# A plain wood for cupboards, frames and the base board. Tints are laid over it.
save('teak.webp', wood(1024, 512, 3, C('#ddb794'), C('#c0977233'[:7]), C('#7d573a'), rings=8, wander=0.5), 82)
save('beech.webp', wood(1024, 256, 31, C('#f0d3a4'), C('#e2ba84'), C('#b98a52'), rings=6, wander=0.35, pores=0.35, figure=0.7), 86)
save('walnut.webp', wood(512, 256, 57, C('#a8693b'), C('#7c4623'), C('#3f200e'), rings=5, wander=0.55, pores=0.7), 88)

# Kota stone: blue green slabs about 55 cm square, laid with thin joints, worn smooth.
S = 1024
k = 2
floor = np.zeros((S, S, 3))
for i in range(k):
    for j in range(k):
        r = np.random.default_rng(i * 10 + j)
        q = S // k
        big = cloud(S, S, 3, 3, 200 + i * 7 + j, 6, 0.6)[:q, :q]
        vein = np.abs(cloud(S, S, 4, 6, 260 + i * 7 + j, 5) - 0.5)[:q, :q]
        t = mix(C('#8c9a8d'), C('#6f7f78'), (big - 0.3) * 2) * (0.95 + 0.1 * r.random())
        t += (np.clip(0.03 - vein, 0, 1) * 1.1)[..., None]
        t *= 1 + 0.05 * (noise(S, S, 256, 256, 300)[:q, :q, None] - 0.5)
        e = np.minimum.reduce([np.arange(q)[:, None] * np.ones((1, q)), np.arange(q)[None, :] * np.ones((q, 1)), (q - 1 - np.arange(q))[:, None] * np.ones((1, q)), (q - 1 - np.arange(q))[None, :] * np.ones((q, 1))])
        t *= (0.55 + 0.45 * np.clip((e - 1.5) / 2.5, 0, 1))[..., None]
        floor[i * q : (i + 1) * q, j * q : (j + 1) * q] = t
save('stone.webp', floor, 82)

# Lime wash, used very lightly over paint.
p = cloud(512, 512, 8, 8, 5, 6, 0.75)
save('plaster.webp', np.repeat((0.95 + 0.07 * (p - 0.5))[..., None], 3, 2), 80)

# Sandpaper: red brown grit, every grain lit from one side.
g = np.random.default_rng(8).random((320, 640))
g = np.asarray(Image.fromarray((g * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8))).astype(float) / 255
g = (g - g.mean()) / g.std()
lit = g - np.roll(g, (1, 1), (0, 1))
sand = mix(C('#7d3a1f'), C('#b8683e'), 0.5 + 0.22 * g) + (0.07 * lit)[..., None]
save('sandpaper.webp', sand, 80)

# The garden outside, out of focus: pale sky, far hills, a line of trees and a gulmohar in flower.
W, H = 1536, 512
yy = np.linspace(1, 0, H)[:, None] * np.ones((1, W))
sky = mix(C('#f6f3e6'), C('#9fcbe6'), (yy - 0.42) * 1.9)
c = cloud(W, H, 6, 4, 400, 6, 0.6)
sky = mix(0, 1, np.zeros_like(c)) + sky * (1 - np.clip((c - 0.52) * 3, 0, 0.75))[..., None] + np.clip((c - 0.52) * 3, 0, 0.75)[..., None]
xs = np.arange(W)
ridge = 0.5 + 0.05 * cloud(W, 8, 5, 1, 420, 4)[0]
img = np.where((yy < ridge[None, :])[..., None], C('#9db7b6') * 1.02, sky)
leaf = cloud(W, H, 48, 24, 440, 5, 0.65)
crown = 0.42 + 0.3 * cloud(W, 8, 14, 1, 430, 4, 0.6)[0]
tree = (yy < crown[None, :] + 0.06 * (leaf - 0.5) * 2) & True
green = mix(C('#2f5423'), C('#8fae4c'), (leaf - 0.28) * 1.9)
img = np.where(tree[..., None], green, img)
red = (cloud(W, H, 60, 30, 460, 3) > 0.44) & tree & ((((xs - W * 0.36)[None, :]) / 170.0) ** 2 + ((yy - 0.56) / 0.17) ** 2 < 1)
img = np.where(red[..., None], mix(C('#d6401f'), C('#ff8b3c'), leaf), img)
img = np.where((yy < 0.24 + 0.02 * leaf)[..., None], mix(C('#b9b878'), C('#d8cf95'), leaf), img)
im = Image.fromarray((np.clip(img, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(4))
save('garden.webp', np.asarray(im).astype(float) / 255, 74)
