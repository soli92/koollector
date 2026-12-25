import { FontDisplay, loadAsync } from "expo-font";

/** Gli stessi file di app.json, che nel browser non arrivano da soli. Un test confronta i due elenchi. */
const FILES: Record<string, number> = {
  BebasNeue_400Regular: require("@expo-google-fonts/bebas-neue/400Regular/BebasNeue_400Regular.ttf"),
  Cinzel_700Bold: require("@expo-google-fonts/cinzel/700Bold/Cinzel_700Bold.ttf"),
  CrimsonText_700Bold: require("@expo-google-fonts/crimson-text/700Bold/CrimsonText_700Bold.ttf"),
  DMSans_700Bold: require("@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf"),
  Inter_400Regular: require("@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf"),
  Inter_600SemiBold: require("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf"),
  LibreBaskerville_400Regular: require("@expo-google-fonts/libre-baskerville/400Regular/LibreBaskerville_400Regular.ttf"),
  LibreBaskerville_700Bold: require("@expo-google-fonts/libre-baskerville/700Bold/LibreBaskerville_700Bold.ttf"),
  Merriweather_400Regular: require("@expo-google-fonts/merriweather/400Regular/Merriweather_400Regular.ttf"),
  Merriweather_700Bold: require("@expo-google-fonts/merriweather/700Bold/Merriweather_700Bold.ttf"),
  Orbitron_700Bold: require("@expo-google-fonts/orbitron/700Bold/Orbitron_700Bold.ttf"),
  Oswald_600SemiBold: require("@expo-google-fonts/oswald/600SemiBold/Oswald_600SemiBold.ttf"),
  Rajdhani_700Bold: require("@expo-google-fonts/rajdhani/700Bold/Rajdhani_700Bold.ttf"),
  RussoOne_400Regular: require("@expo-google-fonts/russo-one/400Regular/RussoOne_400Regular.ttf"),
  SourceSerif4_400Regular: require("@expo-google-fonts/source-serif-4/400Regular/SourceSerif4_400Regular.ttf"),
  SourceSerif4_600SemiBold: require("@expo-google-fonts/source-serif-4/600SemiBold/SourceSerif4_600SemiBold.ttf"),
  SpaceGrotesk_400Regular: require("@expo-google-fonts/space-grotesk/400Regular/SpaceGrotesk_400Regular.ttf"),
  SpaceGrotesk_600SemiBold: require("@expo-google-fonts/space-grotesk/600SemiBold/SpaceGrotesk_600SemiBold.ttf"),
};

/** Scarica solo i caratteri del tema in uso. Nell'attesa i testi si leggono con quello di sistema. */
export function loadFonts(families: string[]) {
  const names = families.map((f) => f.split(",")[0]);
  loadAsync(
    Object.fromEntries(names.map((n) => [n, { uri: FILES[n], display: FontDisplay.SWAP }]))
  ).catch((e) => console.warn("fonts", e));
}
