import AntDesign from "@expo/vector-icons/AntDesign";
import { usePathname, useRouter } from "expo-router";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { IconName } from "@/components/buttons";
import { Mark } from "@/components/logo";
import { ThemedText } from "@/components/themed-text";
import { HAS_MOUSE } from "@/src/layout/pointer";
import { useSizeClass } from "@/src/layout/useSizeClass";
import { navWidth } from "@/src/layout/sizeClass";
import { useColors } from "@/src/theme/ThemeContext";
import { t } from "@/src/i18n/t";

type Section = {
  href: "/" | "/decks" | "/play" | "/profile" | "/settings";
  label: string;
  icon: IconName;
};

const SECTIONS: Section[] = [
  { href: "/", label: t`Collezione`, icon: "book" },
  { href: "/decks", label: t`Mazzi`, icon: "switcher" },
  { href: "/play", label: t`Partita`, icon: "trophy" },
  { href: "/profile", label: t`Profilo`, icon: "user" },
  { href: "/settings", label: t`Impostazioni`, icon: "setting" },
];

/** La sezione a cui appartiene una schermata aperta sopra le altre. */
function sectionOf(pathname: string): Section["href"] {
  if (["/decks", "/deck", "/import-decks", "/build", "/share"].includes(pathname)) return "/decks";
  if (["/play", "/game", "/new-game", "/tokens"].includes(pathname)) return "/play";
  if (pathname === "/access") return "/profile";
  return pathname === "/profile" || pathname === "/settings" ? pathname : "/";
}

export function useSections() {
  const router = useRouter();
  const current = sectionOf(usePathname());
  const open = (href: Section["href"]) => {
    // Da una schermata aperta sopra le sezioni si torna alle sezioni, in un solo passaggio.
    if (Platform.OS === "web" && router.canDismiss()) {
      // Nel browser `dismissTo` toglie la Collezione dalla cronologia, e «indietro» uscirebbe dal sito.
      // I due passaggi restano separati: insieme diventerebbero uno solo, con lo stesso difetto.
      router.dismissAll();
      setTimeout(() => router.navigate(href));
    } else if (router.canDismiss()) router.dismissTo(href);
    else router.navigate(href);
  };
  return { current, open };
}

/** Telefono: cinque voci in basso, dentro la schermata delle sezioni. */
export function BottomBar() {
  const { container } = useColors();
  const insets = useSafeAreaInsets();
  const { current, open } = useSections();
  if (useSizeClass() !== "compact") return null;
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: container, paddingBottom: insets.bottom + 8 }]}>
      {SECTIONS.map((s) => (
        <View key={s.href} style={styles.share}>
          <StackedItem section={s} selected={s.href === current} onPress={() => open(s.href)} />
        </View>
      ))}
    </View>
  );
}

/** Tablet e desktop: di lato, sempre visibile anche accanto alle schermate aperte sopra. */
export function SideBar() {
  const { container } = useColors();
  const insets = useSafeAreaInsets();
  const { current, open } = useSections();
  const size = useSizeClass();
  // Su un tablet in mezzo al tavolo lo spazio serve ai giocatori.
  const isPlaying = usePathname() === "/game" && !HAS_MOUSE;
  if (size === "compact" || isPlaying) return null;
  const isWide = size === "large";
  const Item = isWide ? WideItem : StackedItem;
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.side,
        {
          width: navWidth(size) + insets.left,
          backgroundColor: container,
          paddingTop: insets.top + 20,
          paddingLeft: insets.left + (isWide ? 12 : 4),
          paddingRight: isWide ? 12 : 4,
        },
      ]}>
      <View style={[styles.brand, isWide && styles.wideBrand]}>
        <Mark size={44} />
        {isWide && <ThemedText type="subtitle">Koollector</ThemedText>}
      </View>
      {SECTIONS.map((s) => (
        <Item key={s.href} section={s} selected={s.href === current} onPress={() => open(s.href)} />
      ))}
    </View>
  );
}

type ItemProps = { section: Section; selected: boolean; onPress: () => void };

/** Icona sopra, nome sotto. */
function StackedItem({ section, selected, onPress }: ItemProps) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityLabel={section.label}
      accessibilityRole="tab"
      aria-selected={selected}
      onPress={onPress}
      style={({ pressed }) => [styles.stacked, pressed && styles.dimmed]}>
      <View style={[styles.pill, selected && { backgroundColor: colors.selected }]}>
        <AntDesign
          name={section.icon}
          size={22}
          color={selected ? colors.onSelected : colors.muted}
        />
      </View>
      <ThemedText
        // Cinque voci: su uno schermo stretto la piu' lunga si rimpicciolisce.
        adjustsFontSizeToFit
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={[styles.label, { color: selected ? colors.text : colors.muted }]}>
        {section.label}
      </ThemedText>
    </Pressable>
  );
}

function WideItem({ section, selected, onPress }: ItemProps) {
  const colors = useColors();
  const color = selected ? colors.onSelected : colors.muted;
  return (
    <Pressable
      accessibilityLabel={section.label}
      accessibilityRole="tab"
      aria-selected={selected}
      onPress={onPress}
      style={({ pressed }) => [
        styles.wide,
        selected && { backgroundColor: colors.selected },
        pressed && styles.dimmed,
      ]}>
      <AntDesign name={section.icon} size={22} color={color} />
      <ThemedText style={{ color, fontWeight: "600" }}>{section.label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", paddingTop: 8 },
  /** Nella barra in basso le voci si dividono la larghezza. */
  share: { flex: 1 },
  side: { gap: 8 },
  brand: { alignItems: "center", paddingBottom: 16 },
  wideBrand: { flexDirection: "row", gap: 10, paddingLeft: 8 },
  stacked: { alignItems: "center", gap: 4, minHeight: 56 },
  pill: {
    width: 60,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontSize: 11, lineHeight: 16, fontWeight: "600" },
  wide: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
  },
  dimmed: { opacity: 0.5 },
});
