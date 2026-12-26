export type CsvColumn<T> = [header: string, value: (row: T) => string | number | null | undefined];

const cell = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;

export const toCsv = <T,>(columns: CsvColumn<T>[], rows: T[]) =>
  [columns.map(([header]) => cell(header)), ...rows.map((row) => columns.map(([, value]) => cell(value(row))))]
    .map((line) => line.join(","))
    .join("\n");

/** Saves rows as a file that Excel opens. The mark at the start makes Excel read Sinhala and Tamil text correctly. */
export function downloadCsv<T>(fileName: string, columns: CsvColumn<T>[], rows: T[]) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", toCsv(columns, rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
