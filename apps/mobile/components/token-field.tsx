import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { TextButton } from "@/components/buttons";
import { CardImage } from "@/components/card";
import { ThemedText } from "@/components/themed-text";
import {
  countOf,
  isCreature,
  keyOf,
  mainUse,
  sideOf,
  statsOf,
  summaryOf,
  type Board,
  type Group,
  type State,
} from "@/src/game/tokens";
import { useColors, useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

export const nameOf = (group: Group) =>
  group.isCopy ? t`Copia di ${sideOf(group).name}` : sideOf(group).name;

const signed = (n: number) => (n > 0 ? `+${n}/+${n}` : `−${-n}/−${-n}`);

export function countersOf({ plus, other }: Group): string {
  const parts = [plus !== 0 && signed(plus), other !== 0 && t`altri segnalini: ${other}`];
  return parts.filter(Boolean).join(" · ");
}

/** «2 pronti · 1 nuovo · 3 tappati»; chi non attacca e' solo stappato o tappato. */
export function stateOf(group: Group): string {
  const { ready, fresh, tapped } = group;
  const isTapped = tapped > 0 && (tapped === 1 ? t`1 tappato` : t`${tapped} tappati`);
  if (!isCreature(group)) return isTapped || "";
  return [
    ready > 0 && (ready === 1 ? t`1 pronto` : t`${ready} pronti`),
    fresh > 0 && (fresh === 1 ? t`1 nuovo` : t`${fresh} nuovi`),
    isTapped,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Le tre risposte che servono al tavolo: quanti sono, quanti attaccano, con quanta forza. */
export function TokenSummary({ board }: { board: Board }) {
  const { divider } = useColors();
  const { count, ready, power, isMore } = summaryOf(board);
  return (
    <View style={[styles.summary, { borderColor: divider }]}>
      <Total value={String(count)} label={t`in campo`} />
      <Total value={String(ready)} label={t`pronti`} />
      <Total value={isMore ? `${power}+` : String(power)} label={t`forza pronta`} />
    </View>
  );
}

function Total({ value, label }: { value: string; label: string }) {
  const { muted } = useColors();
  return (
    <View
      accessible
      accessibilityLabel={`${value} ${label}`}
      aria-live="polite"
      style={styles.grow}>
      <ThemedText maxFontSizeMultiplier={1.3} style={styles.total}>
        {value}
      </ThemedText>
      <ThemedText maxFontSizeMultiplier={1.3} style={[styles.small, { color: muted }]}>
        {label}
      </ThemedText>
    </View>
  );
}

type FieldProps = {
  board: Board;
  onOpen: (key: string) => void;
  /** Tappa o consuma un solo token. */
  onUse: (group: Group) => void;
  onStrengthen: () => void;
};

export function TokenField({ board, onOpen, onUse, onStrengthen }: FieldProps) {
  const { muted } = useColors();
  const creatures = board.groups.filter(isCreature);
  const others = board.groups.filter((g) => !isCreature(g));
  const [width, setWidth] = useState(0);
  const cell = (minWidth: number) => {
    const columns = Math.max(1, Math.floor((width + GAP) / (minWidth + GAP)));
    return { width: (width - GAP * (columns - 1)) / columns };
  };
  const rows = (groups: Group[], minWidth: number) => (
    <View style={styles.rows}>
      {width > 0 &&
        groups.map((group) => (
          <View key={keyOf(group)} style={cell(minWidth)}>
            <TokenRow
              group={group}
              onOpen={() => onOpen(keyOf(group))}
              onUse={() => onUse(group)}
            />
          </View>
        ))}
    </View>
  );
  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {!board.groups.length && (
        <ThemedText style={[styles.empty, { color: muted }]}>
          {t`Nessun token in campo. Restano qui finché non inizi una nuova partita.`}
        </ThemedText>
      )}
      {creatures.length > 0 && (
        <>
          <View style={styles.section}>
            <Heading text={t`Creature`} />
            <TextButton label={t`Rinforza tutte`} onPress={onStrengthen} />
          </View>
          {rows(creatures, 300)}
        </>
      )}
      {others.length > 0 && (
        <>
          <View style={[styles.section, styles.others]}>
            <Heading text={creatures.length ? t`Altri` : t`Token`} />
          </View>
          {rows(others, 156)}
        </>
      )}
    </View>
  );
}

const Heading = ({ text }: { text: string }) => {
  const { muted } = useColors();
  return (
    <ThemedText accessibilityRole="header" style={[styles.small, styles.bold, { color: muted }]}>
      {text}
    </ThemedText>
  );
};

function TokenRow(props: { group: Group; onOpen: () => void; onUse: () => void }) {
  const { group, onOpen, onUse } = props;
  const { colors, radius } = useTheme();
  const side = sideOf(group);
  const count = countOf(group);
  const isBig = isCreature(group);
  const use = mainUse(group);
  const name = nameOf(group);
  const state = stateOf(group);
  // Il testo tra parentesi spiega soltanto le parole chiave.
  const text = side.text.replace(/\s*\([^)]*\)/g, "").replace(/\s*\n\s*/g, " · ");
  const detail = [countersOf(group), text].filter(Boolean).join(" · ");
  const label = [`${count} × ${name}`, statsOf(group), detail, state].filter(Boolean).join(", ");
  const small = [styles.small, { color: colors.muted }];
  return (
    <View style={[styles.row, { backgroundColor: colors.container, borderRadius: radius }]}>
      <Pressable
        accessibilityHint={t`Apre segnalini e altre azioni`}
        accessibilityLabel={label}
        accessibilityRole="button"
        onPress={onOpen}
        style={({ pressed }) => [styles.open, pressed && styles.dimmed]}>
        <CardImage imageUrl={side.imageUrl} width={isBig ? 43 : 34} />
        <View style={styles.grow}>
          <ThemedText numberOfLines={2} style={[styles.bold, !isBig && styles.small]}>
            {`${count} × ${name}`}
            {isBig && <ThemedText style={styles.stats}>{`  ${statsOf(group)}`}</ThemedText>}
          </ThemedText>
          {isBig && detail !== "" && (
            <ThemedText numberOfLines={1} style={small}>
              {detail}
            </ThemedText>
          )}
          {state !== "" && (
            <View style={styles.state}>
              {isBig && count <= 5 && <Marks group={group} />}
              <ThemedText numberOfLines={1} style={[small, styles.shrink]}>
                {state}
              </ThemedText>
            </View>
          )}
          {!isBig && state === "" && countersOf(group) !== "" && (
            <ThemedText style={small}>{countersOf(group)}</ThemedText>
          )}
        </View>
      </Pressable>
      {use && (
        <RowAction
          label={use === "tap" ? t`Tappa` : t`Usa`}
          subject={name}
          disabled={group.ready + group.fresh === 0}
          onPress={onUse}
        />
      )}
    </View>
  );
}

function RowAction(props: {
  label: string;
  subject: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { primary } = useColors();
  return (
    <Pressable
      accessibilityLabel={`${props.label}: ${props.subject}`}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.action, (pressed || props.disabled) && styles.dimmed]}>
      <ThemedText
        maxFontSizeMultiplier={1.3}
        style={[styles.small, styles.bold, { color: primary }]}>
        {props.label}
      </ThemedText>
    </Pressable>
  );
}

