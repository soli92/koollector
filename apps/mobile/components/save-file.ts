import { File, Paths } from "expo-file-system";
import { shareAsync } from "expo-sharing";

/** Scrive un file e lascia scegliere dove mandarlo. Nel browser: `save-file.web.ts`. */
export async function saveFile(name: string, text: string, mimeType = "text/csv"): Promise<void> {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  await shareAsync(file.uri, {
    mimeType,
    UTI: mimeType === "text/csv" ? "public.comma-separated-values-text" : "public.json",
  });
}
