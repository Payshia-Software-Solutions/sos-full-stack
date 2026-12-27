<?php

require_once __DIR__ . '/../../helpers/CertificateConflictHelper.php';
require_once __DIR__ . '/../../helpers/StaffLogin.php';
require_once __DIR__ . '/../../models/Staff/StaffActivity.php';

/** Only for an Admin with full access. Only the pay rates and the payouts can be changed. */
class StaffActivityController
{
    private $pdo;
    private $activity;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        $this->activity = new StaffActivity($pdo);
    }

    public function summary()
    {
        if ($days = $this->allowedDays()) {
            echo json_encode($this->activity->summary(...$days));
        }
    }

    public function actions($userId)
    {
        if ($days = $this->allowedDays()) {
            echo json_encode($this->activity->actions($days[0], $days[1], $userId, isset($_GET['report']) ? StaffActivity::MAX_REPORT_ROWS : StaffActivity::MAX_ROWS));
        }
    }

    public function staff($userId)
    {
        if ($days = $this->allowedDays()) {
            $staff = $this->activity->staff($userId, ...$days);
            $staff ? print(json_encode($staff)) : $this->fail(404, 'This staff member was not found');
        }
    }

    /** Body: { month: "2026-12", amount: 1500.5, paid_date: "2026-12-31", method: "Cash", note: "" } */
    public function payOut($userId)
    {
        if (!$admin = $this->manager()) {
            return;
        }
        $payout = self::checkedPayout(json_decode(file_get_contents('php://input'), true), date('Y-m-d'));
        if (is_string($payout)) {
            return $this->fail(400, $payout);
        }
        $lock = "staff_payout_$userId";
        if (!certificateAcquireLock($this->pdo, $lock)) {
            return $this->fail(409, 'Somebody else is recording a payout for this staff member. Try again.');
        }
        try {
            $problem = $this->activity->payOut($admin, $userId, $payout);
        } finally {
            certificateReleaseLock($this->pdo, $lock);
        }
        $problem === null ? print(json_encode(['saved' => true])) : $this->fail(409, $problem);
    }

    public function cancelPayout($id)
    {
        if ($admin = $this->manager()) {
            $problem = $this->activity->cancelPayout($admin, $id);
            $problem === null ? print(json_encode(['saved' => true])) : $this->fail(409, $problem);
        }
    }

    /** The payout in the body, or a message when something in it is wrong. */
    public static function checkedPayout($data, $today)
    {
        $data = is_array($data) ? $data : [];
        $amount = $data['amount'] ?? null;
        $day = $data['paid_date'] ?? null;
        $note = $data['note'] ?? '';
        if (!self::isMonth($data['month'] ?? null) || $data['month'] > substr($today, 0, 7)) {
            return 'Choose a month that has started';
        }
        if (!(is_int($amount) || is_float($amount)) || $amount <= 0 || $amount > 1e9 || abs(round($amount, 2) - $amount) > 1e-6) {
            return 'Enter an amount above 0, with 2 decimals at most';
        }
        if (!self::isDay($day) || $day > $today || $day < '2000') {
            return 'Choose the day of the payment. It cannot be after today';
        }
        if (!in_array($data['method'] ?? null, StaffPayouts::METHODS, true)) {
            return 'Choose how it was paid';
        }
        if (!is_string($note) || mb_strlen(trim($note)) > 190) {
            return 'The note can have 190 characters at most';
        }
        return ['month' => $data['month'], 'amount' => round($amount, 2), 'paid_date' => $day, 'method' => $data['method'], 'note' => trim($note)];
    }

    public function payRates()
    {
        $month = $_GET['month'] ?? '';
        if (!$this->manager()) {
            return;
        }
        if (!self::isMonth($month)) {
            return $this->fail(400, 'Choose a month');
        }
        echo json_encode($this->activity->payRates($month));
    }

    /** Body: { month: "2026-12", rates: [{ user_id: 0 for everyone, action, rate: number or null }] } */
    public function savePayRates()
    {
        if (!$admin = $this->manager()) {
            return;
        }
        $data = json_decode(file_get_contents('php://input'), true);
        $changes = self::checkedRates($data);
        if ($changes === null) {
            return $this->fail(400, 'Enter each rate as a number from 0 to ' . number_format(StaffPayRates::MAX_RATE) . ', with 2 decimals at most');
        }
        $this->activity->savePayRates($admin, $data['month'], $changes);
        echo json_encode($this->activity->payRates($data['month']));
    }

    /** The changes in the body, or null when something in it is wrong. */
    public static function checkedRates($data)
    {
        if (!is_array($data) || !self::isMonth($data['month'] ?? null) || !is_array($data['rates'] ?? null) || !$data['rates'] || count($data['rates']) > 500) {
            return null;
        }
        $changes = [];
        foreach ($data['rates'] as $one) {
            $userId = is_array($one) ? filter_var($one['user_id'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]) : false;
            $rate = $one['rate'] ?? null;
            $isRate = $rate === null || ((is_int($rate) || is_float($rate)) && $rate >= 0 && $rate <= StaffPayRates::MAX_RATE && abs(round($rate, 2) - $rate) < 1e-9);
            if ($userId === false || !in_array($one['action'] ?? null, StaffActivity::PAID_WORK, true) || !$isRate) {
                return null;
            }
            $changes[] = ['user_id' => $userId, 'action' => $one['action'], 'rate' => $rate === null ? null : round($rate, 2)];
        }
        return $changes;
    }

    private static function isMonth($month)
    {
        return is_string($month) && preg_match('/^20\d\d-(0[1-9]|1[0-2])$/D', $month) === 1;
    }

    private static function isDay($day)
    {
        $date = is_string($day) ? DateTimeImmutable::createFromFormat('!Y-m-d', $day) : false;
        return $date && $date->format('Y-m-d') === $day;
    }

    /** The Admin with full access who sent the request, or null after an error was sent. */
    private function manager()
    {
        $user = StaffLogin::current($this->pdo);
        if (!$user) {
            return $this->fail(401, StaffLogin::TOO_OLD);
        }
        return AdminPageAccess::canManage($user) ? $user : $this->fail(403, 'Only an Admin with full access can see this');
    }

    /** [from, to] when the user may read this, or null after an error was sent. */
    private function allowedDays()
    {
        if (!$this->manager()) {
            return null;
        }
        $days = [$_GET['from'] ?? '', $_GET['to'] ?? ''];
        foreach ($days as $day) {
            if (!self::isDay($day)) {
                return $this->fail(400, 'Choose the first and the last day');
            }
        }
        return $days;
    }

    private function fail($status, $message)
    {
        http_response_code($status);
        echo json_encode(['error' => $message]);
        return null;
    }
}
