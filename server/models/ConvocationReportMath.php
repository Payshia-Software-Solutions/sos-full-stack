<?php
// models/ConvocationReportMath.php
//
// Pure aggregation for the convocation final report (no database).
// Rules match the admin bookings page: a booking is active unless its
// registration_status is rejected/canceled; payable = package price
// + additional seats x parent seat price (fallback 750) + tokens x token price.

class ConvocationReportMath
{
    const DEFAULT_PARENT_SEAT_PRICE = 750.0;
    const INACTIVE_STATUSES = ['rejected', 'canceled'];
    const PACKAGE_FLAGS = ['garland', 'scroll', 'graduation_cloth', 'certificate_file', 'photo_package', 'video_360', 'refreshments'];
    const ITEM_KEYS = [
        'garland', 'scroll', 'graduation_cloth', 'certificate_file', 'photo_package', 'video_360', 'refreshments',
        'student_seats', 'parent_seats', 'vip_seats', 'additional_seats', 'refreshment_tokens',
    ];

    private static function status($value): string
    {
        return strtolower(trim((string)$value));
    }

    private static function int($value): int
    {
        return is_numeric($value) ? (int)$value : 0;
    }

    private static function num($value): float
    {
        return is_numeric($value) ? (float)$value : 0.0;
    }

    private static function money(float $v): float
    {
        return round($v, 2);
    }

    /**
     * Final student list: one row per active booking and batch, its medals merged into `medals`.
     * $medalRows come from ConvocationAutoMedals::report (one row per batch and medal).
     */
    public static function studentList(array $medalRows, array $regs): array
    {
        $activeRefs = [];
        $regByRef = [];
        foreach ($regs as $r) {
            if (self::isActive($r)) $activeRefs[(string)$r['reference_number']] = true;
            $regByRef[(string)$r['reference_number']] = $r;
        }
        $rows = [];
        foreach ($medalRows as $m) {
            $ref = (string)$m['reference_number'];
            if (!isset($activeRefs[$ref])) continue;
            $key = $ref . '|' . $m['course_code'];
            if (!isset($rows[$key])) {
                $rows[$key] = [
                    'reference_number' => $m['reference_number'],
                    'student_number' => $m['student_number'],
                    'name_on_certificate' => $m['name_on_certificate'],
                    'session' => $m['session'],
                    'parent_course_name' => $m['parent_course_name'],
                    'course_code' => $m['course_code'],
                    'batch_name' => $m['batch_name'],
                    'result' => (float)$m['result'],
                    'medals' => [],
                    'registered_at' => $regByRef[$ref]['registered_at'] ?? null,
                    'ceremony_number' => $regByRef[$ref]['ceremony_number'] ?? null,
                    'name_with_initials' => $regByRef[$ref]['name_with_initials'] ?? null,
                ];
            }
            if ((string)$m['medal_name'] !== '' && !in_array($m['medal_name'], $rows[$key]['medals'], true)) {
                $rows[$key]['medals'][] = $m['medal_name'];
            }
        }
        return array_values($rows);
    }

    public static function isActive(array $reg): bool
    {
        return !in_array(self::status($reg['registration_status'] ?? ''), self::INACTIVE_STATUSES, true);
    }

    private static function active(array $regs): array
    {
        return array_values(array_filter($regs, [self::class, 'isActive']));
    }

    private static function seatPrice(array $convocation): float
    {
        // Like the bookings page: a missing price falls back to 750, a stored 0 means free seats
        $p = $convocation['parent_seat_price'] ?? null;
        return is_numeric($p) ? (float)$p : self::DEFAULT_PARENT_SEAT_PRICE;
    }

    /** [package, seats, tokens] parts of one booking's payable. */
    private static function parts(array $reg, ?array $package, array $convocation): array
    {
        return [
            $package ? self::num($package['price'] ?? 0) : 0.0,
            self::int($reg['additional_seats'] ?? 0) * self::seatPrice($convocation),
            self::int($reg['refreshment_tokens'] ?? 0) * self::num($convocation['refreshment_token_price'] ?? 0),
        ];
    }

    public static function payable(array $reg, ?array $package, array $convocation): float
    {
        return self::money(array_sum(self::parts($reg, $package, $convocation)));
    }

    public static function bookings(array $regs): array
    {
        $byReg = [];
        foreach ($regs as $r) {
            $s = self::status($r['registration_status'] ?? '');
            $byReg[$s] = ($byReg[$s] ?? 0) + 1;
        }
        $bySession = [];
        $byPay = [];
        $active = self::active($regs);
        foreach ($active as $r) {
            $session = self::int($r['session'] ?? 0);
            $bySession[$session] = ($bySession[$session] ?? 0) + 1;
            $p = self::status($r['payment_status'] ?? '');
            $byPay[$p] = ($byPay[$p] ?? 0) + 1;
        }
        ksort($bySession);
        return [
            'total_active' => count($active),
            'by_session' => $bySession,
            'by_registration_status' => $byReg,
            'by_payment_status' => $byPay,
        ];
    }

