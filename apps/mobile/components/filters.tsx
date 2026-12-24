import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Chip, MainButton, TextButton } from "@/components/buttons";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useThemeColor } from "@/hooks/use-theme-color";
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
  const muted = useThemeColor({}, "icon");

  const sets = countBy(cards, (c) =>
    c.setCode
      ? { value: c.setCode, label: c.setName ?? c.setCode.toUpperCase() }
      : { value: NO_EDITION, label: "Edizione da scegliere" }
  ).sort((a, b) => Number(b.value === NO_EDITION) - Number(a.value === NO_EDITION));
  const langs = countBy(cards, (c) =>
    c.lang ? { value: c.lang, label: LANGUAGES[c.lang] ?? c.lang.toUpperCase() } : null
  );

  const group = (title: string, key: keyof Filters, options: Omit<Option, "count">[]) =>
    options.length > 0 && (
      <View style={styles.group}>
        <ThemedText type="defaultSemiBold" accessibilityRole="header">
          {title}
        </ThemedText>
        <View style={styles.options}>
          {options.map(({ value, label }) => {
            const chosen = filters[key];
            const selected = chosen.includes(value);
            return (
              <Chip
                key={value}
                label={label}
                selected={selected}
                onPress={() =>
                  onChange({
                    ...filters,
                    [key]: selected ? chosen.filter((v) => v !== value) : [...chosen, value],
                  })
                }
              />
            );
          })}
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
          <ThemedText type="subtitle" accessibilityRole="header" style={styles.title}>
            Filtri
          </ThemedText>
          <TextButton label="Azzera" onPress={() => onChange(NO_FILTERS)} />
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          {props.note !== "" && <ThemedText style={{ color: muted }}>{props.note}</ThemedText>}
          {group("Colore", "colors", fixed(COLORS))}
          {group("Tipo", "types", fixed(TYPES))}
          {group("Lingua", "langs", withCount(langs))}
          {group("Edizione", "sets", withCount(sets))}
        </ScrollView>
        <View style={[styles.footer, { borderColor: muted, paddingBottom: insets.bottom + 12 }]}>
          <MainButton
            label={props.found === 1 ? "Mostra 1 carta" : `Mostra ${props.found} carte`}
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
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    flexDirection: "row",
    justifyContent: "center",
  },
});
