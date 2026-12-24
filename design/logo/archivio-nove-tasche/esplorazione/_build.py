"""Bozze F2 del marchio Koollector: 6 direzioni, 42 segni, solo nero. Scrive bozze.html e svg/."""
import math, os, re, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "../../../node_modules/@expo-google-fonts")
SOLI = sys.argv[1]  # logo-wordmark-mono.svg di SoliDS

K, W = "#000", "#fff"
f = lambda v: f"{v:.3f}".rstrip("0").rstrip(".")
def poly(pts, c=K): return f'<path fill="{c}" d="M' + "L".join(f"{f(x)} {f(y)}" for x, y in pts) + 'Z"/>'
def rect(x, y, w, h, r=0, c=K, rot=None):
    t = f' transform="rotate({f(rot[0])} {f(rot[1])} {f(rot[2])})"' if rot else ""
    return f'<rect x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" rx="{f(r)}" fill="{c}"{t}/>'
def box(x, y, w, h, r, s): return f'<rect x="{f(x+s/2)}" y="{f(y+s/2)}" width="{f(w-s)}" height="{f(h-s)}" rx="{f(r)}" fill="none" stroke="{K}" stroke-width="{f(s)}"/>'
def dot(x, y, r, c=K): return f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="{c}"/>'
def ring(x, y, r, s): return f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r-s/2)}" fill="none" stroke="{K}" stroke-width="{f(s)}"/>'
def line(x1, y1, x2, y2, s, c=W): return f'<path d="M{f(x1)} {f(y1)}L{f(x2)} {f(y2)}" stroke="{c}" stroke-width="{f(s)}"/>'

# D1 Carta tagliata: una carta 5:7 con tagli che la fanno diventare K
def d1(x=4.5, y=1.5, w=15, h=21, r=1.6, stem=5, a=1.5, tip=2.6, c=5.2, top=True, up=0):
    m = y + h/2 - up; s = rect(x, y, w, h, r)
    if top:
        s += poly([(x+stem, y-1), (x+w-a-3, y-1), (x+w-a-3.6, y), (x+stem, m-1.4)], W)
        s += poly([(x+stem, y+h+1), (x+w-a-3, y+h+1), (x+w-a-3.6, y+h), (x+stem, m+1.4)], W)
    return s + poly([(x+w+1, m-c-1), (x+w+1, m+c+1), (x+stem+tip+2, m)], W)
def sliced(g=1.3, joint=9.2):
    x, y, w, h = 4.5, 1.5, 15, 21; m = 12
    return rect(x, y, w, h, 1.6) + line(joint, 0, joint, 24, g) + line(joint, m, x+w+1, y-1, g) + line(joint, m, x+w+1, y+h+1, g)
D1 = [d1(), d1(top=False, tip=1.5, c=6), sliced(), sliced(1.3, 8) , d1(r=0, stem=5.6), d1(up=2, stem=5),
      rect(8, 1.5, 14, 19.6, 1.6) + rect(1.2, 1.7, 16.2, 22, 2.4, W) + d1(2, 3, 14, 19.6, stem=4.6, c=4.8)]

# D2 Doppia o: due pezzi, due occhi
P = 12
def eyes(dx, dy, r=5.4, s=1.9, p=2.0): return "".join(ring(x, P, r, s) + dot(x+dx, P+dy, p) for x in (6.4, 17.6))
def cards(dx=1.2, dy=-1.6): return "".join(box(x, 4.3, 10.6, 14.8, 2.2, 2) + dot(x+5.3+dx, 11.7+dy, 1.9) for x in (1, 12.4))
D2 = [ring(6.4, P, 5.4, 2.4)+ring(17.6, P, 5.4, 2.4), ring(8, P, 6.6, 2.4)+ring(16, P, 6.6, 2.4), dot(6.4, P, 5.4)+ring(17.6, P, 5.4, 2.4),
      eyes(1.4, 0), eyes(1.1, -1.1), cards(), dot(6.4, P, 5.4)+dot(17.6, P, 5.4)+dot(8, 10.4, 1.9, W)+dot(19.2, 10.4, 1.9, W)]

