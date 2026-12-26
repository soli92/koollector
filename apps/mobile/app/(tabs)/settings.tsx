import AntDesign from "@expo/vector-icons/AntDesign";
import Constants from "expo-constants";
import { useEffect } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { IconName } from "@/components/buttons";
import { Logo } from "@/components/logo";
import { ScreenTitle } from "@/components/screen-title";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useAuth } from "@/src/auth/AuthContext";
import { FAN_CONTENT } from "@/src/fanContent";
import { loadFonts } from "@/src/theme/loadFonts";
import { useColumns } from "@/src/layout/useColumns";
import { useColors, useThemeChoice } from "@/src/theme/ThemeContext";
import { THEME_IDS, THEMES, type Theme } from "@/src/theme/themes";
import { t } from "@/src/i18n/t";

export default function SettingsScreen() {
  const { session } = useAuth();
  const { theme, choice, choose } = useThemeChoice();
  const insets = useSafeAreaInsets();
  const { count } = useColumns(320);
  const width = `${100 / Math.min(count, 3)}%` as const;
  const build = Constants.expoConfig?.android?.versionCode;
  if (!session) return null;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}>
        <ScreenTitle title={t`Impostazioni`} />
        <Title icon="bg-colors" text={t`Tema`} />
        <View accessibilityRole="radiogroup" style={styles.themes}>
          <ThemeOption
            width={width}
            label={t`Come il dispositivo`}
            theme={theme}
            selected={choice === null}
            onPress={() => choose(null)}
          />
          {THEME_IDS.map((id) => (
            <ThemeOption
              width={width}
              key={id}
              label={THEMES[id].label}
              theme={THEMES[id]}
              selected={choice === id}
              onPress={() => choose(id)}
            />
          ))}
        </View>

        <View style={styles.about}>
          <Logo />
          <ThemedText
            style={{
              color: theme.colors.muted,
            }}>
            {t`Versione ${Constants.expoConfig?.version}`}
            {/* Il numero di compilazione c'e' solo su Android. */}
            {!!build && ` (${build})`}
          </ThemedText>
        </View>
        <ThemedText style={[styles.legal, { color: theme.colors.muted }]}>{FAN_CONTENT}</ThemedText>
      </ScrollView>
    </ThemedView>
  );
}

function Title({ icon, text }: { icon: IconName; text: string }) {
  const { primary } = useColors();
  return (
    <View style={styles.title}>
      <AntDesign name={icon} size={22} color={primary} />
      <ThemedText type="subtitle" accessibilityRole="header">
        {text}
      </ThemedText>
    </View>
  );
}

/** Ogni riga e' disegnata con i colori e il carattere del proprio tema. */
function ThemeOption(props: {
  label: string;
  theme: Theme;
  selected: boolean;
  width: `${number}%`;
  onPress: () => void;
}) {
  const { colors, heading, radius } = props.theme;
  const current = useColors();
  const font = heading?.bold;
  useEffect(() => {
    if (font) loadFonts([font]);
  }, [font]);
  return (
    <Pressable
      accessibilityLabel={props.label}
      accessibilityRole="radio"
      aria-checked={props.selected}
      onPress={props.onPress}
      style={[
        styles.ring,
        { width: props.width, borderColor: props.selected ? current.primary : "transparent" },
      ]}>
      <View
        style={[
          styles.theme,
          { backgroundColor: colors.background, borderColor: colors.outline, borderRadius: radius },
        ]}>
        <ThemedText style={[styles.label, { color: colors.text, fontFamily: font ?? "System" }]}>
          {props.label}
        </ThemedText>
        {[colors.primary, colors.selected, colors.muted].map((color, i) => (
          <View key={i} style={[styles.dot, { backgroundColor: color }]} />
        ))}
        <View style={styles.check}>
          {props.selected && <AntDesign name="check" size={18} color={colors.text} />}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12, maxWidth: 1080 },
  themes: { flexDirection: "row", flexWrap: "wrap", rowGap: 4 },
  ring: { borderWidth: 3, borderRadius: 18, padding: 3 },
  theme: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 52,
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  label: { flex: 1 },
  dot: { width: 18, height: 18, borderRadius: 9 },
  check: { width: 18 },
  legal: { fontSize: 13, lineHeight: 18 },
  title: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 8 },
  about: { alignItems: "center", gap: 12, paddingVertical: 24 },
});
