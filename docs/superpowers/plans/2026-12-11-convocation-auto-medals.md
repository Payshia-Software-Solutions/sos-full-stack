# Convocation Auto Medals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Assign convocation medals per booked batch from the batch result, using per-convocation, per-parent-course rules, with a locked "generate" mode (default) or a live "auto" mode, manual merit medals and overrides, and a medal CSV report.

**Architecture:** Pure rule logic lives in one PHP class with no DB (`MedalRules`), tested by the existing no-framework runner. A rules model and an auto-medal service use it over PDO; batch results come from `StudentSummaryBulk`. The admin client gets a Medals section on the ceremony page, source-aware badges on the convocation list, and a report export.

**Tech Stack:** PHP 8 + PDO (MySQL/MariaDB), route arrays in `server/routes/*.php` registered in `server/routes/web.php`; Next.js + React Query + TypeScript client; tests: `D:\xampp\php\php.exe server/tests/run.php` (PHP), `npx vitest run` in `client/`.

**Spec:** `docs/superpowers/specs/2026-12-11-convocation-auto-medals-design.md`

## Global Constraints

- Default rules: Gold 90–100, Silver 75–89.99, Bronze 50–74.99. Bounds inclusive, two decimals.
- Defaults are found by medal type name, case-insensitive: `Gold`, `Silver`, `Bronze`. A missing type is skipped.
- `convocations.medal_mode` is `generate` (default) or `auto`.
- `convocation_registration_medals.source` is `auto`, `manual` (default) or `override`. Existing rows stay `manual`.
- Override marker: `medal_type_id = 0`, `source = 'override'`, one per batch, never shown in UI or report.
- Rules of one convocation and parent course must not overlap; `0 <= min <= max <= 100`.
- Regeneration never deletes or changes `manual` or `override` rows.
- Batch result = `assignment_grades.average_grade` from `StudentSummaryBulk::getSummaries` (max 500 ids per call).
- Booked batches: for each distinct id in the booking's `course_id`, every enrollment of the student with that `parent_course_id`.
- Schema changes only in `server/migrations/*.sql`; they are run by hand on live.
- Every PHP file changed must pass `D:\xampp\php\php.exe -l <file>`.

## Review Focus

- Result exactly on a bound (75.00, 89.99, 90.00, 50.00) gets the medal whose range contains it; 89.995 rounds to two decimals first (90.00 → Gold).
- Student with no assignments (result 0.00) gets only a 0–100 participation rule, nothing from Gold/Silver/Bronze.
- Booking whose `course_id` has a parent id with no enrollment for the student (data drift) produces no medal and no error.
- Merit medal already on a batch does not stop that batch's auto medal; an override does.
- Generate run twice in a row gives the same rows (idempotent), and never touches manual rows.

Each line has a test in Task 1 (pure logic) or a check step in Task 3.

---

### Task 1: Migration and pure rule logic

**Files:**
- Create: `server/migrations/2026_12_11_convocation_auto_medals.sql`
- Create: `server/models/MedalRules.php`
- Test: `server/tests/MedalRulesTest.php`

**Interfaces:**
- Produces (all `public static`, no DB):
  - `MedalRules::validate(array $rules): ?string` — each rule `['medal_type_id'=>int,'min_percent'=>float,'max_percent'=>float]`; returns `null` if valid, else an error message (`'Range must be between 0 and 100'`, `'Min must not be greater than max'`, `'Ranges overlap'`, `'Medal type repeated'`).
  - `MedalRules::match(float $result, array $rules): ?int` — rounds `$result` to 2 decimals, returns the `medal_type_id` of the rule containing it, else `null`.
  - `MedalRules::defaults(array $medalTypes): array` — `$medalTypes` rows from `convocation_medal_types` (`id`,`name`); returns rules for Gold/Silver/Bronze found by name.
  - `MedalRules::plan(array $batches, array $rulesByCourse, array $existing): array` — `$batches` items `['registration_id','course_id','course_code','parent_course_id','result']`; `$rulesByCourse[parent_course_id] = rules[]`; `$existing` rows of `convocation_registration_medals` (`registration_id`,`course_code`,`medal_type_id`,`source`). Returns the auto rows to insert: `['registration_id','course_id','course_code','medal_type_id','result']`. Skips a batch with any `override` row, and a medal type the batch has as `manual`.

