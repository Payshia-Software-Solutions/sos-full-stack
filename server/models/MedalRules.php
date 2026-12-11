<?php
// models/MedalRules.php
//
// Pure convocation medal rule logic (no database). A rule is
// ['medal_type_id' => int, 'min_percent' => float, 'max_percent' => float];
// bounds are inclusive, two decimals.

class MedalRules
{
    // Default rules, found by medal type name (case-insensitive)
    const DEFAULTS = [
        'gold' => [90.0, 100.0],
        'silver' => [75.0, 90.0],
        'bronze' => [50.0, 75.0],
    ];

    /** Returns null when the rules are valid, else an error message. */
    public static function validate(array $rules): ?string
    {
        $seen = [];
        foreach ($rules as $r) {
            $min = (float)$r['min_percent'];
            $max = (float)$r['max_percent'];
            if ($min < 0 || $max > 100) return 'Range must be between 0 and 100';
            if ($min > $max) return 'Min must not be greater than max';
            $type = (int)$r['medal_type_id'];
            if (isset($seen[$type])) return 'Medal type repeated';
            $seen[$type] = true;
        }

        $sorted = $rules;
        usort($sorted, function ($a, $b) {
            return (float)$a['min_percent'] <=> (float)$b['min_percent'];
        });
        for ($i = 1; $i < count($sorted); $i++) {
            // max is exclusive, so a range may start where the previous one ends
            if ((float)$sorted[$i]['min_percent'] < (float)$sorted[$i - 1]['max_percent']) {
                return 'Ranges overlap';
            }
        }
        return null;
    }

    /**
     * medal_type_id of the rule whose range contains the result (rounded to 2 decimals), else null.
     * min is inclusive, max is exclusive (75-90 holds 75.00 to 89.99), except a max of 100,
     * which includes 100.
     */
    public static function match(float $result, array $rules): ?int
    {
        $result = round($result, 2);
        foreach ($rules as $r) {
            $min = round((float)$r['min_percent'], 2);
            $max = round((float)$r['max_percent'], 2);
            if ($result >= $min && ($result < $max || ($max >= 100 && $result <= $max))) {
                return (int)$r['medal_type_id'];
            }
        }
        return null;
    }

    /** Default Gold/Silver/Bronze rules for the given medal types; missing types are skipped. */
    public static function defaults(array $medalTypes): array
    {
        $idByName = [];
        foreach ($medalTypes as $t) {
            // "Gold" and "Gold Medal" both count as gold: match on the first word
            $name = strtok(strtolower(trim((string)$t['name'])), ' ');
            if ($name !== false && !isset($idByName[$name])) $idByName[$name] = (int)$t['id'];
        }
        $rules = [];
        foreach (self::DEFAULTS as $name => [$min, $max]) {
            if (isset($idByName[$name])) {
                $rules[] = ['medal_type_id' => $idByName[$name], 'min_percent' => $min, 'max_percent' => $max];
            }
        }
        return $rules;
    }

