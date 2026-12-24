"""F5: proposte di colore. Ogni coppia deve avere contrasto >= 3:1 (segno e punto sul fondo)."""
def lum(h):
    c = [int(h[i:i+2], 16)/255 for i in (1, 3, 5)]; c = [x/12.92 if x <= .03928 else ((x+.055)/1.055)**2.4 for x in c]
    return .2126*c[0]+.7152*c[1]+.0722*c[2]
def cr(a, b): a, b = sorted((lum(a), lum(b)), reverse=True); return (a+.05)/(b+.05)
# nome: icona (fondo, segno, punto), punto sul chiaro, punto sullo scuro
P = {
 "Corallo": ("#EE5F3C", "#1C1210", "#FFFFFF", "#D9482B", "#FF8264"),
 "Ambra": ("#14181F", "#FFF8EA", "#FFB31A", "#B06F00", "#FFB31A"),
 "Verderame": ("#0B7565", "#FFFFFF", "#FFD45E", "#0B8673", "#2E9A86"),
 "Vinaccia": ("#6A1B3F", "#FFF1F5", "#FF9A6B", "#A32A5C", "#F0709F"),
}
INK, NIGHT = "#0B0F14", "#0B0F14"
if __name__ == "__main__":
    for n, (bg, m, d, l, k) in P.items():
        print(f"{n:10} segno {cr(m,bg):.1f}  punto {cr(d,bg):.1f}  punto/segno {cr(d,m):.1f}  punto su bianco {cr(l,'#FFFFFF'):.1f}  su scuro {cr(k,NIGHT):.1f}")
