<?php

require_once __DIR__ . '/../../helpers/StaffLogin.php';
require_once __DIR__ . '/StaffPayRates.php';
require_once __DIR__ . '/StaffPayouts.php';

/**
 * What staff did, one row per action. Staff are paid for the rows with paid = 1, so there is no function to change or delete one.
 *
 * The main tables have no transactions. So a row is written before the record changes ("started") and becomes "done"
 * after it. A row that stays "started" or "failed" may be half finished: somebody has to look at that record.
 * "refused" means that nothing was changed.
 */
class StaffActivity
{
    const ACTIVATION = 'activation';
    const GRADING = 'winpharma_grading';
    const PAYMENT = 'payment';
    const PAYMENT_SLIP = 'payment_slip';
    const DELIVERY = 'delivery_order';
    const CERTIFICATE_ORDER = 'certificate_order';
    const PAY_RATE = 'pay_rate';
    const PAYOUT = 'payout';
    /** The work that staff are paid for. */
    const PAID_WORK = [self::ACTIVATION, self::GRADING];
    /** The user of a change that came without a staff login. */
    const NOT_KNOWN = ['id' => 0, 'username' => '', 'fname' => 'No staff login', 'lname' => ''];
    /** The counts of summary(). */
    const COUNTS = ['activations', 'winpharma_completed', 'winpharma_try_again', 'payments', 'payment_slips', 'delivery_orders', 'certificate_orders', 'needs_check'];
    const TABLE_MISSING = '42S02';
    const DUPLICATE = '23000';
    const MAX_ROWS = 5000;
    /** For the report file of one staff user. */
    const MAX_REPORT_ROWS = 100000;
    /** A row this new can still be at work. */
    const MINUTES_TO_FINISH = 5;

