"""F3: prove per far leggere «K» e non «H». Griglia di 24 u, tasche 5 x 7 u, luce 1 u."""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
f = lambda v: f"{v:.2f}".rstrip("0").rstrip(".")
X, Y = (3.5, 9.5, 15.5), (.5, 8.5, 16.5)  # colonne e righe della griglia
def r(c, q, w=5, h=7, rx=.8, dx=0, dy=0): return f'<rect x="{f(X[c]+dx)}" y="{f(Y[q]+dy)}" width="{f(w)}" height="{f(h)}" rx="{rx}"/>'
def p(*pts): return '<path stroke="#000" stroke-width="1" stroke-linejoin="round" d="M' + "L".join(f"{f(a)} {f(b)}" for a, b in pts) + 'Z"/>'
def dot(x=18, y=12, q=1.5): return f'<circle class="a" cx="{f(x)}" cy="{f(y)}" r="{f(q)}"/>'
stem = r(0, 0) + r(0, 1) + r(0, 2)
base = stem + r(1, 1) + r(2, 0) + r(2, 2)
def cutcard(top, k):  # tasca destra con due angoli opposti tagliati lungo il braccio della K
    y = lambda v: v if top else 24 - v
    return p((16+k, y(1)), (20, y(1)), (20, y(7-k*1.2)), (20-k, y(7)), (16, y(7)), (16, y(1+k*1.2)))
def arrow(k): return p((10, 9), (14-k, 9), (14, 9+k*.0+k), (14, 15-k), (14-k, 15), (10, 15))
def lean(top, s=3, x=14.5):  # tasca inclinata verso l'esterno
    y = lambda v: v if top else 24 - v
    return p((x+s+.5, y(1)), (x+s+4.5, y(1)), (x+4.5, y(7)), (x+.5, y(7)))
def mid(): return r(1, 1)
V = {
 "V0 com'era": base + dot(),
 "V1 senza punto": base,
 "V2 punto piccolo": base + dot(q=1),
 "V3 angoli tagliati": stem + mid() + cutcard(1, 2) + cutcard(0, 2),
 "V4 tagliati + punto": stem + mid() + cutcard(1, 2) + cutcard(0, 2) + dot(18.6, 12, 1.5),
 "V5 inclinate": stem + mid() + lean(1) + lean(0),
 "V6 inclinate + punto": stem + mid() + lean(1) + lean(0) + dot(19, 12, 1.6),
 "V7 poco inclinate + punto": stem + mid() + lean(1, 1.6, 15) + lean(0, 1.6, 15) + dot(18.8, 12, 1.5),
}
svg = lambda b, z, c="": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="{z}" height="{z}" class="{c}">{b}</svg>'
if __name__ == "__main__":
    h = "<!doctype html><meta charset=utf-8><style>body{font:15px system-ui;margin:24px;width:1180px}div{display:flex;gap:26px;align-items:center;margin:12px 0}b{width:190px;font-weight:500}.c .a{fill:#0B8673}.b{filter:blur(3px)}.n{background:#000;border-radius:22%;padding:14px;box-sizing:content-box}.n *{fill:#fff}.n path{stroke:#fff}</style>"
    for n, b in V.items(): h += f"<div><b>{n}</b>{svg(b,96)}{svg(b,96,'c')}{svg(b,60,'n')}{svg(b,96,'b')}{svg(b,48)}{svg(b,32)}{svg(b,24)}{svg(b,16)}</div>"
    open(f"{HERE}/varianti.html", "w").write(h)
