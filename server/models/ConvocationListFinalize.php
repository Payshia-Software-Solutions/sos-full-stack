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

    /**
     * Check the numbers against the convocation's bookings. Every active booking must appear exactly
     * once; no inactive or unknown booking; numbers unique and "<n><suffix of the booking's session>".
     * Returns an error message, or null when the set is valid.
     */
    public static function validate(array $numbers, array $regs): ?string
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

        $missing = array_diff(array_keys($active), array_keys($seenRefs));
        if (!empty($missing)) {
            return count($missing) . ' active booking(s) have no number, e.g. ' . reset($missing) . '.';
        }
        return null;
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
     * Validate and save in one transaction: ceremony numbers, registration_status = confirmed,
     * convocations.list_finalized_at = NOW(). Throws InvalidArgumentException on a bad set.
     */
    public function finalize(int $convocationId, array $numbers): array
    {
        $stmt = $this->pdo->prepare("SELECT `reference_number`, `session`, `registration_status`
                                     FROM `convocation_registrations` WHERE `convocation_id` = ?");
        $stmt->execute([$convocationId]);
        $error = self::validate($numbers, $stmt->fetchAll(PDO::FETCH_ASSOC));
        if ($error !== null) throw new InvalidArgumentException($error);

        $this->pdo->beginTransaction();
        try {
            $update = $this->pdo->prepare("UPDATE `convocation_registrations`
                SET `ceremony_number` = ?, `registration_status` = 'confirmed'
                WHERE `reference_number` = ? AND `convocation_id` = ?");
            foreach ($numbers as $n) {
                $update->execute([strtoupper(trim((string)$n['ceremony_number'])), (string)$n['reference_number'], $convocationId]);
            }
            $this->pdo->prepare("UPDATE `convocations` SET `list_finalized_at` = NOW() WHERE `id` = ?")->execute([$convocationId]);
            $this->pdo->commit();
        } catch (Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
        $row = $this->convocation($convocationId);
        return ['finalized_at' => $row['list_finalized_at'] ?? null, 'count' => count($numbers)];
    }

    /** Students see "Not Finalized" again; stored numbers stay. */
    public function unfinalize(int $convocationId): void
    {
        $this->pdo->prepare("UPDATE `convocations` SET `list_finalized_at` = NULL WHERE `id` = ?")->execute([$convocationId]);
    }
}