# D3 Carte in piedi: barre identiche viste di taglio, le ultime due si appoggiano
def lean(xs, t=3, L=21, ang=40, jx=None, r=.6, gap=.9):
    s = "".join(rect(x, 12-L/2, t, L, r) for x in xs); x0 = max(xs)+t+gap; l = 12.4
    for sg in (-1, 1):  # bracci: stessa barra, tagliata alla base
        s += f'<g transform="translate({f(x0)} 12) rotate({f(sg*(90-ang))})"><rect x="0" y="{f(-t if sg<0 else 0)}" width="{f(l)}" height="{f(t)}" rx="{f(r)}" fill="{K}"/></g>'
    return s
def bars(items, t=3, r=.6): return "".join(rect(x, y, t, h, r, rot=(a, x+t/2, y+h) if a else None) for x, y, h, a in items)
D3 = [lean([4.5]), lean([1.5, 5.4], 2.7), lean([.6, 3.6, 6.6], 2.1), lean([4.5], 4), lean([4.5], 3, r=1.5), lean([3.5], 3, ang=30),
      bars([(2, 1.5, 21, 0), (6.2, 1.5, 21, 0), (10.4, 1.5, 21, 21)])]

# D4 Pagina da nove tasche: le sei piene fanno una K
FULL = {(0,0),(0,1),(0,2),(1,1),(2,0),(2,2)}
def page(cw=5, ch=7, g=1, r=.8, empty=None, only=None):
    ox, oy = 12-(3*cw+2*g)/2, 12-(3*ch+2*g)/2; s = ""
    for c in range(3):
        for q in range(3):
            x, y = ox+c*(cw+g), oy+q*(ch+g)
            if (c, q) in FULL: s += rect(x, y, cw, ch, r)
            elif empty and (only is None or (c, q) in only): s += empty(x, y, cw, ch, r)
    return s
hollow = lambda x, y, w, h, r: box(x, y, w, h, r, .7)
pin = lambda x, y, w, h, r: dot(x+w/2, y+h/2, w*.3)
D4 = [page(), page(6.6, 6.6, 1.1, .6), page(empty=hollow), page(empty=pin), page(empty=pin, only={(2,1)}), page(5.6, 7.2, .5, 0),
      page(empty=lambda x, y, w, h, r: dot(x+w/2, y+h/2, w/2), only={(2,1)})]

# D5 Presa: i bracci della K tengono un pezzo
def hold(t=4.2, x=3, r=3, dx=18.2, armx=17.5, piece=None, open_=9.8):
    s = rect(x, 1.5, t, 21, 0); j = x+t-.1
    for sg in (-1, 1): s += poly([(j, 12-sg*.0), (j, 12+sg*t*1.25), (armx-t*.4, 12+sg*10.5), (armx+t*.95, 12+sg*10.5)])
    return s + (piece or dot(dx, 12, r))
def arc(t=3.6, r=8.2):
    return rect(3, 1.5, t, 21) + f'<path d="M{f(21)} 3.3A{r} {r} 0 0 0 21 20.7" fill="none" stroke="{K}" stroke-width="{t}"/>' + dot(20, 12, 3)
D5 = [hold(), hold(5, 2, 2.6, 19), hold(3.4, 3, 3.6, 17.8), hold(piece=rect(16, 8.9, 4.4, 6.2, .7)), hold(piece=rect(16.2, 9.4, 4.4, 6.2, .7, rot=(18, 18.4, 12.5))), arc(), arc(4.6, 9)]

# D6 Una esce dalla fila: carte in ordine, una sollevata
def row(hs, t=3, g=1.2, base=22, h=15, r=.6):
    x0 = 12-(len(hs)*t+(len(hs)-1)*g)/2
    return "".join(rect(x0+i*(t+g), base-h-u, t, h, r) for i, u in enumerate(hs))
D6 = [row([0,0,5,0,0]), row([0,0,0,5,0]), row([0,5,0], 5, 1.6), row([0,0,6,0], 4, 1.2, h=14), row([0,0,5,0,0], r=1.5), row([0,0,-5,0,0], base=17),
      row([0,0,0,0], 3.2, 1.3, h=15) .replace('x="13.', 'x="13.') + dot(18.35, 3.6, 1.6)]

