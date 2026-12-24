import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ThemedText } from "@/components/themed-text";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

/** Sotto questa durata l'indicatore sarebbe solo un lampo. */
const DELAY_MS = 250;

/** `inline`: accanto al testo, dentro una pagina che ha gia' dell'altro. */
export function Loading({ label = t`Un momento…`, inline }: { label?: string; inline?: boolean }) {
  const { muted, primary } = useColors();
  const [isVisible, setIsVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), DELAY_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View accessibilityLiveRegion="polite" style={inline ? styles.inline : styles.page}>
      {isVisible && (
        <>
          <ActivityIndicator color={primary} size={inline ? "small" : "large"} />
          <ThemedText style={{ color: muted }}>{label}</ThemedText>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  inline: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
});
