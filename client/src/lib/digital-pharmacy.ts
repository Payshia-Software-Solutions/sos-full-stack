import { LMS_API_URL } from "@/lib/config";

export type Step = "pick" | "label" | "counsel" | "bill" | "pay" | "change" | "card" | "done";
export type DoseTime = "morning" | "afternoon" | "evening" | "night";
/** any: the medicine can be taken with or without food */
export type Meal = "before" | "with" | "after" | "any";
export type Method = "cash" | "card";
export const TIMES: DoseTime[] = ["morning", "afternoon", "evening", "night"];
export const MEALS: Meal[] = ["before", "with", "after", "any"];

/** What the student has written on a cover so far */
export interface Draft { doses: Record<DoseTime, number>; meal: Meal | null }
export const EMPTY_DRAFT: Draft = { doses: { morning: 0, afternoon: 0, evening: 0, night: 0 }, meal: null };
/** One tap adds this much: a tablet, or a 5 ml spoon */
export const doseStep = (form: string) => (form === "Syrup" ? 5 : 1);
const MOST_DOSES = 6;
/** Adds taps (or halves of them) to a dose, and stays between nothing and the most that fits on a cover */
export const addDose = (dose: number, taps: number, form: string) => Math.min(MOST_DOSES * doseStep(form), Math.max(0, dose + taps * doseStep(form)));
/** 1.5 tablets is written 1½, and a syrup in ml */
export const doseText = (dose: number, form: string) => {
  if (form === "Syrup") return `${dose} ml`;
  return dose % 1 ? `${Math.floor(dose) || ""}½` : String(dose);
};

export interface PharmacyCase {
  id: number;
  patient_name: string;
  patient_name_si: string;
  age: number;
  gender: "male" | "female";
  /** The 3D model. Empty: the usual one for the gender. */
  look: string;
  greeting: string;
  greeting_si: string;
  minutes: number;
  best_score: number | null;
}

export interface Medicine {
  id: number;
  name: string;
  strength: string;
  form: string;
  color: string;
}

export interface ShelfMedicine extends Medicine {
  rack: string;
}

export interface SessionItem {
  id: number;
  rx_line: string;
  picked: boolean;
  labelled: boolean;
  /** Scanned at the till */
  scanned: boolean;
  /** What is written on the cover. Only after the student has written it. */
  label: (Record<DoseTime, number> & { meal: Meal }) | null;
  /** Only after the student has found it */
  medicine: (Medicine & { quantity: number; unit_price: number }) | null;
}

export interface Session {
  token: string;
  step: Step;
  status: "active" | "completed" | "lost";
  seconds_left: number;
  mistakes: number;
  score: number;
  patient: { name: string; age: number; gender: "male" | "female"; greeting: string; doctor: string };
  date: string;
  items: SessionItem[];
  shelf: ShelfMedicine[];
  question: { id: number; text: string; text_si: string; options: { id: number; text: string; text_si: string }[] } | null;
  questions_left: number;
  bill: { total: number; cash: number; method: Method } | null;
}

export type Answer =
  | { step: "pick"; medicine_id: number; quantity: number }
  | ({ step: "label"; item_id: number; meal: Meal } & Record<DoseTime, number>)
  | { step: "counsel"; question_id: number; option_id: number }
  | { step: "bill"; item_id: number; quantity: number }
  | { step: "pay"; method: Method }
  | { step: "card"; amount: number }
  | { step: "change"; amount: number };

export interface AnswerResult {
  correct: boolean;
  code: "wrong_medicine" | "wrong_quantity" | "picked" | "label_wrong" | "label_right" | "reply" | "scanned" | "scan_quantity" | "pay_wrong" | "pay_right" | "card_wrong" | "card_right" | "change_wrong" | "change_right" | "lost" | "served";
  /** What the patient says back in the counselling */
  reply?: string;
  reply_si?: string;
  /** The parts of a label that are not right */
  wrong?: (DoseTime | "meal")[];
  session: Session;
}

const request = async <T>(path: string, body?: unknown): Promise<T> => {
  const response = await fetch(`${LMS_API_URL}/digital-pharmacy/${path}/`, body === undefined ? undefined : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "The pharmacy could not be reached. Please try again.");
  return data;
};

export const getPharmacyCases = (student: string) => request<PharmacyCase[]>(`cases/student/${encodeURIComponent(student)}`);
export const startSession = (student: string, caseId: number) => request<Session>("sessions", { student_number: student, case_id: caseId });
export const getSession = (token: string) => request<Session>(`sessions/${token}`);
export const sendAnswer = (token: string, answer: Answer) => request<AnswerResult>(`sessions/${token}/answer`, answer);

const RACK_ORDER = ["antibiotic", "pain", "allergy", "stomach", "chronic"];

/** The racks of the pharmacy from left to right, each with its medicines */
export const racksOf = (shelf: ShelfMedicine[]) => {
  const place = (medicine: ShelfMedicine) => (RACK_ORDER.includes(medicine.rack) ? medicine.rack : "other");
  return [...RACK_ORDER, "other"]
    .map((name) => ({ name, medicines: shelf.filter((medicine) => place(medicine) === name) }))
    .filter((rack) => rack.medicines.length);
};

/** Sri Lankan notes and coins, in rupees */
export const MONEY = [1000, 500, 100, 50, 20, 10, 5, 2, 1];

export const formatClock = (seconds: number) => {
  const left = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
};

/** How far the camera must stand from a flat thing to see all of it. fov is the vertical angle in degrees. */
export const fitDistance = (width: number, height: number, fov: number, aspect: number) => {
  const half = Math.tan((fov * Math.PI) / 360);
  return Math.max(height / 2 / half, width / 2 / (half * aspect));
};
