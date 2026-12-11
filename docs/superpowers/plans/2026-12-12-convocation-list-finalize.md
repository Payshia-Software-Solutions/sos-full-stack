# Convocation List Finalize Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finalize a convocation's student list: assign ceremony numbers in list order, confirm bookings, and hide numbers/confirmed from students until finalized.

**Architecture:** The client computes numbers from the same `studentListByCourse` order as the student list PDF; the server validates and saves them in one transaction and stores `convocations.list_finalized_at`. Student page and student PDF read a `list_finalized` flag.

**Tech Stack:** PHP 8 + PDO (server/tests/run.php), Next.js + vitest.

**Spec:** docs/superpowers/specs/2026-12-12-convocation-list-finalize-design.md

## Global Constraints

- Number format: session 1 `<n>M`, session 2 `<n>E`, session N>2 `<n>S<N>`; n starts at 1 per session.
- Every active booking (registration_status not rejected/canceled) gets exactly one number.
- Server code must work before the migration runs: read `list_finalized_at` via `SELECT *` from `convocations`, never by naming it in a join.
- Migration file is git-ignored: add with `git add -f`. Do not run it on the live DB without asking.

## Review Focus

- A booking in two lists of a session (Merits + a course list) gets one number, from the first list.
- An active booking with no row in the student list (no matching enrollment) still gets a number, after the listed ones, by booking id.
- Finalize payload missing a booking, with a duplicate number, with a canceled/foreign booking, or with a number whose letter does not match the booking's session is rejected and nothing is written.
- Before the migration: student endpoint and PDF still work, `list_finalized` is false.
- Student pass card shows every batch medal from `course_medals` (booking 2305: Special Merit + Gold), not only `medal_name`.

---

### Task 1: Server validation + save

**Files:** Create `server/models/ConvocationListFinalize.php`; Test `server/tests/ConvocationListFinalizeTest.php`; Create `server/migrations/2026_12_12_convocation_list_finalized.sql`.

**Interfaces — Produces:**
- `ConvocationListFinalize::suffix(int $session): string` → `M`, `E`, `S<n>`.
- `ConvocationListFinalize::validate(array $numbers, array $regs): ?string` — `$numbers` = `[['reference_number'=>, 'ceremony_number'=>]]`, `$regs` = rows with `reference_number, session, registration_status`; returns an error message or null.
- `finalize(int $convId, array $numbers): array` (transaction: numbers + `registration_status='confirmed'` for each, `list_finalized_at = NOW()`); `unfinalize(int $convId): void`; `isFinalized(array $convocationRow): bool`.

- [ ] Tests (fail first): suffix 1/2/3; validate accepts a full correct set; rejects missing active booking, extra canceled booking, unknown reference, duplicate number, duplicate reference, bad format, wrong session letter.
- [ ] Implement; `D:/xampp/php/php.exe server/tests/run.php` → all pass.
- [ ] Migration: `ALTER TABLE convocations ADD COLUMN list_finalized_at DATETIME NULL DEFAULT NULL;`
- [ ] Commit.

### Task 2: Endpoints + student data

**Files:** `server/controllers/ConvocationMedalRuleController.php`, `server/routes/convocationMedalRuleRoutes.php`, `server/models/ConvocationRegistration.php` (getRegistrationByStudentNumber), `server/controllers/ConvocationRegistrationController.php` (downloadBookingSummaryPdf).

- `POST /convocations/{id}/finalize-list/` body `{numbers:[...]}` → 404 unknown convocation, 422 validation error, 200 `{finalized_at, count}`.
- `POST /convocations/{id}/unfinalize-list/` → 200.
- `getRegistrationByStudentNumber` adds `list_finalized` (bool) per row from `SELECT * FROM convocations` of the row's convocation.
- PDF: ceremony number box shows "Not Finalized" when the booking's convocation is not finalized (both places that print it).
- [ ] Lint; curl student endpoint for PA36231 → has `list_finalized: false`; commit.

### Task 3: Client numbering

**Files:** Create `client/src/lib/convocation/ceremony-numbers.ts` + test.

**Interfaces — Produces:** `ceremonySuffix(session: number): string`; `assignCeremonyNumbers(report: ConvocationFinalReport): { reference_number: string; ceremony_number: string; session: number }[]`. Needs `bookings_detail` (active + session) and `student_list`.

- [ ] Tests (fail first): order follows studentListByCourse per session; booking in Merits and a course list numbered once; active booking missing from student_list numbered after, by booking id; inactive bookings skipped; session 2 uses `E`.
- [ ] Implement; vitest passes; commit.

### Task 4: Admin UI

**Files:** Create `client/src/lib/actions/convocation-finalize.ts`, `client/src/components/admin/convocation/FinalizeListButton.tsx`; modify ceremonies page row + medals page header; `client/src/lib/types.ts` (ConvocationCeremony `list_finalized_at?`).

- Button shows "Finalize list" or "Finalized <date>" with Unfinalize. Confirm dialog shows per-session counts and the renumber warning. On confirm: getFinalReport → assignCeremonyNumbers → POST.
- [ ] tsc clean for touched files; vitest passes; commit.

### Task 5: Student side

**Files:** `client/src/app/dashboard/convocation-booking/page.tsx`, `client/src/lib/types.ts` (ConvocationRegistration `list_finalized?`), helper `client/src/lib/convocation/student-pass.ts` + test.

**Interfaces — Produces:** `studentCeremonyNumber(booking, infoNumber): string | null` (null unless `list_finalized`); `studentStatus(booking): string` ("confirmed" becomes "pending" when not finalized); `medalsByBatch(booking): { course_code: string; names: string[] }[]` from `course_medals`, falling back to `medal_name`.

- [ ] Tests (fail first) for the three helpers, incl. booking 2305 shape (Special Merit + Gold under CPCC35).
- [ ] Use them in the pass card and status badge; "Not Finalized" text; tsc + vitest; commit.
