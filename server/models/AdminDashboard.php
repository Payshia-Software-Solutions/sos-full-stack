<?php

/**
 * Aggregates for the admin dashboard.
 * Each public method runs one SQL statement, so it costs one database round trip.
 * The indexes that keep these queries off full table scans are in
 * migrations/2026_12_26_add_admin_dashboard_indexes.sql.
 */
class AdminDashboard
{
    const QUEUES = [
        'tickets_unassigned',
        'account_activations',
        'payment_requests',
        'kyc',
        'profile_edits',
        'certificate_orders',
        'delivery_processing',
        'delivery_packed',
        'winpharma_grading',
    ];

    // Same definition as Lead::getStats()
    const CONVERTED_LEAD_STATUSES = ['Registration Completed', 'Payment Verified', 'Enrolled', 'Course Started'];

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function getSummary(DateTimeImmutable $now)
    {
        $columns = "COUNT(*) AS total, MIN(%1\$s) AS oldest, SUM(%1\$s >= ?) AS recent";
        $on = function ($dateColumn) use ($columns) {
            return sprintf($columns, $dateColumn);
        };

        $parts = [
            "SELECT 'queue' AS section, 'tickets_unassigned' AS label, {$on('created_at')}
                FROM tickets WHERE status = 'Open' AND (assigned_to IS NULL OR assigned_to = '')",
            "SELECT 'queue', 'account_activations', {$on('created_at')}
                FROM temp_lms_user WHERE aprroved_status = 'Not Approved'",
            "SELECT 'queue', 'payment_requests', {$on('created_at')}
                FROM payment_requests WHERE payment_status = 'Pending'",
            "SELECT 'queue', 'kyc', {$on('created_at')}
                FROM student_document_verifications WHERE status = 'pending'",
            "SELECT 'queue', 'profile_edits', {$on('updated_at')}
                FROM edit_profile_temp WHERE active_status = 'Pending'",
            "SELECT 'queue', 'certificate_orders', {$on('created_at')}
                FROM cc_certificate_order WHERE certificate_status = 'Pending'",
            "SELECT 'queue', 'delivery_processing', {$on('order_date')}
                FROM delivery_orders WHERE current_status = 1",
            "SELECT 'queue', 'delivery_packed', {$on('order_date')}
                FROM delivery_orders WHERE current_status = 2",
            "SELECT 'queue', 'winpharma_grading', {$on('date_time')}
                FROM win_pharma_submission WHERE grade_status IN ('Pending', 'Sp-Pending', 'Re-Correction')",
            "SELECT 'ticket', status, {$on('created_at')} FROM tickets GROUP BY status",
            "SELECT 'lead', status, {$on('created_at')} FROM leads GROUP BY status",
        ];

        $weekAgo = $now->modify('-7 days')->format('Y-m-d H:i:s');
        $stmt = $this->pdo->prepare(implode("\nUNION ALL\n", $parts));
        $stmt->execute(array_fill(0, count($parts), $weekAgo));

        return self::shapeSummary($stmt->fetchAll(PDO::FETCH_ASSOC), $now);
    }

    public static function shapeSummary(array $rows, DateTimeImmutable $now)
    {
        $queues = [];
        foreach (self::QUEUES as $key) {
            $queues[$key] = ['count' => 0, 'new_this_week' => 0, 'oldest_days' => null];
        }
        $tickets = [];
        $leads = ['total' => 0, 'new_this_week' => 0, 'follow_up' => 0, 'converted' => 0, 'conversion_rate' => 0.0];

        foreach ($rows as $row) {
            $label = (string)$row['label'];
            $total = (int)$row['total'];

            if ($row['section'] === 'queue') {
                $queues[$label] = [
                    'count' => $total,
                    'new_this_week' => (int)$row['recent'],
                    'oldest_days' => self::ageInDays($row['oldest'], $now),
                ];
            } elseif ($row['section'] === 'ticket') {
                $tickets[$label] = $total;
            } else {
                $leads['total'] += $total;
                $leads['new_this_week'] += (int)$row['recent'];
                if ($label === 'Follow-up') {
                    $leads['follow_up'] += $total;
                }
                if (in_array($label, self::CONVERTED_LEAD_STATUSES, true)) {
                    $leads['converted'] += $total;
                }
            }
        }

        if ($leads['total'] > 0) {
            $leads['conversion_rate'] = round($leads['converted'] / $leads['total'] * 100, 1);
        }

        return [
            'queues' => $queues,
            'tickets' => (object)$tickets,
            'leads' => $leads,
            'generated_at' => $now->format(DATE_ATOM),
        ];
    }

    private static function ageInDays($date, DateTimeImmutable $now)
    {
        if (!$date || strpos($date, '0000-00-00') === 0) {
            return null;
        }
        return max(0, intdiv($now->getTimestamp() - (new DateTimeImmutable($date))->getTimestamp(), 86400));
    }

    /** Date bounds for "this month so far" against the same days of last month. */
    public static function financePeriods(DateTimeImmutable $now)
    {
        $monthStart = $now->modify('first day of this month');
        $lastStart = $now->modify('first day of last month');
        $sameDay = min((int)$now->format('j'), (int)$lastStart->format('t'));

        return [
            'today' => $now->format('Y-m-d'),
            'month_start' => $monthStart->format('Y-m-d'),
            'last_month_start' => $lastStart->format('Y-m-d'),
            'last_month_same_day' => $lastStart->modify('+' . ($sameDay - 1) . ' days')->format('Y-m-d'),
        ];
    }

    /**
     * Course payments only. "Free Card" rows are waivers, not money received, so they are
     * left out of collections, but they do reduce what students still owe.
     */
    public function getFinance(DateTimeImmutable $now)
    {
        $p = self::financePeriods($now);

        $stmt = $this->pdo->prepare("
            SELECT m.this_month, m.last_month_to_date, m.last_month, f.expected, s.settled
            FROM (
                SELECT SUM(CASE WHEN paid_date >= ? THEN paid_amount ELSE 0 END) AS this_month,
                       SUM(CASE WHEN paid_date <= ? THEN paid_amount ELSE 0 END) AS last_month_to_date,
                       SUM(CASE WHEN paid_date < ? THEN paid_amount ELSE 0 END) AS last_month
                FROM student_payment
                WHERE paid_date BETWEEN ? AND ? AND payment_type NOT LIKE '%Free Card%'
            ) m
            CROSS JOIN (
                SELECT SUM(e.enrollments * (IFNULL(c.course_fee, 0) + IFNULL(c.registration_fee, 0))) AS expected
                FROM (SELECT course_code, COUNT(*) AS enrollments FROM student_course GROUP BY course_code) e
                JOIN course c ON c.course_code = e.course_code
            ) f
            CROSS JOIN (
                SELECT SUM(paid_amount + discount_amount) AS settled FROM student_payment
            ) s
        ");
        $stmt->execute([
            $p['month_start'], $p['last_month_same_day'], $p['month_start'],
            $p['last_month_start'], $p['today'],
        ]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        return [
            'this_month' => (float)$row['this_month'],
            'last_month_to_date' => (float)$row['last_month_to_date'],
            'last_month' => (float)$row['last_month'],
            'outstanding' => (float)$row['expected'] - (float)$row['settled'],
            'generated_at' => $now->format(DATE_ATOM),
        ];
    }
}
