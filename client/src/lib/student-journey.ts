import type { ApiPaymentRecord, CertificateOrder, CertificateRecord, ConvocationRegistration, DeliveryOrder, StudentEnrollment } from "@/lib/types";

/** GET /student-journey/{number}: what the full record does not have. Null was never saved. */
export type JourneyRecords = {
  lead: { source: string | null; status: string | null; created_at: string } | null;
  registration: {
    id: string; created_at: string; selected_course: string | null; batch_preference: string | null; status: string;
    activated_by: string | null; activated_at: string | null;
  } | null;
  /** Course payment slips, oldest first */
  slips: { id: string; paid_amount: string; paid_date: string | null; created_at: string; status: string }[];
  verification: { status: string; created_at: string; verified_by: string | null; verified_at: string | null; rejection_reason: string | null } | null;
  /** The user is marked as verified, which also works without documents */
  user_verified: boolean;
  activity: { course_code: string; first: string; last: string }[];
  /** Batches that have a study pack */
  pack_courses: string[];
};

export type JourneyCourse = Omit<StudentEnrollment, "deliveryOrders" | "certificateRecords"> & {
  created_at?: string;
  deliveryOrders: (DeliveryOrder & { send_date?: string | null; packed_date?: string | null })[];
  certificateRecords: (CertificateRecord & { print_by?: string | null })[];
};

/** missing: the records do not say, and the student is already past it. It is never the current step. */
export type StepState = "done" | "open" | "todo" | "missing";
export type JourneyStep = {
  key: string;
  title: string;
  state: StepState;
  detail?: string;
  /** YYYY-MM-DD. Null when the step is done but its day was not saved */
  date?: string | null;
  /** Null when the step is done but the name was not saved. Undefined when nobody has to do it */
  by?: string | null;
  href?: string;
};
export type Journey = {
  steps: JourneyStep[];
  /** Undefined when nothing is left */
  current?: JourneyStep;
  /** What has to happen next */
  next: string;
  /** Days since the last thing that has a date. Null when nothing has one, or when the journey is over */
  idleDays: number | null;
};

const DUE_PAYMENTS = "6";
const NOT_A_PACK = /^certificate (only|& scroll)/i;
const REMOVED = ["4", "6"];

