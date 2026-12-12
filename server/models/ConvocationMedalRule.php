<?php
// models/ConvocationMedalRule.php
//
// Auto medal rules per convocation and parent course, and the convocation's medal mode.

require_once __DIR__ . '/MedalRules.php';

class ConvocationMedalRule
{
    const MODES = ['generate', 'auto'];

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** [parent_course_id => rules[]], each course's rules ordered by min_percent DESC. */
    public function getRules(int $convocationId): array
    {
        $stmt = $this->pdo->prepare("SELECT `parent_course_id`, `medal_type_id`, `min_percent`, `max_percent`
            FROM `convocation_medal_rules`
            WHERE `convocation_id` = ?
            ORDER BY `parent_course_id`, `min_percent` DESC");
        $stmt->execute([$convocationId]);
        $byCourse = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $byCourse[(int)$row['parent_course_id']][] = [
                'medal_type_id' => (int)$row['medal_type_id'],
                'min_percent' => (float)$row['min_percent'],
                'max_percent' => (float)$row['max_percent'],
            ];
        }
        return $byCourse;
    }

    /** Replace one course's rules. Throws InvalidArgumentException with the validation message. */
    public function saveCourseRules(int $convocationId, int $parentCourseId, array $rules): void
    {
        $clean = [];
        foreach ($rules as $r) {
            if (!is_array($r) || !isset($r['medal_type_id'], $r['min_percent'], $r['max_percent'])) {
                throw new InvalidArgumentException('Each rule needs medal_type_id, min_percent and max_percent');
            }
            $clean[] = [
                'medal_type_id' => (int)$r['medal_type_id'],
                'min_percent' => round((float)$r['min_percent'], 2),
                'max_percent' => round((float)$r['max_percent'], 2),
            ];
        }
        $error = MedalRules::validate($clean);
        if ($error !== null) throw new InvalidArgumentException($error);

        if (!empty($clean)) {
            $ids = array_column($clean, 'medal_type_id');
            $in = implode(',', array_fill(0, count($ids), '?'));
            $stmt = $this->pdo->prepare("SELECT COUNT(*) FROM `convocation_medal_types` WHERE `id` IN ($in)");
            $stmt->execute($ids);
            if ((int)$stmt->fetchColumn() !== count($ids)) {
                throw new InvalidArgumentException('Unknown medal type');
            }
        }

        $this->pdo->beginTransaction();
        try {
            $del = $this->pdo->prepare("DELETE FROM `convocation_medal_rules` WHERE `convocation_id` = ? AND `parent_course_id` = ?");
            $del->execute([$convocationId, $parentCourseId]);
            $ins = $this->pdo->prepare("INSERT INTO `convocation_medal_rules`
                (`convocation_id`, `parent_course_id`, `medal_type_id`, `min_percent`, `max_percent`) VALUES (?, ?, ?, ?, ?)");
            foreach ($clean as $r) {
                $ins->execute([$convocationId, $parentCourseId, $r['medal_type_id'], $r['min_percent'], $r['max_percent']]);
            }
            $this->pdo->commit();
        } catch (Exception $e) {
            $this->pdo->rollBack();
            throw $e;
        }
    }

    /** Default Gold/Silver/Bronze rules for the course, from the medal types table. */
    public function defaultRules(): array
    {
        $types = $this->pdo->query("SELECT `id`, `name` FROM `convocation_medal_types` ORDER BY `id` ASC")->fetchAll(PDO::FETCH_ASSOC);
        return MedalRules::defaults($types);
    }

    public function getMode(int $convocationId): string
    {
        $stmt = $this->pdo->prepare("SELECT `medal_mode` FROM `convocations` WHERE `id` = ?");
        $stmt->execute([$convocationId]);
        $mode = $stmt->fetchColumn();
        return in_array($mode, self::MODES, true) ? $mode : 'generate';
    }

    public function getGeneratedAt(int $convocationId): ?string
    {
        $stmt = $this->pdo->prepare("SELECT `medals_generated_at` FROM `convocations` WHERE `id` = ?");
        $stmt->execute([$convocationId]);
        $at = $stmt->fetchColumn();
        return $at ?: null;
    }

    public function setMode(int $convocationId, string $mode): void
    {
        if (!in_array($mode, self::MODES, true)) {
            throw new InvalidArgumentException('medal_mode must be generate or auto');
        }
        $stmt = $this->pdo->prepare("UPDATE `convocations` SET `medal_mode` = ? WHERE `id` = ?");
        $stmt->execute([$mode, $convocationId]);
    }
}