- [ ] **Step 1: Write the migration** with the exact SQL in the spec's "Data" section, `source ENUM('auto','manual','override') NOT NULL DEFAULT 'manual'`.

- [ ] **Step 2: Write the failing tests** in `server/tests/MedalRulesTest.php` (`require_once __DIR__ . '/../models/MedalRules.php';`):

```php
function medal_test_rules() { return [
    ['medal_type_id'=>1,'min_percent'=>90,'max_percent'=>100],
    ['medal_type_id'=>2,'min_percent'=>75,'max_percent'=>89.99],
    ['medal_type_id'=>3,'min_percent'=>50,'max_percent'=>74.99],
]; }
function test_medal_match_bounds() {
    $r = medal_test_rules();
    assert_same(1, MedalRules::match(90.0, $r));
    assert_same(2, MedalRules::match(89.99, $r));
    assert_same(1, MedalRules::match(89.995, $r), 'rounds to 90.00');
    assert_same(2, MedalRules::match(75.0, $r));
    assert_same(3, MedalRules::match(50.0, $r));
    assert_same(null, MedalRules::match(49.99, $r));
    assert_same(null, MedalRules::match(0.0, $r));
}
function test_medal_participation_rule_matches_zero() {
    assert_same(7, MedalRules::match(0.0, [['medal_type_id'=>7,'min_percent'=>0,'max_percent'=>100]]));
}
function test_medal_validate() {
    assert_same(null, MedalRules::validate(medal_test_rules()));
    assert_same('Ranges overlap', MedalRules::validate([
        ['medal_type_id'=>2,'min_percent'=>75,'max_percent'=>89.99],
        ['medal_type_id'=>3,'min_percent'=>50,'max_percent'=>75]]));
    assert_same('Min must not be greater than max', MedalRules::validate([['medal_type_id'=>1,'min_percent'=>90,'max_percent'=>80]]));
    assert_same('Range must be between 0 and 100', MedalRules::validate([['medal_type_id'=>1,'min_percent'=>90,'max_percent'=>101]]));
    assert_same('Medal type repeated', MedalRules::validate([
        ['medal_type_id'=>1,'min_percent'=>90,'max_percent'=>100],
        ['medal_type_id'=>1,'min_percent'=>10,'max_percent'=>20]]));
}
function test_medal_defaults_by_name() {
    $d = MedalRules::defaults([['id'=>4,'name'=>'gold'],['id'=>5,'name'=>'Silver'],['id'=>9,'name'=>'Merit']]);
    assert_same([
        ['medal_type_id'=>4,'min_percent'=>90.0,'max_percent'=>100.0],
        ['medal_type_id'=>5,'min_percent'=>75.0,'max_percent'=>89.99],
    ], $d);
}
function test_medal_plan_skips_override_and_keeps_merit() {
    $batches = [
        ['registration_id'=>1,'course_id'=>'1','course_code'=>'CPCC31','parent_course_id'=>1,'result'=>92.0],
        ['registration_id'=>1,'course_id'=>'1','course_code'=>'CPCC36','parent_course_id'=>1,'result'=>80.0],
        ['registration_id'=>2,'course_id'=>'3','course_code'=>'CPCC30','parent_course_id'=>3,'result'=>0.0],
    ];
    $existing = [
        ['registration_id'=>1,'course_code'=>'CPCC31','medal_type_id'=>9,'source'=>'manual'],   // merit
        ['registration_id'=>1,'course_code'=>'CPCC36','medal_type_id'=>0,'source'=>'override'],
    ];
    $plan = MedalRules::plan($batches, [1 => medal_test_rules()], $existing);
    assert_same([
        ['registration_id'=>1,'course_id'=>'1','course_code'=>'CPCC31','medal_type_id'=>1,'result'=>92.0],
    ], $plan);
}
function test_medal_plan_skips_same_type_already_manual() {
    $batches = [['registration_id'=>1,'course_id'=>'1','course_code'=>'CPCC31','parent_course_id'=>1,'result'=>92.0]];
    $existing = [['registration_id'=>1,'course_code'=>'CPCC31','medal_type_id'=>1,'source'=>'manual']];
    assert_same([], MedalRules::plan($batches, [1 => medal_test_rules()], $existing));
}
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `D:\xampp\php\php.exe server/tests/run.php`
Expected: FAIL (`MedalRules` not found).

- [ ] **Step 4: Implement `MedalRules`** in `server/models/MedalRules.php` with the four signatures above. `validate` checks overlap by sorting on `min_percent` and comparing each `min` to the previous `max` (`min <= prevMax` is overlap). Numbers in returned rules are `float`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `D:\xampp\php\php.exe server/tests/run.php`
Expected: all `test_medal_*` PASS, `0 failed` for them (existing tests unchanged).

- [ ] **Step 6: Commit**

```bash
git add server/migrations/2026_12_11_convocation_auto_medals.sql server/models/MedalRules.php server/tests/MedalRulesTest.php
git commit -m "feat(convocation): add medal rule logic and auto medals migration"
```

### Task 2: Rules model, medal mode, and their API

**Files:**
- Create: `server/models/ConvocationMedalRule.php`
- Create: `server/controllers/ConvocationMedalRuleController.php`
- Create: `server/routes/convocationMedalRuleRoutes.php`
- Modify: `server/routes/web.php` (require next to `convocationMedalTypeRoutes` at line ~119, add to the merged list at line ~311)

**Interfaces:**
- Consumes: `MedalRules::validate`, `MedalRules::defaults`; `ConvocationMedalType::getAllMedalTypes()`.
- Produces:
  - `ConvocationMedalRule::getRules(int $convocationId): array` → `[parent_course_id => rules[]]`, rules ordered by `min_percent DESC`.
  - `ConvocationMedalRule::saveCourseRules(int $convocationId, int $parentCourseId, array $rules): void` — throws `InvalidArgumentException` with the `MedalRules::validate` message; replaces that course's rules in one transaction.
  - `ConvocationMedalRule::getMode(int $convocationId): string`, `setMode(int $convocationId, string $mode): void` (throws on values other than `generate`/`auto`).
  - Routes (JSON):
    - `GET /convocations/(\d+)/medal-rules/$` → `{mode, medals_generated_at, rules: {parent_course_id: rules[]}}`
    - `PUT /convocations/(\d+)/medal-rules/(\d+)/$` body `{rules: [...]}` → `200 {rules}` or `400 {error}`
    - `POST /convocations/(\d+)/medal-rules/(\d+)/defaults/$` → saves `MedalRules::defaults(...)`, returns `{rules}`
    - `PUT /convocations/(\d+)/medal-mode/$` body `{medal_mode}` → `200 {medal_mode}` or `400 {error}`

- [ ] **Step 1: Implement the model, controller and routes** with the signatures above, following `ConvocationMedalTypeController`/`convocationMedalTypeRoutes.php` style.

- [ ] **Step 2: Lint**

Run: `D:\xampp\php\php.exe -l` on each new/changed file.
Expected: `No syntax errors detected` for all.

- [ ] **Step 3: Check against the API** (after the Task 1 migration is applied to the DB in use; ask the user to run it, do not run it yourself)

Run (PowerShell):
```powershell
$b='http://localhost/sos-full-stack/server'
Invoke-RestMethod -Method Post "$b/convocations/4/medal-rules/1/defaults"
Invoke-RestMethod -Method Put "$b/convocations/4/medal-rules/1" -ContentType 'application/json' -Body '{"rules":[{"medal_type_id":1,"min_percent":50,"max_percent":80},{"medal_type_id":2,"min_percent":75,"max_percent":90}]}'
Invoke-RestMethod "$b/convocations/4/medal-rules"
```
Expected: defaults returns Gold/Silver/Bronze rows; the overlapping PUT fails with `400` and `{"error":"Ranges overlap"}`; GET shows `mode: generate` and the default rules for course 1.

- [ ] **Step 4: Commit**

```bash
git add server/models/ConvocationMedalRule.php server/controllers/ConvocationMedalRuleController.php server/routes/convocationMedalRuleRoutes.php server/routes/web.php
git commit -m "feat(convocation): medal rules and medal mode API"
```

### Task 3: Auto medal service, generate, source-aware saving, reading, report

**Files:**
- Create: `server/models/ConvocationAutoMedals.php`
- Modify: `server/models/ConvocationRegistration.php` (`attachCourseMedals` ~line 59, `saveCourseMedals` ~line 103)
- Modify: `server/controllers/ConvocationMedalRuleController.php`, `server/routes/convocationMedalRuleRoutes.php`
- Modify: the by-convocation and single-booking read paths in `server/controllers/ConvocationRegistrationController.php` / `ConvocationRegistrationByConvocationController.php` that return `course_medals`

**Interfaces:**
- Consumes: `MedalRules::plan`, `MedalRules::match`, `ConvocationMedalRule::getRules/getMode`, `StudentSummaryBulk::getSummaries`.
- Produces:
  - `ConvocationAutoMedals::batches(int $convocationId, ?array $registrationIds = null): array` — booked batches in the `MedalRules::plan` input shape (with `result` from `average_grade`, `student_number`, `name_on_certificate`, `batch_name`, `parent_course_name` added for the report).
  - `ConvocationAutoMedals::generate(int $convocationId): array` → `['deleted'=>int,'inserted'=>int,'batches'=>int]`. One transaction: delete `source='auto'` rows of the convocation's registrations, insert `MedalRules::plan(...)` rows as `auto`, set `convocations.medals_generated_at = NOW()`.
  - `ConvocationAutoMedals::liveMedals(int $convocationId, array $registrationIds): array` → `[registration_id => course_medals[]]` of calculated auto medals (not saved), used only in `auto` mode.
  - `ConvocationAutoMedals::report(int $convocationId): array` → rows `{reference_number, ceremony_number, student_number, name_on_certificate, session, parent_course_name, course_code, batch_name, result, medal_name, source}`; one row per batch per shown medal, and one row with empty `medal_name` for a batch with none. Uses stored rows in `generate` mode, stored manual/override + live auto in `auto` mode. Never includes the `medal_type_id = 0` marker.
  - `course_medals` items gain `source: 'auto'|'manual'|'override'`; the `medal_type_id = 0` marker is filtered out of every read.
  - `saveCourseMedals($registration_id, array $courseMedals)`: deletes only `manual`/`override` rows of the batches named in the request (plus their `auto` rows when a ruled type is set); a ruled type is stored as `override`, an unruled type as `manual`; a batch sent with no ruled type but previously having auto medals gets the `medal_type_id = 0` override marker. Batches not in the request are not touched.
  - New body field on the same save call: `reset_to_auto: [course_code, ...]` deletes those batches' `override` rows.
  - Routes: `POST /convocations/(\d+)/generate-medals/$` → counts; `GET /convocations/(\d+)/medal-report/$` → `{rows}`.

- [ ] **Step 1: Implement** the service, the `ConvocationRegistration` changes and the two routes with the signatures above. `batches()` loads registrations with one query, calls `StudentSummaryBulk::getSummaries` in chunks of 500, dedupes the `course_id` list, and skips parent ids with no matching enrollment.

- [ ] **Step 2: Lint** every changed PHP file. Expected: `No syntax errors detected`.

- [ ] **Step 3: Run the PHP tests** — `D:\xampp\php\php.exe server/tests/run.php`. Expected: all pass.

- [ ] **Step 4: Check generate is idempotent and keeps manual rows** (DB with Task 1 migration and course-1 defaults from Task 2):

```powershell
$b='http://localhost/sos-full-stack/server'
$g1 = Invoke-RestMethod -Method Post "$b/convocations/4/generate-medals"
$g2 = Invoke-RestMethod -Method Post "$b/convocations/4/generate-medals"
$g1; $g2
(Invoke-RestMethod "$b/convocation-registrations/get-records-student-number/PA32429").course_medals
```
Expected: `$g2.inserted -eq $g1.inserted` and `$g2.deleted -eq $g1.inserted`; PA32429 (#2302) has one `auto` Bronze for CPCC31 (50.25) and one for CPCC36 (50.00); any pre-existing medals on that booking still present with `source = manual`.

- [ ] **Step 5: Check override and merit** — save a hand medal for #2302 CPCC31 with Silver's id and a Merit id through the existing medal save call, then generate again. Expected: CPCC31 has Silver (`override`) and Merit (`manual`), no Bronze; CPCC36 still has auto Bronze. Then save with `reset_to_auto: ["CPCC31"]`, generate. Expected: CPCC31 back to auto Bronze, Merit kept.

- [ ] **Step 6: Check auto mode** — `PUT /convocations/4/medal-mode {"medal_mode":"auto"}`, read #2302. Expected: medals equal the generate result, with no new rows written (row count in `convocation_registration_medals` for #2302 unchanged). Set mode back to `generate`.

- [ ] **Step 7: Commit**

```bash
git add server/models/ConvocationAutoMedals.php server/models/ConvocationRegistration.php server/controllers server/routes/convocationMedalRuleRoutes.php
git commit -m "feat(convocation): generate auto medals, overrides, live mode and medal report"
```

### Task 4: Client API layer and report CSV builder

**Files:**
- Modify: `client/src/lib/types.ts` (`ConvocationCourseMedal` ~line 262: add `source?: 'auto' | 'manual' | 'override'`; add `MedalRule`, `ConvocationMedalSettings`, `MedalReportRow`)
- Create: `client/src/lib/actions/convocation-medals.ts`
- Test: `client/src/lib/actions/convocation-medals.test.ts`

**Interfaces:**
- Produces:
  - `type MedalRule = { medal_type_id: number; min_percent: number; max_percent: number }`
  - `type ConvocationMedalSettings = { mode: 'generate' | 'auto'; medals_generated_at: string | null; rules: Record<string, MedalRule[]> }`
  - `getMedalSettings(convocationId: string): Promise<ConvocationMedalSettings>`
  - `saveCourseRules(convocationId: string, parentCourseId: string, rules: MedalRule[]): Promise<MedalRule[]>` (throws `Error(apiError)` on 400)
  - `applyDefaultRules(convocationId: string, parentCourseId: string): Promise<MedalRule[]>`
  - `setMedalMode(convocationId: string, mode: 'generate' | 'auto'): Promise<void>`
  - `generateMedals(convocationId: string): Promise<{ deleted: number; inserted: number; batches: number }>`
  - `getMedalReport(convocationId: string): Promise<MedalReportRow[]>`
  - `medalReportCsv(rows: MedalReportRow[]): string` — header `Ref #,Ceremony #,Student ID,Name on Certificate,Session,Course,Batch Code,Batch Name,Result (%),Medal,Source`; values quoted with `"` doubled; result with 2 decimals.

