import { requireOptionalNativeModule, type NativeModule } from "expo";

/** Una partita come l'ha scritta uno dei due dispositivi; `data` e' null se e' stata eliminata. */
export type Copy = { id: string; rev: number; data: string | null; isMine: boolean };

type Events = { onChange: () => void };
declare class Watch extends NativeModule<Events> {
  /** L'orologio abbinato ha Koollector, anche se in questo momento e' lontano. */
  hasApp(): Promise<boolean>;
  read(): Promise<Copy[]>;
  send(id: string, rev: number, data: string | null): Promise<void>;
  /** Toglie le copie di tutti e due i dispositivi. */
  forget(id: string): Promise<void>;
}

/** null dove il modulo non esiste: c'e' solo su Android. */
export default requireOptionalNativeModule<Watch>("Watch");
