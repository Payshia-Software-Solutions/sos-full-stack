/** A prescription as the server sends it. */
export type DpadPrescription = {
  prescription_id: string;
  prescription_name?: string;
  prescription_status: string;
  Pres_Name: string;
  pres_date?: string;
  Pres_Age?: string;
  Pres_Method?: string;
  doctor_name?: string;
  notes?: string;
  drugs_list?: string;
  drugs_written_list?: string;
};

/** One medicine envelope. written is what the paper prescription says, which can differ from the medicine. */
export type DpadCover = { medicine: string; written: string; usage: string };

/** The usages to choose from. */
export const DPAD_USAGES = ["bd", "tds", "daily", "mane", "nocte"];
/** Older prescriptions have these too. */
const OLD_USAGES = ["6h", "8h", "sos", "EOD", "n", "d"];

/** The server keeps all covers in one text with this between them, so a name cannot have a comma. */
const SEPARATOR = ", ";

export const coversOf = ({ drugs_list, drugs_written_list }: Pick<DpadPrescription, "drugs_list" | "drugs_written_list">): DpadCover[] => {
  if (!drugs_list) return [];
  const written = drugs_written_list ? drugs_written_list.split(SEPARATOR) : [];
  return drugs_list.split(SEPARATOR).map((drug, index) => {
    const words = drug.split(" ");
    const last = words[words.length - 1];
    const usage = words.length > 1 && [...DPAD_USAGES, ...OLD_USAGES].includes(last) ? last : "";
    const medicine = usage ? words.slice(0, -1).join(" ") : drug;
    return { medicine, written: written[index] || medicine, usage };
  });
};

export const drugOf = ({ medicine, usage }: DpadCover) => (usage ? `${medicine} ${usage}` : medicine);

/** The first thing that stops the covers from being saved, in words for staff. */
export const coversProblem = (covers: DpadCover[]): string | undefined => {
  if (covers.length === 0) return "Add at least one cover.";
  for (const [index, cover] of covers.entries()) {
    if (!cover.medicine.trim() || !cover.written.trim()) return `Fill in the medicine and the written name of cover ${index + 1}.`;
    if (cover.medicine.includes(",") || cover.written.includes(",")) return `Take the comma out of cover ${index + 1}. A comma starts a new cover.`;
    if (covers.findIndex((other) => drugOf(other) === drugOf(cover)) !== index) return `Cover ${index + 1} is the same as an earlier cover.`;
  }
};
