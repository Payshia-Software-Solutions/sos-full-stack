# Convocation Final Report Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A management summary report per convocation, downloadable as PDF and Excel, built from one server endpoint.

**Architecture:** A pure PHP aggregation class (`ConvocationReportMath`) computes every number from plain arrays; a thin model loads rows and returns one JSON report. The client renders that JSON to PDF (jspdf + jspdf-autotable) and Excel (xlsx).

**Tech Stack:** PHP 8 + PDO; Next.js + TypeScript; tests `D:\xampp\php\php.exe server/tests/run.php`, `npx vitest run` in `client/`.

**Spec:** `docs/superpowers/specs/2026-12-11-convocation-final-report-design.md`

## Global Constraints

- Active booking: `registration_status` (lower-cased) not in `rejected`, `canceled`.
- Payable = package price + additional_seats × `parent_seat_price` (fallback 750) + refreshment_tokens × `refreshment_token_price` (fallback 0). Due = Σ max(0, payable − paid). Money rounded to 2 decimals.
- Package flags counted 1 per active booking when the flag is truthy (`1`, `'1'`, `true`): garland, scroll, graduation_cloth, certificate_file, photo_package, video_360, refreshments. Seats: package `student_seat`, `parent_seat_count`, `vip_seat` (ints) × bookings.
- Medals from `ConvocationAutoMedals::report`; `override` counts as manual.
- PDF and Excel built from the same response object. Report endpoint only reads.

## Review Focus

- Booking with a package id that no longer exists: counted, payable uses price 0, package shown as "Unknown package".
- Status values with odd case/space (`Paid`, ` paid`): grouped after trim + lower-case.
- Convocation with zero bookings: every section present with zeros, PDF/Excel still build.
- Non-numeric `additional_seats` / `payment_amount` (null, ''): treated as 0.
- Booking with duplicate course ids (`"1,1"`): counted once per course.

Each has a test in Task 1 or Task 3.

---

### Task 1: Pure report math

**Files:**
- Create: `server/models/ConvocationReportMath.php`
- Test: `server/tests/ConvocationReportMathTest.php`

**Interfaces (all `public static`, plain arrays in/out):**
- `isActive(array $reg): bool`
- `payable(array $reg, ?array $package, array $convocation): float`
- `bookings(array $regs): array` → `['total_active'=>int,'by_session'=>[s=>n],'by_registration_status'=>[status=>n],'by_payment_status'=>[status=>n]]` (status keys trimmed + lower-cased; by_registration_status over all bookings, the rest over active only)
- `finance(array $regs, array $packagesById, array $convocation): array` → `['payable','paid','due','packages','additional_seats','refreshment_tokens']` floats
- `packages(array $regs, array $packagesById, array $convocation): array` → list `['package_id','package_name','price','bookings','by_session','payable']`, sorted by package name
- `items(array $regs, array $packagesById): array` → `['by_session'=>[s=>counts],'total'=>counts]`, counts keys: garland, scroll, graduation_cloth, certificate_file, photo_package, video_360, refreshments, student_seats, parent_seats, vip_seats, additional_seats, refreshment_tokens
- `courses(array $regs, array $courseNames): array` → list `['parent_course_id','course_name','bookings']`
- `medals(array $medalRows, array $medalTypes): array` → `['by_type'=>[['medal_type_id','name','total','auto','manual']], 'by_course'=>[['parent_course_name','medal_name','count']]]`; `$medalRows` are report rows with non-empty `medal_name`.

- [ ] **Step 1: Write failing tests** covering: payable with fallback seat price 750; finance due never negative per booking; canceled booking excluded from totals but in by_registration_status; status `' Paid'` grouped as `paid`; package missing → price 0 and name `Unknown package`; items per session with garland flag `'1'` and `vip_seat` 2 × 3 bookings = 6; zero bookings → all totals 0; courses with `course_id "1,1"` counts course 1 once; medals by_type counts override as manual.
- [ ] **Step 2: Run** `D:\xampp\php\php.exe server/tests/run.php`. Expected: FAIL (class missing).
- [ ] **Step 3: Implement** the class.
- [ ] **Step 4: Run** again. Expected: all pass.
- [ ] **Step 5: Commit** `feat(convocation): final report aggregation math`.

