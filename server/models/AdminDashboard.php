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

    /** The first day of each of the last 12 months, oldest first. The last one is this month. */
    public static function lastMonths(DateTimeImmutable $now)
    {
        $first = $now->modify('first day of this month');
        return array_map(fn($back) => $first->modify("-$back months")->format('Y-m-d'), range(11, 0));
    }

    /** One value per month: months without rows are 0. Rows have month (Y-m) and total. */
    public static function fillMonths(array $rows, array $months)
    {
        $totals = array_column($rows, 'total', 'month');
        return array_map(function ($day) use ($totals) {
            $month = substr($day, 0, 7);
            return ['month' => $month, 'total' => (float)($totals[$month] ?? 0)];
        }, $months);
    }

    /** Money received per month, with the same rows as getFinance(). */
    public function getMonthlyIncome(DateTimeImmutable $now)
    {
        $months = self::lastMonths($now);
        $stmt = $this->pdo->prepare("
            SELECT DATE_FORMAT(paid_date, '%Y-%m') AS month, SUM(paid_amount) AS total
            FROM student_payment
            WHERE paid_date BETWEEN ? AND ? AND payment_type NOT LIKE '%Free Card%'
            GROUP BY 1");
        $stmt->execute([$months[0], $now->format('Y-m-d')]);
        return self::fillMonths($stmt->fetchAll(PDO::FETCH_ASSOC), $months);
    }

    /** Students added to a batch per month. */
    public function getMonthlyEnrollments(DateTimeImmutable $now)
    {
        $months = self::lastMonths($now);
        $stmt = $this->pdo->prepare("
            SELECT DATE_FORMAT(created_at, '%Y-%m') AS month, COUNT(*) AS total
            FROM student_course
            WHERE created_at >= ?
            GROUP BY 1");
        $stmt->execute([$months[0]]);
        return self::fillMonths($stmt->fetchAll(PDO::FETCH_ASSOC), $months);
    }

    /** The newest batches and how many students each has. */
    public function getNewestBatches(DateTimeImmutable $now)
    {
        $stmt = $this->pdo->prepare("
            SELECT c.id, c.course_code, c.course_name, c.completion_date,
                   COUNT(sc.id) AS students, COALESCE(SUM(sc.created_at >= ?), 0) AS new_this_week
            FROM (SELECT id, course_code, course_name, completion_date FROM course ORDER BY id DESC LIMIT 6) c
            LEFT JOIN student_course sc ON sc.course_code = c.course_code
            GROUP BY c.id, c.course_code, c.course_name, c.completion_date
            ORDER BY c.id DESC");
        $stmt->execute([$now->modify('-7 days')->format('Y-m-d H:i:s')]);
        return array_map(fn($row) => [
            'id' => (int)$row['id'],
            'course_code' => $row['course_code'],
            'course_name' => $row['course_name'],
            'completion_date' => $row['completion_date'],
            'students' => (int)$row['students'],
            'new_this_week' => (int)$row['new_this_week'],
        ], $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /** The next ceremony with its bookings, or the one with this id. Null when there is none. */
    public function getConvocation(DateTimeImmutable $now, ?int $id = null)
    {
        // A booking of the 2025 ceremony is paid when registration_status says so
        $which = $id === null ? 'held_on >= ? ORDER BY held_on LIMIT 1' : 'id = ?';
        $stmt = $this->pdo->prepare("
            SELECT c.id, c.convocation_name, c.held_on, c.session_count, c.student_seats, c.session_2, c.accept_booking,
                   r.session, COUNT(r.registration_id) AS booked,
                   SUM(r.payment_status = 'paid' OR r.registration_status = 'paid') AS paid,
                   SUM(r.payment_status = 'partially-paid' AND r.registration_status <> 'paid') AS part_paid,
                   SUM(r.additional_seats) AS guest_seats
            FROM (SELECT * FROM convocations WHERE $which) c
            LEFT JOIN convocation_registrations r
                   ON r.convocation_id = c.id AND r.registration_status NOT IN ('rejected', 'canceled', 'cancelled')
            GROUP BY c.id, c.convocation_name, c.held_on, c.session_count, c.student_seats, c.session_2, c.accept_booking, r.session");
        $stmt->execute([$id ?? $now->format('Y-m-d')]);
        return self::shapeConvocation($stmt->fetchAll(PDO::FETCH_ASSOC), $now);
    }

    /** Rows: one per session of a single ceremony. student_seats is the limit of session 1. */
    public static function shapeConvocation(array $rows, DateTimeImmutable $now)
    {
        if (!$rows) {
            return null;
        }
        $first = $rows[0];
        $sum = fn($column) => (int)array_sum(array_column($rows, $column));
        $booked = array_column($rows, 'booked', 'session');
        $limits = [1 => (int)$first['student_seats'], 2 => (int)$first['session_2']];
        $sessions = [];
        for ($n = 1; $n <= max(1, (int)$first['session_count']); $n++) {
            $sessions[] = ['session' => $n, 'booked' => (int)($booked[$n] ?? 0), 'limit' => $limits[$n] ?? 0];
        }
        $heldOn = new DateTimeImmutable(substr($first['held_on'], 0, 10), $now->getTimezone());

        return [
            'id' => (int)$first['id'],
            'name' => $first['convocation_name'],
            'held_on' => $heldOn->format('Y-m-d'),
            'days_left' => (int)$now->setTime(0, 0)->diff($heldOn)->format('%r%a'),
            'accept_booking' => (bool)$first['accept_booking'],
            'booked' => $sum('booked'),
            'unpaid' => $sum('booked') - $sum('paid') - $sum('part_paid'),
            'part_paid' => $sum('part_paid'),
            'guest_seats' => $sum('guest_seats'),
            'sessions' => $sessions,
        ];
    }
}
