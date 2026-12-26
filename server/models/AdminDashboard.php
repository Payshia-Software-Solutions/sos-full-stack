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

    /** Money received per month, without "Free Card" rows, as in StudentPaymentNew::getReport(). */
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
                   c.parent_seats AS guest_seat_limit, c.refreshment_tokens AS refreshment_limit, p.package_name,
                   r.session, COUNT(r.registration_id) AS booked,
                   SUM(r.payment_status = 'paid' OR r.registration_status = 'paid') AS paid,
                   SUM(r.payment_status = 'partially-paid' AND r.registration_status <> 'paid') AS part_paid,
                   SUM(r.additional_seats) AS guest_seats,
                   SUM(r.refreshment_tokens) AS refreshments,
                   SUM(r.registered_at >= ?) AS new_this_week,
                   SUM(r.payment_amount) AS received,
                   SUM(GREATEST(0, IFNULL(p.price, 0) + r.additional_seats * c.parent_seat_price
                       + r.refreshment_tokens * c.refreshment_token_price - IFNULL(r.payment_amount, 0))) AS due,
                   SUM(r.ceremony_number > 0) AS numbered,
                   SUM(r.certificate_id <> '' OR r.advanced_id <> '') AS issued,
                   SUM(r.certificate_print_status = 'Printed' OR r.advanced_print_status = 'Printed') AS printed
            FROM (SELECT * FROM convocations WHERE $which) c
            LEFT JOIN convocation_registrations r
                   ON r.convocation_id = c.id AND r.registration_status NOT IN ('rejected', 'canceled', 'cancelled')
            LEFT JOIN packages p ON p.package_id = r.package_id
            GROUP BY c.id, c.convocation_name, c.held_on, c.session_count, c.student_seats, c.session_2, c.accept_booking,
                     c.parent_seats, c.refreshment_tokens, r.session, p.package_id, p.package_name");
        $stmt->execute([$now->modify('-7 days')->format('Y-m-d H:i:s'), $id ?? $now->format('Y-m-d')]);
        return self::shapeConvocation($stmt->fetchAll(PDO::FETCH_ASSOC), $now);
    }

    /** Rows: one per session and package of a single ceremony. student_seats is the limit of session 1. */
    public static function shapeConvocation(array $rows, DateTimeImmutable $now)
    {
        if (!$rows) {
            return null;
        }
        $first = $rows[0];
        $sum = fn($column) => (int)array_sum(array_column($rows, $column));
        $booked = [];
        $guests = [];
        $packages = [];
        foreach ($rows as $row) {
            $guests[$row['session']] = ($guests[$row['session']] ?? 0) + (int)$row['guest_seats'];
            $booked[$row['session']] = ($booked[$row['session']] ?? 0) + (int)$row['booked'];
            if ((int)$row['booked'] > 0) {
                $name = $row['package_name'] ?? 'Unknown package';
                $packages[$name] = ($packages[$name] ?? 0) + (int)$row['booked'];
            }
        }
        arsort($packages);
        $limits = [1 => (int)$first['student_seats'], 2 => (int)$first['session_2']];
        $sessions = [];
        for ($n = 1; $n <= max(1, (int)$first['session_count']); $n++) {
            $sessions[] = ['session' => $n, 'booked' => (int)($booked[$n] ?? 0), 'limit' => $limits[$n] ?? 0, 'guest_seats' => (int)($guests[$n] ?? 0)];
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
            // For each session, not for the ceremony
            'guest_seat_limit' => (int)$first['guest_seat_limit'],
            'refreshments' => $sum('refreshments'),
            'refreshment_limit' => (int)$first['refreshment_limit'],
            'new_this_week' => $sum('new_this_week'),
            'received' => (float)array_sum(array_column($rows, 'received')),
            'due' => (float)array_sum(array_column($rows, 'due')),
            'numbered' => $sum('numbered'),
            'issued' => $sum('issued'),
            'printed' => $sum('printed'),
            'sessions' => $sessions,
            'packages' => array_map(fn($name) => ['name' => (string)$name, 'booked' => $packages[$name]], array_keys($packages)),
        ];
    }
}
