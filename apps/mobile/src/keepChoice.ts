import Storage from "expo-sqlite/kv-store";

type Choice = "theme" | "collectionView";

/** Le scelte che valgono per questo dispositivo. La lettura e' sincrona. Nel browser: `keepChoice.web.ts`. */
export const readChoice = (name: Choice): string | null => Storage.getItemSync(name);
export const keepChoice = async (name: Choice, value: string | null): Promise<void> => {
  if (value) await Storage.setItem(name, value);
  else await Storage.removeItem(name);
};
