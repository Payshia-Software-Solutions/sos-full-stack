# Convocation final report (PDF and Excel): design

Date: 2026-12-11
Branch: feature/course-page-cms

## Why

Management needs one summary of a convocation: how many booked, how much was
collected and is still due, what has to be arranged (garlands, cloaks, seats,
tokens and so on), and who gets which medal. Today the admin pages only give a
per-booking CSV and a per-batch medal CSV, with no totals.

## Audience

Management. The PDF is read, not edited: summary tables first, then the medal
list. The Excel holds the same summary plus full detail sheets for anyone who
needs to check the numbers.

## Goals

- One report per convocation, as PDF and as Excel (.xlsx), downloaded from the admin UI.
- Sections (both formats):
  1. Overview: convocation name, date, sessions, generated at.
  2. Bookings: total active bookings; by session; by registration status; by payment status.
  3. Finance: total payable, paid, due; split into packages, additional parent seats, refreshment tokens.
  4. Packages: per package, bookings and revenue (payable), per session.
  5. Items to arrange, per session and total: garlands, scrolls, graduation cloaks,
     certificate files, photo packages, 360 videos, refreshments (package), student seats,
     parent seats from packages, VIP seats, additional parent seats, refreshment tokens.
  6. Medals: count per medal type, per course, with auto / manual (incl. override) split.
  7. Courses: bookings per parent course (a booking with two courses counts once per course).
- PDF also has the medal list: grouped by medal type, then course; columns ref,
  student number, name on certificate, course, batch code, result %, session.
- Excel sheets: Summary (sections 1–7), Bookings (one row per booking), Medals
  (one row per batch medal, same rows as the medal report).

## Non-goals

- No change to booking, payment or medal data.
- No scheduled or emailed report.
- No charts in this version.

## Anti-goals

- PDF and Excel must never show different numbers: both are built from the same
  server response.
- Totals must match the convocation bookings page: same active-booking rule and
  same payable formula.

## Constraints

- Active booking = `registration_status` not `rejected` or `canceled` (case-insensitive),
  as on the bookings page. Rejected/canceled are counted only in "by registration status".
- Payable per booking = package price + additional_seats × convocation `parent_seat_price`
  (fallback 750) + refreshment_tokens × convocation `refreshment_token_price` (fallback 0).
  Paid = `payment_amount`. Due = max(0, payable − paid), summed per booking.
- Package item counts: a package flag (garland, scroll, graduation_cloth,
  certificate_file, photo_package, video_360, refreshments) counts 1 per active booking
  with that package; seat counts use the package's `student_seat`, `parent_seat_count`,
  `vip_seat` numbers × bookings.
- Medals come from `ConvocationAutoMedals::report` (stored rows in generate mode,
  live in auto mode), so they match the medal report.
- Libraries already in the project: client `jspdf`, `jspdf-autotable`, `xlsx`.
- Production DB is live; the report only reads.

## Approaches considered

1. **Server summary endpoint + client PDF/Excel. (picked)** One PHP endpoint computes
   every number and the medal list; the client renders PDF (jspdf-autotable) and
   Excel (xlsx). One source of numbers; follows the existing export pattern.
2. Server PDF with dompdf + client Excel. Easier PDF styling, but two renderers
   built from different code.
3. Everything in the browser from existing APIs. No server work, but duplicated
   logic and slow, like the current CSV export.

The admin picked 1 so management numbers are computed in one place.

## Design

### Server

New model `server/models/ConvocationFinalReport.php`:
- `build(int $convocationId): array` returns:
  - `overview`: `{convocation_name, held_on, session_count, generated_at}`
  - `bookings`: `{total_active, by_session: {s: n}, by_registration_status: {status: n}, by_payment_status: {status: n}}`
  - `finance`: `{payable, paid, due, packages, additional_seats, refreshment_tokens}` (LKR, 2 decimals)
  - `packages`: list `{package_id, package_name, price, bookings, by_session: {s: n}, payable}`
  - `items`: `{by_session: {s: {garland, scroll, graduation_cloth, certificate_file, photo_package, video_360, refreshments, student_seats, parent_seats, vip_seats, additional_seats, refreshment_tokens}}, total: {...same keys}}`
  - `medals`: `{by_type: [{medal_type_id, name, total, auto, manual}], by_course: [{parent_course_name, medal_name, count}]}`
  - `courses`: list `{parent_course_id, course_name, bookings}`
  - `medal_list`: rows from `ConvocationAutoMedals::report` that have a medal, sorted by medal type id, course, student number.
  - `bookings_detail`: one row per booking `{reference_number, ceremony_number, student_number, name_on_certificate, session, package_name, courses, additional_seats, refreshment_tokens, payable, paid, due, payment_status, registration_status, medals}`.
- Pure aggregation (counts, finance, items) lives in static functions of
  `server/models/ConvocationReportMath.php` so it is unit-tested without a DB;
  `build` only loads rows and calls them.

Controller `ConvocationMedalRuleController` gains `finalReport($id)`;
route `GET /convocations/(\d+)/final-report/$` in `convocationMedalRuleRoutes.php`.

### Client

- `client/src/lib/actions/convocation-report.ts`: `getFinalReport(id)`, type `ConvocationFinalReport`.
- `client/src/lib/convocation/final-report-pdf.ts`: `buildFinalReportPdf(report): jsPDF` (A4 portrait,
  title block, one autotable per section, medal list grouped by medal type with a heading per type, page numbers).
- `client/src/lib/convocation/final-report-xlsx.ts`: `buildFinalReportWorkbook(report): WorkBook`
  with sheets `Summary`, `Bookings`, `Medals`; `summaryRows(report)` is pure and tested.
- UI: a "Final report" dropdown button (PDF / Excel) on the Convocation Medals page header
  and in the ceremonies list row actions next to Medals. Files:
  `convocation-final-report-<id>.pdf` / `.xlsx`.

## Calls made by Claude (check these)

- Full booking list is in Excel only; the PDF has summary + medal list.
- Courses section counts a booking once per booked parent course.
- Medal counts treat `override` as manual.
- Buttons live on the Convocation Medals page and the ceremonies row.

## Left to the builder

- PDF fonts, colours and spacing (plain, readable, A4).
- Column widths in Excel.
