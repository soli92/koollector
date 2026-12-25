import Storage from "expo-sqlite/kv-store";

/** Il tema scelto. La lettura e' sincrona. Nel browser: `keepChoice.web.ts`. */
export const readTheme = (): string | null => Storage.getItemSync("theme");
export const keepTheme = async (id: string | null): Promise<void> => {
  if (id) await Storage.setItem("theme", id);
  else await Storage.removeItem("theme");
};
