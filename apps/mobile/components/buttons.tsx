import type { ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { useThemeColor } from "@/hooks/use-theme-color";

type Props = { label: string; disabled?: boolean; onPress: () => void };

export function MainButton({ icon, ...props }: Props & { icon?: ReactNode }) {
  const text = useThemeColor({}, "text");
  const background = useThemeColor({}, "background");
  return (
    <Pressable
      accessibilityLabel={props.label}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.main,
        { backgroundColor: text },
        (pressed || props.disabled) && styles.dimmed,
      ]}>
      {icon}
      <ThemedText style={{ color: background, fontWeight: "600" }}>{props.label}</ThemedText>
    </Pressable>
  );
}

export function TextButton(props: Props) {
  const tint = useThemeColor({}, "tint");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.text, (pressed || props.disabled) && styles.dimmed]}>
      <ThemedText style={{ color: tint, fontWeight: "600" }}>{props.label}</ThemedText>
    </Pressable>
  );
}

export function Chip(props: { label: string; selected: boolean; onPress: () => void }) {
  const text = useThemeColor({}, "text");
  const background = useThemeColor({}, "background");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: props.selected }}
      onPress={props.onPress}
      style={[styles.chip, { borderColor: text }, props.selected && { backgroundColor: text }]}>
      <ThemedText style={{ color: props.selected ? background : text }}>{props.label}</ThemedText>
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
