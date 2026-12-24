"""Finaliste della seconda esplorazione, piu' la pagina di confronto. Uso: python3 finaliste.py <pagina.html>"""
import sys
from pathlib import Path
from _build import F, A, B, line, rot
here = Path(__file__).parent

# Occhiali: la carta «kool».
lens = "M7 30H89V40Q86 41 85 45Q82 61 67 61H63Q52 61 49.500 47Q48 44 46.500 47Q44 61 33 61H29Q14 61 11 45Q10 41 7 40Z"
def kool(smile):
    s = f'<rect x="15" y="2" width="66" height="92" rx="11" {F}/><path d="{lens}" fill="var(--bg)" stroke="var(--bg)" stroke-width="8" stroke-linejoin="round"/><path d="{lens}" {A} stroke="var(--dot)" stroke-width="2" stroke-linejoin="round"/>'
    g = rot(-8, s + (line("M41 77Q51 82 60 73", 5, "var(--bg)") if smile else ""))
    return f'<g transform="translate(48 48) scale(.92) translate(-48 -48)">{g}</g>'
# Chiocciola: la casa e' una carta con la spirale.
snail_body = f'<path d="M2 92Q2 83 12 83H58Q69 83 69 72V60Q69 46 81 46Q93 46 93 60V68Q93 92 69 92Z" {F}/>' + line("M77 49L72 34M86 49L91 34", 5.5)
def snail(small=False):
    sp = "M66 66H31Q25 66 25 60V28Q25 22 31 22H48Q54 22 54 28V48Q54 53 49 53H45Q40 53 40 48V37" if not small else "M66 63H34Q28 63 28 57V31Q28 25 34 25H44Q50 25 50 31V46"
    return snail_body + rot(-9, f'<rect x="11" y="6" width="53" height="70" rx="10" {A}/>' + line(sp, 5.5 if not small else 8, "var(--bg)"), 37, 42)
# Mazzo legato: due carte tenute insieme da un elastico.
def bundle():
    c = lambda x, k="", h=80: f'<rect x="{x}" y="6" width="54" height="{h}" rx="9" {F}{k}/>'
    return rot(13, c(24, h=56)) + rot(-7, c(19, ' stroke="var(--bg)" stroke-width="7" paint-order="stroke"')) + rot(-7, f'<rect x="8" y="47" width="80" height="19" {B}/><rect x="10" y="51" width="76" height="11" rx="5.500" {A}/>')
S = {"occhiali": kool(True), "occhiali-24": kool(False), "chiocciola": snail(), "chiocciola-24": snail(True), "mazzo": bundle(), "mazzo-24": bundle()}
def svg(k): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" aria-hidden="true">{S[k]}</svg>'
for k in S: (here / f"svg/F-{k}.svg").write_text(svg(k))

word = (here / "../master/svg/wordmark.svg").read_text()
T = [("occhiali", "La carta kool", "Una carta con gli occhiali da sole. Gioca con «Kool» nel nome, ha un carattere e si ricorda dopo un’occhiata.",
      "Più scherzosa di «ordinato e affidabile». Le basta una faccia: non serve sapere cos’è Magic.", "Nessuna app con un segno simile tra quelle guardate."),
     ("chiocciola", "La chiocciola", "Porta la casa sulla schiena, e la casa è una carta. Dice «la tua collezione, sempre con te».",
      "Qualcuno può leggerla come «lenta». Sotto i 24 px la spirale si semplifica.", "Un’app di posta, Mailbox Clubs, ha una chiocciola che porta lettere: settore diverso, disegno diverso."),
     ("mazzo", "Il mazzo legato", "Due carte strette da un elastico, come si tenevano da ragazzi. La più ordinata delle tre.",
      "È anche la meno particolare: le carte sovrapposte sono comuni tra le app del settore.", "Molte app mostrano due o tre carte, nessuna con l’elastico.")]
