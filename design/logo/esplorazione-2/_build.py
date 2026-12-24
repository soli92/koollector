"""Seconda esplorazione: niente K, niente doppia o, niente griglie. Uso: python3 _build.py
Riquadro 96x96. Il segno usa currentColor, l'accento var(--dot). var(--bg) e' il fondo, per gli stacchi."""
from math import cos, sin, radians
from pathlib import Path
F, A, B = 'fill="currentColor"', 'fill="var(--dot)"', 'fill="var(--bg)"'
def line(d, w, c="currentColor"): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
def rot(a, s, x=48, y=48): return f'<g transform="rotate({a} {x} {y})">{s}</g>'

# E: elastico. Il mazzo si stringe dove passa l'elastico.
deck = lambda p: f'M26 6H70Q78 6 78 14V34Q78 42 {78-p} 45V51Q78 54 78 62V82Q78 90 70 90H26Q18 90 18 82V62Q18 54 {18+p} 51V45Q18 42 18 34V14Q18 6 26 6Z'
band = f'<rect x="14" y="40" width="68" height="16" {B}/><rect x="17" y="43" width="62" height="10" rx="5" {A}/>'
E1 = f'<path d="{deck(7)}" {F}/>' + band
E2 = rot(-12, E1)
E3 = rot(-12, f'<path d="M24 6H64Q72 6 72 14V82Q72 90 64 90H24Q16 90 16 82V14Q16 6 24 6Z" {F}/><path d="M76 11Q82 13 82 20V76Q82 83 76 85Z" {F}/><rect x="10" y="55" width="78" height="17" {B}/><rect x="12" y="58.500" width="74" height="10" rx="5" {A}/>')

# C: chiocciola. La casa che porta sulla schiena e' una carta.
body = f'<path d="M6 88Q6 82 14 82H60Q70 82 70 72V58Q70 46 80 46Q91 46 91 58V68Q91 88 70 88Z" {F}/>' + line("M77 48L73 35M85 48L89 35", 4.5)
shell = f'<rect x="17" y="14" width="42" height="60" rx="8" {F}/>'
C1 = body + rot(-10, shell + f'<circle cx="38" cy="44" r="8" {A}/>', 38, 44)
C2 = body + rot(-10, shell + line("M59 66H30Q26 66 26 62V27Q26 23 30 23H46Q50 23 50 27V53Q50 57 46 57H38Q35 57 35 54V36", 4.5, "var(--bg)") , 38, 44)
C3 = body + rot(-10, f'<rect x="17" y="14" width="42" height="60" rx="8" {A}/>' + line("M59 64H33Q27 64 27 58V30Q27 24 33 24H43Q49 24 49 30V48Q49 53 44 53H41Q38 53 38 50V40", 5, "var(--bg)"), 38, 44)

# D: drago che dorme attorno alla sua carta.
def arc(cx, cy, r, a0, a1, w0, w1, n=60):
    o, i = [], []
    for k in range(n + 1):
        t = k / n; a = radians(a0 + (a1 - a0) * t); w = (w0 + (w1 - w0) * t) / 2
        o.append((cx + (r + w) * cos(a), cy + (r + w) * sin(a))); i.append((cx + (r - w) * cos(a), cy + (r - w) * sin(a)))
    return "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in o + i[::-1]) + "Z"
def spikes(cx, cy, r, angs, h, w):
    s = ""
    for a in angs:
        p = [(r, a - w), (r + h, a + w * .9), (r, a + w)]
        s += f'<path d="M' + "L".join(f"{cx+q*cos(radians(b)):.2f} {cy+q*sin(radians(b)):.2f}" for q, b in p) + f'Z" {F} stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'
    return s
head = f'<path d="M22 66Q30 58 42 62L62 70Q70 73 69 80Q68 87 60 87H34Q18 87 18 76Q18 70 22 66Z" {F}/><path d="M24 68L14 52Q28 54 36 64Z" {F} stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' + line("M38 74Q42 78 47 75", 3.5, "var(--bg)")
D1 = f'<path d="{arc(48,48,33,150,415,20,2)}" {F}/>' + spikes(48, 48, 41, (205, 240, 275, 308), 9, 9) + f'<g stroke="var(--bg)" stroke-width="7" stroke-linejoin="round">{head.split("<path d=\"M38")[0]}</g>' + head + rot(10, f'<rect x="39" y="29" width="20" height="27" rx="4" {A}/>')
D2 = f'<path d="{arc(48,50,32,140,420,22,3)}" {F}/><g stroke="var(--bg)" stroke-width="7">{head.split("<path d=\"M38")[0]}</g>' + head + f'<circle cx="50" cy="46" r="10" {A}/>'

# O: la carta con gli occhiali da sole ("kool").
gl = "M10 34H86V42H83Q81 60 67 60H63Q52 60 50 45H46Q44 60 33 60H29Q15 60 13 42H10Z"
card = f'<rect x="18" y="5" width="60" height="86" rx="10" {F}/>'
O1 = card + f'<path d="{gl}" fill="var(--bg)" stroke="var(--bg)" stroke-width="8" stroke-linejoin="round"/><path d="{gl}" {A} stroke="var(--dot)" stroke-width="2" stroke-linejoin="round"/>'
O2 = rot(-8, O1 + line("M42 76Q50 80 58 73", 4.5, "var(--bg)"))
O3 = card + f'<path d="M18 32H78V44Q78 58 66 58H62Q52 58 50 46H46Q44 58 34 58H30Q18 58 18 44Z" {B}/><circle cx="34" cy="43" r="0" {A}/>'

# T: la tasca della camicia, con una carta che spunta.
T1 = rot(9, f'<rect x="30" y="4" width="38" height="50" rx="7" {A}/>', 48, 30) + f'<path d="M12 36H84V68Q84 73 79.500 76L53 91Q48 94 43 91L16.500 76Q12 73 12 68Z" fill="currentColor" stroke="var(--bg)" stroke-width="7" paint-order="stroke"/>' + line("M12 49H84", 3.5, "var(--bg)")

S = dict(E1=E1, E2=E2, E3=E3, C1=C1, C2=C2, C3=C3, D1=D1, D2=D2, O1=O1, O2=O2, O3=O3, T1=T1)
if __name__ == "__main__":
    here = Path(__file__).parent; (here / "svg").mkdir(exist_ok=True)
    cell = ""
    for k, s in S.items():
        g = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">{s}</svg>'
        (here / f"svg/{k}.svg").write_text(g)
        cell += f'<div class="c">{k}<div class="i" style="width:190px">{g}</div><div class="r"><div class="i" style="width:48px">{g}</div><div class="i m" style="width:48px">{g}</div><div class="i" style="width:24px;border-radius:5px">{g}</div></div></div>'
    (here / "bozze.html").write_text('<style>body{margin:16px;width:1240px;display:grid;grid-template-columns:repeat(6,1fr);gap:16px;font:14px sans-serif}.i{--bg:#6A1B3F;--dot:#FF9A6B;background:var(--bg);color:#FFF1F5;border-radius:22%;aspect-ratio:1;display:grid;place-items:center}.i svg{width:64%}.m{--bg:#fff;--dot:#000;color:#000}.r{display:flex;gap:10px;margin-top:8px;align-items:end}</style>' + cell)
