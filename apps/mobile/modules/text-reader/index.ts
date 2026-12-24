import { requireOptionalNativeModule } from "expo";

/** `top`: distanza dal bordo alto della foto, in pixel. */
export type Line = { text: string; top: number };

/** null dove il modulo non esiste: per ora c'e' solo su Android. */
export default requireOptionalNativeModule<{ readLines(uri: string): Promise<Line[]> }>("TextReader");
