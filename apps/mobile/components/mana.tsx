import { Image, StyleSheet, View, type TextStyle } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { t } from "@/src/i18n/t";

// Simboli di Scryfall. Mancano quelli senza fondo ({P}, {PW}, {CHAOS}, {TK}), invisibili sui temi
// scuri: restano scritti come nel testo della carta.
const SYMBOLS: Record<string, number> = {
  W: require("@/assets/images/mana/w.png"),
  U: require("@/assets/images/mana/u.png"),
  B: require("@/assets/images/mana/b.png"),
  R: require("@/assets/images/mana/r.png"),
  G: require("@/assets/images/mana/g.png"),
  T: require("@/assets/images/mana/t.png"),
  Q: require("@/assets/images/mana/q.png"),
  E: require("@/assets/images/mana/e.png"),
  X: require("@/assets/images/mana/x.png"),
  0: require("@/assets/images/mana/0.png"),
  1: require("@/assets/images/mana/1.png"),
  2: require("@/assets/images/mana/2.png"),
  3: require("@/assets/images/mana/3.png"),
  4: require("@/assets/images/mana/4.png"),
  5: require("@/assets/images/mana/5.png"),
  6: require("@/assets/images/mana/6.png"),
  7: require("@/assets/images/mana/7.png"),
  8: require("@/assets/images/mana/8.png"),
  9: require("@/assets/images/mana/9.png"),
  10: require("@/assets/images/mana/10.png"),
  11: require("@/assets/images/mana/11.png"),
  12: require("@/assets/images/mana/12.png"),
  13: require("@/assets/images/mana/13.png"),
  14: require("@/assets/images/mana/14.png"),
  15: require("@/assets/images/mana/15.png"),
  16: require("@/assets/images/mana/16.png"),
  17: require("@/assets/images/mana/17.png"),
  18: require("@/assets/images/mana/18.png"),
  19: require("@/assets/images/mana/19.png"),
  20: require("@/assets/images/mana/20.png"),
  "W/U": require("@/assets/images/mana/wu.png"),
  "W/B": require("@/assets/images/mana/wb.png"),
  "B/R": require("@/assets/images/mana/br.png"),
  "B/G": require("@/assets/images/mana/bg.png"),
  "U/B": require("@/assets/images/mana/ub.png"),
  "U/R": require("@/assets/images/mana/ur.png"),
  "R/G": require("@/assets/images/mana/rg.png"),
  "R/W": require("@/assets/images/mana/rw.png"),
  "G/W": require("@/assets/images/mana/gw.png"),
  "G/U": require("@/assets/images/mana/gu.png"),
  "B/G/P": require("@/assets/images/mana/bgp.png"),
  "B/R/P": require("@/assets/images/mana/brp.png"),
  "G/U/P": require("@/assets/images/mana/gup.png"),
  "G/W/P": require("@/assets/images/mana/gwp.png"),
  "R/G/P": require("@/assets/images/mana/rgp.png"),
  "R/W/P": require("@/assets/images/mana/rwp.png"),
  "U/B/P": require("@/assets/images/mana/ubp.png"),
  "U/R/P": require("@/assets/images/mana/urp.png"),
  "W/B/P": require("@/assets/images/mana/wbp.png"),
  "W/U/P": require("@/assets/images/mana/wup.png"),
  "C/W": require("@/assets/images/mana/cw.png"),
  "C/U": require("@/assets/images/mana/cu.png"),
  "C/B": require("@/assets/images/mana/cb.png"),
  "C/R": require("@/assets/images/mana/cr.png"),
  "C/G": require("@/assets/images/mana/cg.png"),
  "2/W": require("@/assets/images/mana/2w.png"),
  "2/U": require("@/assets/images/mana/2u.png"),
  "2/B": require("@/assets/images/mana/2b.png"),
  "2/R": require("@/assets/images/mana/2r.png"),
  "2/G": require("@/assets/images/mana/2g.png"),
  H: require("@/assets/images/mana/h.png"),
  "W/P": require("@/assets/images/mana/wp.png"),
  "U/P": require("@/assets/images/mana/up.png"),
  "B/P": require("@/assets/images/mana/bp.png"),
  "R/P": require("@/assets/images/mana/rp.png"),
  "G/P": require("@/assets/images/mana/gp.png"),
  C: require("@/assets/images/mana/c.png"),
  S: require("@/assets/images/mana/s.png"),
};

const NAMES: Record<string, string> = {
  W: "bianco",
  U: t`blu`,
  B: t`nero`,
  R: t`rosso`,
  G: t`verde`,
  C: t`incolore`,
  S: t`neve`,
  T: t`tappa`,
  Q: t`stappa`,
  E: t`energia`,
  P: "Phyrexia",
};

const TOKEN = /\{([^{}]+)\}/;

/** Per i lettori di schermo: «{2}{R/G}» diventa «2, rosso o verde». */
export const spoken = (text: string) =>
  text.replace(/\}\{/g, "}, {").replace(new RegExp(TOKEN, "g"), (_, symbol: string) =>
    symbol
      .split("/")
      .map((s) => NAMES[s] ?? s)
      .join(` ${t`o`} `)
  );

/** Costo di mana su una riga: «{2}{R}». */
export function ManaCost(props: { cost: string; size?: number; label?: string }) {
  const { cost, size = 20, label = t`Costo` } = props;
  if (!cost) return null;
  return (
    <View accessible accessibilityLabel={`${label}: ${spoken(cost)}`} style={styles.cost}>
      {cost
        .split(TOKEN)
        .map((part, i) =>
          i % 2 ? (
            <Symbol key={i} name={part} size={size} />
          ) : (
            part && <ThemedText key={i}>{part}</ThemedText>
          )
        )}
    </View>
  );
}

/** Testo di una carta, con i simboli al posto di «{T}» e simili. */
export function ManaText({ text, style }: { text: string; style?: TextStyle }) {
  return (
    <ThemedText accessibilityLabel={spoken(text)} style={style}>
      {text
        .split(TOKEN)
        .map((part, i) => (i % 2 ? <Symbol key={i} name={part} size={16} /> : part))}
    </ThemedText>
  );
}

export function Symbol({ name, size }: { name: string; size: number }) {
  const source = SYMBOLS[name];
  if (!source) return <ThemedText>{`{${name}}`}</ThemedText>;
  return <Image source={source} style={{ width: size, height: size }} accessible={false} />;
}

const styles = StyleSheet.create({
  cost: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 2 },
});
