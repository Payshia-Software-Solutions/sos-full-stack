# Convocation Podium List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Per-session podium list PDF in the final student list order, showing ceremony number, name with initials, course and medal.

**Architecture:** Server adds `ceremony_number` and `name_with_initials` to each `student_list` row of the final report. Client builds the PDF from `studentListByCourse(forSession(...))`, the same order as the student list PDF.

**Tech Stack:** PHP (PDO), Next.js/TypeScript, jsPDF + jspdf-autotable, vitest; PHP tests via `server/tests/run.php`.

**Spec:** `docs/superpowers/specs/2026-12-13-convocation-podium-list-design.md`

## Global Constraints

- Columns exactly: `#`, `Ceremony No`, `Name with Initials`, `Course`, `Medal`.
- Order and sections exactly as `studentListByCourse(forSession(list, session), cutoff)`.
- Name falls back to `name_on_certificate` when `name_with_initials` is null/blank.
- PDF only, one file per session.

## Review Focus

- Booking with no ceremony number yet: Ceremony No cell shows `-`, not `null`. (Task 2 test)
- Blank `name_with_initials` (`''` or spaces): falls back to name on certificate. (Task 2 test)
- Combined Advanced + Certificate row: Course `ADV / CERT`, medal with `Adv:`/`Cert:` prefixes. (Task 2 test)
- Session with no students: PDF still builds with a "No students." line. (Task 2 test)
- Student with no `user_full_details` row: server returns nulls, no PHP warning. (Task 1 test)

---

### Task 1: Server — ceremony number and name with initials in student list

**Files:**
- Modify: `server/models/ConvocationFinalReport.php:27-33` (regs query)
- Modify: `server/models/ConvocationReportMath.php:43-74` (`studentList`)
- Modify: `client/src/lib/actions/convocation-report.ts:10-15` (`StudentListRow`)
- Test: `server/tests/ConvocationReportMathTest.php`

**Interfaces:**
- Produces: each `student_list` row has `ceremony_number: string|null`, `name_with_initials: string|null`, taken from the matching `$regs` row by `reference_number`.
- TS: `StudentListRow` gains `ceremony_number?: string | null; name_with_initials?: string | null;` (optional, so existing fixtures still type-check).

- [ ] **Step 1: Failing test** in `ConvocationReportMathTest.php`, following its existing style: `studentList` with a reg `{reference_number:'10', ceremony_number:'3M', name_with_initials:'A. B. Perera', registration_status:'pending'}` and a medal row for ref 10 → row has `ceremony_number === '3M'` and `name_with_initials === 'A. B. Perera'`. Second case: reg without those keys → both `null`.
- [ ] **Step 2:** Run `php server/tests/run.php` → new test FAILS.
- [ ] **Step 3:** In the regs query add a subquery `name_with_initials` (same shape as `name_on_certificate`, `ORDER BY u.id DESC LIMIT 1`). In `studentList`, build a by-ref map of regs and set both fields with `?? null`.
- [ ] **Step 4:** Run `php server/tests/run.php` → PASS.
- [ ] **Step 5:** Commit `feat(convocation): ceremony number and name with initials in final student list rows`.

### Task 2: Client — podium list builder

**Files:**
- Create: `client/src/lib/convocation/podium-list.ts`
- Test: `client/src/lib/convocation/podium-list.test.ts`

**Interfaces:**
- Consumes: `studentListByCourse`, `forSession`, `StudentListCourse`, `StudentListEntry` from `./final-student-list`; Task 1 row fields.
- Produces:
  - `export const PODIUM_HEAD = ['#', 'Ceremony No', 'Name with Initials', 'Course', 'Medal']`
  - `export const podiumRows = (b: StudentListCourse): (string | number)[][]`
  - `export const buildPodiumListPdf = (r: ConvocationFinalReport, session?: number): jsPDF`
- Export `medalText` from `final-student-list.ts` (currently private) and reuse it; do not copy it.

- [ ] **Step 1: Failing tests** (use the `row` helper style from `final-student-list.test.ts`):
  - `podiumRows` gives `[1, '3M', 'A. B. Perera', 'CPCC31', 'Gold Medal']` for a row with those values.
  - `ceremony_number: null` → cell `'-'`.
  - `name_with_initials: '  '` and `name_on_certificate: 'Full Name'` → `'Full Name'`.
  - Combined row (Advanced `CPCC35` + Certificate `CPCC31`) → course `'CPCC35 / CPCC31'`, medal contains `'Adv: '`.
  - Order: `buildPodiumListPdf`-section order equals `studentListByCourse(...)` order; assert `podiumRows` names follow `studentListByCourse(list).flatMap(b => b.rows)` order.
  - `buildPodiumListPdf(emptyReportFixture, 1)` returns a jsPDF with 1 page; `buildPodiumListPdf(reportFixture, 1)` does not throw.
- [ ] **Step 2:** `cd client && npx vitest run src/lib/convocation/podium-list.test.ts` → FAIL.
- [ ] **Step 3:** Implement. PDF: A4 portrait, title `Podium List`, subtitle `<convocation> | Session <n>`, each section on a new page with heading `<section> (<count>)`, table font 12, same header colour `[15, 118, 110]`, page footer like the student list.
- [ ] **Step 4:** Run the vitest command → PASS; also run `npx vitest run src/lib/convocation` → all PASS.
- [ ] **Step 5:** Commit `feat(convocation): podium list PDF builder`.

### Task 3: Admin UI — Podium list download

**Files:**
- Modify: `client/src/components/admin/convocation/FinalReportButton.tsx:22-60`

**Interfaces:**
- Consumes: `buildPodiumListPdf` from Task 2.

- [ ] **Step 1:** Extend `download` kind to `'summary' | 'students' | 'podium'`; podium file name `convocation-podium-list-${convocationId}-session-${session}.pdf`.
- [ ] **Step 2:** Add a "Podium list — Session n" menu item per session next to the student list items (PDF only).
- [ ] **Step 3:** `cd client && npx tsc --noEmit` → no new errors; `npx vitest run` → PASS.
- [ ] **Step 4:** Manually download a podium list for a convocation; check order matches the student list PDF.
- [ ] **Step 5:** Commit `feat(convocation): podium list download in final report menu`.
