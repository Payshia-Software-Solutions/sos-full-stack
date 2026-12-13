# Convocation podium list — design

## Intent

The announcer reads the podium list at the ceremony. It must match the final student list exactly
(per session, same order and sections), but show the name with initials.

## Goals

- One PDF per session, same sections and order as the student list (`studentListByCourse(forSession(...))`).
- Columns: #, Ceremony No, Name with Initials, Course, Medal.
- Name falls back to `name_on_certificate` when `name_with_initials` is empty.

## Non-goals

- No change to student list order rules or ceremony numbering. No Excel version.

## Approaches

- **Client builds from final report data (chosen).** Reuses `studentListByCourse`, so the podium list
  always matches the student list and the ceremony numbers.
- Server-side list: would duplicate the order logic in PHP and could drift. Rejected.

## Design

- Server: `ConvocationFinalReport` selects `name_with_initials` from `user_full_details` and returns it per row.
- Client: `client/src/lib/convocation/podium-list.ts` → `podiumRows` (pure, tested) + `buildPodiumListPdf(report, session)`.
  Course: course code; combined rows `ADV / CERT`. Medal: same text as the student list (Adv:/Cert: prefixes).
- UI: "Podium list" download per session in `FinalReportButton`.
- Builder's call (user may change): Merits students appear in Merits and in their course list, as in the student list.
