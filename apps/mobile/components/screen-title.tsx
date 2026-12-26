import AntDesign from "@expo/vector-icons/AntDesign";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { IconName } from "@/components/buttons";
import { ThemedText } from "@/components/themed-text";
import { useColors } from "@/src/theme/ThemeContext";

/** Titolo di una sezione, con le sue azioni a destra. */
export function ScreenTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <View style={styles.row}>
      <ThemedText type="title" accessibilityRole="header" style={styles.title}>
        {title}
      </ThemedText>
      {children}
    </View>
  );
}

/** Azione accanto al titolo, con il nome sotto l'icona. `spoken`: etichetta piu' precisa per la voce. */
export function TitleAction(props: {
  icon: IconName;
  label: string;
  spoken?: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { text: color } = useColors();
  return (
    <Pressable
      accessibilityLabel={props.spoken ?? props.label}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.action, (pressed || props.disabled) && styles.dimmed]}>
      <AntDesign name={props.icon} size={20} color={color} />
      <ThemedText style={styles.label}>{props.label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", minHeight: 48 },
  title: { flex: 1, fontSize: 26, lineHeight: 34 },
  action: { minWidth: 60, minHeight: 48, alignItems: "center", justifyContent: "center", gap: 2 },
  label: { fontSize: 13, lineHeight: 18 },
  dimmed: { opacity: 0.5 },
});
