import * as SecureStore from "expo-secure-store";

/** Dove si conserva la sessione: qui il portachiavi del telefono, nel browser `keep.web.ts`. */
export const getItem = (key: string): Promise<string | null> => SecureStore.getItemAsync(key);
export const setItem = (key: string, value: string): Promise<void> =>
  SecureStore.setItemAsync(key, value);
export const removeItem = (key: string): Promise<void> => SecureStore.deleteItemAsync(key);
