"""Quarto giro: il drago e la carta a spirale. Uso: python3 _quarta.py <pagina.html>"""
import sys
from math import hypot
from pathlib import Path
from _build import F, A, B, line, rot
def path(pts, r):
    """Spezzata con gli angoli arrotondati, campionata fitta."""
    out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        la, lc = hypot(a[0]-b[0], a[1]-b[1]), hypot(c[0]-b[0], c[1]-b[1]); q = min(r, la/2, lc/2)
        p, s = [(b[0]+(o[0]-b[0])*q/l, b[1]+(o[1]-b[1])*q/l) for o, l in ((a, la), (c, lc))]
        out += [((1-t)**2*p[0]+2*t*(1-t)*b[0]+t*t*s[0], (1-t)**2*p[1]+2*t*(1-t)*b[1]+t*t*s[1]) for t in [k/14 for k in range(15)]]
    out.append(pts[-1]); fine = []
    for a, b in zip(out, out[1:]):
        n = max(1, int(hypot(a[0]-b[0], a[1]-b[1]))); fine += [(a[0]+(b[0]-a[0])*k/n, a[1]+(b[1]-a[1])*k/n) for k in range(n)]
    return fine + [out[-1]]
def band(pts, r, w0, w1, start=0.0):
    """Nastro di larghezza w0, che da `start` si assottiglia fino a w1."""
    P = path(pts, r); L = [0]
    for a, b in zip(P, P[1:]): L.append(L[-1]+hypot(a[0]-b[0], a[1]-b[1]))
    l, rr = [], []
    for i, (x, y) in enumerate(P):
        a, b = P[max(0, i-1)], P[min(len(P)-1, i+1)]; d = hypot(b[0]-a[0], b[1]-a[1]) or 1; nx, ny = -(b[1]-a[1])/d, (b[0]-a[0])/d
        t = max(0, (L[i]/L[-1]-start)/(1-start)); w = (w0+(w1-w0)*t)/2
        l.append((x+nx*w, y+ny*w)); rr.append((x-nx*w, y-ny*w))
    return "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in l + rr[::-1]) + "Z"
def stk(w): return f'stroke="var(--bg)" stroke-width="{w}" stroke-linejoin="round" paint-order="stroke"'
# Testa di profilo verso destra: corna indietro, arcata, muso, mascella.
def testa(x, y, k=1, eye="M23 12L31 14.500L24 17Z"):
    return f'<g transform="translate({x} {y}) scale({k})"><path d="M4 12L16 9Q10 5 1 -4Q14 -4 22 5L25 6Q22 0 17 -6Q29 -3 33 8L44 13Q47 11 49 14L50 20Q50 24 46 24.500L33 26Q28 32 18 30L4 25Z" {F} stroke="var(--bg)" stroke-width="{5/k}" stroke-linejoin="round" paint-order="stroke"/><path d="{eye}" {B}/></g>'
spine = lambda pts: "".join(f'<path d="M{x} {y-6}L{x-7.500} {y+3}L{x} {y+6}Z" {F} stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/>' for x, y in pts)

