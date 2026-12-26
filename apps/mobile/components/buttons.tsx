import AntDesign from "@expo/vector-icons/AntDesign";
import type { ComponentProps, ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";

import { pressedState } from "@/components/a11y";
import { ThemedText } from "@/components/themed-text";
import { useColors } from "@/src/theme/ThemeContext";

export type IconName = ComponentProps<typeof AntDesign>["name"];

type Props = { label: string; disabled?: boolean; onPress: () => void };

/** `busy` prende il posto dell'icona mentre il lavoro e' in corso. */
export function MainButton({ icon, busy, ...props }: Props & { icon?: IconName; busy?: boolean }) {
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
      {busy ? (
        <ActivityIndicator color={colors.onPrimary} />
      ) : (
        icon && <AntDesign name={icon} size={20} color={colors.onPrimary} />
      )}
      <ThemedText style={{ color: colors.onPrimary, fontWeight: "600" }}>{props.label}</ThemedText>
    </Pressable>
  );
}

export function TextButton({ icon, ...props }: Props & { icon?: IconName }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityLabel={props.label}
      accessibilityRole="button"
      accessibilityState={{ disabled: props.disabled }}
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [styles.text, (pressed || props.disabled) && styles.dimmed]}>
      {icon && <AntDesign name={icon} size={18} color={colors.primary} />}
      <ThemedText style={{ color: colors.primary, fontWeight: "600" }}>{props.label}</ThemedText>
    </Pressable>
  );
}

type ChipProps = { label: string; selected: boolean; onPress: () => void };

/** `spoken`: etichetta piu' precisa per chi usa la lettura dello schermo. */
export function Chip({ icon, ...props }: ChipProps & { icon?: ReactNode; spoken?: string }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityLabel={props.spoken}
      accessibilityRole="button"
      {...pressedState(props.selected)}
      onPress={props.onPress}
      style={[
        styles.chip,
        { borderColor: colors.outline },
        props.selected && {
          backgroundColor: colors.primary,
          borderColor: colors.primary,
        },
      ]}>
      {icon}
      <ThemedText
        style={[styles.shrinking, { color: props.selected ? colors.onPrimary : colors.text }]}>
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
      {...pressedState(props.selected)}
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
  text: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
  },
  /** Un nome lungo, o con i caratteri ingranditi, va a capo invece di uscire dallo schermo. */
  shrinking: { flexShrink: 1 },
  chip: {
    maxWidth: "100%",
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
