<?php
// models/ConvocationAutoMedals.php
//
// Auto medals from batch results: booked batches, generate (saved, locked),
// live calculation (auto mode) and the medal report.

require_once __DIR__ . '/MedalRules.php';
require_once __DIR__ . '/ConvocationMedalRule.php';
require_once __DIR__ . '/CertificationCenter/StudentSummaryBulk.php';

class ConvocationAutoMedals
{
    const SUMMARY_CHUNK = 500;

    private $pdo;
    private $rules;
    private $summaries;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        $this->rules = new ConvocationMedalRule($pdo);
        $this->summaries = new StudentSummaryBulk($pdo);
    }

    /**
     * Booked batches of a convocation (optionally only some registrations).
     * Each: registration_id, course_id, course_code, parent_course_id, result,
     * plus reference_number, ceremony_number, student_number, session,
     * name_on_certificate, batch_name, parent_course_name for the report.
     */
    public function batches(int $convocationId, ?array $registrationIds = null): array
    {
        $sql = "SELECT `registration_id`, `reference_number`, `ceremony_number`, `student_number`, `session`, `course_id`
                FROM `convocation_registrations` WHERE `convocation_id` = ?";
        $params = [$convocationId];
        if ($registrationIds !== null) {
            if (empty($registrationIds)) return [];
            $sql .= " AND `registration_id` IN (" . implode(',', array_fill(0, count($registrationIds), '?')) . ")";
            $params = array_merge($params, array_values($registrationIds));
        }
        $stmt = $this->pdo->prepare($sql . " ORDER BY `registration_id`");
        $stmt->execute($params);
        $registrations = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $numbers = array_values(array_unique(array_map(fn($r) => strtoupper(trim((string)$r['student_number'])), $registrations)));
        $summaries = [];
        foreach (array_chunk($numbers, self::SUMMARY_CHUNK) as $chunk) {
            $summaries += $this->summaries->getSummaries($chunk);
        }

        $batches = [];
        foreach ($registrations as $reg) {
            $summary = $summaries[strtoupper(trim((string)$reg['student_number']))] ?? null;
            $enrollments = $summary['studentEnrollments'] ?? [];
            $courseIds = array_values(array_unique(array_filter(array_map('trim', explode(',', (string)$reg['course_id'])), 'strlen')));
            foreach ($courseIds as $courseId) {
                foreach ($enrollments as $e) {
                    if ((string)$e['parent_course_id'] !== $courseId) continue;
                    $batches[] = [
                        'registration_id' => (int)$reg['registration_id'],
                        'course_id' => $courseId,
                        'course_code' => $e['course_code'],
                        'parent_course_id' => (int)$e['parent_course_id'],
                        'result' => (float)$e['assignment_grades']['average_grade'],
                        'reference_number' => $reg['reference_number'],
                        'ceremony_number' => $reg['ceremony_number'],
                        'student_number' => $reg['student_number'],
                        'session' => $reg['session'],
                        'name_on_certificate' => $summary['studentInfo']['name_on_certificate'] ?? null,
                        'batch_name' => $e['batch_name'],
                        'parent_course_name' => $e['parent_course_name'],
                    ];
                }
            }
        }
        return $batches;
    }

    /** Stored medal rows of registrations: registration_id, course_id, course_code, medal_type_id, source. */
    public function storedRows(array $registrationIds): array
    {
        if (empty($registrationIds)) return [];
        $in = implode(',', array_fill(0, count($registrationIds), '?'));
        $stmt = $this->pdo->prepare("SELECT `registration_id`, `course_id`, `course_code`, `medal_type_id`, `source`
            FROM `convocation_registration_medals` WHERE `registration_id` IN ($in)");
        $stmt->execute(array_values($registrationIds));
        return array_map(function ($r) {
            $r['registration_id'] = (int)$r['registration_id'];
            $r['medal_type_id'] = (int)$r['medal_type_id'];
            return $r;
        }, $stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    /**
     * Save auto medals for the whole convocation (generate mode).
     * @return array ['deleted' => int, 'inserted' => int, 'batches' => int]
     */
    public function generate(int $convocationId): array
    {
        $batches = $this->batches($convocationId);
        $stmt = $this->pdo->prepare("SELECT `registration_id` FROM `convocation_registrations` WHERE `convocation_id` = ?");
        $stmt->execute([$convocationId]);
        $regIds = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));

        $existing = array_values(array_filter($this->storedRows($regIds), fn($r) => $r['source'] !== 'auto'));
        $plan = MedalRules::plan($batches, $this->rules->getRules($convocationId), $existing);

        $this->pdo->beginTransaction();
        try {
            $deleted = 0;
            foreach (array_chunk($regIds, 500) as $chunk) {
                $in = implode(',', array_fill(0, count($chunk), '?'));
                $del = $this->pdo->prepare("DELETE FROM `convocation_registration_medals` WHERE `source` = 'auto' AND `registration_id` IN ($in)");
                $del->execute($chunk);
                $deleted += $del->rowCount();
            }
            $ins = $this->pdo->prepare("INSERT IGNORE INTO `convocation_registration_medals`
                (`registration_id`, `course_id`, `course_code`, `medal_type_id`, `source`) VALUES (?, ?, ?, ?, 'auto')");
            foreach ($plan as $row) {
                $ins->execute([$row['registration_id'], $row['course_id'], $row['course_code'], $row['medal_type_id']]);
            }
            $this->syncUnionColumn($regIds);
            // PHP time (Asia/Colombo), not the DB NOW(): the DB clock runs on UTC
            $this->pdo->prepare("UPDATE `convocations` SET `medals_generated_at` = ? WHERE `id` = ?")->execute([date('Y-m-d H:i:s'), $convocationId]);
            $this->pdo->commit();
        } catch (Exception $e) {
            $this->pdo->rollBack();
            throw $e;
        }
        return ['deleted' => $deleted, 'inserted' => count($plan), 'batches' => count($batches)];
    }

    /**
     * Auto medals shown now, per registration and batch:
     * [registration_id => [course_code => ['course_id' => string, 'types' => int[]]]].
     * Generate mode: the stored auto rows. Auto mode: calculated, not saved.
     */
    public function autoNow(int $convocationId, array $registrationIds): array
    {
        $out = [];
        if ($this->rules->getMode($convocationId) === 'auto') {
            $existing = array_values(array_filter($this->storedRows($registrationIds), fn($r) => $r['source'] !== 'auto'));
            $plan = MedalRules::plan($this->batches($convocationId, $registrationIds), $this->rules->getRules($convocationId), $existing);
            foreach ($plan as $p) {
                $out[$p['registration_id']][$p['course_code']]['course_id'] = $p['course_id'];
                $out[$p['registration_id']][$p['course_code']]['types'][] = (int)$p['medal_type_id'];
            }
        } else {
            foreach ($this->storedRows($registrationIds) as $r) {
                if ($r['source'] !== 'auto') continue;
                $out[$r['registration_id']][$r['course_code']]['course_id'] = $r['course_id'];
                $out[$r['registration_id']][$r['course_code']]['types'][] = $r['medal_type_id'];
            }
        }
        return $out;
    }

    /** Medal rules of a convocation keyed by parent course id as string (booking course_id). */
    public function rulesByCourseId(int $convocationId): array
    {
        $out = [];
        foreach ($this->rules->getRules($convocationId) as $courseId => $rules) $out[(string)$courseId] = $rules;
        return $out;
    }

    public function getMode(int $convocationId): string
    {
        return $this->rules->getMode($convocationId);
    }

    /**
     * Report rows, one per batch and medal (a batch with no medal gets one row with empty medal).
     * Stored manual/override rows plus the auto medals shown now; the 0 marker is never listed.
     */
    public function report(int $convocationId): array
    {
        $batches = $this->batches($convocationId);
        $regIds = array_values(array_unique(array_column($batches, 'registration_id')));
        $names = [];
        foreach ($this->pdo->query("SELECT `id`, `name` FROM `convocation_medal_types`")->fetchAll(PDO::FETCH_ASSOC) as $t) {
            $names[(int)$t['id']] = $t['name'];
        }

        $medals = [];   // "reg|code" => [[type, source]]
        foreach ($this->storedRows($regIds) as $r) {
            if ($r['source'] === 'auto' || $r['medal_type_id'] <= 0) continue;
            $medals[$r['registration_id'] . '|' . $r['course_code']][] = [$r['medal_type_id'], $r['source']];
        }
        foreach ($this->autoNow($convocationId, $regIds) as $regId => $byCode) {
            foreach ($byCode as $code => $a) {
                foreach ($a['types'] as $t) $medals[$regId . '|' . $code][] = [$t, 'auto'];
            }
        }

        $rows = [];
        foreach ($batches as $b) {
            $base = [
                'reference_number' => $b['reference_number'],
                'ceremony_number' => $b['ceremony_number'],
                'student_number' => $b['student_number'],
                'name_on_certificate' => $b['name_on_certificate'],
                'session' => $b['session'],
                'parent_course_name' => $b['parent_course_name'],
                'course_code' => $b['course_code'],
                'batch_name' => $b['batch_name'],
                'result' => round($b['result'], 2),
            ];
            $list = $medals[$b['registration_id'] . '|' . $b['course_code']] ?? [];
            if (empty($list)) {
                $rows[] = $base + ['medal_name' => '', 'source' => ''];
            }
            foreach ($list as [$type, $source]) {
                $rows[] = $base + ['medal_name' => $names[$type] ?? ('Medal ' . $type), 'source' => $source];
            }
        }
        return $rows;
    }

    /** Keep convocation_registrations.medal_type_id (union of medals) in sync with the stored rows. */
    public function syncUnionColumn(array $registrationIds): void
    {
        $union = [];
        foreach ($this->storedRows($registrationIds) as $r) {
            if ($r['medal_type_id'] > 0) $union[$r['registration_id']][$r['medal_type_id']] = true;
        }
        $upd = $this->pdo->prepare("UPDATE `convocation_registrations` SET `medal_type_id` = ? WHERE `registration_id` = ?");
        foreach ($registrationIds as $id) {
            $ids = array_keys($union[$id] ?? []);
            sort($ids);
            $upd->execute([!empty($ids) ? implode(',', $ids) : null, $id]);
        }
    }
}
