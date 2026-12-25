/** Il telefono e' personale: all'uscita l'archivio dell'account resta. Nel browser: `departure.web.ts`. */
export const ERASES_ON_SIGN_OUT: boolean = false;
export async function eraseLater(_userId: string): Promise<void> {}
export async function eraseDeparted(): Promise<void> {}
export function restart(): void {}
