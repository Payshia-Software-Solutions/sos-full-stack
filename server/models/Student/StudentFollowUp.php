<?php

require_once __DIR__ . '/../../helpers/SchemaGuard.php';

/**
 * Which staff member follows up which student, and what each call gave.
 * An assignment is for one student in one batch. It is never deleted: it ends, and then it keeps how far the student had come,
 * so the next staff member does not get the credit for it. Whether a student moved on is worked out from the real records, not typed in.
 */
class StudentFollowUp
{
    const RESULTS = ['promised', 'no_answer', 'call_back', 'stopped', 'wrong_number'];
    const STAGES = ['payment', 'pack', 'learning', 'documents', 'criteria', 'request', 'print', 'finished'];
    const TABLE_MISSING = '42S02';
    const MAX_STUDENTS = 1000;

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** All assignments with their calls, the newest call first. With a staff ID only theirs. */
    public function assignments($staffId = null)
    {
        $where = $staffId === null ? '' : 'WHERE a.staff_id = ?';
        $params = $staffId === null ? [] : [$staffId];
        $calls = [];
        foreach ($this->rows("SELECT c.id, c.assignment_id, c.staff_name, c.result, c.note, c.call_back, c.created_at
                FROM student_follow_up_calls c JOIN student_follow_ups a ON a.id = c.assignment_id $where ORDER BY c.id DESC", $params) as $call) {
            $id = $call['assignment_id'];
            unset($call['assignment_id']);
            $calls[$id][] = ['id' => (string)$call['id']] + $call;
        }
        return array_map(fn($row) => [
            'id' => (string)$row['id'], 'number' => $row['student_number'], 'code' => $row['course_code'],
            'staff_id' => (string)$row['staff_id'], 'staff_name' => $row['staff_name'], 'assigned_at' => $row['assigned_at'], 'ended_at' => $row['ended_at'],
            'stage_start' => $row['stage_start'], 'due_start' => (float)$row['due_start'],
            'stage_end' => $row['stage_end'], 'due_end' => $row['due_end'] === null ? null : (float)$row['due_end'],
            'calls' => $calls[$row['id']] ?? [],
        ], $this->rows("SELECT a.* FROM student_follow_ups a $where ORDER BY a.id DESC", $params));
    }

    /** The students that are assigned now. With a staff ID only theirs. */
    public function activeNumbers($staffId = null)
    {
        return array_column($this->rows('SELECT DISTINCT student_number FROM student_follow_ups WHERE ended_at IS NULL' . ($staffId === null ? '' : ' AND staff_id = ?'),
            $staffId === null ? [] : [$staffId]), 'student_number');
    }

    /**
     * $students: [number, code, stage, due] each. $staff: [id, name] each; the students are shared evenly between them.
     * A student in two batches stays with one staff member, so two people never call the same student.
     */
    public function assign(array $students, array $staff, $by)
    {
        $this->prepareTables();
        $byNumber = [];
        foreach ($students as $student) {
            $byNumber[$student['number']][$student['code']] = $student;
        }
        $held = [];
        $numbers = array_keys($byNumber);
        foreach ($this->rows('SELECT id, student_number, course_code, staff_id, staff_name FROM student_follow_ups
                WHERE ended_at IS NULL AND student_number IN (' . implode(',', array_fill(0, count($numbers), '?')) . ')', array_map('strval', $numbers)) as $row) {
            $held[$row['student_number']][$row['course_code']] = $row;
        }

        $result = ['assigned' => 0, 'kept' => 0, 'skipped' => []];
        $now = date('Y-m-d H:i:s');
        $turn = 0;
        $this->pdo->beginTransaction();
        try {
            $insert = $this->pdo->prepare('INSERT INTO student_follow_ups (student_number, course_code, staff_id, staff_name, stage_start, due_start, assigned_by, assigned_at, active_key)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
            foreach ($byNumber as $number => $courses) {
                $one = $staff[$turn % count($staff)];
                $elsewhere = array_filter(array_diff_key($held[$number] ?? [], $courses), fn($row) => (int)$row['staff_id'] !== (int)$one['id']);
                if ($elsewhere) {
                    $row = reset($elsewhere);
                    $result['skipped'][] = ['number' => (string)$number, 'staff_name' => $row['staff_name'], 'code' => $row['course_code']];
                    continue;
                }
                $turn++;
                foreach ($courses as $code => $student) {
                    $old = $held[$number][$code] ?? null;
                    if ($old && (int)$old['staff_id'] === (int)$one['id']) {
                        $result['kept']++;
                        continue;
                    }
                    if ($old) {
                        $this->end($old['id'], $student['stage'], $student['due'], $by, $now);
                    }
                    $insert->execute([$number, $code, $one['id'], $one['name'], $student['stage'], $student['due'], $by, $now, "$number|$code"]);
                    $result['assigned']++;
                }
            }
            $this->pdo->commit();
        } catch (Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
        return $result;
    }

    /** $students: [number, code, stage, due] each. Returns how many assignments ended. */
    public function remove(array $students, $by)
    {
        $ended = 0;
        $now = date('Y-m-d H:i:s');
        foreach ($students as $student) {
            $row = $this->rows('SELECT id FROM student_follow_ups WHERE active_key = ?', [$student['number'] . '|' . $student['code']])[0] ?? null;
            $ended += $row ? $this->end($row['id'], $student['stage'], $student['due'], $by, $now) : 0;
        }
        return $ended;
    }

    /** Saves one call. False when the assignment has ended, or is not of this staff member. */
    public function addCall($assignmentId, array $call, array $user, $anyStaff)
    {
        $row = $this->rows('SELECT staff_id FROM student_follow_ups WHERE id = ? AND ended_at IS NULL', [$assignmentId])[0] ?? null;
        if (!$row || (!$anyStaff && (int)$row['staff_id'] !== (int)$user['id'])) {
            return false;
        }
        $this->pdo->prepare('INSERT INTO student_follow_up_calls (assignment_id, staff_id, staff_name, result, note, call_back, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            ->execute([$assignmentId, $user['id'], $user['name'], $call['result'], $call['note'], $call['call_back'], date('Y-m-d H:i:s')]);
        return true;
    }

    private function end($id, $stage, $due, $by, $now)
    {
        $query = $this->pdo->prepare('UPDATE student_follow_ups SET ended_at = ?, ended_by = ?, stage_end = ?, due_end = ?, active_key = NULL WHERE id = ? AND ended_at IS NULL');
        $query->execute([$now, $by, $stage, $due, $id]);
        return $query->rowCount();
    }

    /** Creates the tables on first use. active_key lets the database refuse a second active assignment of the same student and batch. */
    protected function prepareTables()
    {
        schemaEnsureOnce(__FILE__, 'tables', function () {
            $this->pdo->exec("CREATE TABLE IF NOT EXISTS `student_follow_ups` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                `student_number` VARCHAR(50) NOT NULL,
                `course_code` VARCHAR(50) NOT NULL,
                `staff_id` INT NOT NULL,
                `staff_name` VARCHAR(150) NOT NULL,
                `stage_start` VARCHAR(20) NOT NULL,
                `due_start` DECIMAL(12,2) NOT NULL,
                `assigned_by` VARCHAR(100) NOT NULL,
                `assigned_at` DATETIME NOT NULL,
                `ended_at` DATETIME NULL,
                `ended_by` VARCHAR(100) NULL,
                `stage_end` VARCHAR(20) NULL,
                `due_end` DECIMAL(12,2) NULL,
                `active_key` VARCHAR(101) NULL,
                UNIQUE KEY `one_active` (`active_key`),
                KEY `by_staff` (`staff_id`, `ended_at`),
                KEY `by_student` (`student_number`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
            $this->pdo->exec("CREATE TABLE IF NOT EXISTS `student_follow_up_calls` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
                `assignment_id` INT UNSIGNED NOT NULL,
                `staff_id` INT NOT NULL,
                `staff_name` VARCHAR(150) NOT NULL,
                `result` VARCHAR(20) NOT NULL,
                `note` VARCHAR(500) NOT NULL,
                `call_back` DATE NULL,
                `created_at` DATETIME NOT NULL,
                KEY `by_assignment` (`assignment_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        });
    }

    /** No table yet means that nobody was assigned yet. */
    private function rows($sql, array $params = [])
    {
        try {
            $query = $this->pdo->prepare($sql);
            $query->execute($params);
            return $query->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            if ($e->getCode() !== self::TABLE_MISSING) {
                throw $e;
            }
            return [];
        }
    }
}