sec = ""
for i, (k, n, idea, risk, prior) in enumerate(T):
    lock = f'<div class="lock"><div class="mk">{svg(k)}</div><div class="wd">{word}</div></div>'
    sec += f'''<section><div class="in"><h2>{"ABC"[i]}. {n}</h2><p>{idea}</p><div class="row"><div class="icons"><div class="ic v">{svg(k)}</div><div class="small"><div class="ic v s">{svg(k)}</div><div class="ic v s r">{svg(k)}</div><div class="ic v t">{svg(k+"-24")}</div></div></div><div class="pan li">{lock}</div><div class="pan da">{lock}</div><div class="pan mo"><div class="mk">{svg(k)}</div></div></div><dl><dt>Rischio</dt><dd>{risk}</dd><dt>Segni simili</dt><dd>{prior}</dd></dl></div></section>'''
html = f'''<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Proposte logo Koollector</title><meta name="claude:search" content="Tre nuovi segni per il logo dell'app Koollector: carta con occhiali da sole, chiocciola e mazzo legato.">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&display=swap"><style>:root{{color-scheme:light dark;--page:light-dark(#f4f4f2,#1b1d20);--ink:light-dark(#0b0f14,#fff)}}:root[data-theme=light]{{color-scheme:light}}:root[data-theme=dark]{{color-scheme:dark}}
*{{box-sizing:border-box;min-width:0}}body{{margin:0;background:var(--page);color:var(--ink);font:17px/1.5 "DM Sans",system-ui,sans-serif;overflow-x:clip}}.in{{max-width:1100px;margin:auto;padding:32px 20px}}h1{{font-size:clamp(32px,6vw,48px);line-height:1.05;margin:0 0 12px}}h2{{font-size:28px;line-height:1.1;margin:0 0 6px}}p{{margin:0 0 18px;max-width:64ch}}svg{{display:block;overflow:visible;width:100%;height:auto}}
.row{{display:grid;grid-template-columns:auto 1fr 1fr 130px;gap:20px;align-items:stretch}}.icons{{display:flex;gap:16px}}.ic{{width:176px;height:176px;border-radius:22%;display:grid;place-items:center;background:var(--bg)}}.ic svg{{width:62%}}.v{{--bg:#6A1B3F;--dot:#FF9A6B;color:#FFF1F5}}.s{{width:52px;height:52px}}.t{{width:24px;height:24px}}.t svg{{width:74%}}.r{{border-radius:50%}}.small{{display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center}}.pan{{border-radius:16px;padding:22px;display:grid;align-items:center;background:var(--bg)}}.li{{--bg:#fff;--dot:#A32A5C;color:#0B0F14}}.da{{--bg:#0B0F14;--dot:#F0709F;color:#fff}}.mo{{--bg:#fff;--dot:#000;color:#000}}.lock{{display:grid;grid-template-columns:56px 1fr;gap:12px;align-items:center}}
dl{{display:grid;grid-template-columns:max-content 1fr;gap:4px 16px;margin:18px 0 0;max-width:80ch}}dt{{font-weight:700}}dd{{margin:0}}
@media(max-width:820px){{.row{{grid-template-columns:1fr}}.mo .mk{{width:90px}}.lock{{max-width:320px}}dl{{grid-template-columns:1fr}}dd{{margin-bottom:8px}}}}</style></head><body><header class="in"><h1>Il logo di Koollector: tre segni nuovi</h1><p>Niente K, niente doppia «o», niente pagina a nove tasche. Il colore resta Vinaccia. Per ognuno vedi l’icona in tre misure, il logo su chiaro e su scuro e la versione in solo nero.</p></header><main>{sec}</main><footer class="in"><p>I segni simili sono stati cercati a occhio tra circa 350 icone dell’App Store e sul web. I registri dei marchi restano da consultare.</p></footer></body></html>'''
Path(sys.argv[1]).write_text(html)