    private $pdo;
    private $rates;
    private $payouts;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        $this->rates = new StaffPayRates($pdo);
        $this->payouts = new StaffPayouts($pdo);
    }

    /** Call this before the record changes. When it throws, do not change the record. */
    public function start(array $staff, $action, $recordId, $student, $oldValue, $newValue, $detail = '')
    {
        $values = [
            $staff['id'], $staff['username'], StaffLogin::name($staff), $action, (string)$recordId,
            self::cut($student), self::cut($oldValue), self::cut($newValue), self::cut($detail), date('Y-m-d H:i:s'),
        ];
        try {
            $this->insert($values);
        } catch (PDOException $e) {
            if ($e->getCode() !== self::TABLE_MISSING) {
                throw $e;
            }
            $this->createTable();
            $this->insert($values);
        }
        return (int)$this->pdo->lastInsertId();
    }

    /**
     * Call this after the record changed. The record is already saved, so a problem here must not fail the request:
     * the row then stays "started" and shows up as "needs a check".
     * payKey names the work that can be paid once. The first row that takes it keeps it.
     */
    public function finish($id, $payKey = null, $paid = false)
    {
        try {
            try {
                $this->pdo->prepare("UPDATE staff_activity SET status = 'done', pay_key = ?, paid = ? WHERE id = ?")
                    ->execute([$payKey, $payKey !== null && $paid ? 1 : 0, $id]);
            } catch (PDOException $e) {
                if ($e->getCode() !== self::DUPLICATE) {
                    throw $e;
                }
                $this->pdo->prepare("UPDATE staff_activity SET status = 'done' WHERE id = ?")->execute([$id]);
            }
        } catch (PDOException $e) {
            error_log("Staff activity $id was not finished: " . $e->getMessage());
        }
    }

    /** The change may be half made. */
    public function fail($id)
    {
        $this->set($id, 'status', 'failed');
    }

    /** The request was not accepted, so nothing was changed. */
    public function refuse($id)
    {
        $this->set($id, 'status', 'refused');
    }

    /** The number of a new record is known only after it is saved. */
    public function created($id, $recordId)
    {
        $this->set($id, 'record_id', (string)$recordId);
    }

    private function set($id, $column, $value)
    {
        try {
            $this->pdo->prepare("UPDATE staff_activity SET $column = ? WHERE id = ?")->execute([$value, $id]);
        } catch (PDOException $e) {
            error_log("Staff activity $id: $column was not set to $value: " . $e->getMessage());
        }
    }

    /** The payKey and paid values of a grading. Only the first "Completed" of a submission is paid. */
    public static function gradingPay($submissionId, $oldStatus, $newStatus)
    {
        if ($oldStatus !== 'Completed' && $newStatus !== 'Completed') {
            return [null, false];
        }
        // Completed before the log existed: take the key without pay, so it can never be paid again
        return [self::GRADING . ":$submissionId", $oldStatus !== 'Completed'];
    }

    /**
     * One row per active staff user, also without work, and per other user with work or payouts, for the days from and to, both included.
     * A payout is for a whole month. So paid and balance are null when the days have only a part of a month.
     */
    public function summary($from, $to)
    {
        [$rows, $work] = $this->counts($from, $to);
        $whole = self::areWholeMonths($from, $to);
        $paid = $whole ? $this->payouts->paid(substr($from, 0, 7), substr($to, 0, 7)) : [];
        foreach (array_diff_key($paid, $rows) as $userId => $_) {
            $rows[$userId] = self::emptyRow($this->user($userId) ?? ['id' => $userId, 'username' => '', 'fname' => "User $userId", 'lname' => '']);
        }
        foreach ($rows as $userId => $row) {
            $pay = $this->pay($userId, $work[$userId] ?? []);
            $sum = $whole ? round(array_sum($paid[$userId] ?? []), 2) : null;
            $rows[$userId] += $pay + ['paid' => $sum, 'balance' => $whole ? round($pay['payable'] - $sum, 2) : null];
        }
        usort($rows, fn($a, $b) => strcasecmp($a['staff_name'], $b['staff_name']));
        return $rows;
    }

    /** From the first day of a month to the last day of a month, or to today or later: the rest of this month has no work yet. */
    private static function areWholeMonths($from, $to)
    {
        return substr($from, 8) === '01' && ($to >= date('Y-m-d') || $to === date('Y-m-t', strtotime($to)));
    }

    private function user($id)
    {
        return $this->rows('SELECT id, username, fname, lname FROM users WHERE id = ?', [$id])[0] ?? null;
    }

    /**
     * One staff user: the counts of the days, and the pay of each month that these days touch, the newest first.
     * The months are always whole. Null when there is no such user.
     */
    public function staff($userId, $from, $to)
    {
        $user = (int)$userId === self::NOT_KNOWN['id'] ? self::NOT_KNOWN : $this->user($userId);
        if (!$user) {
            return null;
        }
        [$fromMonth, $toMonth] = [substr($from, 0, 7), substr($to, 0, 7)];
        [$rows, $work] = $this->monthCounts($fromMonth, $toMonth);
        $payouts = $this->payouts->of($userId, $fromMonth, $toMonth);
        $paid = [];
        foreach ($payouts as $payout) {
            if ($payout['cancelled_at'] === null) {
                $paid[$payout['month']] = round(($paid[$payout['month']] ?? 0) + $payout['amount'], 2);
            }
        }
        $months = $this->monthRows($userId, $work[$userId] ?? [], $paid);
        $whole = self::areWholeMonths($from, $to);
        if (!$whole) {
            [$rows, $work] = $this->counts($from, $to);
        }
        $pay = $this->pay($userId, $work[$userId] ?? []);
        $sum = $whole ? round(array_sum($paid), 2) : null;
        $row = ($rows[$userId] ?? self::emptyRow($user)) + $pay + ['paid' => $sum, 'balance' => $whole ? round($pay['payable'] - $sum, 2) : null];
        return ['staff' => $row, 'months' => $months, 'payouts' => $payouts];
    }

    private function monthCounts($fromMonth, $toMonth)
    {
        return $this->counts("$fromMonth-01", date('Y-m-t', strtotime("$toMonth-01")));
    }

    /** One row per month with paid work or a payout. A balance below 0 means that too much was paid. */
    public function months($userId, $fromMonth, $toMonth)
    {
        return $this->monthRows($userId, $this->monthCounts($fromMonth, $toMonth)[1][$userId] ?? [], $this->payouts->paid($fromMonth, $toMonth)[$userId] ?? []);
    }

    private function monthRows($userId, array $work, array $paid)
    {
        $months = array_unique(array_merge(array_keys($paid), ...array_map('array_keys', array_values($work))));
        rsort($months);
        $rows = array_map(function ($month) use ($userId, $work, $paid) {
            $count = fn($action) => $work[$action][$month] ?? 0;
            $pay = $this->pay($userId, array_map(fn($byMonth) => array_intersect_key($byMonth, [$month => 0]), $work));
            return [
                'month' => $month,
                'activations' => $count(self::ACTIVATION),
                'activation_rate' => $this->payRate($userId, self::ACTIVATION, $month),
                'winpharma_completed' => $count(self::GRADING),
                'winpharma_rate' => $this->payRate($userId, self::GRADING, $month),
            ] + $pay + ['paid' => $paid[$month] ?? 0.0, 'balance' => round($pay['payable'] - ($paid[$month] ?? 0), 2)];
        }, $months);
        return array_values(array_filter($rows, fn($row) => $row['activations'] || $row['winpharma_completed'] || isset($paid[$row['month']])));
    }

    /**
     * Records a payout. Returns a message when it is more than what is left for the month, and then nothing is saved.
     * The caller holds a lock for this user: two payouts at the same moment could both fit alone, but not together.
     */
    public function payOut(array $admin, $userId, array $payout)
    {
        $user = (int)$userId === self::NOT_KNOWN['id'] ? null : $this->user($userId);
        if (!$user) {
            return 'This staff member was not found';
        }
        $work = $this->months($userId, $payout['month'], $payout['month'])[0] ?? null;
        $left = max(0, $work['balance'] ?? 0);
        if (round($payout['amount'] * 100) > round($left * 100)) {
            return $left > 0 ? 'Only LKR ' . number_format($left, 2) . " is left to pay for $payout[month]" : "Nothing is left to pay for $payout[month]";
        }
        $this->payouts->prepareTable();
        $log = $this->start($admin, self::PAYOUT, '', '', '', 'Rs. ' . number_format($payout['amount'], 2), StaffLogin::name($user) . ", for $payout[month], $payout[method]");
        try {
            $id = $this->payouts->add($userId, $payout, $work, $admin['username']);
        } catch (Throwable $e) {
            $this->refuse($log);
            throw $e;
        }
        $this->created($log, $id);
        $this->finish($log);
        return null;
    }

    /** Cancels a wrong payout: it stays in the list, but it does not count. Returns a message when that is not possible. */
    public function cancelPayout(array $admin, $id)
    {
        $payout = $this->payouts->find($id);
        if (!$payout) {
            return 'This payout was not found';
        }
        $user = $this->user($payout['user_id']);
        $log = $this->start($admin, self::PAYOUT, $id, '', 'Rs. ' . number_format($payout['amount'], 2), 'Cancelled', ($user ? StaffLogin::name($user) : "User $payout[user_id]") . ", for $payout[month], $payout[method]");
        try {
            $cancelled = $this->payouts->cancel($id, $admin['username']);
        } catch (Throwable $e) {
            $this->fail($log);
            throw $e;
        }
        $cancelled ? $this->finish($log) : $this->refuse($log);
        return $cancelled ? null : 'This payout was cancelled already';
    }

    /** [rows by user ID, [user ID][action][month] => how many are paid] for the days from and to, both included */
    private function counts($from, $to)
    {
        [$where, $days] = self::between($from, $to);
        $unfinishedBefore = date('Y-m-d H:i:s', time() - self::MINUTES_TO_FINISH * 60);
        $rows = $this->rows(
            "SELECT user_id, MAX(username) AS username, MAX(staff_name) AS staff_name,
                SUM(CASE WHEN action = 'activation' AND paid = 1 THEN 1 ELSE 0 END) AS activations,
                SUM(CASE WHEN action = 'winpharma_grading' AND paid = 1 THEN 1 ELSE 0 END) AS winpharma_completed,
                COUNT(DISTINCT CASE WHEN action = 'winpharma_grading' AND status = 'done' AND new_value = 'Try Again' THEN record_id END) AS winpharma_try_again,
                SUM(CASE WHEN action = 'payment' AND status = 'done' THEN 1 ELSE 0 END) AS payments,
                SUM(CASE WHEN action = 'payment_slip' AND status = 'done' THEN 1 ELSE 0 END) AS payment_slips,
                SUM(CASE WHEN action = 'delivery_order' AND status = 'done' THEN 1 ELSE 0 END) AS delivery_orders,
                SUM(CASE WHEN action = 'certificate_order' AND status = 'done' THEN 1 ELSE 0 END) AS certificate_orders,
                SUM(CASE WHEN status = 'failed' OR (status = 'started' AND created_at < ?) THEN 1 ELSE 0 END) AS needs_check,
                MAX(created_at) AS last_activity
             FROM staff_activity WHERE $where GROUP BY user_id ORDER BY staff_name",
            [$unfinishedBefore, ...$days]
        );
        $rows = array_column(array_map(function ($row) {
            foreach (self::COUNTS as $key) {
                $row[$key] = (int)$row[$key];
            }
            $row['user_id'] = (string)$row['user_id'];
            return $row;
        }, $rows), null, 'user_id');
        // [user ID][action][month] => how many are paid
        $work = [];
        foreach ($this->rows("SELECT user_id, action, SUBSTR(created_at, 1, 7) AS month, COUNT(*) AS n
            FROM staff_activity WHERE paid = 1 AND $where GROUP BY user_id, action, SUBSTR(created_at, 1, 7)", $days) as $paid) {
            $work[$paid['user_id']][$paid['action']][$paid['month']] = (int)$paid['n'];
        }
        $add = function ($userId, $action, $month, $count) use (&$work) {
            $work[$userId][$action][$month] = ($work[$userId][$action][$month] ?? 0) + $count;
        };
        foreach ($this->oldActivations($from, $to) as $old) {
            $userId = (string)$old['staff']['id'];
            $rows[$userId] ??= self::emptyRow($old['staff']);
            $rows[$userId]['activations']++;
            $add($userId, self::ACTIVATION, substr($old['row']['created_at'], 0, 7), 1);
            $rows[$userId]['last_activity'] = max($rows[$userId]['last_activity'], $old['row']['created_at']);
        }
        foreach ($this->oldGradings($from, $to) as $old) {
            $userId = (string)$old['staff']['id'];
            $rows[$userId] ??= self::emptyRow($old['staff']);
            $rows[$userId]['winpharma_completed'] += (int)$old['completed'];
            $add($userId, self::GRADING, $old['month'], (int)$old['completed']);
            $rows[$userId]['winpharma_try_again'] += (int)$old['try_again'];
            $rows[$userId]['last_activity'] = max($rows[$userId]['last_activity'], substr($old['last'], 0, 19));
        }
        foreach ($this->rows("SELECT id, username, fname, lname FROM users WHERE userlevel != 'Student' AND status = 'Active'", []) as $user) {
            $rows[(string)$user['id']] ??= self::emptyRow($user);
        }
        return [$rows, $work];
    }

    /** Staff users by the name or the username that older records have. */
    private function staffBySavedName()
    {
        $users = $this->rows("SELECT id, username, fname, lname FROM users WHERE userlevel != 'Student' ORDER BY id DESC", []);
        $staff = [];
        foreach ($users as $user) {
            $staff[strtolower(StaffLogin::name($user))] = $user;
        }
        // A username is unique and a name is not, so the username wins
        foreach ($users as $user) {
            $staff[strtolower($user['username'])] = $user;
        }
        return $staff;
    }

    /**
     * WinPharma gradings from before this log: [where, values]. A submission has only its last grading.
     * One that is in the log is left out, so nothing is counted twice.
     */
    private function oldGradingsWhere($from, $to)
    {
        [$where, $days] = self::between($from, $to, 'update_at');
        $where .= " AND grade_status IN ('Completed', 'Try Again') AND update_by IS NOT NULL AND update_by != ''";
        if ($this->rows('SELECT COUNT(*) FROM staff_activity', [])) {
            $where .= " AND submission_id NOT IN (SELECT CAST(record_id AS UNSIGNED) FROM staff_activity WHERE action = 'winpharma_grading' AND status = 'done')";
        }
        return [$where, $days];
    }

    /** The number of old gradings for each saved name and month. There can be thousands, so the database counts them. */
    private function oldGradings($from, $to)
    {
        [$where, $days] = $this->oldGradingsWhere($from, $to);
        $rows = $this->rows("SELECT update_by, SUBSTR(update_at, 1, 7) AS month, SUM(CASE WHEN grade_status = 'Completed' THEN 1 ELSE 0 END) AS completed,
            SUM(CASE WHEN grade_status = 'Try Again' THEN 1 ELSE 0 END) AS try_again, MAX(update_at) AS last
            FROM win_pharma_submission WHERE $where GROUP BY update_by, SUBSTR(update_at, 1, 7)", $days);
        $staff = $rows ? $this->staffBySavedName() : [];
        // Somebody who graded before can have a student account now
        $others = array_values(array_filter(array_column($rows, 'update_by'), fn($name) => !isset($staff[strtolower(trim($name))])));
        if ($others) {
            $marks = implode(',', array_fill(0, count($others), '?'));
            foreach ($this->rows("SELECT id, username, fname, lname FROM users WHERE username IN ($marks)", $others) as $user) {
                $staff[strtolower($user['username'])] = $user;
            }
        }
        return array_map(fn($row) => $row + ['staff' => $staff[strtolower(trim($row['update_by']))] ?? self::NOT_KNOWN], $rows);
    }

    /** [total, rows] of the old gradings of one staff user, the newest first. */
    private function oldGradingRows($from, $to, $userId, $limit)
    {
        $mine = array_filter($this->oldGradings($from, $to), fn($one) => (string)$one['staff']['id'] === (string)$userId);
        if (!$mine) {
            return [0, []];
        }
        [$where, $params] = $this->oldGradingsWhere($from, $to);
        $names = array_values(array_unique(array_column($mine, 'update_by')));
        $where .= ' AND update_by IN (' . implode(',', array_fill(0, count($names), '?')) . ')';
        $rows = $this->rows("SELECT submission_id, index_number, grade, grade_status, course_code, update_at FROM win_pharma_submission
            WHERE $where ORDER BY update_at DESC LIMIT " . (int)$limit, [...$params, ...$names]);
        return [array_sum(array_column($mine, 'completed')) + array_sum(array_column($mine, 'try_again')), array_map(fn($row) => [
            'id' => "old-grading-$row[submission_id]", 'paid' => $row['grade_status'] === 'Completed', 'action' => self::GRADING,
            'record_id' => (string)$row['submission_id'], 'student' => (string)$row['index_number'], 'old_value' => '', 'new_value' => $row['grade_status'],
            'detail' => "$row[course_code], grade " . (float)$row['grade'] . '%, before this log', 'status' => 'done', 'created_at' => substr($row['update_at'], 0, 19),
        ], $rows)];
    }

    /** payable: the LKR for this work. no_rate: how many pieces have no rate, so they are not in payable. */
    private function pay($userId, array $work)
    {
        $payable = 0;
        $noRate = 0;
        foreach ($work as $action => $months) {
            foreach ($months as $month => $count) {
                $rate = $this->payRate($userId, $action, $month);
                $payable += $count * ($rate ?? 0);
                $noRate += $rate === null ? $count : 0;
            }
        }
        return ['payable' => round($payable, 2), 'no_rate' => $noRate];
    }

    /** Work without a known staff user has no rate: there is nobody to pay. */
    private function payRate($userId, $action, $month)
    {
        return (int)$userId === self::NOT_KNOWN['id'] ? null : $this->rates->rate($userId, $action, $month);
    }

    /** The rates of a month: for everyone, and for each active staff user the own rate and nothing else. */
    public function payRates($month)
    {
        $own = fn($userId) => array_combine(self::PAID_WORK, array_map(fn($action) => $this->rates->own($userId, $action, $month), self::PAID_WORK));
        $users = $this->rows("SELECT id, username, fname, lname FROM users WHERE userlevel != 'Student' AND status = 'Active'", []);
        $staff = array_map(fn($user) => ['user_id' => (string)$user['id'], 'username' => $user['username'], 'staff_name' => StaffLogin::name($user), 'rates' => $own($user['id'])], $users);
        usort($staff, fn($a, $b) => strcasecmp($a['staff_name'], $b['staff_name']));
        return ['month' => $month, 'everyone' => $own(StaffPayRates::EVERYONE), 'staff' => $staff];
    }

    /**
     * Saves rates from this month on: all of them or none. Each change is in the log, because it changes what staff get.
     * changes: [['user_id' => 0 for everyone, 'action' => ..., 'rate' => number or null], ...]
     */
    public function savePayRates(array $admin, $month, array $changes)
    {
        $this->rates->prepareTable();
        // Outside the transaction: it creates the log table when this is the first row
        $ids = [];
        try {
            foreach ($changes as $change) {
                [$userId, $action, $rate] = [$change['user_id'], $change['action'], $change['rate']];
                $user = $userId === StaffPayRates::EVERYONE ? null : $this->user($userId);
                $show = fn($value) => $value === null ? 'No own rate' : 'Rs. ' . number_format($value, 2);
                $ids[] = $this->start($admin, self::PAY_RATE, "$userId $month", '', $show($this->rates->own($userId, $action, $month)), $show($rate),
                    ($user ? StaffLogin::name($user) : 'Everyone') . ', ' . ($action === self::ACTIVATION ? 'activation' : 'WinPharma completed') . ", from $month");
            }
            $this->pdo->beginTransaction();
            foreach ($changes as $change) {
                $this->rates->save($change['user_id'], $change['action'], $month, $change['rate'], $admin['username']);
            }
            $this->pdo->commit();
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            array_map([$this, 'refuse'], $ids);
            throw $e;
        }
        array_map([$this, 'finish'], $ids);
    }

    private static function emptyRow(array $staff)
    {
        return ['user_id' => (string)$staff['id'], 'username' => $staff['username'], 'staff_name' => StaffLogin::name($staff)]
            + array_fill_keys(self::COUNTS, 0) + ['last_activity' => ''];
    }

    /**
     * Activations from before this log. They count like the others, but only the saved name says who did them.
     * One that is in the log is left out, so nothing is counted twice.
     */
    private function oldActivations($from, $to)
    {
        [$where, $days] = self::between($from, $to, 'activated_at');
        $activations = $this->rows("SELECT id, index_number, activated_by, activated_at FROM temp_lms_user WHERE aprroved_status = 'Approved' AND $where", $days);
        if (!$activations) {
            return [];
        }
        $logged = array_flip(array_column($this->rows("SELECT record_id FROM staff_activity WHERE action = 'activation'", []), 'record_id'));
        $staff = $this->staffBySavedName();
        $old = [];
        foreach ($activations as $row) {
            if (isset($logged[$row['id']])) {
                continue;
            }
            $name = trim((string)$row['activated_by']);
            $old[] = ['staff' => $staff[strtolower($name)] ?? self::NOT_KNOWN, 'row' => [
                'id' => "old-$row[id]", 'paid' => true, 'action' => self::ACTIVATION, 'record_id' => (string)$row['id'],
                'student' => (string)$row['index_number'], 'old_value' => 'Not Approved', 'new_value' => 'Approved',
                'detail' => "Before this log, saved name: $name", 'status' => 'done', 'created_at' => $row['activated_at'],
            ]];
        }
        return $old;
    }

    /** The newest actions first, $limit at most, with the number of all matching rows. */
    public function actions($from, $to, $userId, $limit = self::MAX_ROWS)
    {
        [$where, $params] = self::between($from, $to);
        $where .= ' AND user_id = ?';
        $params[] = $userId;
        $total = $this->rows("SELECT COUNT(*) AS n FROM staff_activity WHERE $where", $params);
        $rows = $this->rows(
            "SELECT id, action, record_id, student, old_value, new_value, detail, status, paid, created_at
             FROM staff_activity WHERE $where ORDER BY id DESC LIMIT " . (int)$limit,
            $params
        );
        $old = array_column(array_filter($this->oldActivations($from, $to), fn($one) => (string)$one['staff']['id'] === (string)$userId), 'row');
        [$gradingTotal, $gradings] = $this->oldGradingRows($from, $to, $userId, $limit);
        $rows = array_merge(array_map(fn($row) => ['id' => (string)$row['id'], 'paid' => (bool)$row['paid']] + $row, $rows), $old, $gradings);
        usort($rows, fn($a, $b) => strcmp($b['created_at'], $a['created_at']));
        $rows = array_map(
            fn($row) => $row + ['amount' => $row['paid'] ? $this->payRate($userId, $row['action'], substr($row['created_at'], 0, 7)) : null],
            array_slice($rows, 0, (int)$limit)
        );
        return ['total' => (int)($total[0]['n'] ?? 0) + count($old) + $gradingTotal, 'rows' => $rows];
    }

    private static function between($from, $to, $column = 'created_at')
    {
        return ["$column >= ? AND $column < ?", [$from, (new DateTimeImmutable($to))->modify('+1 day')->format('Y-m-d')]];
    }

    /** No table yet means that nothing was logged yet. */
    private function rows($sql, array $params)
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

    private static function cut($text)
    {
        return mb_substr((string)$text, 0, 190);
    }

    private function insert(array $values)
    {
        $this->pdo->prepare("INSERT INTO staff_activity
            (user_id, username, staff_name, action, record_id, student, old_value, new_value, detail, created_at, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'started')")->execute($values);
    }

    private function createTable()
    {
        $this->pdo->exec("CREATE TABLE IF NOT EXISTS `staff_activity` (
            `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            `user_id` INT NOT NULL,
            `username` VARCHAR(100) NOT NULL,
            `staff_name` VARCHAR(190) NOT NULL,
            `action` VARCHAR(40) NOT NULL,
            `record_id` VARCHAR(50) NOT NULL,
            `student` VARCHAR(190) NOT NULL,
            `old_value` VARCHAR(190) NOT NULL,
            `new_value` VARCHAR(190) NOT NULL,
            `detail` VARCHAR(190) NOT NULL,
            `status` VARCHAR(10) NOT NULL,
            `pay_key` VARCHAR(100) NULL UNIQUE,
            `paid` TINYINT(1) NOT NULL DEFAULT 0,
            `created_at` DATETIME NOT NULL,
            KEY `by_day` (`created_at`),
            KEY `by_user` (`user_id`, `created_at`),
            KEY `by_record` (`action`, `record_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    }
}
