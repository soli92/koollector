"""Finaliste del quarto giro e pagina di confronto. Uso: python3 pagina-4.py <pagina.html>"""
import sys
from pathlib import Path
from _build import F, A, B, line, rot
from _quarta import S as R
here = Path(__file__).parent

S = {}
def svg(k): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" aria-hidden="true">{S[k]}</svg>'
word = (here / "../master/svg/wordmark.svg").read_text()
T = [("H2", "Sveglio", "Il drago si arrotola attorno alla sua carta e tiene d’occhio chi arriva. È la versione più pulita.",
      "È un drago più orientale che da castello: niente ali. Qualcuno può vederci un glifo azteco.", ""),
     ("H3", "Con la cresta", "Lo stesso drago, con tre punte sulla schiena. Si capisce ancora prima che è un drago.",
      "Le punte rompono la forma della carta e molto in piccolo diventano un bordo mosso.", ""),
     ("H4", "Che dorme", "Dorme con la testa appoggiata al suo tesoro. È il più tenero: un draghetto più che un drago.",
      "Meno sorveglianza e più riposo. In piccolo le corna si confondono con la spirale.", "")]
S.update(R)
sec = ""
for i, (k, n, idea, risk, prior) in enumerate(T):
    lock = f'<div class="lock"><div class="mk">{svg(k)}</div><div class="wd">{word}</div></div>'
    sec += f'''<section><div class="in"><h2>{"ABC"[i]}. {n}</h2><p>{idea}</p><div class="row"><div class="icons"><div class="ic v">{svg(k)}</div><div class="small"><div class="ic v s">{svg(k)}</div><div class="ic v s r">{svg(k)}</div><div class="ic v t">{svg(k)}</div></div></div><div class="pan li">{lock}</div><div class="pan da">{lock}</div><div class="pan mo"><div class="mk">{svg(k)}</div></div></div><dl><dt>Rischio</dt><dd>{risk}</dd></dl></div></section>'''
html = f'''<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Proposte logo Koollector</title><meta name="claude:search" content="Il drago-spirale, segno per il logo dell'app Koollector, in tre versioni: sveglio, con la cresta e che dorme.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap"><style>:root{{color-scheme:light dark;--page:light-dark(#f4f4f2,#1b1d20);--ink:light-dark(#0b0f14,#fff)}}:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}body{{margin:0;background:var(--page);color:var(--ink);font:17px/1.5 "DM Sans",system-ui,sans-serif;overflow-x:clip}}.in{{max-width:1100px;margin:auto;padding:32px 20px}}h1{{font-size:clamp(32px,6vw,48px);line-height:1.05;margin:0 0 12px}}h2{{font-size:28px;line-height:1.1;margin:0 0 6px}}p{{margin:0 0 18px;max-width:64ch}}svg{{display:block;overflow:visible;width:100%;height:auto}}
.row{{display:grid;grid-template-columns:auto 1fr 1fr 130px;gap:20px;align-items:stretch}}.icons{{display:flex;gap:16px}}.ic{{width:176px;height:176px;border-radius:22%;display:grid;place-items:center;background:var(--bg)}}.ic svg{{width:62%}}.v{{--bg:#6A1B3F;--dot:#FF9A6B;color:#FFF1F5}}.s{{width:52px;height:52px}}.t{{width:24px;height:24px}}.t svg{{width:74%}}.r{{border-radius:50%}}.small{{display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center}}.pan{{border-radius:16px;padding:22px;display:grid;align-items:center;background:var(--bg)}}.li{{--bg:#fff;--dot:#A32A5C;color:#0B0F14}}.da{{--bg:#0B0F14;--dot:#F0709F;color:#fff}}.mo{{--bg:#fff;--dot:#000;color:#000}}.lock{{display:grid;grid-template-columns:56px 1fr;gap:12px;align-items:center}}
dl{{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:18px 0 0;max-width:80ch}}dt{{font-weight:700}}dd{{margin:0}}
@media(max-width:820px){{.row{{grid-template-columns:1fr}}.mo .mk{{width:90px}}.lock{{max-width:320px}}dl{{grid-template-columns:1fr}}dd{{margin-bottom:8px}}}}</style></head><body><header class="in"><h1>Il logo di Koollector: il drago-spirale</h1><p>Il drago e la carta a spirale sono diventati un segno solo: il corpo del drago è la spirale, e al centro c’è la carta che custodisce. Sotto trovi tre versioni della stessa idea. Il colore resta Vinaccia.</p></header><main>{sec}</main><footer class="in"><p>Segni simili: tra circa 600 icone dell’App Store nessuna ha un drago a spirale. Dragon Shield, marca di accessori per carte, usa il drago nel nome. I registri dei marchi restano da consultare.</p></footer></body></html>'''
Path(sys.argv[1]).write_text(html)
