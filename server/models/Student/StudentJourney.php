<?php

/**
 * The parts of a student's journey that the full record does not have. It only reads.
 * A date or a name that was never saved is null: nothing here is guessed.
 */
class StudentJourney
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** Null when there is no such user. */
    public function get($username)
    {
        // The router leaves the last slash of the address on the number
        $username = trim($username, '/');
        $user = $this->row('SELECT username, verification_status FROM users WHERE username = ? LIMIT 1', [$username]);
        if (!$user) {
            return null;
        }
        $username = $user['username'];
        $registration = $this->registration($username);
        return [
            'lead' => $this->row('SELECT source, status, created_at FROM leads WHERE student_number = ? ORDER BY id LIMIT 1', [$username]),
            'registration' => $registration,
            'slips' => $this->slips($username, $registration['id'] ?? null),
            'verification' => $this->row('SELECT status, created_at, verified_by, verified_at, rejection_reason
                FROM student_document_verifications WHERE student_id = ? ORDER BY id DESC LIMIT 1', [$username]),
            // Staff can also verify the user without documents. The portal accepts that too
            'user_verified' => in_array(strtolower(trim((string)$user['verification_status'])), ['verified', 'approved'], true),
            'activity' => $this->activity($username),
            'pack_courses' => $this->rows("SELECT DISTINCT course_id FROM delivery_setting
                WHERE is_active = 1 AND delivery_title NOT LIKE 'Certificate Only%' AND delivery_title NOT LIKE 'Certificate & Scroll%'", [], PDO::FETCH_COLUMN),
        ];
    }

    private function registration($username)
    {
        $row = $this->row('SELECT id, created_at, selected_course, batch_preference, aprroved_status AS status, activated_by, activated_at
            FROM temp_lms_user WHERE index_number = ? ORDER BY id LIMIT 1', [$username]);
        if ($row && ctype_digit((string)$row['selected_course'])) {
            // Newer registrations save the ID of the course, older ones its name
            $row['selected_course'] = $this->value('SELECT course_name FROM parent_main_course WHERE id = ?', [$row['selected_course']]);
        }
        return $row;
    }

    /** The course payment slips, oldest first. A slip sent before the account existed has the ID of the registration as its number. */
    private function slips($username, $registrationId)
    {
        return $this->rows("SELECT id, paid_amount, paid_date, created_at, payment_status AS status FROM payment_requests
            WHERE payment_reson = 'course' AND ((number_type = 'student_number' AND unique_number = ?) OR (number_type = 'ref_number' AND unique_number = ?))
            ORDER BY created_at, id", [$username, (string)($registrationId ?? '')]);
    }

    /** The first and the last day of WinPharma and assignment work, for each course. */
    private function activity($username)
    {
        $courses = [];
        foreach ([
            'SELECT course_code, MIN(date_time) AS first, MAX(date_time) AS last FROM win_pharma_submission WHERE index_number = ? GROUP BY course_code',
            'SELECT course_code, MIN(created_at) AS first, MAX(created_at) AS last FROM course_assignments_submissions WHERE created_by = ? AND is_active = 1 GROUP BY course_code',
        ] as $sql) {
            foreach ($this->rows($sql, [$username]) as $row) {
                $code = strtoupper(trim((string)$row['course_code']));
                $known = $courses[$code] ?? null;
                $courses[$code] = [
                    'course_code' => $code,
                    'first' => $known ? min($known['first'], $row['first']) : $row['first'],
                    'last' => $known ? max($known['last'], $row['last']) : $row['last'],
                ];
            }
        }
        return array_values($courses);
    }

    private function rows($sql, array $values = [], $mode = PDO::FETCH_ASSOC)
    {
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($values);
        return $stmt->fetchAll($mode);
    }

    private function row($sql, array $values)
    {
        return $this->rows($sql, $values)[0] ?? null;
    }

    private function value($sql, array $values)
    {
        return $this->rows($sql, $values, PDO::FETCH_COLUMN)[0] ?? null;
    }
}
