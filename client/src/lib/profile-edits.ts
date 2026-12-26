import type { UserFullDetails } from "./types";

const FIELDS = {
  first_name: "First name",
  last_name: "Last name",
  full_name: "Full name",
  name_with_initials: "Name with initials",
  name_on_certificate: "Name on certificate",
  nic: "NIC",
  birth_day: "Birthday",
  gender: "Gender",
  civil_status: "Civil status",
  e_mail: "Email",
  telephone_1: "Phone 1",
  telephone_2: "Phone 2",
  address_line_1: "Address line 1",
  address_line_2: "Address line 2",
  city: "City",
  district: "District",
  postal_code: "Postal code",
};
type Field = keyof typeof FIELDS;

/** What a student asked to change. It holds every field, also those that stay the same. */
export type ProfileEditRequest = { id: number; username: string; updated_at: string } & Partial<Record<Field, string | number | null>>;

export type ProfileField = { field: Field; label: string; before: string; after: string; changed: boolean };

/** Each field with its value now and the requested one. A value that is not set is "". */
export const compareProfile = (request: ProfileEditRequest, current: Partial<UserFullDetails> | undefined, districts: Record<string, string>): ProfileField[] => {
  const valueOf = (source: Partial<Record<Field, unknown>> | undefined, field: Field) => {
    const text = String(source?.[field] ?? "").trim();
    if (field === "birth_day") return text.slice(0, 10);
    // 0 is the district of someone who chose none
    if (field === "district") return text === "0" ? "" : districts[text] ?? text;
    return text;
  };
  return (Object.keys(FIELDS) as Field[]).map((field) => {
    const before = valueOf(current as Partial<Record<Field, unknown>> | undefined, field);
    const after = valueOf(request, field);
    return { field, label: FIELDS[field], before, after, changed: before !== after };
  });
};

export const requestName = (request: ProfileEditRequest) =>
  String(request.full_name || "").trim() || [request.first_name, request.last_name].map((name) => String(name ?? "").trim()).filter(Boolean).join(" ") || request.username;
