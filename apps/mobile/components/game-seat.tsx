import AntDesign from "@expo/vector-icons/AntDesign";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { defeat, ME, type Game } from "@/src/game/game";
import { useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Cio' che il tavolo deve sapere di un giocatore, oltre ai punti vita. */
export function notesOf(game: Game, index: number): string[] {
  const player = game.players[index];
  const { poison, energy, experience } = player.counters;
  const worst = Math.max(...player.commander);
  return [
    game.monarch === index && t`Monarca`,
    game.initiative === index && t`Iniziativa`,
    worst > 0 && t`Comandante ${worst}`,
    poison > 0 && t`Veleno ${poison}`,
    energy > 0 && t`Energia ${energy}`,
    experience > 0 && t`Esperienza ${experience}`,
  ].filter((note) => note !== false);
}

/** Avviso di sconfitta, o null. */
export function defeatOf(game: Game, index: number): string | null {
  switch (defeat(game.players[index])) {
    case "commander":
      return t`Sconfitta: 21 danni da un comandante`;
    case "poison":
      return t`Sconfitta: 10 segnalini veleno`;
    case "life":
      return t`Sconfitta: nessun punto vita`;
    default:
      return null;
  }
}

/** Riepilogo dei token in campo; toccandolo si aprono. */
export type SeatTokens = { count: number; power: number; onOpen: () => void };

type SeatProps = {
  game: Game;
  index: number;
  width: number;
  height: number;
  onLife: (by: number) => void;
  /** Assente: i segnalini sono gia' nella pagina. */
  onOpen?: () => void;
  tokens?: SeatTokens;
};

/** Riquadro di un giocatore: a sinistra si tolgono punti vita, a destra si aggiungono. */
export function GameSeat({ game, index, width, height, onLife, onOpen, tokens }: SeatProps) {
  const { colors, radius } = useTheme();
  const player = game.players[index];
  const [recent, change] = useRecent(onLife);
  const isMine = index === ME;
  const color = isMine ? colors.onSelected : colors.text;
  const size = Math.min(height * 0.4, width * 0.3, 140);
  const lost = defeatOf(game, index);
  const notes = notesOf(game, index);
  return (
    <View
      style={[
        styles.seat,
        {
          borderRadius: radius,
          backgroundColor: isMine ? colors.selected : colors.container,
        },
      ]}>
      <View style={styles.life} pointerEvents="none">
        <ThemedText
          accessibilityLabel={t`${player.name}: ${player.life} punti vita`}
          aria-live="polite"
          maxFontSizeMultiplier={1}
          style={{
            color,
            fontSize: size,
            lineHeight: size * 1.2,
            fontWeight: "700",
          }}>
          {player.life}
        </ThemedText>
      </View>
      <View style={styles.halves}>
        <Half
          label={t`${player.name}: togli un punto vita`}
          sign={-1}
          color={color}
          onChange={change}
        />
        <Half
          label={t`${player.name}: aggiungi un punto vita`}
          sign={1}
          color={color}
          onChange={change}
        />
      </View>
      {recent !== 0 && (
        <View style={[styles.recent, { marginTop: size * 0.55 }]} pointerEvents="none">
          <ThemedText maxFontSizeMultiplier={1} style={{ color, fontWeight: "600" }}>
            {recent > 0 ? `+${recent}` : `−${-recent}`}
          </ThemedText>
        </View>
      )}
      {onOpen && (
        <Pressable
          accessibilityLabel={t`${player.name}: danni e segnalini`}
          accessibilityRole="button"
          onPress={onOpen}
          style={({ pressed }) => [styles.name, pressed && styles.dimmed]}>
          <ThemedText
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
            style={[styles.nameText, { color }]}>
            {player.name}
          </ThemedText>
          <AntDesign name="ellipsis" size={20} color={color} />
        </Pressable>
      )}
      <View style={styles.bottom} pointerEvents="box-none">
        {(lost || notes.length > 0) && (
          <View pointerEvents="none">
            <ThemedText
              maxFontSizeMultiplier={1.2}
              numberOfLines={2}
              style={[styles.note, { color, fontWeight: lost ? "700" : "400" }]}>
              {lost ?? notes.join(" · ")}
            </ThemedText>
          </View>
        )}
        {tokens && (
          <Pressable
            accessibilityHint={t`Apre i tuoi token`}
            accessibilityRole="button"
            onPress={tokens.onOpen}
            style={({ pressed }) => [styles.tokens, pressed && styles.dimmed]}>
            <ThemedText
              maxFontSizeMultiplier={1.2}
              numberOfLines={2}
              style={[styles.note, styles.nameText, { color }]}>
              {tokens.power > 0
                ? t`${tokens.count} token · forza ${tokens.power}`
                : t`${tokens.count} token`}
            </ThemedText>
            <AntDesign name="right" size={12} color={color} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

function Half(props: {
  label: string;
  sign: 1 | -1;
  color: string;
  onChange: (by: number) => void;
}) {
  const { sign } = props;
  return (
    <Pressable
      accessibilityHint={t`Tieni premuto per 10`}
      accessibilityLabel={props.label}
      accessibilityRole="button"
      onLongPress={() => props.onChange(sign * 10)}
      onPress={() => props.onChange(sign)}
      style={({ pressed }) => [
        styles.half,
        { alignItems: sign < 0 ? "flex-start" : "flex-end" },
        pressed && styles.dimmed,
      ]}>
      <AntDesign name={sign < 0 ? "minus" : "plus"} size={24} color={props.color} />
    </Pressable>
  );
}

/** Quanto si e' tolto o aggiunto negli ultimi tocchi: aiuta a contare un attacco grosso. */
function useRecent(onChange: (by: number) => void) {
  const [recent, setRecent] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (by: number) => {
    onChange(by);
    setRecent((sum) => sum + by);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setRecent(0), 2000);
  };
  return [recent, change] as const;
}

const FILL = {
  position: "absolute",
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
} as const;

const styles = StyleSheet.create({
  seat: { flex: 1, overflow: "hidden" },
  life: { ...FILL, alignItems: "center", justifyContent: "center" },
  halves: { ...FILL, flexDirection: "row" },
  half: { flex: 1, justifyContent: "center", paddingHorizontal: 16 },
  recent: { ...FILL, top: "50%", alignItems: "center" },
  name: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "90%",
    minHeight: 44,
    paddingHorizontal: 16,
  },
  nameText: { flexShrink: 1, fontWeight: "600" },
  bottom: { position: "absolute", right: 8, bottom: 0, left: 8, paddingBottom: 8 },
  tokens: {
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    minWidth: 44,
    maxWidth: "100%",
    marginBottom: -8,
    paddingHorizontal: 4,
  },
  note: { fontSize: 13, lineHeight: 17, textAlign: "center" },
  dimmed: { opacity: 0.5 },
});
