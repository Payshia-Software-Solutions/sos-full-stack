<?php

require_once __DIR__ . '/../../helpers/FileCache.php';

/**
 * The journey of every student and batch at once, for the progress report. It only reads.
 * The rules are those of CcEvaluation::getUserEnrollmentsFullDetails(). If a rule changes there, change it here too.
 */
class StudentProgress
{
    /** Seconds. The answer tables have millions of rows. */
    const WORK_TTL = 1800;
    /** The parts of the work, each one request, so that they can load side by side. */
    const WORK_PARTS = ['care', 'medimind', 'other'];
    /** Enrollments for one Ceylon Pharmacy query. The database stops a query after 20 seconds. */
    const CARE_CHUNK = 2000;
    /** Up to this many students are looked up by their numbers, always fresh. For more, the scores of everybody are faster. */
    const FEW_STUDENTS = 200;
    /** Answers for one MediMind query. */
    const ANSWERS_CHUNK = 500000;

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /**
     * Students with their enrollments, payments, packs, documents and certificates. Never cached: it has names and phone numbers.
     * $numbers: only these students, null for all.
     */
    public function students(?array $numbers = null)
    {
        $courses = array_column($this->rows("SELECT c.course_code, c.course_name, c.parent_course_id, c.criteria_list, c.start_date, p.course_name AS parent_course_name,
                IFNULL(c.course_fee, 0) + IFNULL(c.registration_fee, 0) AS fee
            FROM course c LEFT JOIN parent_main_course p ON p.id = c.parent_course_id"), null, 'course_code');

        $students = $numberOf = $ids = [];
        foreach ($this->rows("SELECT u.username, u.status, u.verification_status, d.student_id, d.full_name, d.telephone_1
                FROM users u JOIN user_full_details d ON d.username = u.username WHERE u.userlevel = 'Student'" . $this->only('d.username', $numbers) . ' ORDER BY d.id') as $row) {
            $number = self::key($row['username']);
            $ids[] = $row['student_id'];
            $numberOf[self::key($row['student_id'])] = $number;
            $students[$number] = [
                'number' => $number, 'name' => $row['full_name'], 'phone' => $row['telephone_1'],
                'active' => self::key($row['status']) !== 'INACTIVE',
                'verified' => in_array(self::key($row['verification_status']), ['VERIFIED', 'APPROVED'], true),
                'documents' => null, 'slip_waiting' => null, 'courses' => [], 'packs' => [], 'certificates' => [], 'bookings' => [], 'orders' => [],
            ];
        }

        if ($numbers === null) $ids = null;
        foreach ($this->rows('SELECT id, student_id, course_code, created_at FROM student_course WHERE 1 = 1' . $this->only('student_id', $ids) . ' ORDER BY id') as $row) {
            $number = $numberOf[self::key($row['student_id'])] ?? null;
            $course = $courses[$row['course_code']] ?? null;
            if ($number === null || !$course) continue;
            $code = $course['course_code'];
            $fee = ($students[$number]['courses'][$code]['due'] ?? 0) + (float)$course['fee'];
            $students[$number]['courses'][$code] = ['id' => (string)$row['id'], 'code' => $code, 'enrolled' => $row['created_at'], 'due' => $fee, 'payments' => 0, 'last_paid' => null];
        }

        // Rows with the same receipt number count once, the last one, as in the student's own balance
        $receipts = [];
        foreach ($this->rows('SELECT student_id, receipt_number, course_code, IFNULL(paid_amount, 0) + IFNULL(discount_amount, 0) AS amount, paid_date
                FROM student_payment WHERE 1 = 1' . $this->only('student_id', $ids) . ' ORDER BY id') as $row) {
            $receipts[self::key($row['student_id'])][$row['receipt_number']] = $row;
        }
        foreach ($receipts as $studentId => $rows) {
            $number = $numberOf[$studentId] ?? null;
            foreach ($rows as $row) {
                if ($number === null || !isset($students[$number]['courses'][$row['course_code']])) continue;
                $course = &$students[$number]['courses'][$row['course_code']];
                $course['due'] -= (float)$row['amount'];
                $course['payments']++;
                $course['last_paid'] = max($course['last_paid'], $row['paid_date']);
                unset($course);
            }
        }

        $add = function ($list, array $rows) use (&$students) {
            foreach ($rows as $row) {
                $number = self::key($row['student']);
                unset($row['student']);
                if (isset($students[$number])) $students[$number][$list][] = $row;
            }
        };
        $add('packs', $this->rows("SELECT o.index_number AS student, o.course_code, o.order_date, o.send_date, o.received_date, o.current_status, o.order_recived_status, s.delivery_title
            FROM delivery_orders o LEFT JOIN delivery_setting s ON s.id = o.delivery_id WHERE 1 = 1" . $this->only('o.index_number', $numbers)));
        $add('certificates', $this->rows("SELECT student_number AS student, course_code, certificate_id, print_date, print_status, type
            FROM user_certificate_print_status WHERE type = 'Certificate'" . $this->only('student_number', $numbers)));
        $add('bookings', $this->rows("SELECT student_number AS student, reference_number, course_id, batch_codes, registered_at, registration_status, payment_status FROM convocation_registrations WHERE 1 = 1" . $this->only('student_number', $numbers)));
        $add('orders', $this->rows("SELECT created_by AS student, id, course_code, batch_codes, created_at, certificate_status, print_status, is_active FROM cc_certificate_order WHERE 1 = 1" . $this->only('created_by', $numbers)));

        foreach ($this->rows('SELECT student_id, status, created_at, verified_at FROM student_document_verifications WHERE 1 = 1' . $this->only('student_id', $numbers) . ' ORDER BY id') as $row) {
            $number = self::key($row['student_id']);
            unset($row['student_id']);
            if (isset($students[$number])) $students[$number]['documents'] = $row;
        }
        foreach ($this->waitingSlips($numbers) as $number => $day) {
            if (isset($students[$number])) $students[$number]['slip_waiting'] = $day;
        }

        $students = array_values(array_filter($students, fn($student) => $student['courses']));
        foreach ($students as &$student) $student['courses'] = array_values($student['courses']);
        unset($student);

        return [
            'batches' => array_values(array_map(fn($c) => [
                'code' => $c['course_code'], 'name' => $c['course_name'], 'parent_id' => (string)$c['parent_course_id'], 'parent_name' => $c['parent_course_name'], 'start_date' => $c['start_date'],
                'criteria' => array_values(array_filter(array_map('trim', explode(',', (string)$c['criteria_list'])), 'strlen')),
            ], $courses)),
            'criteria' => $this->rows('SELECT id, list_name, moq FROM cc_criteria_list ORDER BY id'),
            'pack_courses' => $this->rows("SELECT DISTINCT course_id FROM delivery_setting
                WHERE is_active = 1 AND delivery_title NOT LIKE 'Certificate Only%' AND delivery_title NOT LIKE 'Certificate & Scroll%'", PDO::FETCH_COLUMN),
            'students' => $students,
        ];
    }

    /** Scores by student number, or by "number|batch". $numbers: only these students, null for all. */
    public function work($part, ?array $numbers = null)
    {
        if ($numbers !== null && count($numbers) <= self::FEW_STUDENTS) return $this->findWork($part, $numbers);
        $work = $this->allWork($part);
        return $numbers === null ? $work : self::pick($work, $numbers);
    }

    public static function pick(array $work, array $numbers)
    {
        $wanted = array_flip(array_map([self::class, 'key'], $numbers));
        foreach ($work as $name => $values) {
            if ($name === 'hunter_pro_batches') continue;
            $work[$name] = (object)array_filter((array)$values, fn($key) => isset($wanted[explode('|', $key, 2)[0]]), ARRAY_FILTER_USE_KEY);
        }
        return $work;
    }

    /** It has no names, so it can be cached. */
    private function allWork($part)
    {
        $key = implode('|', ['student-progress-v1', $part, $_ENV['DB_HOST'] ?? '', $_ENV['DB_DATABASE'] ?? '']);
        return (new FileCache())->remember($key, self::WORK_TTL, fn() => $this->findWork($part, null));
    }

    private function findWork($part, ?array $numbers)
    {
        switch ($part) {
            case 'care':
                return ['care' => (object)$this->care($numbers)];
            case 'medimind':
                return ['medimind' => (object)$this->mediMind($numbers)];
            default:
                return [
                    'hunter' => (object)$this->correctAnswers('hunter_saveanswer', $numbers), 'hunter_pro' => (object)$this->correctAnswers('hp_save_answer', $numbers),
                    'hunter_pro_batches' => $this->rows("SELECT DISTINCT CourseCode FROM hp_course_medicine WHERE status = 'Active'", PDO::FETCH_COLUMN),
                    'grades' => (object)$this->grades($numbers), 'activity' => (object)$this->activity($numbers),
                ];
        }
    }

    /** Seconds. A day in the past does not change, so this can be old. The page counts who is done from the scores. */
    const DAYS_TTL = 21600;
    /** Students for one MediMind query of doneDays(). */
    const DAYS_CHUNK = 250;

    /**
     * The day each student of a batch met each certificate criterion: student number => [criterion ID => day].
     * A test has the day the staff saved the marks that count, also when it was not passed: the scores say who passed. Null for a batch that does not exist.
     */
    public function doneDays($code)
    {
        $stmt = $this->pdo->prepare('SELECT course_code, criteria_list, IFNULL(course_fee, 0) + IFNULL(registration_fee, 0) AS fee FROM course WHERE course_code = ?');
        $stmt->execute([$code]);
        $course = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$course) return null;
        $key = implode('|', ['student-progress-days-v1', $course['course_code'], $course['criteria_list'], $_ENV['DB_HOST'] ?? '', $_ENV['DB_DATABASE'] ?? '']);
        return (new FileCache())->remember($key, self::DAYS_TTL, fn() => $this->findDoneDays($course));
    }

    private function findDoneDays(array $course)
    {
        $code = $course['course_code'];
        $stmt = $this->pdo->prepare("SELECT d.username, sc.student_id, COUNT(*) AS times, MIN(sc.created_at) AS enrolled FROM student_course sc
            JOIN user_full_details d ON d.student_id = sc.student_id WHERE sc.course_code = ? GROUP BY d.username, sc.student_id");
        $stmt->execute([$code]);
        $students = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $numbers = array_values(array_unique(array_column($students, 'username')));
        $enrolled = array_flip(array_map([self::class, 'key'], $numbers));
        $needed = array_column($this->rows('SELECT id, moq FROM cc_criteria_list'), 'moq', 'id');

        $days = [];
        $save = function ($student, $criterion, $day) use (&$days, $enrolled) {
            $student = self::key($student);
            // Some old rows have the date 0000-00-00. A test can have submissions of students from other batches
            if ((string)$day > '2000' && isset($enrolled[$student])) $days[$student][$criterion] = substr($day, 0, 10);
        };
        foreach (array_filter(array_map('trim', explode(',', (string)$course['criteria_list'])), 'strlen') as $id) {
            $moq = (int)($needed[$id] ?? 0);
            if (in_array($id, ['3', '4', '5'], true)) {
                $this->testDays($code, $id - 3, fn($student, $day) => $save($student, $id, $day));
            } elseif ($id === '6') {
                $this->paidDays($course, $students, fn($student, $day) => $save($student, $id, $day));
            } else {
                foreach ($this->gameDays($id, $code, $numbers, $moq) as $student => $day) $save($student, $id, $day);
            }
        }
        return ['days' => (object)$days];
    }

    /** The day a student reached the needed number of patients, answers or percent. */
    private function gameDays($id, $code, array $numbers, $moq)
    {
        $fetch = function ($sql, array $values) {
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute($values);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        };
        // $from gives one row for each patient, answer or medicine
        $nth = fn($from, array $values, $place) => array_column($fetch("SELECT student, day FROM (SELECT student, day, ROW_NUMBER() OVER (PARTITION BY student ORDER BY day) AS place FROM ($from) d) p
            WHERE place = " . (int)$place, $values), 'day', 'student');
        $batch = '(SELECT DISTINCT d.username FROM student_course sc JOIN user_full_details d ON d.student_id = sc.student_id WHERE sc.course_code = ?) e';
        switch ($id) {
            case '1':
            case '7':
                $table = $id === '1' ? 'hunter_saveanswer' : 'hp_save_answer';
                return $nth("SELECT a.index_number AS student, a.created_at AS day FROM $batch JOIN $table a ON a.index_number = e.username AND a.answer_status = 'Correct'", [$code], $moq);
            case '2':
                return $nth("SELECT cs.student_id AS student, cs.time AS day FROM $batch JOIN care_start cs ON cs.student_id = e.username AND cs.patient_status = 'Recovered'
                    JOIN care_center_course ccc ON ccc.CourseCode = ? AND ccc.prescription_id = cs.PresCode AND ccc.status = 'Active'", [$code, $code], $moq);
            case '9':
                $tasks = 'FROM medi_mind_course_levels cl JOIN medi_mind_level_mediciens lm ON lm.level_id = cl.level_id JOIN medi_mind_medicines m ON m.id = lm.medicine_id WHERE cl.course_code = ?';
                $total = (int)$fetch("SELECT COUNT(*) AS total $tasks", [$code])[0]['total'];
                $days = [];
                foreach ($total > 0 ? array_chunk($numbers, self::DAYS_CHUNK) : [] as $part) {
                    $in = implode(',', array_fill(0, count($part), '?'));
                    // The first correct answer of each medicine counts
                    $days += $nth("SELECT a.created_by AS student, a.day FROM (SELECT created_by, level_id, medicine_id, MIN(created_at) AS day FROM medi_mind_student_answers
                            WHERE created_by IN ($in) AND correct_status = 'Correct' GROUP BY created_by, level_id, medicine_id) a
                        JOIN (SELECT DISTINCT lm.level_id, lm.medicine_id $tasks) t ON t.level_id = a.level_id AND t.medicine_id = a.medicine_id",
                        [...$part, $code], max(1, (int)ceil($total * $moq / 100)));
                }
                return $days;
            default:
                return [];
        }
    }

    /** $place: 0 to 2, the place of the test in the batch, as in grades(). */
    private function testDays($code, $place, callable $save)
    {
        $stmt = $this->pdo->prepare('SELECT assignment_id FROM assignment WHERE course_code = ?');
        $stmt->execute([$code]);
        $test = array_values(array_unique($stmt->fetchAll(PDO::FETCH_COLUMN)))[$place] ?? null;
        if ($test === null) return;
        $stmt = $this->pdo->prepare('SELECT created_by, created_at FROM assignment_submittion WHERE assignment_id = ? ORDER BY id');
        $stmt->execute([$test]);
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) $save($row['created_by'], $row['created_at']);
    }

    /** The day of the payment that brought the balance to 0, or of the enrollment when the course is free. */
    private function paidDays(array $course, array $students, callable $save)
    {
        $stmt = $this->pdo->prepare('SELECT p.student_id, p.receipt_number, p.course_code, IFNULL(p.paid_amount, 0) + IFNULL(p.discount_amount, 0) AS amount, p.paid_date
            FROM student_payment p WHERE p.student_id IN (SELECT student_id FROM student_course WHERE course_code = ?) ORDER BY p.id');
        $stmt->execute([$course['course_code']]);
        // As in students(): the last row of a receipt number counts
        $receipts = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) $receipts[self::key($row['student_id'])][$row['receipt_number']] = $row;
        foreach ($students as $student) {
            $due = $course['fee'] * $student['times'];
            $paid = array_filter($receipts[self::key($student['student_id'])] ?? [], fn($row) => $row['course_code'] === $course['course_code']);
            usort($paid, fn($a, $b) => strcmp((string)$a['paid_date'], (string)$b['paid_date']));
            $day = $due <= 0 ? $student['enrolled'] : null;
            foreach ($paid as $row) {
                $due -= (float)$row['amount'];
                if ($due <= 0 && $day === null) $day = $row['paid_date'];
            }
            $save($student['username'], $day);
        }
    }

    /** Batches put together until each group has about $size enrollments. */
    public static function chunks(array $counts, $size)
    {
        $chunks = [];
        $total = $size;
        foreach ($counts as $code => $count) {
            if ($total + $count > $size) {
                $chunks[] = [];
                $total = 0;
            }
            $chunks[count($chunks) - 1][] = (string)$code;
            $total += $count;
        }
        return $chunks;
    }

    /** Recovered patients. */
    private function care(?array $numbers)
    {
        $counts = array_column($this->rows('SELECT course_code, COUNT(*) AS total FROM student_course GROUP BY course_code'), 'total', 'course_code');
        $values = [];
        // A few students need only one query
        foreach ($numbers === null ? self::chunks($counts, self::CARE_CHUNK) : array_filter([array_map('strval', array_keys($counts))]) as $codes) {
            $stmt = $this->pdo->prepare("SELECT e.username, e.course_code, COUNT(*) AS total
                FROM (SELECT DISTINCT d.username, sc.course_code FROM student_course sc JOIN user_full_details d ON d.student_id = sc.student_id
                    WHERE sc.course_code IN (" . implode(',', array_fill(0, count($codes), '?')) . ')' . $this->only('d.username', $numbers) . ") e
                JOIN care_start cs ON cs.student_id = e.username AND cs.patient_status = 'Recovered'
                JOIN care_center_course ccc ON ccc.CourseCode = e.course_code AND ccc.prescription_id = cs.PresCode AND ccc.status = 'Active'
                GROUP BY e.username, e.course_code");
            $stmt->execute($codes);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $values[self::key($row['username']) . '|' . $row['course_code']] = (int)$row['total'];
            }
        }
        return $values;
    }

    /** Percent of the tasks with a correct answer. */
    private function mediMind(?array $numbers)
    {
        $tasks = array_column($this->rows('SELECT cl.course_code, COUNT(*) AS total FROM medi_mind_course_levels cl
            JOIN medi_mind_level_mediciens lm ON lm.level_id = cl.level_id JOIN medi_mind_medicines m ON m.id = lm.medicine_id GROUP BY cl.course_code'), 'total', 'course_code');
        $courses = [];
        foreach ($this->rows('SELECT DISTINCT course_code, level_id FROM medi_mind_course_levels') as $row) $courses[$row['level_id']][] = $row['course_code'];

        $valid = array_flip($this->rows("SELECT CONCAT(level_id, '|', medicine_id) FROM medi_mind_level_mediciens", PDO::FETCH_COLUMN));

        // A part of the table at a time, so that no query comes near the limit, also when the table grows
        $correct = [];
        $parts = [];
        if ($numbers === null) {
            $last = (int)$this->rows('SELECT MAX(id) FROM medi_mind_student_answers', PDO::FETCH_COLUMN)[0];
            for ($from = 1; $from <= $last; $from += self::ANSWERS_CHUNK) $parts[] = " AND id BETWEEN $from AND " . ($from + self::ANSWERS_CHUNK - 1);
        } else {
            $parts[] = $this->only('created_by', $numbers);
        }
        foreach ($parts as $part) {
            foreach ($this->rows("SELECT created_by, level_id, GROUP_CONCAT(DISTINCT medicine_id) AS medicines FROM medi_mind_student_answers
                    WHERE correct_status = 'Correct'$part GROUP BY created_by, level_id") as $row) {
                if (!isset($courses[$row['level_id']])) continue;
                foreach (explode(',', (string)$row['medicines']) as $medicine) {
                    if (isset($valid[$row['level_id'] . '|' . $medicine])) $correct[self::key($row['created_by'])][$row['level_id']][$medicine] = true;
                }
            }
        }
        $done = [];
        foreach ($correct as $number => $levels) {
            foreach ($levels as $level => $medicines) {
                foreach ($courses[$level] as $code) $done["$number|$code"] = ($done["$number|$code"] ?? 0) + count($medicines);
            }
        }
        // The work of the batches that a student is not in is of no use, and makes the answer many times bigger
        $enrolled = array_flip($this->rows("SELECT CONCAT(UPPER(TRIM(d.username)), '|', sc.course_code) FROM student_course sc
            JOIN user_full_details d ON d.student_id = sc.student_id WHERE 1 = 1" . $this->only('d.username', $numbers), PDO::FETCH_COLUMN));
        $values = [];
        foreach (array_intersect_key($done, $enrolled) as $key => $total) {
            $all = (int)($tasks[explode('|', $key, 2)[1]] ?? 0);
            $values[$key] = $all > 0 ? (int)round($total / $all * 100, 2) : 0;
        }
        return $values;
    }

    private function correctAnswers($table, ?array $numbers)
    {
        $values = [];
        foreach ($this->rows("SELECT index_number, COUNT(*) AS total FROM $table WHERE answer_status = 'Correct'" . $this->only('index_number', $numbers) . ' GROUP BY index_number') as $row) {
            $values[self::key($row['index_number'])] = (int)$row['total'];
        }
        return $values;
    }

    /** The grades of the first three assignments of the batch. With several submissions, the last one counts. */
    private function grades(?array $numbers)
    {
        $places = $seen = [];
        foreach ($this->rows('SELECT assignment_id, course_code FROM assignment') as $row) {
            if (isset($seen[$row['course_code']][$row['assignment_id']])) continue;
            $seen[$row['course_code']][$row['assignment_id']] = true;
            $places[$row['assignment_id']][] = [$row['course_code'], count($seen[$row['course_code']]) - 1];
        }
        $values = [];
        foreach ($this->rows('SELECT created_by, assignment_id, grade FROM assignment_submittion WHERE 1 = 1' . $this->only('created_by', $numbers) . ' ORDER BY id') as $row) {
            foreach ($places[$row['assignment_id']] ?? [] as [$code, $place]) {
                if ($place > 2) continue;
                $key = self::key($row['created_by']) . '|' . $code;
                $values[$key] = $values[$key] ?? [0, 0, 0];
                $values[$key][$place] = round((float)$row['grade'], 2);
            }
        }
        return $values;
    }

    /** The first and the last day of WinPharma and assignment work. */
    private function activity(?array $numbers)
    {
        $values = [];
        foreach ([
            'SELECT index_number AS student, course_code, MIN(date_time) AS first, MAX(date_time) AS last FROM win_pharma_submission
                WHERE 1 = 1' . $this->only('index_number', $numbers) . ' GROUP BY index_number, course_code',
            'SELECT created_by AS student, course_code, MIN(created_at) AS first, MAX(created_at) AS last FROM course_assignments_submissions WHERE is_active = 1'
                . $this->only('created_by', $numbers) . ' GROUP BY created_by, course_code',
        ] as $sql) {
            foreach ($this->rows($sql) as $row) {
                $key = self::key($row['student']) . '|' . self::key($row['course_code']);
                [$first, $last] = [substr((string)$row['first'], 0, 10), substr((string)$row['last'], 0, 10)];
                $values[$key] = isset($values[$key]) ? [min($values[$key][0], $first), max($values[$key][1], $last)] : [$first, $last];
            }
        }
        return $values;
    }

    /** Student number => day of the newest course slip that nobody has checked. */
    private function waitingSlips(?array $numbers)
    {
        $numberOf = array_column($this->rows("SELECT id, index_number FROM temp_lms_user WHERE index_number LIKE 'PA%'" . $this->only('index_number', $numbers)), 'index_number', 'id');
        // A slip has the student number, or the ID of the registration
        $senders = $numbers === null ? null : [...$numbers, ...array_keys($numberOf)];
        $days = [];
        foreach ($this->rows("SELECT unique_number, number_type, MAX(created_at) AS day FROM payment_requests
                WHERE payment_reson = 'course' AND payment_status = 'Pending'" . $this->only('unique_number', $senders) . ' GROUP BY unique_number, number_type') as $row) {
            $number = self::key($row['number_type'] === 'ref_number' ? ($numberOf[$row['unique_number']] ?? '') : $row['unique_number']);
            if ($number !== '') $days[$number] = max($days[$number] ?? '', substr($row['day'], 0, 10));
        }
        return $days;
    }

    /** The part of a WHERE that keeps only these values. Null keeps all. */
    private function only($column, ?array $values)
    {
        if ($values === null) return '';
        return $values ? " AND $column IN (" . implode(', ', array_map(fn($value) => $this->pdo->quote((string)$value), $values)) . ')' : ' AND 1 = 0';
    }

    private static function key($text)
    {
        return strtoupper(trim((string)$text));
    }

    private function rows($sql, $mode = PDO::FETCH_ASSOC)
    {
        return $this->pdo->query($sql)->fetchAll($mode);
    }
}