P1 = [(60, 20), (17, 20), (17, 88), (79, 88), (79, 41), (37, 41), (37, 72)]
G1 = f'<path d="{band(P1, 13, 13, 3, .45)}" {F}/>' + testa(46, 0, .98) + f'<rect x="47" y="51" width="22" height="27" rx="4.500" {A}/>'
G2 = f'<path d="{band(P1, 13, 13, 3, .45)}" {F}/>' + spine([(11, 38), (11, 54), (11, 70)]) + testa(46, 0, .98) + f'<rect x="47" y="51" width="22" height="27" rx="4.500" {A}/>'
# Dorme: la testa chiude la spirale in basso.
P3 = [(56, 82), (17, 82), (17, 10), (77, 10), (77, 60), (37, 60), (37, 34)]
G3 = f'<path d="{band(P3, 14, 14, 3, .42)}" {F}/>' + f'<rect x="46" y="24" width="21" height="27" rx="4.500" {A}/>' + testa(43, 66, 1, "M22 13Q26 18 31 14.500L31 17Q26 20 21 15Z")
# Draghetto di fronte: abbraccia la carta con le ali.
ala = "M35 44Q24 30 5 28Q9 36 7 46Q3 54 5 64Q12 64 14 72Q14 82 21 90Q26 84 35 86Z"
muso = "M48 47Q38 47 34 38Q27 34 28 24Q22 18 20 4Q32 8 37 15Q48 11 59 15Q64 8 76 4Q74 18 68 24Q69 34 62 38Q58 47 48 47Z"
G4 = f'<path d="{ala}" {F}/><path d="{ala}" {F} transform="matrix(-1 0 0 1 96 0)"/><rect x="29" y="34" width="38" height="58" rx="8" {A} {stk(7)}/><path d="{muso}" {F} {stk(7)}/><path d="M34 24L43 28Q41 32 37 31Z" {B}/><path d="M62 24L53 28Q55 32 59 31Z" {B}/><path d="M44.500 40V41M51.500 40V41" stroke="var(--bg)" stroke-width="3" stroke-linecap="round"/>'
# H: drago-spirale rifinito. Corpo da 13 u, stacchi da 5-6 u, la coda si assottiglia solo nell'ultimo tratto.
def capo(x, y, k, occhio):
    e = {"sveglio": f'<path d="M22.500 11.500L32 15L24.500 18Z" {B}/>', "dorme": line("M22 14.500Q26 19 31 15.500", 3, "var(--bg)")}[occhio]
    return f'<g transform="translate({x} {y}) scale({k})"><path d="M-3 11.800L10 11.800L17 9Q10 4 -1 -4Q14 -5 23 5L26 6Q23 -1 16 -8Q31 -5 35 8L45 13Q48 10.500 50 14L51 19.500Q51 23.500 46 24L35 25.200Q30 32.500 20 31Q14 29 9 25.200L-3 25.200Z" {F}/>{e}</g>'
def coda(x, y): return f'<path d="M{x} {y+9}L{x-7} {y-3}Q{x} {y} {x+7} {y-3}Z" {F} stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/>'
def drago(occhio="sveglio", punte=True, w=13):
    P = [(48, 21.5), (15, 21.5), (15, 88), (77, 88), (77, 45), (35, 45), (35, 72)]
    s = f'<path d="{band(P, 12, w, 2.5, .87)}" {F}/>' + capo(43, 3, 1, occhio) + f'<rect x="47" y="56" width="18" height="20.500" rx="4" {A}/>'
    return s + (spine([(10, 42), (10, 56), (10, 70)]) if punte else "")
flip = lambda s: f'<g transform="matrix(-1 0 0 1 96 0)">{s}</g>'
def dormiente():
    P = [(52, 80), (15, 80), (15, 9), (77, 9), (77, 55), (36, 55), (36, 33)]
    return f'<path d="{band(P, 12, 13, 2.5, .87)}" {F}/><rect x="47" y="21" width="19" height="24" rx="4" {A}/>' + f'<g stroke="var(--bg)" stroke-width="9" stroke-linejoin="round" style="color:var(--bg)">{capo(46, 61.5, 1, "dorme")}</g>' + f'<path d="M30 73.500H58V86.500H30Z" {F}/>' + capo(46, 61.5, 1, "dorme")
H1, H2, H3 = drago(punte=False), flip(drago(punte=False)), flip(drago())
H4 = flip(dormiente())
S = dict(H2=H2, H3=H3, H4=H4)
if __name__ == "__main__":
    cell = ""
    for k, s in S.items():
        g = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">{s}</svg>'
        (Path(__file__).parent / f"svg/{k}.svg").write_text(g)
        cell += f'<div>{k}<div class="i" style="width:300px">{g}</div><div class="r"><div class="i" style="width:48px">{g}</div><div class="i m" style="width:48px">{g}</div><div class="i" style="width:24px">{g}</div></div></div>'
    Path(sys.argv[1]).write_text('<style>body{margin:16px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;align-content:start;font:14px sans-serif}.i{--bg:#6A1B3F;--dot:#FF9A6B;background:var(--bg);color:#FFF1F5;border-radius:22%;aspect-ratio:1;display:grid;place-items:center}.i svg{width:66%;overflow:visible}.m{--bg:#fff;--dot:#000;color:#000}.r{display:flex;gap:10px;margin-top:8px;align-items:start}</style>' + cell)
