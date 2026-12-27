<?php

require_once __DIR__ . '/../../helpers/StaffLogin.php';
require_once __DIR__ . '/../../models/Student/StudentJourney.php';

class StudentJourneyController
{
    const PAGE = '/admin/find-student';

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function show($studentNumber)
    {
        $user = StaffLogin::current($this->pdo);
        if (!$user) {
            return $this->fail(401, StaffLogin::TOO_OLD);
        }
        if ($user['pages'] !== null && !in_array(self::PAGE, $user['pages'], true)) {
            return $this->fail(403, 'You do not have access to Find Student');
        }
        try {
            $journey = (new StudentJourney($this->pdo))->get($studentNumber);
        } catch (PDOException $e) {
            error_log('Student journey failed: ' . $e->getMessage());
            return $this->fail(500, 'The journey did not load. Try again.');
        }
        $journey ? print(json_encode($journey, JSON_INVALID_UTF8_SUBSTITUTE)) : $this->fail(404, 'This student was not found');
    }

    private function fail($status, $message)
    {
        http_response_code($status);
        echo json_encode(['error' => $message]);
    }
}
