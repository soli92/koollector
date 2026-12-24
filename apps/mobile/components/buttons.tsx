import type { ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";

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

export function Chip(props: { label: string; selected: boolean; onPress: () => void }) {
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
      <ThemedText style={{ color: props.selected ? colors.onPrimary : colors.text }}>
        {props.label}
      </ThemedText>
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
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 16,
  },
  dimmed: { opacity: 0.5 },
});
