import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { useColors } from "@/src/theme/ThemeContext";

type Props = { label: string; disabled?: boolean; onPress: () => void };

export function MainButton({ icon, ...props }: Props & { icon?: ReactNode }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityLabel={props.label}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.main,
        { backgroundColor: colors.primary },
        (pressed || props.disabled) && styles.dimmed,
      ]}>
      {icon}
      <ThemedText style={{ color: colors.onPrimary, fontWeight: "600" }}>{props.label}</ThemedText>
    </Pressable>
  );
}

export function TextButton(props: Props) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.text, (pressed || props.disabled) && styles.dimmed]}>
      <ThemedText style={{ color: colors.primary, fontWeight: "600" }}>{props.label}</ThemedText>
    </Pressable>
  );
}

type ChipProps = { label: string; selected: boolean; onPress: () => void };

export function Chip({ icon, ...props }: ChipProps & { icon?: ReactNode }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected }}
      onPress={props.onPress}
      style={[
        styles.chip,
        { borderColor: colors.outline },
        props.selected && { backgroundColor: colors.primary, borderColor: colors.primary },
      ]}>
      {icon}
      <ThemedText style={{ color: props.selected ? colors.onPrimary : colors.text }}>
        {props.label}
      </ThemedText>
    </Pressable>
  );
}

/** Scelta mostrata solo con un simbolo: il nome resta per chi usa la lettura dello schermo. */
export function SymbolChip({ icon, ...props }: ChipProps & { icon: ReactNode }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityLabel={props.label}
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected }}
      onPress={props.onPress}
      style={[styles.symbol, props.selected && { borderColor: colors.primary }]}>
      <View style={!props.selected && styles.faded}>{icon}</View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  main: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 24,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  text: { minHeight: 48, justifyContent: "center", paddingHorizontal: 8 },
  chip: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 16,
  },
  symbol: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  faded: { opacity: 0.75 },
  dimmed: { opacity: 0.5 },
});