- [ ] **Step 1: Write the failing test** for `medalReportCsv`:

```ts
import { describe, it, expect } from 'vitest';
import { medalReportCsv } from './convocation-medals';

describe('medalReportCsv', () => {
  it('writes header, quotes values and formats result', () => {
    const csv = medalReportCsv([{ reference_number: '2302', ceremony_number: null, student_number: 'PA32429',
      name_on_certificate: 'S.M. "Michelle" Ravihari', session: '2', parent_course_name: 'Certificate Course in Pharmacy Practice',
      course_code: 'CPCC31', batch_name: 'Batch 21', result: 50.25, medal_name: 'Bronze', source: 'auto' }]);
    const [header, row] = csv.split('\n');
    expect(header).toBe('Ref #,Ceremony #,Student ID,Name on Certificate,Session,Course,Batch Code,Batch Name,Result (%),Medal,Source');
    expect(row).toBe('"2302","","PA32429","S.M. ""Michelle"" Ravihari","2","Certificate Course in Pharmacy Practice","CPCC31","Batch 21","50.25","Bronze","auto"');
  });
});
```

- [ ] **Step 2: Run** `npx vitest run src/lib/actions/convocation-medals.test.ts` in `client/`. Expected: FAIL (module not found).

- [ ] **Step 3: Implement** `convocation-medals.ts` with the functions above, using `LMS_API_URL` from `@/lib/config` like `users.ts`.