### Task 2: Report model and endpoint

**Files:**
- Create: `server/models/ConvocationFinalReport.php` — `build(int $convocationId): array` with keys `overview, bookings, finance, packages, items, medals, courses, medal_list, bookings_detail` (shapes in the spec).
- Modify: `server/controllers/ConvocationMedalRuleController.php` (`finalReport($id)`), `server/routes/convocationMedalRuleRoutes.php` (`GET /convocations/(\d+)/final-report/$`).

Loads: convocation row; its registrations (`convocation_id = ?`) with name_on_certificate from `user_full_details` by username; packages of the convocation; `parent_main_course` names; medal types; `ConvocationAutoMedals::report`. 404 `{error}` when the convocation does not exist.

- [ ] **Step 1: Implement**, lint each file (`php -l`). Expected: no syntax errors.
- [ ] **Step 2: Read-only API check:** `Invoke-RestMethod http://localhost/sos-full-stack/server/convocations/4/final-report`. Expected: `bookings.total_active` equals the bookings page "total bookings" for ceremony 4; `finance.due` equals the page's Due total; `/convocations/999999/final-report` → 404.
- [ ] **Step 3: Commit** `feat(convocation): final report endpoint`.

### Task 3: Client data + Excel

**Files:**
- Create: `client/src/lib/actions/convocation-report.ts` — `type ConvocationFinalReport` (mirrors the endpoint) and `getFinalReport(id: string): Promise<ConvocationFinalReport>`.
- Create: `client/src/lib/convocation/final-report-xlsx.ts` — `summaryRows(r: ConvocationFinalReport): (string|number)[][]` (section title rows, then label/value rows, blank row between sections; money with 2 decimals) and `buildFinalReportWorkbook(r): XLSX.WorkBook` (sheets `Summary`, `Bookings`, `Medals`).
- Test: `client/src/lib/convocation/final-report-xlsx.test.ts`

- [ ] **Step 1: Failing tests:** `summaryRows` on a fixture contains `['Total active bookings', 3]`, `['Due (LKR)', '1500.00']`, a row `['Garlands', 2]`, and section titles in order Overview, Bookings, Finance, Packages, Items to arrange, Medals, Courses; on an empty report (zero bookings) it still has all section titles. `buildFinalReportWorkbook(...).SheetNames` equals `['Summary','Bookings','Medals']`.
- [ ] **Step 2: Run** `npx vitest run src/lib/convocation/final-report-xlsx.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** again, then the whole `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `feat(convocation): final report data client and Excel`.

### Task 4: PDF and buttons

**Files:**
- Create: `client/src/lib/convocation/final-report-pdf.ts` — `buildFinalReportPdf(r): jsPDF` (A4 portrait; title + overview; one autotable per section using `summaryRows`-style data; medal list grouped by medal type, a heading per type; footer "Page n of m").
- Create: `client/src/components/admin/convocation/FinalReportButton.tsx` — dropdown "Final report" → PDF / Excel; downloads `convocation-final-report-<id>.pdf|.xlsx`; spinner while loading; toast on error.
- Modify: `client/src/app/admin/manage/convocation-medals/page.tsx` (header), `client/src/app/admin/manage/convocation-ceremonies/page.tsx` (row actions after Medals).

- [ ] **Step 1: Failing test** in `final-report-xlsx.test.ts` (same fixtures): `buildFinalReportPdf(fixture).getNumberOfPages()` ≥ 1 and the empty report builds without throwing.
- [ ] **Step 2: Run.** Expected: FAIL (module missing).
- [ ] **Step 3: Implement** PDF builder, button, and wire it into both pages.
- [ ] **Step 4: Run** vitest (all) and `npx tsc --noEmit -p .` filtered to the new/changed files. Expected: pass, no errors in them.
- [ ] **Step 5: Commit** `feat(convocation): final report PDF and download buttons`.
