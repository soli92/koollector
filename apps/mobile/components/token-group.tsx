import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Chip, TextButton } from "@/components/buttons";
import { CardImage } from "@/components/card";
import { Stepper } from "@/components/game-counters";
import { ThemedText } from "@/components/themed-text";
import { sideOf, statsOf, type Group } from "@/src/game/tokens";
import { useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

type Props = {
  group: Group;
  onChange: (part: Partial<Group>) => void;
  onSplit: () => void;
};

/** Token uguali in campo, con quantita', tappati e segnalini. */
export function TokenGroup({ group, onChange, onSplit }: Props) {
  const { colors, radius } = useTheme();
  const [showMore, setShowMore] = useState(false);
  const side = sideOf(group);
  const stats = statsOf(group);
  const { count, tapped, plus, other } = group;
  const counters = [
    plus !== 0 && `${plus > 0 ? `+${plus}/+${plus}` : `−${-plus}/−${-plus}`}`,
    other > 0 && `${other} ●`,
  ].filter(Boolean);
  return (
    <View
      style={[
        styles.box,
        { backgroundColor: colors.container, borderRadius: radius },
      ]}
    >
      <View style={styles.top}>
        <CardImage imageUrl={side.imageUrl} width={104} />
        <View style={styles.grow}>
          <ThemedText type="defaultSemiBold">
            {`${count} × ${group.isCopy ? t`Copia di ${side.name}` : side.name}`}
          </ThemedText>
          {stats !== "" && (
            <ThemedText style={styles.stats}>
              {[stats, ...counters].join("  ")}
            </ThemedText>
          )}
          <ThemedText style={[styles.small, { color: colors.muted }]}>
            {side.typeLine}
          </ThemedText>
          {side.text !== "" && (
            <ThemedText style={styles.small}>{side.text}</ThemedText>
          )}
        </View>
      </View>
      <Stepper
        label={t`Quantità`}
        subject={side.name}
        value={count}
        onChange={(by) => onChange({ count: count + by })}
      />
      <Stepper
        label={t`Tappati`}
        subject={side.name}
        value={tapped}
        onChange={(by) => onChange({ tapped: tapped + by })}
      />
      {showMore && (
        <>
          <Stepper
            label={t`+1/+1 su ognuno`}
            subject={side.name}
            value={plus}
            onChange={(by) => onChange({ plus: plus + by })}
          />
          <Stepper
            label={t`Altri su ognuno`}
            subject={side.name}
            value={other}
            onChange={(by) => onChange({ other: other + by })}
          />
        </>
      )}
      <View style={styles.actions}>
        <Chip
          label={t`Segnalini e altro`}
          spoken={t`${side.name}: segnalini e altro`}
          selected={showMore}
          onPress={() => setShowMore(!showMore)}
        />
        {showMore && (
          <>
            {count > 1 && (
              <TextButton
                icon="split-cells"
                label={t`Separa uno`}
                onPress={onSplit}
              />
            )}
            {group.token.sides.length > 1 && (
              <TextButton
                icon="swap"
                label={t`Gira`}
                onPress={() => onChange({ side: 1 - group.side })}
              />
            )}
            <TextButton
              icon="delete"
              label={t`Togli dal campo`}
              onPress={() => onChange({ count: 0 })}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexGrow: 1, flexBasis: 320, maxWidth: 520, gap: 4, padding: 14 },
  top: { flexDirection: "row", gap: 14, paddingBottom: 4 },
  grow: { flex: 1, gap: 2 },
  stats: { fontSize: 20, lineHeight: 28, fontWeight: "700" },
  small: { fontSize: 14, lineHeight: 20 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
});
