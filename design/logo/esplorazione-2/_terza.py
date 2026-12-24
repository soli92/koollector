"""Terzo giro: la grafica della chiocciola con un soggetto che c'entra. Uso: python3 _terza.py <pagina.html>"""
import sys
from pathlib import Path
from _build import F, A, B, line, rot
def card(x, y, w, h, fill=A, r=10): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" {fill}/>'
spiral = "M66 66H31Q25 66 25 60V28Q25 22 31 22H48Q54 22 54 28V48Q54 53 49 53H45Q40 53 40 48V37"
wing = card(11, 6, 53, 70) + line(spiral, 5.5, "var(--bg)")
J = 'stroke="currentColor" stroke-width="3" stroke-linejoin="round"'
# S: spirale. La collezione cresce attorno alla prima carta.
S1 = card(16, 3, 64, 90, F, 12) + line("M82 79H36Q29 79 29 72V24Q29 17 36 17H60Q67 17 67 24V60Q67 66 61 66H48", 6, "var(--bg)") + card(41.5, 30, 13, 23, A, 3.5)
S2 = rot(-9, S1)
S3 = line("M74 90H26Q14 90 14 78V18Q14 6 26 6H70Q82 6 82 18V62Q82 72 72 72H44Q33 72 33 61V34", 11) + card(46, 24, 21, 31, A, 4)
# D: drago seduto; l'ala, o il tesoro, e' la carta.
stack = f'stroke="var(--bg)" stroke-width="8" stroke-linejoin="round" paint-order="stroke"'
neck = "M2 74Q6 83 18 83H56Q66 83 66 72V46Q66 38 61 32L52 14Q63 17 69 23L70 11Q77 16 80 25L93 34Q96 37 94 41L92 45Q90 48 86 47L80 46V70Q80 93 58 93H20Q2 93 2 74Z"
D3 = rot(-9, wing, 37, 42) + f'<path d="{neck}" {F} {stack}/>' + f'<circle cx="77" cy="34" r="2.600" {B}/>'
D4 = rot(-9, card(9, 8, 48, 66) , 37, 42) + f'<path d="{neck}" {F} {stack}/>' + f'<circle cx="77" cy="34" r="2.600" {B}/>'
wingc = "M10 16Q9 8 17 8H48Q56 8 56 16V74Q50 66 43.500 74Q37 66 30.500 74Q24 66 17 74Q10 70 10 62Z"
D5 = rot(-9, f'<path d="{wingc}" {A}/>' + line("M43.500 62V24M30.500 62V24", 4.5, "var(--bg)"), 37, 42) + f'<path d="{neck}" {F} {stack}/>' + f'<circle cx="77" cy="34" r="2.600" {B}/>'
# T: scrigno.
chest = f'<path d="M6 54H90V82Q90 92 80 92H16Q6 92 6 82Z" fill="currentColor" stroke="var(--bg)" stroke-width="7" paint-order="stroke"/><path d="M41 54H55V64Q55 69 48 69Q41 69 41 64Z" {B}/>'
T2 = rot(-9, f'<g transform="translate(13 -3)">{wing}</g>', 48, 40) + chest
T3 = f'<path d="M6 46V34Q6 8 32 8H64Q90 8 90 34V46Z" {F}/>' + f'<path d="M6 53H90V82Q90 92 80 92H16Q6 92 6 82Z" {F}/>' + f'<rect x="32" y="26" width="32" height="46" rx="7" {A} stroke="var(--bg)" stroke-width="7" paint-order="stroke"/>'
# Drago ridisegnato: corna indietro, muso lungo, coda a punta di freccia.
dr = "M7 78Q14 83 24 83H54Q64 83 64 73V50Q64 41 60 35L45 20Q57 20 64 24L56 6Q70 11 77 24L92 30L96 35Q97 40 93 43L78 47V71Q78 93 56 93H22Q8 93 3 84L-3 88L-2 68L15 75Z"
D6 = '<g transform="translate(3 1) scale(.95)">' + rot(-9, f'<g transform="translate(5 2) scale(.94)">{wing}</g>', 37, 42) + f'<path d="{dr}" {F} {stack}/><path d="M71 31L79 33L73 36Z" {B}/></g>'
# Scrigno rifinito: coperchio appena piu' largo; T5 inclinato con carta a spirale.
def scrigno(lock): return f'<path d="M3 45V34Q3 7 31 7H65Q93 7 93 34V45Z" {F}/><path d="M7 53H89V80Q89 91 78 91H18Q7 91 7 80Z" {F}/>' + lock
lk = f'<rect x="31" y="24" width="34" height="48" rx="8" {A} stroke="var(--bg)" stroke-width="8" paint-order="stroke"/>'
T4 = scrigno(lk)
T5 = scrigno(rot(-9, lk, 48, 48))
T6 = scrigno(lk + line("M48 40V52", 6, "var(--bg)"))
S = dict(T4=T4, T5=T5, T6=T6, D6=D6, S2=S2)
if __name__ == "__main__":
    cell = ""
    for k, s in S.items():
        g = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">{s}</svg>'
        (Path(__file__).parent / f"svg/{k}.svg").write_text(g)
        cell += f'<div>{k}<div class="i" style="width:270px">{g}</div><div class="r"><div class="i" style="width:48px">{g}</div><div class="i m" style="width:48px">{g}</div><div class="i" style="width:24px">{g}</div></div></div>'
    Path(sys.argv[1]).write_text('<style>body{margin:16px;display:grid;grid-template-columns:repeat(4,1fr);gap:16px;align-content:start;font:14px sans-serif}.i{--bg:#6A1B3F;--dot:#FF9A6B;background:var(--bg);color:#FFF1F5;border-radius:22%;aspect-ratio:1;display:grid;place-items:center}.i svg{width:64%;overflow:visible}.m{--bg:#fff;--dot:#000;color:#000}.r{display:flex;gap:10px;margin-top:8px}</style>' + cell)
