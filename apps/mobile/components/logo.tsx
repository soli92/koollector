import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

import { useColors } from "@/src/theme/ThemeContext";

/** Logo con «powered by Soli»: il segno ha il colore del testo, il punto quello del tema. */
export function Logo() {
  const { text, primary } = useColors();
  return (
    <View
      accessible
      accessibilityLabel="Koollector, powered by Soli"
      accessibilityRole="image"
      style={styles.logo}>
      <Image
        source={require("@/assets/images/logo.png")}
        style={StyleSheet.absoluteFill}
        tintColor={text}
      />
      <Image
        source={require("@/assets/images/logo-dot.png")}
        style={StyleSheet.absoluteFill}
        tintColor={primary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Sotto i 312 punti di larghezza «Soli» scenderebbe sotto la sua misura minima.
  logo: { width: 312, maxWidth: "100%", aspectRatio: 84.24 / 64 },
});
