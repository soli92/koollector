import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";

/** Fa scegliere un file e lo legge. null se la persona rinuncia; `text` null se e' troppo grande. */
export async function pickText(
  maxBytes: number,
  onPicked: () => void
): Promise<{ text: string | null } | null> {
  const picked = await getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
  if (picked.canceled) return null;
  onPicked();
  const [asset] = picked.assets;
  if ((asset.size ?? 0) > maxBytes) return { text: null };
  // `file` c'e' solo sul web.
  return { text: await (asset.file ? asset.file.text() : new File(asset.uri).text()) };
}