- [ ] **Step 4: Run** the test again. Expected: PASS. Run `npx tsc --noEmit -p .` and filter for the two files. Expected: no errors in them.

- [ ] **Step 5: Commit**

```bash
git add client/src/lib/types.ts client/src/lib/actions/convocation-medals.ts client/src/lib/actions/convocation-medals.test.ts
git commit -m "feat(convocation): client API for medal rules, generate and report"
```

### Task 5: Medals section on the ceremony page

**Files:**
- Create: `client/src/components/admin/convocation/MedalRulesSection.tsx`
- Modify: `client/src/app/admin/manage/convocation-ceremonies/[id]/page.tsx` (render the section)

**Interfaces:**
- Consumes: Task 4 functions; `getParentCourses` (`@/lib/actions/courses`); medal types list already used by `RegistrationDetailDialog`.
- Produces: `<MedalRulesSection convocationId={string} />`.

Behaviour:
- Mode switch: "Generate (locked)" / "Auto (live)", saved with `setMedalMode`.
- One card per parent course: rule rows (medal type select, min %, max %), add row, remove row, "Use defaults" (`applyDefaultRules`), Save (`saveCourseRules`). A 400 error text is shown under the card. A course with no rules shows "No auto medals".
- Generate button visible in generate mode, with confirm dialog, then a toast with `inserted` / `batches` and the `medals_generated_at` time.
- "Medal report" button: `getMedalReport` → `medalReportCsv` → download `medal-report-<convocationId>.csv`.