    /**
     * Rows to store for a registration after an admin saves its medals by hand.
     * The request is the full desired state: a batch missing from $selected has no medals.
     *
     * $selected: [course_code => ['course_id' => string, 'types' => int[]]]
     * $current:  stored rows ['course_id','course_code','medal_type_id','source']
     * $autoNow:  auto medals currently shown, [course_code => ['course_id' => string, 'types' => int[]]]
     *            (stored auto rows in generate mode, calculated ones in auto mode)
     * $rulesByCourse: [course_id (parent course id) => rules[]]
     * $reset: course codes to put back on auto (their override rows and ruled selections are dropped)
     * $bookingCourseIds: course ids now in the booking; when given, batches of other courses are dropped
     *
     * Per batch: unruled types are stored as manual. Ruled types equal to the auto medals (and no
     * existing override) keep the stored auto rows; otherwise they are stored as override, with a
     * medal_type_id 0 marker when none is left, so generate does not add the auto medal back.
     *
     * @return array rows ['course_id','course_code','medal_type_id','source']
     */
    public static function handEdit(array $selected, array $current, array $autoNow, array $rulesByCourse, array $reset, ?array $bookingCourseIds = null): array
    {
        $courseIdOf = [];
        foreach ($selected as $code => $s) $courseIdOf[$code] = (string)$s['course_id'];
        foreach ($current as $c) $courseIdOf[$c['course_code']] = $courseIdOf[$c['course_code']] ?? (string)$c['course_id'];
        foreach ($autoNow as $code => $a) $courseIdOf[$code] = $courseIdOf[$code] ?? (string)$a['course_id'];
        if ($bookingCourseIds !== null) {
            $keep = array_map('strval', $bookingCourseIds);
            $courseIdOf = array_filter($courseIdOf, fn($id) => in_array($id, $keep, true));
        }

        $rows = [];
        foreach ($courseIdOf as $code => $courseId) {
            $ruled = array_map(fn($r) => (int)$r['medal_type_id'], $rulesByCourse[$courseId] ?? []);
            $sel = array_values(array_unique(array_map('intval', $selected[$code]['types'] ?? [])));
            $selRuled = array_values(array_intersect($sel, $ruled));
            $selManual = array_values(array_diff($sel, $ruled));
            $batchRows = array_values(array_filter($current, fn($c) => $c['course_code'] === $code));
            $hasOverride = (bool)array_filter($batchRows, fn($c) => $c['source'] === 'override');
            $auto = array_map('intval', $autoNow[$code]['types'] ?? []);
            sort($selRuled);
            sort($auto);

            $make = fn($type, $source) => ['course_id' => $courseId, 'course_code' => $code, 'medal_type_id' => $type, 'source' => $source];

            if (in_array($code, $reset, true) || (!$hasOverride && $selRuled === $auto)) {
                foreach ($batchRows as $c) {
                    if ($c['source'] === 'auto') $rows[] = $make((int)$c['medal_type_id'], 'auto');
                }
            } else {
                foreach ($selRuled as $t) $rows[] = $make($t, 'override');
                if (empty($selRuled)) $rows[] = $make(0, 'override');
            }
            foreach ($selManual as $t) {
                if ($t > 0) $rows[] = $make($t, 'manual');
            }
        }
        return $rows;
    }

    /**
     * Auto medal rows to insert.
     * $batches: ['registration_id','course_id','course_code','parent_course_id','result']
     * $rulesByCourse: [parent_course_id => rules[]]
     * $existing: stored rows ['registration_id','course_code','medal_type_id','source']
     * A batch with an override row gets nothing; a type the batch already has as manual is skipped.
     */
    public static function plan(array $batches, array $rulesByCourse, array $existing): array
    {
        $overridden = [];
        $manual = [];
        foreach ($existing as $e) {
            $key = $e['registration_id'] . '|' . $e['course_code'];
            if ($e['source'] === 'override') $overridden[$key] = true;
            if ($e['source'] === 'manual') $manual[$key][(int)$e['medal_type_id']] = true;
        }

        $rows = [];
        foreach ($batches as $b) {
            $key = $b['registration_id'] . '|' . $b['course_code'];
            if (isset($overridden[$key])) continue;
            $rules = $rulesByCourse[$b['parent_course_id']] ?? [];
            if (empty($rules)) continue;
            // A ruled medal stored as manual (set by hand before auto medals) is a hand choice: no auto medal
            $ruledTypes = array_map(fn($r) => (int)$r['medal_type_id'], $rules);
            if (array_intersect(array_keys($manual[$key] ?? []), $ruledTypes)) continue;
            $type = self::match((float)$b['result'], $rules);
            if ($type === null || isset($manual[$key][$type])) continue;
            $rows[] = [
                'registration_id' => $b['registration_id'],
                'course_id' => $b['course_id'],
                'course_code' => $b['course_code'],
                'medal_type_id' => $type,
                'result' => $b['result'],
            ];
        }
        return $rows;
    }
}
