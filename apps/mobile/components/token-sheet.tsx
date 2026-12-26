import { useState, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { pressedState } from "@/components/a11y";
import { MainButton, TextButton } from "@/components/buttons";
import { CardImage, IconButton } from "@/components/card";
import { ThemedText } from "@/components/themed-text";
import { countersOf, Marks, nameOf, stateOf } from "@/components/token-field";
import {
  countOf,
  duplicateTokens,
  isCreature,
  keyOf,
  mainUse,
  markTokens,
  removeTokens,
  sideOf,
  statsOf,
  strengthenAll,
  tapTokens,
  untapTokens,
  type Board,
  type Group,
} from "@/src/game/tokens";
import { useTheme } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Pannello che sale dal basso: si chiude anche toccando fuori. */
function Sheet(props: { children: ReactNode; onClose: () => void }) {
  const { colors, radius } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      animationType="fade"
      navigationBarTranslucent
      onRequestClose={props.onClose}
      statusBarTranslucent
      transparent
      visible>
      <View style={[styles.back, { paddingTop: insets.top + 16 }]}>
        <Pressable
          accessibilityLabel={t`Chiudi`}
          accessibilityRole="button"
          onPress={props.onClose}
          style={styles.shade}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderTopLeftRadius: radius * 1.5,
              borderTopRightRadius: radius * 1.5,
            },
          ]}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}>
            {props.children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

type SheetProps = {
  group: Group;
  canUndo: boolean;
  /** `key`: il gruppo da mostrare dopo la modifica. */
  onChange: (next: (board: Board) => Board, key: string) => void;
  onUndo: () => void;
  onClose: () => void;
};

/** Tutto cio' che si puo' fare ai token di un gruppo, su quanti se ne vuole. */
export function GroupSheet({ group, canUndo, onChange, onUndo, onClose }: SheetProps) {
  const { colors } = useTheme();
  const [chosen, setChosen] = useState(1);
  const total = countOf(group);
  const count = Math.min(chosen, total);
  const key = keyOf(group);
  const side = sideOf(group);
  const creature = isCreature(group);
  const stats = statsOf(group);
  const state = stateOf(group);
  const untapped = group.ready + group.fresh;

  const apply = (next: (board: Board, key: string, count: number) => Board) =>
    onChange((b) => next(b, key, count), key);
  const mark = (marks: Parameters<typeof markTokens>[3]) => {
    const after = keyOf({ ...group, ...marks });
    onChange((b) => markTokens(b, key, count, marks).board, after);
  };
  return (
    <Sheet onClose={onClose}>
      <View style={styles.top}>
        <CardImage imageUrl={side.imageUrl} width={124} />
        <View style={styles.grow}>
          <ThemedText type="subtitle" accessibilityRole="header">
            {`${total} × ${nameOf(group)}`}
          </ThemedText>
          {stats !== "" && <ThemedText style={styles.stats}>{stats}</ThemedText>}
          {countersOf(group) !== "" && <ThemedText>{countersOf(group)}</ThemedText>}
          <ThemedText style={[styles.small, { color: colors.muted }]}>{side.typeLine}</ThemedText>
          {side.text !== "" && <ThemedText style={styles.small}>{side.text}</ThemedText>}
          {creature && total <= 5 && <Marks group={group} />}
          {state !== "" && (
            <ThemedText aria-live="polite" style={styles.small}>
              {state}
            </ThemedText>
          )}
        </View>
      </View>
      {total > 1 && (
        <View style={styles.many}>
          <ThemedText style={styles.label}>{t`Su quanti?`}</ThemedText>
          <IconButton
            icon="minus"
            label={t`Uno in meno`}
            disabled={count <= 1}
            onPress={() => setChosen(count - 1)}
          />
          <ThemedText aria-live="polite" style={styles.count}>
            {t`${count} di ${total}`}
          </ThemedText>
          <IconButton
            icon="plus"
            label={t`Uno in più`}
            disabled={count >= total}
            onPress={() => setChosen(count + 1)}
          />
          <TextButton label={t`Tutti`} disabled={count >= total} onPress={() => setChosen(total)} />
        </View>
      )}
      <View style={styles.grid}>
        {creature && (
          <>
            <Action
              label="+1/+1"
              spoken={t`Aggiungi un segnalino +1/+1`}
              onPress={() => mark({ plus: group.plus + 1 })}
            />
            <Action
              label="−1/−1"
              spoken={t`Aggiungi un segnalino −1/−1`}
              onPress={() => mark({ plus: group.plus - 1 })}
            />
          </>
        )}
        <Action label={t`Tappa`} disabled={!untapped} onPress={() => apply(tapTokens)} />
        <Action label={t`Stappa`} disabled={!group.tapped} onPress={() => apply(untapTokens)} />
        <Action label={t`Duplica`} onPress={() => apply(duplicateTokens)} />
        <Action
          label={creature ? t`Muore` : mainUse(group) === "spend" ? t`Usa` : t`Togli`}
          onPress={() => apply(removeTokens)}
        />
        <Action label={t`Altro segnalino`} onPress={() => mark({ other: group.other + 1 })} />
        <Action
          label={t`Togli segnalino`}
          disabled={!group.other}
          onPress={() => mark({ other: group.other - 1 })}
        />
        {group.token.sides.length > 1 && (
          <Action label={t`Gira`} onPress={() => mark({ side: 1 - group.side })} />
        )}
      </View>
      <View style={styles.footer}>
        <TextButton icon="undo" label={t`Annulla|modifica`} disabled={!canUndo} onPress={onUndo} />
        <MainButton label={t`Fatto`} onPress={onClose} />
      </View>
    </Sheet>
  );
}

const AMOUNTS = [1, 2, 3, 5];

/** Un effetto su tutte le creature insieme. */
export function StrengthenSheet(props: {
  onChange: (next: (board: Board) => Board) => void;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(1);
  const apply = (by: Parameters<typeof strengthenAll>[1]) => {
    props.onChange((b) => strengthenAll(b, by));
    props.onClose();
  };
  return (
    <Sheet onClose={props.onClose}>
      <ThemedText type="subtitle" accessibilityRole="header">{t`Tutte le creature`}</ThemedText>
      <Amounts label={t`Di quanto?`} amounts={AMOUNTS} value={amount} onChange={setAmount} />
      <View style={styles.list}>
        <Action
          isWide
          label={t`+${amount}/+${amount} fino a fine turno`}
          onPress={() => apply({ bonus: amount })}
        />
        <Action
          isWide
          label={t`Segnalini +1/+1: ${amount} su ognuna`}
          onPress={() => apply({ plus: amount })}
        />
        <Action
          isWide
          label={t`−${amount}/−${amount} fino a fine turno`}
          onPress={() => apply({ bonus: -amount })}
        />
        <Action
          isWide
          label={t`Segnalini −1/−1: ${amount} su ognuna`}
          onPress={() => apply({ plus: -amount })}
        />
      </View>
      <View style={styles.footer}>
        <TextButton label={t`Chiudi`} onPress={props.onClose} />
      </View>
    </Sheet>
  );
}

/** Scelta di un numero con un tocco solo. */
export function Amounts(props: {
  label: string;
  amounts: number[];
  value: number;
  onChange: (value: number) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.many}>
      <ThemedText
        aria-live="polite"
        maxFontSizeMultiplier={1.3}
        numberOfLines={1}
        style={styles.label}>
        {props.label}
      </ThemedText>
      {props.amounts.map((amount) => {
        const isChosen = amount === props.value;
        return (
          <Pressable
            key={amount}
            accessibilityLabel={`× ${amount}`}
            accessibilityRole="button"
            {...pressedState(isChosen)}
            onPress={() => props.onChange(amount)}
            style={[styles.amount, isChosen && { backgroundColor: colors.selected }]}>
            <ThemedText
              maxFontSizeMultiplier={1.3}
              style={[styles.bold, { color: isChosen ? colors.onSelected : colors.text }]}>
              {`×${amount}`}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

function Action(props: {
  label: string;
  spoken?: string;
  isWide?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityLabel={props.spoken}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.action,
        props.isWide && styles.wide,
        { backgroundColor: colors.container, borderRadius: radius },
        (pressed || props.disabled) && styles.dimmed,
      ]}>
      <ThemedText style={[styles.bold, styles.center]}>{props.label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: "flex-end", alignItems: "center" },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0, 0, 0, 0.5)" },
  sheet: { width: "100%", maxWidth: 560, flexShrink: 1, overflow: "hidden" },
  content: { gap: 12, padding: 16 },
  top: { flexDirection: "row", gap: 14 },
  grow: { flex: 1, gap: 2 },
  stats: { fontSize: 26, lineHeight: 34, fontWeight: "700" },
  small: { fontSize: 14, lineHeight: 20 },
  bold: { fontWeight: "600" },
  center: { textAlign: "center" },
  dimmed: { opacity: 0.5 },
  many: { flexDirection: "row", alignItems: "center" },
  label: { flex: 1, fontWeight: "600" },
  count: { minWidth: 56, textAlign: "center", fontWeight: "600" },
  amount: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  list: { gap: 8 },
  wide: { flexGrow: 0, flexBasis: "auto" },
  action: {
    flexGrow: 1,
    flexBasis: "30%",
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