- [ ] **Step 1: Implement** the component and render it on the ceremony page.
- [ ] **Step 2: Type-check** `npx tsc --noEmit -p .` filtered to the two files. Expected: no errors.
- [ ] **Step 3: Check in the browser** (dev server): on convocation 4, use defaults for Certificate Course, save an overlapping row and see "Ranges overlap", generate, download the report. Expected: CSV has #2302 with CPCC31 and CPCC36 rows, Bronze, `auto`.
- [ ] **Step 4: Commit**

```bash
git add client/src/components/admin/convocation/MedalRulesSection.tsx "client/src/app/admin/manage/convocation-ceremonies/[id]/page.tsx"
git commit -m "feat(convocation): medal rules, mode, generate and report on ceremony page"
```

### Task 6: Source-aware medals on the convocation list and detail dialog

**Files:**
- Modify: `client/src/app/admin/manage/convocation/page.tsx` (per-batch medal badges, ~line 754)
- Modify: `client/src/components/admin/convocation/RegistrationDetailDialog.tsx` (medal editor ~lines 556–642)

**Interfaces:**
- Consumes: `ConvocationCourseMedal.source`; the existing save call now accepts `reset_to_auto: string[]`.

Behaviour:
- Badge style by source: `auto` = current amber badge with a small "A" suffix; `override` = amber with an "edited" mark; `manual` = current style.
- Detail dialog: medals that came as `auto` are shown pre-selected; saving sends the batch's full selection (server decides override vs manual). Each batch with an `override` row shows a "Reset to auto" button that saves `reset_to_auto: [course_code]`.

- [ ] **Step 1: Implement** the badge styles and dialog changes.
- [ ] **Step 2: Type-check** filtered to the two files. Expected: no errors.
- [ ] **Step 3: Check in the browser**: #2302 shows two Bronze "A" badges after generate; change CPCC31 to Silver in the dialog → badge shows edited Silver; "Reset to auto" → back to Bronze "A".
- [ ] **Step 4: Commit**

```bash
git add client/src/app/admin/manage/convocation/page.tsx client/src/components/admin/convocation/RegistrationDetailDialog.tsx
git commit -m "feat(convocation): show auto/override medals and reset to auto"
```
