import AntDesign from "@expo/vector-icons/AntDesign";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { SectionProps } from "@/components/deck-details";
import { DeckText } from "@/components/deck-text";
import { ThemedText } from "@/components/themed-text";
import { marksOf } from "@/src/decks/deckView";
import { useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** «Come sta il mazzo»: bracket, punti di forza e debolezze, voti della rubrica, limiti dei giudizi. */
export function DeckJudgement({ deck, onOpen }: SectionProps) {
  const { colors, radius } = useTheme();
  const { bracket, gc, pro, contro, limiti } = deck;
  return (
    <View style={styles.all}>
      {bracket && (
        <DeckText
          deck={deck}
          onOpen={onOpen}
          text={`Bracket ${bracket.valore} ${bracket.nota}. Game Changer: ${gc?.length ? gc.join(", ") : t`nessuno`}.`}
        />
      )}
      <Points title={t`Punti di forza`} points={pro} deck={deck} onOpen={onOpen} />
      <Points title={t`Debolezze`} points={contro} deck={deck} onOpen={onOpen} />
      {marksOf(deck).map(({ name, marks }) => (
        <View
          key={name}
          style={[styles.marks, { borderColor: colors.outline, borderRadius: Math.min(radius, 20) }]}>
          <ThemedText type="subtitle" accessibilityRole="header">
            {name} ({marks.length})
          </ThemedText>
          {marks.map((m) => (
            <View key={m.voce}>
              <ThemedText type="defaultSemiBold">{m.voce}</ThemedText>
              <DeckText deck={deck} onOpen={onOpen} text={m.nota} />
            </View>
          ))}
        </View>
      ))}
      {!!limiti && <ThemedText style={[styles.small, { color: colors.muted }]}>{limiti}</ThemedText>}
    </View>
  );
}

/** Elenco puntato con un titolo. Senza voci non si mostra. */
export function Points({ title, points, ...rest }: SectionProps & { title: string; points?: string[] }) {
  if (!points?.length) return null;
  return (
    <View style={styles.points}>
      <ThemedText type="defaultSemiBold" accessibilityRole="header">
        {title}
      </ThemedText>
      {points.map((text) => (
        <View key={text} style={styles.point}>
          <ThemedText accessible={false}>•</ThemedText>
          <DeckText {...rest} text={text} style={styles.grow} />
        </View>
      ))}
    </View>
  );
}

type Work = NonNullable<SectionProps["deck"]["lavori"]>[number];

/** «Su cosa lavorare»: aperti i lavori importanti, gli altri si aprono toccandoli. */
export const DeckWork = ({ deck, onOpen }: SectionProps) => (
  <View>
    {deck.lavori?.map((work, i) => <WorkItem key={i} work={work} deck={deck} onOpen={onOpen} />)}
  </View>
);

function WorkItem({ work, ...rest }: SectionProps & { work: Work }) {
  const { colors } = useTheme();
  const { priorita, titolo, testo } = work;
  const [isOpen, setIsOpen] = useState(priorita === "ALTA");
  const tone =
    priorita === "ALTA" ? colors.error : priorita === "MEDIA" ? colors.primary : colors.muted;
  return (
    <View style={[styles.work, { borderColor: colors.divider }]}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={isOpen}
        onPress={() => setIsOpen(!isOpen)}
        style={({ pressed }) => [styles.head, pressed && styles.dimmed]}>
        <View style={styles.grow}>
          <ThemedText style={[styles.small, { color: tone, fontWeight: "600" }]}>
            {PRIORITY[priorita] ?? priorita}
          </ThemedText>
          {/* «D2 · Terre lente»: il codice della rubrica qui non dice nulla. */}
          <ThemedText type="defaultSemiBold">{titolo.replace(/^D\d+ · /, "")}</ThemedText>
        </View>
        <AntDesign name={isOpen ? "up" : "down"} size={16} color={colors.text} />
      </Pressable>
      {isOpen && <DeckText {...rest} text={testo} />}
    </View>
  );
}

const PRIORITY: Record<string, string> = {
  ALTA: t`Priorità alta`,
  MEDIA: t`Priorità media`,
  BASSA: t`Priorità bassa`,
};

const styles = StyleSheet.create({
  all: { gap: 16, paddingBottom: 12, maxWidth: 760 },
  grow: { flex: 1 },
  small: { fontSize: 14, lineHeight: 20 },
  points: { gap: 6 },
  point: { flexDirection: "row", gap: 10 },
  marks: { borderWidth: 1, padding: 16, gap: 12 },
  work: { borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: 12, maxWidth: 760 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingTop: 8 },
  dimmed: { opacity: 0.5 },
});
