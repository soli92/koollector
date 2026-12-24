import Storage from "expo-sqlite/kv-store";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Appearance, useColorScheme } from "react-native";

import { isThemeId, THEMES, type Theme, type ThemeId } from "./themes";

/** null: chiaro o scuro, come il telefono. */
type Choice = ThemeId | null;
type ThemeState = { theme: Theme; choice: Choice; choose: (choice: Choice) => void };

const KEY = "theme";
const ThemeContext = createContext<ThemeState | null>(null);

/** Il tema vale per il telefono, non per l'account: c'e' gia' nella schermata di accesso. */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState(readChoice);
  const scheme = useColorScheme();
  const theme = THEMES[choice ?? (scheme === "dark" ? "dark" : "light")];

  // Tastiera e finestre di conferma sono del sistema: seguono il tema anche loro.
  const forced = choice && (theme.isDark ? "dark" : "light");
  useEffect(() => Appearance.setColorScheme?.(forced), [forced]);

  function choose(next: Choice) {
    setChoice(next);
    const saved = next ? Storage.setItem(KEY, next) : Storage.removeItem(KEY);
    saved.catch((e) => console.warn("theme", e)); // resta valido fino alla chiusura dell'app
  }

  return <ThemeContext value={{ theme, choice, choose }}>{children}</ThemeContext>;
}

/** Lettura sincrona, per non mostrare per un attimo il tema sbagliato. */
function readChoice(): Choice {
  try {
    const saved = Storage.getItemSync(KEY);
    return isThemeId(saved) ? saved : null;
  } catch (e) {
    console.warn("theme", e);
    return null;
  }
}

export function useThemeChoice() {
  const state = useContext(ThemeContext);
  if (!state) throw new Error("AppThemeProvider mancante");
  return state;
}

export const useTheme = () => useThemeChoice().theme;
export const useColors = () => useTheme().colors;
