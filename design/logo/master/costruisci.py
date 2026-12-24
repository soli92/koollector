"""F3: master del marchio Koollector. Solo tracciati pieni, colore con currentColor e --koollector-dot.
Uso: python3 costruisci.py <SoliDS>/design/logo/consegna/logo-wordmark-mono.svg   (servono fonttools e uharfbuzz)"""
import os, re, sys
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "../../../node_modules/@expo-google-fonts")
f = lambda v: f"{v:.3f}".rstrip("0").rstrip(".") if abs(v) > .0005 else "0"

def place(d, k=1, dx=0, dy=0):
    """Sposta e scala un tracciato con sole coordinate assolute (M L H V Q A Z)."""
    out = ""
    for c, args in re.findall(r"([MLHVQAZ])([^MLHVQAZ]*)", d):
        n = [float(v) for v in args.split()]
        if c == "H": n = [(n[0]+dx)*k]
        elif c == "V": n = [(n[0]+dy)*k]
        elif c == "A": n = [n[0]*k, n[1]*k, *n[2:5], (n[5]+dx)*k, (n[6]+dy)*k]
        else: n = [(v+(dy if q % 2 else dx))*k for q, v in enumerate(n)]
        out += c + " ".join(f(v) for v in n)
    return out
def mark(body, card, k=1, dx=0, dy=0):
    """body: il drago, un solo contorno piu' l'occhio (foro). card: x, y, larghezza, altezza, raggio della carta."""
    x, y, w, h, r = card
    c = f"M{x+r} {y}H{x+w-r}A{r} {r} 0 0 1 {x+w} {y+r}V{y+h-r}A{r} {r} 0 0 1 {x+w-r} {y+h}H{x+r}A{r} {r} 0 0 1 {x} {y+h-r}V{y+r}A{r} {r} 0 0 1 {x+r} {y}Z"
    return f'<path fill="currentColor" fill-rule="evenodd" d="{place(body, k, dx, dy)}"/><path fill="var(--koollector-dot, currentColor)" d="{place(c, k, dx, dy)}"/>'

# Disegnato su una griglia di 100 unita' (corpo 13, stacchi 4,5-5,5, angoli 14 fuori e 4 dentro), poi portato a 24.
BODY = ("M73.5 15A14 14 0 0 1 87.5 29V34L95 43.5L87.5 47V48L95 57.5L87.5 61V62L95 71.5L87.5 75V80.5A14 14 0 0 1 73.5 94.5H26.5A14 14 0 0 1 12.5 80.5V52.5"  # schiena, cresta, pancia
        "A14 14 0 0 1 26.5 38.5H53.5A14 14 0 0 1 67.5 52.5Q67 63 63.5 72Q61 77 58.5 72Q55.5 64 54.5 55.5A4 4 0 0 0 50.5 51.5H29.5A4 4 0 0 0 25.5 55.5V77.5"  # coda
        "A4 4 0 0 0 29.5 81.5H70.5A4 4 0 0 0 74.5 77.5V32A4 4 0 0 0 70.5 28H45Q39.5 31 33 32.6Q23 34 18 27.5L7 26.5Q2 25.7 2 22L3 17.5Q5 13.5 8.5 16"  # interno, mascella, muso
        "L17.5 10.5Q21 -2.5 36 -4.5Q30.5 1.5 28.5 8L31 7Q39 -2 52.5 0Q43.5 6 38.5 12.2Q41 15 45 15ZM31 13L19.5 18L28.5 22Z")  # corna, occhio
MASTER = mark(BODY, (30.5, 56, 19, 21, 3.5), .24, 1.5, 5.1)
SMALL = {  # ridisegnate su pixel interi: a 24 px restano un corno e due punte, a 16 px sparisce la cresta
    32: mark("M24 6A4 4 0 0 1 28 10V12L31 15L28 16V17L31 20L28 21V22L31 25L28 26V28A4 4 0 0 1 24 32H8A4 4 0 0 1 4 28V16A4 4 0 0 1 8 12H18Q22 12 22 17Q22 21 20.5 25H20Q19 21 19 18Q19 16 17 16H9Q8 16 8 17V27Q8 28 9 28H23Q24 28 24 27V11Q24 10 23 10H14Q12 11.3 9 11L6 9.5L2 9Q0.5 9 0.5 7.5L1 5.5L3 5L6 3.5Q7.5 0 12 0Q10 2 9.5 3Q13 0.5 17 1Q14 3 12 5L14 6ZM10 5L6.5 6L9 8Z", (10, 18, 7, 8, 1)),
    24: mark("M18 5Q21 5 21 8V10L23 13L21 14V15L23 18L21 19V21Q21 24 18 24H6Q3 24 3 21V13Q3 10 6 10H13Q17 10 17 14L16 19H15L14 14Q14 13 13 13H6V21H18V8H10L8 9L6 8L1 8L0 6L1 4L4 3Q6 0 12 0Q10 2 10 4L11 5Z", (8, 15, 4, 4, .5)),
    16: mark("M12 4Q14 4 14 6V14Q14 16 12 16H4Q2 16 2 14V10Q2 8 4 8H10V10H4V14H12V6H6L4 6.5L0 6V4L3 3Q4 0 8 0Q6 1.5 6 3L7 4Z", (6, 11, 4, 2, 0)),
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
    w, r = DM.draw("Koollector", 29, 20.5, 17); o["logo"] = svg(MASTER+w, r, 24)
    # con la firma: la scritta parte dal bordo alto del segno, «Soli» poggia sul bordo basso
    w, r = DM.draw("Koollector", 29, 15, 14.5); s, _ = signed(path, 29.2, 23.5, 5.4); o["logo-soli"] = svg(MASTER+w+s, r, 25)
    w, r = DM.draw("Koollector", 0, 50, 12); s, q = signed(path, 0, 62, 5.4)
    o["logo-soli-verticale"] = svg(move(MASTER, r/2-16, 0, 32/24)+w+move(s, (r-q)/2, 0), r, 64)
    return o

if __name__ == "__main__":
    os.makedirs(f"{HERE}/svg", exist_ok=True)
    for n, s in build(sys.argv[1]).items(): open(f"{HERE}/svg/{n}.svg", "w").write(s)
