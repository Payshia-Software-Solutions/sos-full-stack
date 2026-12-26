<?php
// models/CertificationCenter/StudentSummaryBulk.php
//
// Light, set-based version of the student full info for list pages
// (convocation admin and similar). It returns only student names,
// enrollments (batch info) and assignment average per batch, for many
// students in a fixed number of queries.
//
// The per-student endpoint (GET /get-student-full-info, CcEvaluation::getUserEnrollmentsFullDetails)
// is left unchanged and can still be used.

class StudentSummaryBulk
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /**
     * @param string[] $identifiers student numbers / usernames, e.g. ["PA32429", "PA/32/429"]
     * @return array map keyed by the identifier as requested:
     *   [ id => [ 'studentInfo' => [...], 'studentEnrollments' => [course_code => [...]] ] ]
     */
    public function getSummaries(array $identifiers)
    {
        $identifiers = array_values(array_unique(array_filter(array_map(function ($v) {
            return strtoupper(trim((string)$v));
        }, $identifiers), 'strlen')));
        if (empty($identifiers)) return [];

        // 1. Students (user_full_details, fallback to users)
        $students = $this->fetchStudents($identifiers);

        // requested id => student row
        $byRequest = [];
        foreach ($identifiers as $id) {
            $byRequest[$id] = $students[$id] ?? null;
        }

        $studentIds = [];
        $usernames = [];
        foreach ($byRequest as $row) {
            if (!$row) continue;
            if (!empty($row['student_id'])) $studentIds[] = $row['student_id'];
            if (!empty($row['username'])) $usernames[] = $row['username'];
        }
        $studentIds = array_values(array_unique($studentIds));
        $usernames = array_values(array_unique($usernames));

        // 2. Enrollments for all students
        $enrollmentsByStudent = [];
        $courseCodes = [];
        if (!empty($studentIds)) {
            $in = $this->placeholders($studentIds);
            $sql = "SELECT sc.`id`, sc.`course_code`, sc.`student_id`, sc.`created_at`,
                           c.`course_name` AS `batch_name`, c.`parent_course_id`,
                           p.`course_name` AS `parent_course_name`
                    FROM `student_course` sc
                    INNER JOIN `course` c ON sc.`course_code` = c.`course_code`
                    LEFT JOIN `parent_main_course` p ON c.`parent_course_id` = p.`id`
                    WHERE sc.`student_id` IN ($in)
                    ORDER BY sc.`id` DESC";
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute($studentIds);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $enrollmentsByStudent[$row['student_id']][] = $row;
                $courseCodes[$row['course_code']] = true;
            }
        }
        $courseCodes = array_keys($courseCodes);

        // 3. Assignments of those batches
        $assignmentsByCourse = [];
        if (!empty($courseCodes)) {
            $in = $this->placeholders($courseCodes);
            $stmt = $this->pdo->prepare("SELECT `assignment_id`, `course_code` FROM `assignment` WHERE `course_code` IN ($in)");
            $stmt->execute($courseCodes);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                // keyed by assignment_id like calculateAssignmentsGrades()
                $assignmentsByCourse[$row['course_code']][$row['assignment_id']] = true;
            }
        }

        // 4. Submissions of those students (grades)
        $gradesByUser = [];
        if (!empty($usernames)) {
            $in = $this->placeholders($usernames);
            $stmt = $this->pdo->prepare("SELECT `created_by`, `assignment_id`, `grade` FROM `assignment_submittion` WHERE `created_by` IN ($in)");
            $stmt->execute($usernames);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                // last row wins, same as fetchSubmissionsByStudentId()
                $gradesByUser[strtoupper($row['created_by'])][$row['assignment_id']] = (float)$row['grade'];
            }
        }

        // Build the result in the same shape the list pages read from the full info
        $result = [];
        foreach ($byRequest as $requestId => $student) {
            if (!$student) continue;
            $grades = $gradesByUser[strtoupper($student['username'] ?? '')] ?? [];
            $enrollments = [];
            foreach ($enrollmentsByStudent[$student['student_id']] ?? [] as $row) {
                $assignmentIds = array_keys($assignmentsByCourse[$row['course_code']] ?? []);
                $total = 0;
                foreach ($assignmentIds as $aid) {
                    $total += $grades[$aid] ?? 0;
                }
                $count = count($assignmentIds) > 0 ? count($assignmentIds) : 1;
                $row['assignment_grades'] = [
                    'average_grade' => number_format($total / $count, 2, '.', ''),
                ];
                $enrollments[$row['course_code']] = $row;
            }
            $result[$requestId] = [
                'studentInfo' => [
                    'id' => $student['id'] ?? null,
                    'student_id' => $student['student_id'] ?? null,
                    'username' => $student['username'] ?? null,
                    'full_name' => $student['full_name'] ?? null,
                    'name_with_initials' => $student['name_with_initials'] ?? null,
                    'name_on_certificate' => $student['name_on_certificate'] ?? null,
                ],
                'studentEnrollments' => $enrollments,
            ];
        }
        return $result;
    }

    /**
     * Students keyed by every requested identifier that matched (username or student_id).
     * Mirrors CcEvaluation::GetLmsStudentsByUserName(): newest user_full_details row first,
     * users table as fallback.
     */
    private function fetchStudents(array $identifiers)
    {
        $found = [];
        $in = $this->placeholders($identifiers);

        $stmt = $this->pdo->prepare("SELECT `id`, `student_id`, `username`, `full_name`, `name_with_initials`, `name_on_certificate`
            FROM `user_full_details`
            WHERE `username` IN ($in) OR `student_id` IN ($in)
            ORDER BY `id` DESC");
        $stmt->execute(array_merge($identifiers, $identifiers));
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            foreach ([$row['username'], $row['student_id']] as $key) {
                $key = strtoupper(trim((string)$key));
                if ($key !== '' && !isset($found[$key])) $found[$key] = $row;
            }
        }

        $missing = array_values(array_filter($identifiers, function ($id) use ($found) {
            return !isset($found[$id]);
        }));
        if (!empty($missing)) {
            $in = $this->placeholders($missing);
            $stmt = $this->pdo->prepare("SELECT `id`, `userid` AS student_id, `username`,
                    CONCAT(`fname`, ' ', `lname`) AS full_name, '' AS name_with_initials, '' AS name_on_certificate
                FROM `users`
                WHERE `username` IN ($in) OR `userid` IN ($in)
                ORDER BY `id` DESC");
            $stmt->execute(array_merge($missing, $missing));
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                foreach ([$row['username'], $row['student_id']] as $key) {
                    $key = strtoupper(trim((string)$key));
                    if ($key !== '' && !isset($found[$key])) $found[$key] = $row;
                }
            }
        }
        return $found;
    }

    private function placeholders(array $values)
    {
        return implode(',', array_fill(0, count($values), '?'));
    }
}