const money = (amount: number | string) => `LKR ${Number(amount || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
const day = (date: string | null | undefined) => (date && !date.startsWith("0000") ? date.slice(0, 10) : null);
const same = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").trim().toUpperCase() === (b ?? "").trim().toUpperCase();

/** Receipts for a batch the student is not enrolled in now, such as the one before a batch change. */
export const receiptsOfOtherBatches = <T extends { course_code: string | null }>(receipts: T[], courses: { course_code: string }[]) =>
  receipts.filter((receipt) => !courses.some((course) => same(course.course_code, receipt.course_code)));
const list = (codes: string | null | undefined) => (codes ?? "").split(",").map((code) => code.trim()).filter(Boolean);
const text = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(". ") || undefined;
const latest = (dates: (string | null | undefined)[]) => dates.map(day).filter((date): date is string => !!date).sort().at(-1) ?? null;

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

const idle = (dates: (string | null | undefined)[], today: string) => {
  const last = latest(dates.filter((date) => (day(date) ?? "") <= today));
  return last ? daysBetween(last, today) : null;
};

/** The steps before a course. A student has an account, so a gap here is a gap in the records. */
export const accountSteps = ({ lead, registration, slips }: JourneyRecords): JourneyStep[] => {
  const first = slips[0];
  const approved = slips.some((slip) => same(slip.status, "Approved"));
  return [
    lead
      ? { key: "lead", title: "First inquiry", state: "done", date: day(lead.created_at), detail: text(lead.source, lead.status), href: "/admin/manage/leads" }
      : { key: "lead", title: "First inquiry", state: "missing" },
    registration
      ? { key: "registration", title: "Registration", state: "done", date: day(registration.created_at), detail: text(registration.selected_course, registration.batch_preference), href: "/admin/account-activation" }
      : { key: "registration", title: "Registration", state: "missing" },
    first
      ? {
        key: "slip", title: "First payment slip", state: approved ? "done" : "open", date: day(first.created_at), href: "/admin/manage/payment-requests",
        detail: text(money(first.paid_amount), approved ? "Approved, the day was not recorded" : `The slip is still marked ${first.status}`),
      }
      : { key: "slip", title: "First payment slip", state: "missing" },
    same(registration?.status, "Approved")
      ? { key: "activation", title: "Account activation", state: "done", date: day(registration!.activated_at), by: registration!.activated_by || null, href: "/admin/account-activation" }
      : { key: "activation", title: "Account activation", state: "missing", detail: registration ? `The registration is marked ${registration.status}` : undefined },
  ];
};

/** Bookings and orders name their batches. Old ones name only the parent course: those count when it can be just one batch. */
const isFor = (course: JourneyCourse, courses: JourneyCourse[], batches: string | null | undefined, parents: string) =>
  list(batches).length > 0
    ? list(batches).some((code) => same(code, course.course_code))
    : list(parents).includes(String(course.parent_course_id)) && courses.filter((other) => String(other.parent_course_id) === String(course.parent_course_id)).length === 1;

export const courseJourney = (course: JourneyCourse, { records, courses, receipts, bookings, orders, today }: {
  records: JourneyRecords;
  /** All courses of the student */
  courses: JourneyCourse[];
  receipts: ApiPaymentRecord[];
  bookings: ConvocationRegistration[];
  orders: CertificateOrder[];
  today: string;
}): Journey => {
  const code = course.course_code;
  const booking = [...bookings].sort((a, b) => (b.registered_at ?? "").localeCompare(a.registered_at ?? "")).find((row) => !/cancel/i.test(row.registration_status ?? "") && isFor(course, courses, row.batch_codes, row.course_id));
  const order = orders.find((row) => String(row.is_active) !== "0" && isFor(course, courses, row.batch_codes, row.course_code));
  const certificates = (course.certificateRecords ?? []).filter((row) => same(row.type, "Certificate"));
  const printed = certificates.find((row) => Number(row.print_status) === 1);
  const orderSent = !!order && (same(order.print_status, "Printed") || ["dispatched", "completed", "delivered", "printed"].includes((order.certificate_status ?? "").toLowerCase()));
  // The day of printing was not saved before, so a certificate counts from the moment it has a number
  const issued = certificates.length > 0 || orderSent;
  const requested = !!booking || !!order;
  const past = requested || issued;

  const paid = receipts.filter((row) => same(row.course_code, code)).sort((a, b) => (a.paid_date ?? "").localeCompare(b.paid_date ?? ""));
  const lastPaid = paid.at(-1);
  const due = Number(course.studentBalance) || 0;
  const payment: JourneyStep = {
    key: "payment", title: "Course payments", href: "/admin/manage/payment-update",
    state: due > 0 ? "open" : lastPaid ? "done" : "missing",
    date: lastPaid ? day(lastPaid.paid_date) : undefined, by: lastPaid ? lastPaid.created_by || null : undefined,
    detail: text(due > 0 && `${money(due)} is due`, paid.length > 0 ? `${paid.length} ${paid.length === 1 ? "payment" : "payments"}` : "No payment is recorded"),
  };

  const packs = (course.deliveryOrders ?? [])
    .filter((row) => !NOT_A_PACK.test(row.delivery_title ?? "") && !REMOVED.includes(String(row.current_status)))
    .sort((a, b) => (a.order_date ?? "").localeCompare(b.order_date ?? ""));
  const pack = packs.at(-1);
  const received = pack && same(pack.order_recived_status, "Received");
  const sent = pack && String(pack.current_status) === "3";
  const hasPack = records.pack_courses.some((one) => same(one, code));
  const delivery: JourneyStep = pack
    ? {
      key: "pack", title: "Study pack", href: "/admin/manage/delivery-orders", state: received || sent ? "done" : "open",
      date: day(received ? pack.received_date || pack.send_date : sent ? pack.send_date : pack.order_date),
      detail: text(pack.delivery_title, received ? (day(pack.received_date) ? "Received" : "Received, the date is the day it was sent") : sent ? "Sent, the student has not confirmed it" : pack.active_status,
        pack.tracking_number && `Tracking ${pack.tracking_number}`),
    }
    : {
      key: "pack", title: "Study pack", href: hasPack ? "/admin/manage/create-delivery-order" : undefined, state: past || !hasPack ? "missing" : "todo",
      detail: hasPack ? "No study pack was ordered" : "No study pack is set up for this batch",
    };

  const criteria = course.criteria_details ?? [];
  const work = criteria.filter(({ id }) => String(id) !== DUE_PAYMENTS);
  const workLeft = work.filter(({ evaluation }) => !evaluation.completed);
  const activity = records.activity.find((row) => same(row.course_code, code));
  const started = !!activity || work.some(({ evaluation }) => evaluation.completed || Number(evaluation.currentValue) > 0);
  const learning: JourneyStep = {
    key: "learning", title: "Learning", href: "/admin/manage/winpharma-submissions",
    state: work.length === 0 ? (started ? "done" : "missing") : workLeft.length === 0 ? "done" : started ? "open" : "todo",
    date: activity ? day(activity.last) : started ? null : undefined,
    detail: text(activity && `WinPharma or assignment work from ${day(activity.first)}, last on ${day(activity.last)}`, workLeft.length > 0 && `Left: ${workLeft.map((row) => row.list_name).join(", ")}`),
  };

  const { verification } = records;
  const verified = same(verification?.status, "approved");
  const documents: JourneyStep = !verified && records.user_verified
    ? { key: "documents", title: "Document verification", href: "/admin/manage/document-verification", state: "done", date: null, by: null, detail: "The account is marked as verified" }
    : verification ? {
      key: "documents", title: "Document verification", href: "/admin/manage/document-verification", state: verified ? "done" : "open",
      date: day(verified ? verification.verified_at : verification.created_at), by: verified ? verification.verified_by || null : undefined,
      detail: verified ? undefined : same(verification.status, "rejected") ? text("Rejected", verification.rejection_reason) : "Waiting for a check",
    }
    : { key: "documents", title: "Document verification", state: past ? "missing" : "todo", detail: "No documents were sent in" };

  const left = criteria.filter(({ evaluation }) => !evaluation.completed);
  const ready = criteria.length > 0 && left.length === 0;
  const complete: JourneyStep = {
    key: "criteria", title: "Certificate criteria", href: "/admin/manage/course-completion-report",
    state: criteria.length === 0 ? "missing" : ready ? "done" : left.length < criteria.length ? "open" : "todo",
    date: ready ? null : undefined,
    detail: criteria.length === 0 ? "No criteria are set for this batch" : text(`${criteria.length - left.length} of ${criteria.length} complete`, left.length > 0 && `Left: ${left.map((row) => row.list_name).join(", ")}`),
  };

  const request: JourneyStep = {
    key: "request", title: "Certificate order or convocation booking",
    href: booking ? "/admin/manage/convocation" : "/admin/manage/certificate-orders",
    state: requested ? "done" : issued ? "missing" : "todo",
    date: requested ? [booking?.registered_at, order?.created_at].map(day).filter(Boolean).sort()[0] ?? null : undefined,
    detail: text(
      booking && `Convocation booking ${booking.reference_number}, status ${booking.registration_status || "not recorded"}, payment ${booking.payment_status || "not recorded"}${booking.session ? `, session ${booking.session}` : ""}${booking.ceremony_number ? `, ceremony number ${booking.ceremony_number}` : ""}`,
      order && `Certificate order ${order.id}, ${order.certificate_status || "no status"}${order.tracking_number ? `, tracking ${order.tracking_number}` : ""}`,
    ),
  };

  const certificate = printed ?? certificates[0];
  const transcript = (course.certificateRecords ?? []).some((row) => same(row.type, "Transcript") && Number(row.print_status) === 1);
  const print: JourneyStep = {
    key: "print", title: "Certificate", href: booking || !order ? "/admin/manage/convocation-generate" : "/admin/manage/certificate-orders",
    state: issued ? "done" : "todo",
    date: certificate ? day(certificate.print_date) : issued ? null : undefined, by: certificate ? certificate.print_by || null : undefined,
    detail: text(
      certificate && `Certificate ${certificate.certificate_id}, generated${printed || orderSent ? " and printed" : ", not marked as printed"}`,
      transcript && "Transcript printed", issued && "Handing it over is not recorded",
    ),
  };

  const enrollment: JourneyStep = { key: "enrollment", title: "Enrollment", state: "done", date: day(course.created_at), detail: course.course_code, href: "/admin/manage/enroll" };
  const steps = [enrollment, payment, delivery, learning, documents, complete, request, print];
  const current = issued ? undefined : steps.find(({ state }) => state === "open" || state === "todo");

  const NEXT: Record<string, string> = {
    payment: `Collect ${money(due)}`,
    pack: pack ? "Send the study pack" : "Order the study pack",
    learning: `The student has to finish: ${workLeft.map((row) => row.list_name).join(", ")}`,
    documents: !verification ? "The student has to send in documents" : same(verification.status, "rejected") ? "The student has to send the documents again" : "Check the documents",
    criteria: `Complete: ${left.map((row) => row.list_name).join(", ")}`,
    request: "The student has to order the certificate or book the convocation",
    print: "Generate the certificate",
  };

  return {
    steps, current,
    next: current ? NEXT[current.key] : due > 0 ? `Collect ${money(due)}` : "Nothing is left to do",
    idleDays: current ? idle([
      course.created_at, ...paid.map((row) => row.paid_date), ...packs.flatMap((row) => [row.order_date, row.send_date, row.received_date]),
      activity?.last, verification?.created_at, verification?.verified_at, booking?.registered_at, order?.created_at, ...certificates.map((row) => row.print_date),
    ], today) : null,
  };
};
