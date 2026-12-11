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
        'silver' => [75.0, 89.99],
        'bronze' => [50.0, 74.99],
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
            if ((float)$sorted[$i]['min_percent'] <= (float)$sorted[$i - 1]['max_percent']) {
                return 'Ranges overlap';
            }
        }
        return null;
    }

    /** medal_type_id of the rule whose range contains the result (rounded to 2 decimals), else null. */
    public static function match(float $result, array $rules): ?int
    {
        $result = round($result, 2);
        foreach ($rules as $r) {
            if ($result >= round((float)$r['min_percent'], 2) && $result <= round((float)$r['max_percent'], 2)) {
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
            $name = strtolower(trim((string)$t['name']));
            if (!isset($idByName[$name])) $idByName[$name] = (int)$t['id'];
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