DIRS = [
 ("D1", "Carta tagliata", "Una carta con tre tagli diventa una K.", D1, "K"),
 ("D2", "Doppia o", "Le due «o» del nome sono due occhi curiosi, o due pezzi uguali.", D2, "oo"),
 ("D3", "Carte in piedi", "Carte in fila viste di taglio: le ultime due si appoggiano e fanno una K.", D3, "K"),
 ("D4", "Nove tasche", "La pagina di un raccoglitore: sei tasche piene fanno una K, tre aspettano.", D4, "K"),
 ("D5", "Presa", "La K apre le braccia e tiene un pezzo.", D5, "K"),
 ("D6", "Una esce dalla fila", "Carte in ordine e una sollevata: quella che stavi cercando.", D6, "ll"),
]

FACES = {"DM Sans": "dm-sans/700Bold/DMSans_700Bold.ttf", "Space Grotesk": "space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf", "Inter": "inter/600SemiBold/Inter_600SemiBold.ttf"}
class Face:
    def __init__(s, p):
        s.t = TTFont(os.path.join(FONTS, p)); s.g = s.t.getGlyphSet(); s.c = s.t.getBestCmap(); s.cap = s.t["OS/2"].sCapHeight; s.xh = s.t["OS/2"].sxHeight
    def glyph(s, ch, x, y, k):
        n = s.c[ord(ch)]; p = SVGPathPen(s.g, ntos=f); s.g[n].draw(TransformPen(p, (k, 0, 0, -k, x, y))); b = BoundsPen(s.g); s.g[n].draw(b)
        return f'<path fill="{K}" d="{p.getCommands()}"/>', s.g[n].width*k, [v*k for v in b.bounds] if b.bounds else None
def svg(body, w=24, h=24, extra=""): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {f(w)} {f(h)}" {extra}>{body}</svg>'
def text(face, s, x, y, cap):
    k = cap/face.cap; out = ""
    for ch in s: g, w, _ = face.glyph(ch, x, y, k); out += g; x += w
    return out, x
def word(face, idea="", mark="", cap=24):
    """«Koollector» con l'idea della direzione dentro le lettere. Il segno di 24 u prende il posto della K."""
    k = cap/face.cap; x = 0; y = cap+8; out = ""; s = "Koollector"
    for i, ch in enumerate(s):
        if i == 0 and idea == "K":
            m = {"D1": (3, 18.6), "D3": (3, 17.6), "D4": (3, 18.4), "D5": (2, 20)}[mark[0]]
            z = cap/21 if mark[0] != "D4" else cap/23
            out += f'<g transform="translate({f(x-m[0]*z)} {f(y-cap-(1.5 if mark[0]!="D4" else .5)*z)}) scale({f(z)})">{mark[1]}</g>'; x += m[1]*z+.6; continue
        g, w, b = face.glyph(ch, x, y, k)
        if idea == "oo" and i in (1, 2):
            r = (b[3]-b[1])/2; cx, cy = x+(b[0]+b[2])/2, y-(b[1]+b[3])/2
            out += ring(cx, cy, r, r*.36)+dot(cx+r*.2, cy-r*.2, r*.36)
        elif idea == "ll" and i == 4: out += f'<g transform="translate(0 -6)">{g}</g>'
        else: out += g
        x += w
    return out, x, y+8
def soli(h):
    s = open(SOLI).read(); vb = [float(v) for v in re.search(r'viewBox="([^"]+)"', s)[1].split()]
    k = h/vb[3]; return f'<g transform="scale({f(k)})">' + re.search(r"<svg[^>]*>(.*)</svg>", s, re.S)[1].replace("currentColor", K) + "</g>", vb[2]*k

