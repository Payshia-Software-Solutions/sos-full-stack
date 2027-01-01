import spoken from "./digital-pharmacy-voice.json";

type Spoken = Partial<Record<string, Record<string, string>>>;

/**
 * The recordings of these lines, or null when one of them has no recording.
 * The list is keyed by the exact text, so a changed sentence is never spoken with its old words.
 * server/tools/digital-pharmacy-voice.py makes the recordings and the list.
 */
export const recordings = (speaker: "male" | "female" | "student", lines: string[], list: Spoken = spoken): string[] | null => {
  const files = lines.filter(Boolean).map((line) => list[speaker]?.[line.trim()]);
  return files.length && files.every((file) => file !== undefined) ? files.map((file) => `/digital-pharmacy/voice/${file}`) : null;
};
