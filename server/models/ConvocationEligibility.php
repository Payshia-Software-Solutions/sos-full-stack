<?php
// models/ConvocationEligibility.php

require_once __DIR__ . '/CertificationCenter/StudentSummaryBulk.php';
require_once __DIR__ . '/../helpers/CertificateConflictHelper.php';

/**
 * Courses that students of a ceremony have completed but not booked.
 *
 * The rules are those of CcEvaluation::getUserEnrollmentsFullDetails() (certificate_eligibility), worked out
 * for all bookings in a fixed number of queries. If a rule changes there, change it here too.
 */
class ConvocationEligibility
{
    const ACTIVE = "NOT IN ('rejected', 'canceled', 'cancelled')";

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** One row per booking and course, with every batch of that course that is complete. */
    public function getUnbookedCourses($convocationId)
    {
        $bookings = $this->rows("
            SELECT r.registration_id, r.reference_number, r.student_number, r.course_id, r.session, r.ceremony_number,
                   p.package_name, p.course_list AS package_courses
            FROM convocation_registrations r
            LEFT JOIN packages p ON p.package_id = r.package_id
            WHERE r.convocation_id = ? AND LOWER(TRIM(COALESCE(r.registration_status, ''))) " . self::ACTIVE . "
            ORDER BY r.registration_id", [$convocationId]);
        if (!$bookings) return [];

        $courses = [];
        foreach ($this->rows("SELECT course_code, parent_course_id, criteria_list, IFNULL(course_fee, 0) + IFNULL(registration_fee, 0) AS fee FROM course") as $c) {
            $courses[$c['course_code']] = $c;
        }
        $needed = array_column($this->rows("SELECT id, moq FROM cc_criteria_list"), 'moq', 'id');

        $students = (new StudentSummaryBulk($this->pdo))->getSummaries(array_column($bookings, 'student_number'));
        $candidates = self::candidates($bookings, $students, $courses, $this->claimedCourses($courses));

        // Each step drops students, so the big answer tables are read for few of them
        foreach ([[6], [3, 4, 5], [2, 8], [1], [7], [9]] as $criteria) {
            $affected = array_filter($candidates, fn($c) => array_intersect($criteria, $c['criteria']));
            if (!$affected) continue;
            $values = $this->values($criteria[0], $affected, $courses, $students);
            $candidates = array_filter($candidates, fn($c) => self::passes($c, $criteria, $values, $needed));
        }
        return self::shape($candidates);
    }

    public static function parentIds($courseIds, array $courses)
    {
        return array_values(array_unique(array_map(
            fn($id) => (string)($courses[$id]['parent_course_id'] ?? $id),
            certificateConflictSplit($courseIds)
        )));
    }

    /** Enrollments of booked students in courses that no active booking or order has. */
    public static function candidates(array $bookings, array $students, array $courses, array $claimed)
    {
        $candidates = [];
        foreach ($bookings as $booking) {
            $number = strtoupper(trim($booking['student_number']));
            foreach ($students[$number]['studentEnrollments'] ?? [] as $code => $enrollment) {
                $parent = (string)$enrollment['parent_course_id'];
                $criteria = array_map('intval', certificateConflictSplit($courses[$code]['criteria_list'] ?? ''));
                // No criteria means that the certificate cannot be earned
                if (!$criteria || $parent === '' || isset($claimed[$number][$parent])) continue;
                $candidates[] = [
                    'key' => "$number|" . strtoupper($code), 'number' => $number, 'code' => (string)$code, 'parent' => $parent,
                    'criteria' => $criteria, 'booking' => $booking, 'enrollment' => $enrollment,
                    'name' => $students[$number]['studentInfo']['full_name'] ?? null,
                    'in_package' => in_array($parent, certificateConflictSplit($booking['package_courses'] ?? ''), true),
                ];
            }
        }
        return $candidates;
    }

    /** $values: criteria id => candidate key => value. A missing value is 0. */
    public static function passes(array $candidate, array $criteria, array $values, array $needed)
    {
        foreach (array_intersect($candidate['criteria'], $criteria) as $id) {
            // A criteria that was deleted from the list is not checked
            if (!array_key_exists($id, $needed)) continue;
            $value = $values[$id][$candidate['key']] ?? 0;
            // 6 is the balance: nothing may be due
            if ($id === 6 ? $value > 0 : $value < (int)$needed[$id]) return false;
        }
        return true;
    }

    public static function shape(array $candidates)
    {
        $rows = [];
        foreach ($candidates as $c) {
            $key = $c['booking']['registration_id'] . '|' . $c['parent'];
            $rows[$key] = $rows[$key] ?? [
                'registration_id' => (string)$c['booking']['registration_id'],
                'reference_number' => (string)$c['booking']['reference_number'],
                'student_number' => $c['number'],
                'student_name' => $c['name'],
                'session' => $c['booking']['session'],
                'ceremony_number' => $c['booking']['ceremony_number'],
                'package_name' => $c['booking']['package_name'],
                'in_package' => $c['in_package'],
                'booked_course_ids' => certificateConflictSplit($c['booking']['course_id']),
                'course_id' => $c['parent'],
                'course_name' => $c['enrollment']['parent_course_name'] ?? $c['enrollment']['batch_name'],
                'batches' => [],
            ];
            $rows[$key]['batches'][] = ['course_code' => $c['code'], 'name' => $c['enrollment']['batch_name']];
        }
        return array_values($rows);
    }

    /** Student number => parent course id => true, from every active booking and certificate order. */
    private function claimedCourses(array $courses)
    {
        $claimed = [];
        $claims = array_merge(
            $this->rows("SELECT student_number AS student, course_id AS courses FROM convocation_registrations
                WHERE LOWER(TRIM(COALESCE(registration_status, ''))) " . self::ACTIVE),
            $this->rows("SELECT created_by AS student, course_code AS courses FROM cc_certificate_order
                WHERE LOWER(TRIM(COALESCE(certificate_status, ''))) " . self::ACTIVE)
        );
        foreach ($claims as $claim) {
            foreach (self::parentIds($claim['courses'], $courses) as $parent) {
                $claimed[strtoupper(trim($claim['student']))][$parent] = true;
            }
        }
        return $claimed;
    }

    /** Criteria id => candidate key => value, for one group of criteria. */
    private function values($criteria, array $candidates, array $courses, array $students)
    {
        $numbers = array_values(array_unique(array_column($candidates, 'number')));
        $codes = array_values(array_unique(array_column($candidates, 'code')));
        $inNumbers = $this->marks($numbers);
        $inCodes = $this->marks($codes);
        // Rows with student, code and value
        $byKey = function (array $rows) {
            $values = [];
            foreach ($rows as $row) $values[strtoupper(trim($row['student']) . '|' . $row['code'])] = $row['value'];
            return $values;
        };
        // Rows with student and value, the same for each course
        $byStudent = function (array $rows) use ($candidates) {
            $totals = [];
            foreach ($rows as $row) $totals[strtoupper(trim($row['student']))] = (int)$row['value'];
            $values = [];
            foreach ($candidates as $c) $values[$c['key']] = $totals[$c['number']] ?? 0;
            return $values;
        };

        switch ($criteria) {
            case 6:
                return [6 => $this->balances($candidates, $courses, $students)];
            case 3:
                return $this->grades($candidates, $numbers, $codes);
            case 2:
                // 8 has no value in CcEvaluation either, so it counts as 0
                return [2 => $byKey($this->rows("
                    SELECT cs.student_id AS student, ccc.CourseCode AS code, COUNT(*) AS value
                    FROM care_center_course ccc
                    JOIN care_start cs ON cs.PresCode = ccc.prescription_id
                    WHERE ccc.status = 'Active' AND cs.patient_status = 'Recovered'
                      AND ccc.CourseCode IN ($inCodes) AND cs.student_id IN ($inNumbers)
                    GROUP BY cs.student_id, ccc.CourseCode", [...$codes, ...$numbers]))];
            case 1:
                return [1 => $byStudent($this->rows("
                    SELECT index_number AS student, COUNT(*) AS value FROM hunter_saveanswer
                    WHERE answer_status = 'Correct' AND index_number IN ($inNumbers) GROUP BY index_number", $numbers))];
            case 7:
                $values = $byStudent($this->rows("
                    SELECT index_number AS student, COUNT(*) AS value FROM hp_save_answer
                    WHERE answer_status = 'Correct' AND index_number IN ($inNumbers) GROUP BY index_number", $numbers));
                // A batch without medicines has no result
                $withMedicines = array_flip(array_column($this->rows("SELECT DISTINCT CourseCode AS code FROM hp_course_medicine WHERE status = 'Active'"), 'code'));
                foreach ($candidates as $c) {
                    if (!isset($withMedicines[$c['code']])) $values[$c['key']] = 0;
                }
                return [7 => $values];
            case 9:
                $tasks = array_column($this->rows("
                    SELECT cl.course_code AS code, COUNT(*) AS value
                    FROM medi_mind_course_levels cl
                    JOIN medi_mind_level_mediciens lm ON lm.level_id = cl.level_id
                    JOIN medi_mind_medicines m ON m.id = lm.medicine_id
                    WHERE cl.course_code IN ($inCodes) GROUP BY cl.course_code", $codes), 'value', 'code');
                $done = $this->rows("
                    SELECT a.created_by AS student, cl.course_code AS code, COUNT(DISTINCT a.level_id, a.medicine_id) AS value
                    FROM (
                        SELECT DISTINCT created_by, level_id, medicine_id FROM medi_mind_student_answers
                        WHERE correct_status = 'Correct' AND created_by IN ($inNumbers)
                    ) a
                    JOIN medi_mind_course_levels cl ON cl.level_id = a.level_id AND cl.course_code IN ($inCodes)
                    JOIN medi_mind_level_mediciens lm ON lm.level_id = a.level_id AND lm.medicine_id = a.medicine_id
                    GROUP BY a.created_by, cl.course_code", [...$numbers, ...$codes]);
                foreach ($done as &$row) {
                    $total = (int)($tasks[$row['code']] ?? 0);
                    $row['value'] = $total > 0 ? (int)round($row['value'] / $total * 100, 2) : 0;
                }
                unset($row);
                return [9 => $byKey($done)];
        }
        return [];
    }

    /** What is still due for the batch. */
    private function balances(array $candidates, array $courses, array $students)
    {
        $ids = array_values(array_unique(array_filter(array_map(fn($c) => $students[$c['number']]['studentInfo']['student_id'], $candidates))));
        $marks = $this->marks($ids);
        $fees = [];
        foreach ($this->rows("SELECT student_id, course_code FROM student_course WHERE student_id IN ($marks)", $ids) as $row) {
            $key = strtoupper($row['student_id'] . '|' . $row['course_code']);
            $fees[$key] = ($fees[$key] ?? 0) + ($courses[$row['course_code']]['fee'] ?? 0);
        }
        // Rows with the same receipt number count once, the last one, as in the student's own balance
        $receipts = [];
        foreach ($this->rows("SELECT student_id, receipt_number, course_code, paid_amount + discount_amount AS amount
                FROM student_payment WHERE student_id IN ($marks) ORDER BY id", $ids) as $row) {
            $receipts[strtoupper($row['student_id'])][$row['receipt_number']] = $row;
        }
        $paid = [];
        foreach ($receipts as $student => $rows) {
            foreach ($rows as $row) {
                $key = $student . '|' . strtoupper($row['course_code']);
                $paid[$key] = ($paid[$key] ?? 0) + $row['amount'];
            }
        }
        $values = [];
        foreach ($candidates as $c) {
            $key = strtoupper($students[$c['number']]['studentInfo']['student_id'] . '|' . $c['code']);
            $values[$c['key']] = ($fees[$key] ?? 0) - ($paid[$key] ?? 0);
        }
        return $values;
    }

    /** Criteria 3, 4 and 5 are the first, second and third assignment of the batch. */
    private function grades(array $candidates, array $numbers, array $codes)
    {
        $assignments = [];
        foreach ($this->rows("SELECT assignment_id, course_code FROM assignment WHERE course_code IN ({$this->marks($codes)}) ORDER BY id", $codes) as $row) {
            $assignments[$row['course_code']][$row['assignment_id']] = true;
        }
        $grades = [];
        foreach ($this->rows("SELECT created_by, assignment_id, grade FROM assignment_submittion WHERE created_by IN ({$this->marks($numbers)}) ORDER BY id", $numbers) as $row) {
            $grades[strtoupper(trim($row['created_by']))][$row['assignment_id']] = round((float)$row['grade'], 2);
        }
        $values = [];
        foreach ($candidates as $c) {
            foreach (array_slice(array_keys($assignments[$c['code']] ?? []), 0, 3) as $i => $assignment) {
                $values[3 + $i][$c['key']] = $grades[$c['number']][$assignment] ?? 0;
            }
        }
        return $values;
    }

    private function marks(array $values)
    {
        return implode(',', array_fill(0, count($values), '?'));
    }

    private function rows($sql, array $params = [])
    {
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
