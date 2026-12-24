import { Image } from "expo-image";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, MainButton, SymbolChip, TextButton } from "@/components/buttons";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import type { OwnedCard } from "@/src/collection/collection";
import {
  COLORS,
  countBy,
  NO_EDITION,
  NO_FILTERS,
  TYPES,
  type Filters,
  type Option,
} from "@/src/collection/filters";
import { LANGUAGES } from "@/src/collection/scryfall";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

const SYMBOLS: Record<string, number> = {
  W: require("@/assets/images/mana/w.png"),
  U: require("@/assets/images/mana/u.png"),
  B: require("@/assets/images/mana/b.png"),
  R: require("@/assets/images/mana/r.png"),
  G: require("@/assets/images/mana/g.png"),
  none: require("@/assets/images/mana/none.png"),
  multi: require("@/assets/images/mana/multi.png"),
};

const fixed = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export function FiltersModal(props: {
  visible: boolean;
  cards: OwnedCard[];
  /** Copie che rispettano i filtri scelti. */
  found: number;
  filters: Filters;
  /** Spiega perche' colore e tipo non sono ancora completi. */
  note: string;
  onChange: (filters: Filters) => void;
  onClose: () => void;
}) {
  const { cards, filters, onChange } = props;
  const insets = useSafeAreaInsets();
  const { muted, divider } = useColors();

  const sets = countBy(cards, (c) =>
    c.setCode
      ? { value: c.setCode, label: c.setName ?? c.setCode.toUpperCase() }
      : { value: NO_EDITION, label: t`Edizione da scegliere` }
  ).sort((a, b) => Number(b.value === NO_EDITION) - Number(a.value === NO_EDITION));
  const langs = countBy(cards, (c) =>
    c.lang ? { value: c.lang, label: LANGUAGES[c.lang] ?? c.lang.toUpperCase() } : null
  );

  const toggle = (key: keyof Filters, value: string) => ({
    selected: filters[key].includes(value),
    onPress: () =>
      onChange({
        ...filters,
        [key]: filters[key].includes(value)
          ? filters[key].filter((v) => v !== value)
          : [...filters[key], value],
      }),
  });
  const { multi, ...single } = COLORS;
  const symbol = (value: string, size: number) => (
    <Image source={SYMBOLS[value]} style={{ width: size, height: size }} />
  );

  const group = (title: string, key: keyof Filters, options: Omit<Option, "count">[]) =>
    options.length > 0 && (
      <View style={styles.group}>
        <ThemedText type="defaultSemiBold" accessibilityRole="header">
          {title}
        </ThemedText>
        <View style={styles.options}>
          {options.map(({ value, label }) => (
            <Chip key={value} label={label} {...toggle(key, value)} />
          ))}
        </View>
      </View>
    );
  const withCount = (options: Option[]) =>
    options.map((o) => ({ value: o.value, label: `${o.label} (${o.count})` }));

  return (
    <Modal
      animationType="slide"
      navigationBarTranslucent
      onRequestClose={props.onClose}
      statusBarTranslucent
      visible={props.visible}>
      <ThemedView style={[styles.screen, { paddingTop: insets.top + 12 }]}>
        <View style={styles.header}>
          <ThemedText
            type="subtitle"
            accessibilityRole="header"
            style={styles.title}>{t`Filtri`}</ThemedText>
          <TextButton icon="undo" label={t`Azzera`} onPress={() => onChange(NO_FILTERS)} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {props.note !== "" && <ThemedText style={{ color: muted }}>{props.note}</ThemedText>}
          <View style={styles.group}>
            <ThemedText type="defaultSemiBold" accessibilityRole="header">{t`Colore`}</ThemedText>
            <View style={styles.symbols}>
              {fixed(single).map(({ value, label }) => (
                <SymbolChip
                  key={value}
                  icon={symbol(value, 36)}
                  label={label}
                  {...toggle("colors", value)}
                />
              ))}
            </View>
            <View style={styles.options}>
              <Chip icon={symbol("multi", 24)} label={multi} {...toggle("colors", "multi")} />
            </View>
            <ThemedText style={[styles.hint, { color: muted }]}>
              {filters.colors.includes("multi")
                ? t`Carte di più colori, con tutti quelli scelti sopra.`
                : t`Carte con almeno uno dei colori scelti.`}
            </ThemedText>
          </View>
          {group(t`Tipo`, "types", fixed(TYPES))}
          {group(t`Lingua`, "langs", withCount(langs))}
          {group(t`Edizione`, "sets", withCount(sets))}
        </ScrollView>
        <View style={[styles.footer, { borderColor: divider, paddingBottom: insets.bottom + 12 }]}>
          <MainButton
            icon="check"
            label={props.found === 1 ? t`Mostra 1 carta` : t`Mostra ${props.found} carte`}
            onPress={props.onClose}
          />
        </View>
      </ThemedView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  title: { flex: 1 },
  content: { padding: 16, gap: 24 },
  group: { gap: 8 },
  symbols: { flexDirection: "row", justifyContent: "space-between", maxWidth: 360 },
  hint: { fontSize: 14, lineHeight: 20 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    flexDirection: "row",
    justifyContent: "center",
  },
});
