import { hasEdition, type OwnedCard } from "./collection";

const HEADER = [
  "Name",
  "Set code",
  "Set name",
  "Collector number",
  "Language",
  "Quantity",
  "Scryfall ID",
  "Printed name",
  "Oracle ID",
];

const cell = (value: string | number | null) => {
  const text = String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** CSV che l'importazione rilegge tale e quale. Le colonne hanno i nomi di ManaBox. */
export function toCsv(cards: OwnedCard[]): string {
  const rows = cards.map((c) => [
    c.name,
    c.setCode,
    c.setName,
    c.collectorNumber,
    c.lang,
    c.quantity,
    hasEdition(c) ? c.cardId : null,
    c.printedName,
    c.oracleId,
  ]);
  // Il segno iniziale serve a Excel per leggere gli accenti.
  return "\uFEFF" + [HEADER, ...rows].map((row) => row.map(cell).join(",") + "\r\n").join("");
}
