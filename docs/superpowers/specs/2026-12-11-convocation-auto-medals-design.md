# Convocation auto medals by batch result: design

Date: 2026-12-11
Branch: feature/course-page-cms

## Why

Today admins assign every convocation medal by hand, per booking and per batch.
Most medals follow a fixed rule (the batch result), so the hand work is slow and
error-prone. Admins want those medals assigned from the result, with ranges they
control, and only the merit medal left to hand assignment. They also need the
medal list as a report.

## Goals

- Medals assigned automatically from each booked batch's result, using rules per
  convocation and per parent course.
- Default rules for a course: Gold 90 to 100, Silver 75 to 89.99, Bronze 50 to 74.99.
  Admin can change, add or remove rules.
- Participation-style medals: a rule with range 0 to 100, so every booked batch
  of that course gets it (for example Workshop).
- A per-convocation mode, chosen by the admin:
  - `generate` (default): medals are saved and locked when the admin presses
    "Generate medals". Later grade changes do not change them until the admin
    generates again.
  - `auto`: medals are not saved; they are calculated from the current result
    each time a booking is shown or exported.
- Merit medal (and any other medal without a rule) stays manual only.
- Admin can still change an auto medal by hand; that change survives regeneration.
- A medal report (CSV) per convocation.

## Non-goals

- No change to how batch results are calculated (assignment average, as in
  `CcEvaluation::calculateAssignmentsGrades`).
- No rules per batch. Rules are per parent course; every batch of the course uses them.
- No student-facing view of medals in this work.

## Anti-goals

- Regeneration must never remove or change a manual medal.
- A rule change must never change medals already generated in `generate` mode
  until the admin generates again.
- Two medals of the same rule set must never be given for one result
  (overlapping ranges are refused on save).

## Constraints

- PHP server (`server/`, PDO, plain routes arrays), Next.js admin client (`client/`).
- Production DB is MySQL/MariaDB at the live host; schema changes go in
  `server/migrations/*.sql`, run by hand.
- Existing data: `convocation_medal_types` (medal names/colors) and
  `convocation_registration_medals` (per-batch medals: registration_id,
  course_id, course_code, medal_type_id) already hold hand-assigned medals.
  Those rows must keep working and count as manual.
- `ConvocationRegistration::saveCourseMedals` currently deletes all medals of a
  registration and inserts the new list. It must only touch the rows it owns.
- Batch results come from `StudentSummaryBulk::getSummaries` (one query set for
  many students), so generate/report runs over all bookings in a few queries.

## Approaches considered

1. **New rules table, mode column, source column; calculate on the server. (picked)**
   Rules can be validated and queried; "auto or manual" is stored per medal;
   page, report and generate share one server function.
2. Rules as a JSON column on `convocations`. Quicker, but hard to validate and to
   query in reports.
3. Rules on the server, calculation in the browser. Less server code, but the
   logic is copied into page and export, and nothing can generate without the page.

The admin picked 1 because medals go on certificates and the stage list, so the
rules and the auto/manual origin must be stored and reportable.

## Design

### Data

Migration `server/migrations/2026_12_11_convocation_auto_medals.sql`:

```sql
CREATE TABLE IF NOT EXISTS convocation_medal_rules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  convocation_id INT NOT NULL,
  parent_course_id INT NOT NULL,
  medal_type_id INT NOT NULL,
  min_percent DECIMAL(5,2) NOT NULL,
  max_percent DECIMAL(5,2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rule (convocation_id, parent_course_id, medal_type_id),
  KEY idx_rule_conv_course (convocation_id, parent_course_id)
);

ALTER TABLE convocations
  ADD medal_mode ENUM('generate','auto') NOT NULL DEFAULT 'generate',
  ADD medals_generated_at DATETIME NULL;

ALTER TABLE convocation_registration_medals
  ADD source ENUM('auto','manual','override') NOT NULL DEFAULT 'manual';
```

Existing medal rows become `manual` through the default.

- `auto`: written by generate.
- `manual`: added by hand and has no rule (merit and similar). Never blocks auto medals.
- `override`: a hand change to a medal that has a rule for the batch's course
  (for example Gold changed to Silver). A batch with an `override` row gets no
  auto medal from generate or from auto mode.

### Matching a result to a medal

- Result = the batch's `average_grade` (0 to 100), from `StudentSummaryBulk`.
- A rule matches when `min_percent <= result <= max_percent`.
- Rules of one convocation and course must not overlap; save is refused if they do.
  Range bounds are inclusive, two decimals.
