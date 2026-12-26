# Convocation list finalize — design

## Intent

Admins prepare the final student list (see the final report's student list: Merits, Advanced + Certificate,
Advanced, Certificate, other courses; per session). Once the list is right they press **Finalize list**.
That assigns every active booking its ceremony number automatically, in list order, and confirms the
booking. Until then students must not see a ceremony number or a "Confirmed" booking, because numbers
can still change.

## Goals

- One **Finalize list** action per convocation, with a preview (how many numbers per session) and a confirm.
- Ceremony numbers per session, in the final student list order, format `<n>M` for session 1 and
  `<n>E` for session 2 (the format convocation 2 used: `1M…339M`, `1E…202E`). For a session above 2,
  `<n>S<session>` (e.g. `4S3`) — builder's call, no data uses it yet.
- **Every active booking** gets a number (registration status not rejected/canceled), paid or not.
- Finalize also sets `registration_status = 'confirmed'` on those bookings.
- **Unfinalize**: students see "Not Finalized" again; numbers stay stored. Finalizing again renumbers
  everyone from the current list (UI warns that printed numbers may change).
- Student side, while the convocation is not finalized:
  - booking page and pass card: no ceremony number, shows "Not Finalized"; status not shown as Confirmed;
  - student booking PDF (`download-slip`): ceremony number box shows "Not Finalized".
  This applies to numbers from `convocation_student_info` too.
- Medals on the student side shown per batch: the pass card uses `course_medals` (as the PDF does),
  not the `medal_name` union column. Found: booking 2305 has `medal_name = "Special Merit Medal"` but
  `course_medals` holds Special Merit + Gold (CPCC35); the pass card misses Gold.

## Non-goals

- No automatic number for bookings made after finalizing (admin assigns by hand as today, or
  unfinalizes and finalizes again).
- No change to the final report numbers or the student list order rules.

## Approaches

- **A. Server orders and numbers.** Port the student list order to PHP. One source of truth for the
  write, but the order logic would live twice (TS + PHP) and could drift from the printed list.
- **B. Client orders, server checks and saves (chosen by the user).** The client builds the order with
  the same `studentListByCourse` used for the student list PDF, so printed list and numbers always
  match. It sends `[{reference_number, ceremony_number}]`; the server validates (every active booking of
  the convocation present exactly once, no inactive or foreign booking, numbers unique, format
  `^\d+(M|E|S\d+)$` matching the booking's session) and writes everything in one transaction.

## Design

- Migration: `convocations.list_finalized_at DATETIME NULL`.
- Numbering (client, pure, tested): per session, walk `studentListByCourse(forSession(list, s))` in order;
  first time a booking reference appears it gets the next number. Active bookings with no batch row in
  the list (no matching enrollment) get numbers after the listed ones, by booking id.
- Endpoints:
  - `POST /convocations/{id}/finalize-list` body `{numbers: [{reference_number, ceremony_number}]}` →
    validate, transaction: set numbers + confirmed, set `list_finalized_at = NOW()`.
  - `POST /convocations/{id}/unfinalize-list` → `list_finalized_at = NULL`.
  - `list_finalized_at` returned with the convocation (existing GET) and with each registration in the
    student endpoint (`get-records-student-number`) as `list_finalized`.
- Admin UI: Finalize / Unfinalize in the Medals page header and the ceremonies row (next to Final
  report); confirm dialog shows per-session counts; status badge "Finalized <date>".
- Student UI (`dashboard/convocation-booking`): when `list_finalized` is false, ceremony number shows
  "Not Finalized" and the status badge shows the real status but never "Confirmed".
- Student PDF: same rule for the ceremony number box.

## Left to the builder

Exact placement and wording of buttons and badges; how the confirm dialog looks.