const STATES: State[] = ["ready", "fresh", "tapped"];

/** Una piccola carta per token: piena, tratteggiata o coricata. Il testo accanto dice lo stesso. */
export function Marks({ group }: { group: Group }) {
  const { primary, muted } = useColors();
  return (
    <View
      accessibilityElementsHidden
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={styles.marks}>
      {STATES.flatMap((state) =>
        Array.from({ length: group[state] }, (_, i) => (
          <View
            key={state + i}
            style={[
              styles.mark,
              { borderColor: primary },
              state === "ready" && { backgroundColor: primary },
              state === "fresh" && styles.fresh,
              state === "tapped" && {
                ...styles.tapped,
                borderColor: muted,
                backgroundColor: muted,
              },
            ]}
          />
        ))
      )}
    </View>
  );
}

const GAP = 8;

const styles = StyleSheet.create({
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
  bold: { fontWeight: "600" },
  small: { fontSize: 14, lineHeight: 18 },
  dimmed: { opacity: 0.5 },
  summary: {
    flexDirection: "row",
    gap: 8,
    borderBottomWidth: 1,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  total: { fontSize: 24, lineHeight: 30, fontWeight: "700" },
  empty: { paddingVertical: 24 },
  section: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
  },
  others: { minHeight: 40 },
  rows: { flexDirection: "row", flexWrap: "wrap", gap: GAP },
  row: { flexDirection: "row", flexGrow: 1, overflow: "hidden" },
  open: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    paddingVertical: 5,
    paddingLeft: 8,
  },
  stats: { fontSize: 19, fontWeight: "700" },
  state: { flexDirection: "row", alignItems: "center", gap: 6 },
  action: { minWidth: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  marks: { flexDirection: "row", alignItems: "center", gap: 4, height: 18 },
  mark: { width: 10, height: 14, borderRadius: 2, borderWidth: 2 },
  fresh: { borderStyle: "dashed" },
  tapped: { width: 14, height: 10 },
});
