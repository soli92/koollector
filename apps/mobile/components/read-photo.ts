import type { CameraView } from "expo-camera";
import { File } from "expo-file-system";

import textReader from "@/modules/text-reader";

/** Scatta, legge il testo e cancella la foto. `quick`: senza rielaborarla, per gli scatti di fila. */
export async function readPhoto(camera: CameraView, quick = false) {
  const photo = await camera.takePictureAsync(
    quick ? { skipProcessing: true, shutterSound: false } : { quality: 0.9 }
  );
  return textReader!.readLines(photo.uri).finally(() => forget(photo.uri));
}

function forget(uri: string) {
  try {
    new File(uri).delete();
  } catch (e) {
    console.warn("photo", e); // resta nella cache, che il telefono svuota da solo
  }
}
