<?php
// models/ConvocationListFinalize.php
//
// Finalize a convocation's student list: save the ceremony numbers the admin client computed
// (same order as the final student list), confirm the bookings, and mark the convocation finalized.
// Students see ceremony numbers and "confirmed" only once the convocation is finalized.

require_once __DIR__ . '/ConvocationReportMath.php';

class ConvocationListFinalize
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** Ceremony number suffix of a session: 1 → M (morning), 2 → E (evening), n → S<n>. */
    public static function suffix(int $session): string
    {
        if ($session === 1) return 'M';
        if ($session === 2) return 'E';
        return 'S' . $session;
    }

    /** True when the convocation row has a list_finalized_at (absent before the migration). */
    public static function isFinalized(array $convocation): bool
    {
        return !empty($convocation['list_finalized_at']);
    }

    /** Ceremony number a student may see: "Not Finalized" until the list is finalized. */
    public static function studentCeremonyNumber(?string $number, bool $finalized): string
    {
        if (!$finalized) return 'Not Finalized';
        $n = trim((string)$number);
        return $n !== '' ? $n : 'Not Assigned';
    }

    /**
     * One hand-set number on a finalized convocation: "<n><session suffix>" and not used by another
     * booking of the convocation. Returns an error message, or null when it is fine.
     */
    public static function validateSingle(string $number, int $session, array $otherNumbers): ?string
    {
        $num = strtoupper(trim($number));
        $suffix = self::suffix($session);
        if (!preg_match('/^[1-9]\d*' . preg_quote($suffix, '/') . '$/', $num)) {
            return "\"$num\" is not a session $session number (expected like 1$suffix).";
        }
        $used = array_map(fn($n) => strtoupper(trim((string)$n)), $otherNumbers);
        if (in_array($num, $used, true)) return "Number $num is already given to another booking.";
        return null;
    }

    /**
     * Check the numbers against the convocation's bookings. Every active booking must appear exactly
     * once; no inactive or unknown booking; numbers unique and "<n><suffix of the booking's session>".
     * Returns an error message, or null when the set is valid.
     */
    public static function validate(array $numbers, array $regs, bool $requireAll = true): ?string
    {
        $active = [];
        $known = [];
        foreach ($regs as $r) {
            $ref = (string)$r['reference_number'];
            $known[$ref] = true;
            if (ConvocationReportMath::isActive($r)) $active[$ref] = (int)($r['session'] ?? 1);
        }

        $seenRefs = [];
        $seenNumbers = [];
        foreach ($numbers as $n) {
            $ref = (string)($n['reference_number'] ?? '');
            $num = strtoupper(trim((string)($n['ceremony_number'] ?? '')));
            if (!isset($known[$ref])) return "Booking $ref is not in this convocation.";
            if (!isset($active[$ref])) return "Booking $ref is rejected or canceled.";
            if (isset($seenRefs[$ref])) return "Booking $ref has more than one number.";
            $seenRefs[$ref] = true;

            $suffix = self::suffix($active[$ref]);
            if (!preg_match('/^[1-9]\d*' . preg_quote($suffix, '/') . '$/', $num)) {
                return "Booking $ref: \"$num\" is not a session {$active[$ref]} number (expected like 1$suffix).";
            }
            if (isset($seenNumbers[$num])) return "Number $num is given twice.";
            $seenNumbers[$num] = true;
        }

        $missing = $requireAll ? array_diff(array_keys($active), array_keys($seenRefs)) : [];
        if (!empty($missing)) {
            return count($missing) . ' active booking(s) have no number, e.g. ' . reset($missing) . '.';
        }
        return null;
    }

    /**
     * Cutoff input to a DATETIME string: "YYYY-MM-DD" means the end of that day; "YYYY-MM-DD HH:MM"
     * (or with "T") that minute. Empty clears (null). Anything else: false.
     */
    public static function parseCutoff($value)
    {
        $v = trim((string)($value ?? ''));
        if ($v === '') return null;
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
            $d = DateTime::createFromFormat('!Y-m-d', $v);
            return $d && $d->format('Y-m-d') === $v ? $v . ' 23:59:59' : false;
        }
        if (preg_match('/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2})?$/', $v, $m)) {
            $d = DateTime::createFromFormat('!Y-m-d H:i', $m[1] . ' ' . $m[2]);
            return $d && $d->format('Y-m-d H:i') === $m[1] . ' ' . $m[2] ? $m[1] . ' ' . $m[2] . ':00' : false;
        }
        return false;
    }

    /** Set or clear the student list cutoff. */
    public function setCutoff(int $convocationId, ?string $cutoff): void
    {
        // The final list order and the ceremony numbers come from the cutoff: once the list is
        // finalized or numbers are assigned, the cutoff cannot change
        $row = $this->convocation($convocationId);
        if ($row && ($row['list_cutoff_at'] ?? null) !== $cutoff) {
            if (self::isFinalized($row)) {
                throw new ListCutoffLockedException('The student list is finalized, so the cutoff date cannot be changed. Un-finalize the list first.');
            }
            if ($this->assignedNumberCount($convocationId) > 0) {
                throw new ListCutoffLockedException('Ceremony numbers are already assigned, so the cutoff date cannot be changed. Clear the ceremony numbers first.');
            }
        }
        $this->pdo->prepare("UPDATE `convocations` SET `list_cutoff_at` = ? WHERE `id` = ?")->execute([$cutoff, $convocationId]);
    }

    /** Active bookings of the convocation that already have a ceremony number. */
    public function assignedNumberCount(int $convocationId): int
    {
        $stmt = $this->pdo->prepare("SELECT COUNT(*) FROM `convocation_registrations`
            WHERE `convocation_id` = ? AND COALESCE(`ceremony_number`, '') <> ''
              AND LOWER(TRIM(COALESCE(`registration_status`, ''))) NOT IN ('rejected', 'canceled')");
        $stmt->execute([$convocationId]);
        return (int) $stmt->fetchColumn();
    }

    /** Convocation row (SELECT *), or null. */
    public function convocation(int $convocationId): ?array
    {
        $stmt = $this->pdo->prepare("SELECT * FROM `convocations` WHERE `id` = ?");
        $stmt->execute([$convocationId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    /**
     * Validate and save in one transaction: ceremony numbers and registration_status = confirmed.
     * Does not finalize the convocation. Throws InvalidArgumentException on a bad set.
     */
    /** One UPDATE for a batch of bookings: numbers by CASE, confirmed, inactive bookings skipped. */
    public static function bulkUpdateSql(int $convocationId, array $numbers): array
    {
        $cases = [];
        $params = [];
        $refs = [];
        foreach ($numbers as $n) {
            $cases[] = 'WHEN ? THEN ?';
            $params[] = (string)$n['reference_number'];
            $params[] = strtoupper(trim((string)$n['ceremony_number']));
            $refs[] = (string)$n['reference_number'];
        }
        $sql = "UPDATE `convocation_registrations`
                SET `ceremony_number` = CASE `reference_number` " . implode(' ', $cases) . " END,
                    `registration_status` = 'confirmed'
                WHERE `convocation_id` = ? AND `reference_number` IN (" . implode(',', array_fill(0, count($refs), '?')) . ")
                  AND LOWER(TRIM(COALESCE(`registration_status`, ''))) NOT IN ('rejected', 'canceled')";
        return [$sql, array_merge($params, [$convocationId], $refs)];
    }

    /**
     * Save ceremony numbers and set those bookings to confirmed (payment untouched).
     * $mode: 'all' — the full set, checked and saved in one transaction;
     *        'validate' — check the full set only, nothing saved;
     *        'chunk' — one batch of a full set already validated: rows checked, saved in one transaction.
     * Throws InvalidArgumentException on a bad set.
     */
    public function assignNumbers(int $convocationId, array $numbers, string $mode = 'all'): array
    {
        $this->pdo->beginTransaction();
        try {
            // Lock the bookings so a cancel cannot slip in between the check and the update
            $stmt = $this->pdo->prepare("SELECT `reference_number`, `session`, `registration_status`
                                         FROM `convocation_registrations` WHERE `convocation_id` = ? FOR UPDATE");
            $stmt->execute([$convocationId]);
            $error = self::validate($numbers, $stmt->fetchAll(PDO::FETCH_ASSOC), $mode !== 'chunk');
            if ($error !== null) throw new InvalidArgumentException($error);

            if ($mode !== 'validate') {
                foreach (array_chunk($numbers, 200) as $part) {
                    [$sql, $params] = self::bulkUpdateSql($convocationId, $part);
                    $this->pdo->prepare($sql)->execute($params);
                }
            }
            $this->pdo->commit();
        } catch (Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
        return ['count' => count($numbers), 'saved' => $mode !== 'validate'];
    }

    /** Remove every ceremony number of the convocation's active bookings and set them back to pending. */
    public function clearNumbers(int $convocationId): int
    {
        $stmt = $this->pdo->prepare("UPDATE `convocation_registrations`
            SET `ceremony_number` = NULL, `registration_status` = 'pending'
            WHERE `convocation_id` = ?
              AND LOWER(TRIM(COALESCE(`registration_status`, ''))) NOT IN ('rejected', 'canceled')");
        $stmt->execute([$convocationId]);
        return $stmt->rowCount();
    }

    /** Convocation-level flag only: students see ceremony numbers and confirmed status. Bookings are not changed. */
    public function finalize(int $convocationId): ?string
    {
        // PHP time (Asia/Colombo, set in index.php), not the DB NOW(): the DB clock runs on UTC
        $this->pdo->prepare("UPDATE `convocations` SET `list_finalized_at` = ? WHERE `id` = ?")->execute([date('Y-m-d H:i:s'), $convocationId]);
        return $this->convocation($convocationId)['list_finalized_at'] ?? null;
    }

    /** Undo finalize: students see "Not Finalized" again. Bookings are not changed. */
    public function unfinalize(int $convocationId): void
    {
        $this->pdo->prepare("UPDATE `convocations` SET `list_finalized_at` = NULL WHERE `id` = ?")->execute([$convocationId]);
    }
}

/** Thrown when the cutoff of a finalized list is changed. */
class ListCutoffLockedException extends DomainException
{
}
