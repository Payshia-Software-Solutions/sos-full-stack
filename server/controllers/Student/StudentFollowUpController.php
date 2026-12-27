<?php

require_once __DIR__ . '/../../helpers/CertificateConflictHelper.php';
require_once __DIR__ . '/../../helpers/StaffLogin.php';
require_once __DIR__ . '/../../models/Student/StudentFollowUp.php';

/** An Admin with full access assigns students and sees everybody. Other staff see and call only their own students. */
class StudentFollowUpController
{
    const PAGE = '/admin/manage/student-follow-up';
    const LOCK = 'student_follow_up';

    private $pdo;
    private $followUp;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        $this->followUp = new StudentFollowUp($pdo);
    }

    public static function canOpen(array $user)
    {
        return $user['pages'] === null || in_array(self::PAGE, $user['pages'], true);
    }

    public function index()
    {
        if (!$user = $this->user()) {
            return;
        }
        $manages = AdminPageAccess::canManage($user);
        $this->run(fn() => [
            'can_assign' => $manages,
            'staff' => $manages ? array_map(fn($one) => ['id' => $one['id'], 'name' => StaffLogin::name($one), 'can_open' => self::canOpen($one)], (new AdminPageAccess($this->pdo))->getStaff()) : [],
            'assignments' => $this->followUp->assignments($manages ? null : $user['id']),
        ]);
    }

    /** Body: { staff_ids: ["5"], students: [{ number, code, stage, due }] } */
    public function assign()
    {
        if (!$user = $this->user(true)) {
            return;
        }
        $data = json_decode(file_get_contents('php://input'), true);
        $students = self::checkedStudents($data);
        if (is_string($students)) {
            return $this->fail(400, $students);
        }
        $ids = is_array($data['staff_ids'] ?? null) ? array_unique(array_filter($data['staff_ids'], fn($id) => is_string($id) && ctype_digit($id))) : [];
        $staff = [];
        foreach ($ids as $id) {
            $one = (new AdminPageAccess($this->pdo))->getStaffUser('id', $id);
            if (!$one || !self::canOpen($one)) {
                return $this->fail(400, 'One of the staff members cannot open Student Follow-up. Give them the page in User Access first.');
            }
            $staff[] = ['id' => (int)$one['id'], 'name' => StaffLogin::name($one)];
        }
        if (!$staff) {
            return $this->fail(400, 'Choose a staff member');
        }
        $this->locked(fn() => $this->followUp->assign($students, $staff, $user['username']));
    }

    /** Body: { students: [{ number, code, stage, due }] } */
    public function remove()
    {
        if (!$user = $this->user(true)) {
            return;
        }
        $students = self::checkedStudents(json_decode(file_get_contents('php://input'), true));
        is_string($students) ? $this->fail(400, $students) : $this->locked(fn() => ['removed' => $this->followUp->remove($students, $user['username'])]);
    }

    /** Body: { result: "promised", note: "", call_back: "2026-12-30" or null } */
    public function addCall($id)
    {
        if (!$user = $this->user()) {
            return;
        }
        $call = self::checkedCall(json_decode(file_get_contents('php://input'), true), date('Y-m-d'));
        if (is_string($call)) {
            return $this->fail(400, $call);
        }
        $who = ['id' => $user['id'], 'name' => StaffLogin::name($user)];
        try {
            $this->followUp->addCall($id, $call, $who, AdminPageAccess::canManage($user))
                ? print(json_encode(['saved' => true])) : $this->fail(409, 'This student is not assigned to you any more. Refresh the page.');
        } catch (PDOException $e) {
            $this->problem($e);
        }
    }

    /** The students in the body, or a message when something in it is wrong. */
    public static function checkedStudents($data)
    {
        $rows = is_array($data) ? $data['students'] ?? null : null;
        if (!is_array($rows) || !$rows || count($rows) > StudentFollowUp::MAX_STUDENTS) {
            return 'Choose from 1 to ' . number_format(StudentFollowUp::MAX_STUDENTS) . ' students';
        }
        $students = [];
        foreach ($rows as $row) {
            $row = is_array($row) ? $row : [];
            [$number, $code, $due] = [$row['number'] ?? null, $row['code'] ?? null, $row['due'] ?? null];
            $isText = fn($text) => is_string($text) && preg_match('/^[A-Za-z0-9_\-\/]{1,50}$/D', $text) === 1;
            if (!$isText($number) || !$isText($code) || !in_array($row['stage'] ?? null, StudentFollowUp::STAGES, true) || !(is_int($due) || is_float($due)) || abs($due) > 1e8) {
                return 'The list of students is not valid. Refresh the page.';
            }
            $students[] = ['number' => $number, 'code' => $code, 'stage' => $row['stage'], 'due' => round($due, 2)];
        }
        return $students;
    }

    /** The call in the body, or a message when something in it is wrong. */
    public static function checkedCall($data, $today)
    {
        $data = is_array($data) ? $data : [];
        $note = $data['note'] ?? '';
        $day = $data['call_back'] ?? null;
        if (!in_array($data['result'] ?? null, StudentFollowUp::RESULTS, true)) {
            return 'Choose what the call gave';
        }
        if (!is_string($note) || mb_strlen(trim($note)) > 500) {
            return 'The note can have 500 characters at most';
        }
        $date = is_string($day) ? DateTimeImmutable::createFromFormat('!Y-m-d', $day) : false;
        if ($day !== null && (!$date || $date->format('Y-m-d') !== $day || $day < $today)) {
            return 'The day to call again cannot be before today';
        }
        if ($data['result'] === 'call_back' && $day === null) {
            return 'Choose the day to call again';
        }
        return ['result' => $data['result'], 'note' => trim($note), 'call_back' => $day];
    }

    private function locked(callable $work)
    {
        if (!certificateAcquireLock($this->pdo, self::LOCK)) {
            return $this->fail(409, 'Somebody else is assigning students now. Try again.');
        }
        try {
            $this->run($work);
        } finally {
            certificateReleaseLock($this->pdo, self::LOCK);
        }
    }

    private function run(callable $work)
    {
        try {
            echo json_encode($work(), JSON_INVALID_UTF8_SUBSTITUTE);
        } catch (PDOException $e) {
            $this->problem($e);
        }
    }

    private function problem(PDOException $e)
    {
        error_log('Student follow-up failed: ' . $e->getMessage());
        $this->fail(500, 'It did not work. Refresh the page and look before you try again.');
    }

    /** The staff user who sent the request, or null after an error was sent. */
    private function user($manager = false)
    {
        $user = StaffLogin::current($this->pdo);
        if (!$user) {
            return $this->fail(401, StaffLogin::TOO_OLD);
        }
        if ($manager ? !AdminPageAccess::canManage($user) : !self::canOpen($user)) {
            return $this->fail(403, $manager ? 'Only an Admin with full access can assign students' : 'You do not have access to Student Follow-up');
        }
        return $user;
    }

    private function fail($status, $message)
    {
        http_response_code($status);
        echo json_encode(['error' => $message]);
        return null;
    }
}
