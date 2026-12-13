<?php
// models/ConvocationFinalReport.php
//
// Management summary of one convocation (read only). Numbers come from
// ConvocationReportMath; medals from ConvocationAutoMedals::report.

require_once __DIR__ . '/ConvocationReportMath.php';
require_once __DIR__ . '/ConvocationAutoMedals.php';

class ConvocationFinalReport
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** Null when the convocation does not exist. */
    public function build(int $convocationId): ?array
    {
        $stmt = $this->pdo->prepare("SELECT * FROM `convocations` WHERE `id` = ?");
        $stmt->execute([$convocationId]);
        $convocation = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$convocation) return null;

        $stmt = $this->pdo->prepare("
            SELECT cr.registration_id, cr.reference_number, cr.ceremony_number, cr.student_number, cr.course_id,
                   cr.package_id, cr.session, cr.additional_seats, cr.refreshment_tokens, cr.payment_amount,
                   cr.payment_status, cr.registration_status, cr.registered_at,
                   (SELECT u.name_on_certificate FROM user_full_details u
                    WHERE u.username = cr.student_number ORDER BY u.id DESC LIMIT 1) AS name_on_certificate,
                   (SELECT u.name_with_initials FROM user_full_details u
                    WHERE u.username = cr.student_number ORDER BY u.id DESC LIMIT 1) AS name_with_initials
            FROM convocation_registrations cr
            WHERE cr.convocation_id = ?
            ORDER BY cr.registration_id");
        $stmt->execute([$convocationId]);
        $regs = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $stmt = $this->pdo->prepare("SELECT * FROM `packages` WHERE `convocation_id` = ?");
        $stmt->execute([$convocationId]);
        $packagesById = [];
        // Only this convocation's packages, like the bookings page: a booking on another
        // convocation's package counts as "Unknown package" with price 0
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $p) $packagesById[$p['package_id']] = $p;

        $courseNames = [];
        foreach ($this->pdo->query("SELECT `id`, `course_name` FROM `parent_main_course`")->fetchAll(PDO::FETCH_ASSOC) as $c) {
            $courseNames[(int)$c['id']] = $c['course_name'];
        }
        $medalTypes = $this->pdo->query("SELECT `id`, `name` FROM `convocation_medal_types` ORDER BY `id`")->fetchAll(PDO::FETCH_ASSOC);

        $medalRows = (new ConvocationAutoMedals($this->pdo))->report($convocationId);
        $withMedal = array_values(array_filter($medalRows, fn($m) => (string)$m['medal_name'] !== ''));
        $typeOrder = [];
        foreach ($medalTypes as $t) $typeOrder[$t['name']] = (int)$t['id'];
        usort($withMedal, fn($a, $b) =>
            [$typeOrder[$a['medal_name']] ?? PHP_INT_MAX, (string)$a['parent_course_name'], (string)$a['student_number']]
            <=> [$typeOrder[$b['medal_name']] ?? PHP_INT_MAX, (string)$b['parent_course_name'], (string)$b['student_number']]);

        return [
            'overview' => [
                'convocation_name' => $convocation['convocation_name'],
                'held_on' => $convocation['held_on'],
                'session_count' => (int)$convocation['session_count'],
                'generated_at' => date('Y-m-d H:i:s'),
                // Bookings after this go to the bottom of the student list, in booking order (null: no cutoff)
                'list_cutoff_at' => $convocation['list_cutoff_at'] ?? null,
            ],
            'bookings' => ConvocationReportMath::bookings($regs),
            'finance' => ConvocationReportMath::finance($regs, $packagesById, $convocation),
            'packages' => ConvocationReportMath::packages($regs, $packagesById, $convocation),
            'items' => ConvocationReportMath::items($regs, $packagesById),
            'medals' => ConvocationReportMath::medals($medalRows, $medalTypes),
            'courses' => ConvocationReportMath::courses($regs, $courseNames),
            'medal_list' => $withMedal,
            'student_list' => ConvocationReportMath::studentList($medalRows, $regs),
            'bookings_detail' => $this->bookingsDetail($regs, $packagesById, $convocation, $courseNames, $withMedal),
        ];
    }

    private function bookingsDetail(array $regs, array $packagesById, array $convocation, array $courseNames, array $medalRows): array
    {
        $medalsByRef = [];
        foreach ($medalRows as $m) {
            $medalsByRef[(string)$m['reference_number']][] = $m['course_code'] . ': ' . $m['medal_name'];
        }
        $rows = [];
        foreach ($regs as $r) {
            $pkg = $packagesById[$r['package_id']] ?? null;
            $payable = ConvocationReportMath::payable($r, $pkg, $convocation);
            $paid = is_numeric($r['payment_amount']) ? round((float)$r['payment_amount'], 2) : 0.0;
            $ids = array_unique(array_filter(array_map('trim', explode(',', (string)$r['course_id'])), 'strlen'));
            $rows[] = [
                'reference_number' => $r['reference_number'],
                'ceremony_number' => $r['ceremony_number'],
                'student_number' => $r['student_number'],
                'name_on_certificate' => $r['name_on_certificate'],
                'session' => (int)$r['session'],
                'package_name' => $pkg['package_name'] ?? 'Unknown package',
                'courses' => implode('; ', array_map(fn($id) => $courseNames[(int)$id] ?? ('Course ' . $id), $ids)),
                'additional_seats' => is_numeric($r['additional_seats']) ? (int)$r['additional_seats'] : 0,
                'refreshment_tokens' => is_numeric($r['refreshment_tokens']) ? (int)$r['refreshment_tokens'] : 0,
                'payable' => $payable,
                'paid' => $paid,
                'due' => round(max(0, $payable - $paid), 2),
                'payment_status' => $r['payment_status'],
                'registration_status' => $r['registration_status'],
                'active' => ConvocationReportMath::isActive($r),
                'registered_at' => $r['registered_at'] ?? null,
                'medals' => implode('; ', $medalsByRef[(string)$r['reference_number']] ?? []),
            ];
        }
        return $rows;
    }
}
