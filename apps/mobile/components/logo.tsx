import { Image, type ImageSource } from "expo-image";
import { StyleSheet, View } from "react-native";

import { useColors } from "@/src/theme/ThemeContext";

/** Due immagini sovrapposte: il drago ha il colore del testo, la carta quello del tema. */
function Layers({ dragon, card }: { dragon: ImageSource; card: ImageSource }) {
  const { text, primary } = useColors();
  return (
    <>
      <Image source={dragon} style={StyleSheet.absoluteFill} tintColor={text} />
      <Image source={card} style={StyleSheet.absoluteFill} tintColor={primary} />
    </>
  );
}

/** Logo completo, con «powered by Soli». */
export function Logo() {
  return (
    <View
      accessible
      accessibilityLabel="Koollector, powered by Soli"
      accessibilityRole="image"
      style={styles.logo}>
      <Layers
        dragon={require("@/assets/images/logo.png")}
        card={require("@/assets/images/logo-dot.png")}
      />
    </View>
  );
}

/** Solo il drago, come decorazione: i lettori di schermo lo saltano. */
export function Mark({ size }: { size: number }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}>
      <Layers
        dragon={require("@/assets/images/mark.png")}
        card={require("@/assets/images/mark-dot.png")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Sotto i 312 punti di larghezza «Soli» scenderebbe sotto la sua misura minima.
  logo: { width: 312, maxWidth: "100%", aspectRatio: 84.24 / 64 },
});