- A course with no rules gets no auto medal.
- A result below every range gets no auto medal.
- One batch can get one auto medal per course rule set (ranges do not overlap), plus any manual medals.

### Which batches

For each booking of the convocation, for each parent course id in its
`course_id` (deduplicated), every enrollment of the student whose
`parent_course_id` equals it is a booked batch (same as the admin page shows today).

### Server

New model `server/models/ConvocationMedalRule.php`:
- `getRules(convocationId)`, grouped by parent course.
- `saveCourseRules(convocationId, parentCourseId, rules[])`: validate
  (0 <= min <= max <= 100, no overlap, medal type exists), then replace that
  course's rules in a transaction.
- `seedDefaultRules(convocationId, parentCourseId)`: Gold/Silver/Bronze defaults,
  found by medal type name; skipped if a type is missing.

New service `server/models/ConvocationAutoMedals.php`:
- `calculate(convocationId, registrationIds = null)`: load bookings, rules and
  `StudentSummaryBulk` summaries; return per registration and batch:
  `{course_id, course_code, result, medal_type_id}` for auto medals.
- `generate(convocationId)`: in one transaction, delete rows with `source='auto'`
  for the convocation's registrations, then insert the calculated ones as
  `source='auto'`. Skip a batch that has an `override` row, and skip a medal
  type the batch already has as `manual`. Set `medals_generated_at`. Return counts.
- Hand edits (`saveCourseMedals`): for each batch in the request, a medal type
  that has a rule for the batch's parent course is stored as `override` and the
  batch's `auto` rows are removed; a medal type without a rule (merit) is stored
  as `manual`. Removing all ruled medals from a batch by hand also leaves an
  `override` marker so generate does not add them back: store it as a row with
  `medal_type_id = 0` and `source='override'`, hidden from display and reports.
- "Reset to auto" for a batch: deletes its `override` rows; the next generate
  (or auto mode) fills it again.

`saveCourseMedals` changes to delete and insert only `manual` and `override` rows
for the batches in the request, leaving `auto` rows to generate (except as above).

Reading bookings (`getAllRegistrations`, by-convocation list, single booking):
- `generate` mode: `course_medals` from the table, each item with `source`.
- `auto` mode: stored manual rows plus calculated auto medals (`source='auto'`), not saved.

Routes (in `ConvocationRegistrationRoutes.php` or a new
`convocationMedalRuleRoutes.php`):
- `GET  /convocations/{id}/medal-rules`
- `PUT  /convocations/{id}/medal-rules/{parentCourseId}` body `{rules:[{medal_type_id,min_percent,max_percent}]}`
- `POST /convocations/{id}/medal-rules/{parentCourseId}/defaults`
- `PUT  /convocations/{id}/medal-mode` body `{medal_mode}`
- `POST /convocations/{id}/generate-medals` returns counts
- `GET  /convocations/{id}/medal-report` returns rows (CSV is built in the client,
  like the existing export)

### Admin client

- Ceremony page (`client/src/app/admin/manage/convocation-ceremonies/[id]`): a
  "Medals" section:
  - Mode switch: Generate (locked) / Auto (live).
  - Per parent course: rule rows (medal type, min %, max %), add/remove,
    "Use defaults", Save. Overlap errors shown inline.
  - Generate button (generate mode), with last generated time and the counts.
- Convocation admin list (`client/src/app/admin/manage/convocation/page.tsx`):
  medal badges per batch show auto vs manual (for example a small "A" or outline).
  Manual edit keeps working; it saves as manual.
- Report: "Medal report" button → CSV with Ref, ceremony #, student number,
  name on certificate, parent course, batch code, batch name, result %, medal,
  source (auto/manual), session.

## Calls made by Claude (check these)

- Range bounds inclusive with two decimals; defaults 90–100, 75–89.99, 50–74.99
  (the request had 75 in both Silver and Bronze; 75 goes to Silver).
- Defaults are seeded per course by medal type name (Gold, Silver, Bronze).
- A hand change to a ruled medal (for example Gold to Silver) is an override:
  generate leaves that batch alone until the admin presses "Reset to auto".
  A merit (unruled) medal never stops the batch's auto medal.
- The unique key `uq_reg_batch_medal` allows the `medal_type_id = 0` override marker,
  one per batch.
- Report built as CSV in the browser, like the current export.

## Left to the builder

- Exact UI layout of the Medals section.
- Whether routes live in a new routes file or an existing one.
- Batching size for `StudentSummaryBulk` during generate (it accepts 500 ids).
