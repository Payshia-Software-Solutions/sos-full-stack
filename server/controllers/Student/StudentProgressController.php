<?php

require_once __DIR__ . '/../../helpers/StaffLogin.php';
require_once __DIR__ . '/../../models/Student/StudentProgress.php';
require_once __DIR__ . '/StudentFollowUpController.php';

/** With ?assigned=1 only the students of the Student Follow-up page: all assigned ones for a manager, their own for other staff. */
class StudentProgressController
{
    const PAGE = '/admin/manage/student-progress';

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function students()
    {
        $this->send(fn($progress, $numbers) => $progress->students($numbers));
    }

    /** ?part= one of StudentProgress::WORK_PARTS */
    public function work()
    {
        $part = $_GET['part'] ?? '';
        in_array($part, StudentProgress::WORK_PARTS, true) ? $this->send(fn($progress, $numbers) => $progress->work($part, $numbers)) : $this->fail(400, 'There is no such part');
    }

    /** ?batch= the code of one batch */
    public function days()
    {
        $this->send(fn($progress) => $progress->doneDays((string)($_GET['batch'] ?? '')) ?? ['days' => (object)[]]);
    }

    private function send(callable $load)
    {
        $user = StaffLogin::current($this->pdo);
        if (!$user) {
            return $this->fail(401, StaffLogin::TOO_OLD);
        }
        $assigned = isset($_GET['assigned']);
        if (!($assigned ? StudentFollowUpController::canOpen($user) : $user['pages'] === null || in_array(self::PAGE, $user['pages'], true))) {
            return $this->fail(403, 'You do not have access to the student progress report');
        }
        try {
            $numbers = $assigned ? (new StudentFollowUp($this->pdo))->activeNumbers(AdminPageAccess::canManage($user) ? null : $user['id']) : null;
            $body = json_encode($load(new StudentProgress($this->pdo), $numbers), JSON_INVALID_UTF8_SUBSTITUTE);
            // The list of all students is a few MB
            ob_start('ob_gzhandler');
            echo $body;
        } catch (PDOException $e) {
            error_log('Student progress failed: ' . $e->getMessage());
            $this->fail(500, 'The report did not load. Try again.');
        }
    }

    private function fail($status, $message)
    {
        http_response_code($status);
        echo json_encode(['error' => $message]);
    }
}