if __name__ == "__main__":
    os.makedirs(f"{HERE}/svg", exist_ok=True); F = {n: Face(p) for n, p in FACES.items()}; dm = F["DM Sans"]
    css = "body{font:15px system-ui;margin:32px;width:1240px;color:#000;background:#fff}h1{font-size:26px}h2{margin:34px 0 2px;font-size:20px}p{margin:2px 0 12px}.r{display:flex;gap:18px;align-items:flex-end}.r figure{margin:0;text-align:center}figcaption{font-size:12px;margin-top:6px;color:#555}.m{width:104px;height:104px}.w{height:72px;margin-top:14px}.s{display:inline-flex;gap:16px;align-items:center;margin-left:40px;vertical-align:top;height:90px}"
    h = f"<!doctype html><html lang=it><meta charset=utf-8><title>Koollector: bozze F2</title><style>{css}</style><h1>Koollector: 6 direzioni, 42 segni, solo nero</h1><p>Caratteri di partenza a confronto (tutti OFL): DM Sans, Space Grotesk, Inter.</p><div>"
    for n, fc in F.items(): b, w, hh = word(fc); h += svg(b, w, hh, f'style="height:44px;margin-right:36px" aria-label="{n}"')
    h += "</div>"
    for d, name, idea, marks, where in DIRS:
        h += f"<h2>{d}. {name}</h2><p>{idea}</p><div class=r>"
        for i, m in enumerate(marks, 1):
            open(f"{HERE}/svg/{d}-{i:02}.svg", "w").write(svg(m)); h += f"<figure>{svg(m, extra='class=m')}<figcaption>{d}-{i:02}</figcaption></figure>"
        b, w, hh = word(dm, where, (d, marks[0])); h += "</div>" + svg(b, w, hh, "class=w")
        h += "<span class=s>" + "".join(svg(marks[0], extra=f'width={z} height={z}') for z in (48, 32, 16)) + "</span>"
    open(f"{HERE}/bozze.html", "w").write(h)

    # Confronto per il gate G2: icona, misure piccole, scritta e firma
    def icon(m, z, inv=True, s=.61):
        k = 24*s/21; o = 12-12*k
        body = (rect(0, 0, 24, 24, 5.4) if inv else "") + f'<g transform="translate({f(o)} {f(o)}) scale({f(k)})">{m}</g>'
        if inv: body = body.replace(K, "@").replace(W, K).replace("@", W).replace(rect(0, 0, 24, 24, 5.4, W), rect(0, 0, 24, 24, 5.4), 1)
        return svg(body, extra=f"width={z} height={z}")
    def lockup(m, where, d):
        b, w, _ = word(dm, where, (d, m)); x = 0; out = ""
        if where in ("", "oo"): out = f'<g transform="translate(0 5) scale(1.25)">{m}</g>' if where == "" else ""; x = 34 if where == "" else 0
        out += f'<g transform="translate({x} 0)">{b}</g>'
        t, tx = text(F["Inter"], "powered by", x+.5, 47, 5); sg, sw = soli(8.6)
        return svg(out + t + f'<g transform="translate({f(tx+2)} 39.4)">{sg}</g>', x+w, 52, "class=l")
    PICK = [("A", "Nove tasche", "Una pagina di raccoglitore: le tasche piene fanno una K, il punto è il pezzo che manca.", D4[4], "", "D4"),
            ("B", "Carta tagliata", "Una carta con tre tagli diventa una K.", D1[0], "K", "D1"),
            ("C", "Doppia o", "Le due «o» del nome sono due occhi curiosi.", eyes(.95, -.75, s=1.7, p=1.9), "oo", "D2")]
    css2 = "body{font:17px system-ui;margin:36px;width:1080px;color:#000;background:#fff}h1{font-size:28px;margin:0}h2{margin:40px 0 2px;font-size:22px}p{margin:2px 0 16px}.r{display:flex;gap:34px;align-items:center}.l{height:120px;margin-left:16px}"
    h = f"<!doctype html><html lang=it><meta charset=utf-8><title>Koollector: scelta G2</title><style>{css2}</style><h1>Koollector: tre strade</h1><p>Solo nero: il colore si sceglie dopo la forma.</p>"
    for l, n, t, m, where, d in PICK:
        s = .8 if d == "D2" else .61
        h += f"<h2>{l}. {n}</h2><p>{t}</p><div class=r>{icon(m,150,s=s)}{icon(m,48,s=s)}{icon(m,24,s=s)}{svg(m, extra='width=16 height=16')}{lockup(m, where, d)}</div>"
    open(f"{HERE}/scelta.html", "w").write(h)
