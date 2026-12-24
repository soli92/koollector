"""F3: master del marchio Koollector. Solo tracciati pieni, colore con currentColor e --koollector-dot.
Uso: python3 costruisci.py <SoliDS>/design/logo/consegna/logo-wordmark-mono.svg   (servono fonttools e uharfbuzz)"""
import math, os, re, sys
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "../../../node_modules/@expo-google-fonts")
f = lambda v: f"{v:.3f}".rstrip("0").rstrip(".") if abs(v) > .0005 else "0"

def shape(pts, r):
    """Poligono con angoli raccordati ad arco di raggio r."""
    d = ""
    for i, (x, y) in enumerate(pts):
        (ax, ay), (bx, by) = pts[i-1], pts[(i+1) % len(pts)]
        a, b = math.hypot(ax-x, ay-y), math.hypot(bx-x, by-y)
        u, v = ((ax-x)/a, (ay-y)/a), ((bx-x)/b, (by-y)/b)
        t = r / math.tan(math.acos(u[0]*v[0]+u[1]*v[1]) / 2)
        d += f"{'L' if d else 'M'}{f(x+u[0]*t)} {f(y+u[1]*t)}" + (f"A{f(r)} {f(r)} 0 0 1 {f(x+v[0]*t)} {f(y+v[1]*t)}" if r else "")
    return d + "Z"
box = lambda x, y, w, h: [(x, y), (x+w, y), (x+w, y+h), (x, y+h)]

def mark(X, Y, w, h, slant, arm, r, dot=None, size=24):
    """X, Y: angoli delle colonne e delle righe. slant: quanto si inclinano le due carte. arm: x della loro base."""
    top = [(arm+slant, Y[0]), (arm+slant+w, Y[0]), (arm+w, Y[0]+h), (arm, Y[0]+h)]
    low = [(arm, Y[2]), (arm+w, Y[2]), (arm+slant+w, Y[2]+h), (arm+slant, Y[2]+h)]
    d = "".join(shape(s, r) for s in [box(X[0], y, w, h) for y in Y] + [box(X[1], Y[1], w, h), top, low])
    c = f'<circle cx="{f(dot[0])}" cy="{f(dot[1])}" r="{f(dot[2])}" fill="var(--koollector-dot, currentColor)"/>' if dot else ""
    return f'<path fill="currentColor" d="{d}"/>{c}'

# u = 1/24 del lato. Tasca 5 x 7 u, luce 1 u, raggio 0,8 u, inclinazione 3 u, punto 3,2 u.
MASTER = mark((2.5, 8.5), (.5, 8.5, 16.5), 5, 7, 3, 13.5, .8, (18.2, 12, 1.6))
SMALL = {  # ridisegnate: coordinate intere, raggi minimi; a 16 px il punto sparirebbe e si toglie
    32: mark((3, 11), (2, 12, 22), 6, 8, 5, 18, 1, (25, 16, 2.5)),
    24: mark((2, 8), (2, 9, 16), 5, 6, 3, 14, .5, (19, 12, 1.75)),
    16: mark((1, 6), (1, 6, 11), 4, 4, 2, 9, 0),
}

class Word:
    def __init__(s, path):
        p = os.path.join(FONTS, path); s.t = TTFont(p); s.g = s.t.getGlyphSet(); s.cap = s.t["OS/2"].sCapHeight
        s.f = hb.Font(hb.Face(hb.Blob.from_file_path(p)))
    def draw(s, text, x, y, cap, track=0):
        """Testo in tracciati, crenatura del carattere. Parte esattamente da x; torna anche il bordo destro."""
        k = cap/s.cap; b = hb.Buffer(); b.add_str(text); b.guess_segment_properties(); hb.shape(s.f, b)
        pen = SVGPathPen(s.g, ntos=f); pos = 0; right = 0; x0 = None
        for i, a in zip(b.glyph_infos, b.glyph_positions):
            n = s.t.getGlyphName(i.codepoint); bp = BoundsPen(s.g); s.g[n].draw(bp)
            if bp.bounds:
                if x0 is None: x0 = bp.bounds[0]
                s.g[n].draw(TransformPen(pen, (k, 0, 0, -k, x+(pos-x0)*k, y))); right = x+(pos+bp.bounds[2]-x0)*k
            pos += a.x_advance+track
        return f'<path fill="currentColor" d="{pen.getCommands()}"/>', right
DM, INTER = Word("dm-sans/700Bold/DMSans_700Bold.ttf"), Word("inter/600SemiBold/Inter_600SemiBold.ttf")

def soli(path, x, y, h):
    """Wordmark Soli, invariato: solo spostato e scalato."""
    s = open(path).read(); vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', s)[1].split()]; k = h/vb[3]
    return f'<g transform="translate({f(x)} {f(y)}) scale({f(k)[:7] if k > .01 else repr(round(k, 6))})">' + re.search(r"<svg[^>]*>(.*)</svg>", s, re.S)[1] + "</g>", x+vb[2]*k
def signed(path, x, base, h):
    """«powered by Soli»: la x di «powered by» segue la x del wordmark Soli."""
    a, r = INTER.draw("powered by", x, base, h*.62, 10); b, r = soli(path, r+h*.32, base-h, h); return a+b, r
svg = lambda b, w, h: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f(w)} {f(h)}">{b}</svg>'
move = lambda b, x, y, k=1: f'<g transform="translate({f(x)} {f(y)}) scale({f(k)})">{b}</g>'

def build(path):
    o = {"mark": svg(MASTER, 24, 24)}
    for z, b in SMALL.items(): o[f"mark-{z}"] = svg(b, z, z)
    w, r = DM.draw("Koollector", 0, 17.4, 17); o["wordmark"] = svg(w, r, 17.8)
    w, r = DM.draw("Koollector", 27, 20.5, 17); o["logo"] = svg(MASTER+w, r, 24)
    # con la firma: la scritta parte dal bordo alto del segno, «Soli» poggia sul bordo basso
    w, r = DM.draw("Koollector", 27, 15, 14.5); s, _ = signed(path, 27.2, 23.5, 5.4); o["logo-soli"] = svg(MASTER+w+s, r, 25)
    w, r = DM.draw("Koollector", 0, 50, 12); s, q = signed(path, 0, 62, 5.4)
    o["logo-soli-verticale"] = svg(move(MASTER, r/2-16, 0, 32/24)+w+move(s, (r-q)/2, 0), r, 64)
    return o

if __name__ == "__main__":
    os.makedirs(f"{HERE}/svg", exist_ok=True)
    for n, s in build(sys.argv[1]).items(): open(f"{HERE}/svg/{n}.svg", "w").write(s)