    public static function finance(array $regs, array $packagesById, array $convocation): array
    {
        $out = ['payable' => 0.0, 'paid' => 0.0, 'due' => 0.0, 'packages' => 0.0, 'additional_seats' => 0.0, 'refreshment_tokens' => 0.0];
        foreach (self::active($regs) as $r) {
            [$pkg, $seats, $tokens] = self::parts($r, $packagesById[$r['package_id'] ?? null] ?? null, $convocation);
            $payable = $pkg + $seats + $tokens;
            $paid = self::num($r['payment_amount'] ?? 0);
            $out['payable'] += $payable;
            $out['paid'] += $paid;
            $out['due'] += max(0, $payable - $paid);
            $out['packages'] += $pkg;
            $out['additional_seats'] += $seats;
            $out['refreshment_tokens'] += $tokens;
        }
        return array_map([self::class, 'money'], $out);
    }

    public static function packages(array $regs, array $packagesById, array $convocation): array
    {
        $rows = [];
        foreach (self::active($regs) as $r) {
            $id = $r['package_id'] ?? null;
            $pkg = $packagesById[$id] ?? null;
            if (!isset($rows[$id])) {
                $rows[$id] = [
                    'package_id' => $id,
                    'package_name' => $pkg['package_name'] ?? 'Unknown package',
                    'price' => $pkg ? self::money(self::num($pkg['price'] ?? 0)) : 0.0,
                    'bookings' => 0,
                    'by_session' => [],
                    'payable' => 0.0,
                ];
            }
            $session = self::int($r['session'] ?? 0);
            $rows[$id]['bookings']++;
            $rows[$id]['by_session'][$session] = ($rows[$id]['by_session'][$session] ?? 0) + 1;
            $rows[$id]['payable'] = self::money($rows[$id]['payable'] + self::payable($r, $pkg, $convocation));
        }
        foreach ($rows as &$row) ksort($row['by_session']);
        unset($row);
        $rows = array_values($rows);
        usort($rows, fn($a, $b) => strcmp($a['package_name'], $b['package_name']));
        return $rows;
    }

    public static function items(array $regs, array $packagesById): array
    {
        $zero = array_fill_keys(self::ITEM_KEYS, 0);
        $bySession = [];
        $total = $zero;
        foreach (self::active($regs) as $r) {
            $pkg = $packagesById[$r['package_id'] ?? null] ?? [];
            $add = $zero;
            foreach (self::PACKAGE_FLAGS as $flag) {
                $add[$flag] = self::int($pkg[$flag] ?? 0) > 0 ? 1 : 0;
            }
            $add['student_seats'] = self::int($pkg['student_seat'] ?? 0);
            $add['parent_seats'] = self::int($pkg['parent_seat_count'] ?? 0);
            $add['vip_seats'] = self::int($pkg['vip_seat'] ?? 0);
            $add['additional_seats'] = self::int($r['additional_seats'] ?? 0);
            $add['refreshment_tokens'] = self::int($r['refreshment_tokens'] ?? 0);

            $session = self::int($r['session'] ?? 0);
            $bySession[$session] = $bySession[$session] ?? $zero;
            foreach ($add as $k => $v) {
                $bySession[$session][$k] += $v;
                $total[$k] += $v;
            }
        }
        ksort($bySession);
        return ['by_session' => $bySession, 'total' => $total];
    }

    public static function courses(array $regs, array $courseNames): array
    {
        $counts = [];
        foreach (self::active($regs) as $r) {
            $ids = array_unique(array_filter(array_map('trim', explode(',', (string)($r['course_id'] ?? ''))), 'strlen'));
            foreach ($ids as $id) {
                $counts[(int)$id] = ($counts[(int)$id] ?? 0) + 1;
            }
        }
        ksort($counts);
        $rows = [];
        foreach ($counts as $id => $n) {
            $rows[] = ['parent_course_id' => $id, 'course_name' => $courseNames[$id] ?? ('Course ' . $id), 'bookings' => $n];
        }
        return $rows;
    }

    /** $medalRows: medal report rows; rows with an empty medal_name are skipped. Override counts as manual. */
    public static function medals(array $medalRows, array $medalTypes): array
    {
        $idByName = [];
        foreach ($medalTypes as $t) $idByName[$t['name']] = (int)$t['id'];

        $byType = [];
        $byCourse = [];
        foreach ($medalRows as $m) {
            $name = (string)($m['medal_name'] ?? '');
            if ($name === '') continue;
            if (!isset($byType[$name])) {
                $byType[$name] = ['medal_type_id' => $idByName[$name] ?? 0, 'name' => $name, 'total' => 0, 'auto' => 0, 'manual' => 0];
            }
            $byType[$name]['total']++;
            $byType[$name][($m['source'] ?? '') === 'auto' ? 'auto' : 'manual']++;

            $course = (string)($m['parent_course_name'] ?? '');
            $key = $course . '|' . $name;
            if (!isset($byCourse[$key])) {
                $byCourse[$key] = ['parent_course_name' => $course, 'medal_name' => $name, 'count' => 0];
            }
            $byCourse[$key]['count']++;
        }
        $byType = array_values($byType);
        usort($byType, fn($a, $b) => [$a['medal_type_id'], $a['name']] <=> [$b['medal_type_id'], $b['name']]);
        $byCourse = array_values($byCourse);
        usort($byCourse, fn($a, $b) => [$a['parent_course_name'], $idByName[$a['medal_name']] ?? 0] <=> [$b['parent_course_name'], $idByName[$b['medal_name']] ?? 0]);
        return ['by_type' => $byType, 'by_course' => $byCourse];
    }
}
