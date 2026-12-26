import { StyleSheet, View } from "react-native";

import { Chip } from "@/components/buttons";
import { IconButton } from "@/components/card";
import { ThemedText } from "@/components/themed-text";
import {
  changeCommander,
  changeCounter,
  COUNTERS,
  toggleTitle,
  type Counter,
  type Game,
} from "@/src/game/game";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

const LABELS: Record<Counter, string> = {
  poison: t`Veleno`,
  energy: t`Energia`,
  experience: t`Esperienza`,
};

type Change = (change: (game: Game) => Game) => void;

/** Danni da comandante, segnalini e segni di un giocatore. */
export function GameCounters(props: {
  game: Game;
  index: number;
  onChange: Change;
}) {
  const { game, index, onChange } = props;
  const player = game.players[index];
  return (
    <View style={styles.groups}>
      <View style={styles.group}>
        <ThemedText
          type="defaultSemiBold"
          accessibilityRole="header"
        >{t`Danni da comandante`}</ThemedText>
        {game.players.map(
          (from, i) =>
            i !== index && (
              <Stepper
                key={i}
                label={from.name}
                detail={from.deckName}
                value={player.commander[i]}
                onChange={(by) =>
                  onChange((g) => changeCommander(g, index, i, by))
                }
              />
            ),
        )}
      </View>
      <View style={styles.group}>
        <ThemedText
          type="defaultSemiBold"
          accessibilityRole="header"
        >{t`Segnalini`}</ThemedText>
        {COUNTERS.map((counter) => (
          <Stepper
            key={counter}
            label={LABELS[counter]}
            value={player.counters[counter]}
            onChange={(by) =>
              onChange((g) => changeCounter(g, index, counter, by))
            }
          />
        ))}
        <View style={styles.titles}>
          <Chip
            label={t`Monarca`}
            selected={game.monarch === index}
            onPress={() => onChange((g) => toggleTitle(g, index, "monarch"))}
          />
          <Chip
            label={t`Iniziativa`}
            selected={game.initiative === index}
            onPress={() => onChange((g) => toggleTitle(g, index, "initiative"))}
          />
        </View>
      </View>
    </View>
  );
}

/** `subject`: di chi si parla, per chi usa la lettura dello schermo. */
export function Stepper(props: {
  label: string;
  subject?: string;
  detail?: string;
  value: number;
  onChange: (by: number) => void;
}) {
  const { label, detail, value, onChange } = props;
  const { muted } = useColors();
  const spoken = props.subject ? `${props.subject}, ${label}` : label;
  return (
    <View style={styles.row}>
      <View style={styles.label}>
        <ThemedText numberOfLines={1}>{label}</ThemedText>
        {!!detail && (
          <ThemedText
            numberOfLines={1}
            style={[styles.detail, { color: muted }]}
          >
            {detail}
          </ThemedText>
        )}
      </View>
      <IconButton
        icon="minus"
        label={t`${spoken}: togli 1`}
        onPress={() => onChange(-1)}
      />
      <ThemedText aria-live="polite" style={styles.value}>
        {value}
      </ThemedText>
      <IconButton
        icon="plus"
        label={t`${spoken}: aggiungi 1`}
        onPress={() => onChange(1)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { flexDirection: "row", flexWrap: "wrap", columnGap: 32, rowGap: 20 },
  group: { flexGrow: 1, flexBasis: 280, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 48 },
  label: { flex: 1 },
  detail: { fontSize: 13, lineHeight: 17 },
  value: { minWidth: 36, textAlign: "center", fontSize: 20, fontWeight: "700" },
  titles: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 8 },
});
