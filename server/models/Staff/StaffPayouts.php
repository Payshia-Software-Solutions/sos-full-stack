<?php

/**
 * What was paid to staff, in LKR, one row per payout. A payout is for the work of one month, and a month can have more than one.
 * A row is never deleted. A wrong one is cancelled, and then it does not count.
 */
class StaffPayouts
{
    const METHODS = ['Cash', 'Bank transfer', 'Cheque', 'Other'];
    const TABLE_MISSING = '42S02';

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** [user ID][month] => LKR paid, for the work of these months, both included */
    public function paid($fromMonth, $toMonth)
    {
        $paid = [];
        foreach ($this->rows('SELECT user_id, month, SUM(amount) AS amount FROM staff_payouts
            WHERE cancelled_at IS NULL AND month >= ? AND month <= ? GROUP BY user_id, month', [$fromMonth, $toMonth]) as $row) {
            $paid[$row['user_id']][$row['month']] = round((float)$row['amount'], 2);
        }
        return $paid;
    }

    /** The payouts of one staff user for the work of these months, the newest first, with the cancelled ones. */
    public function of($userId, $fromMonth, $toMonth)
    {
        return array_map([self::class, 'shown'], $this->rows('SELECT * FROM staff_payouts WHERE user_id = ? AND month >= ? AND month <= ? ORDER BY id DESC', [$userId, $fromMonth, $toMonth]));
    }

    public function find($id)
    {
        $row = $this->rows('SELECT * FROM staff_payouts WHERE id = ?', [$id])[0] ?? null;
        return $row ? self::shown($row) : null;
    }

    /** work: the counts and the payable amount of the month at this moment. They can change later, so the payout keeps them. */
    public function add($userId, array $payout, array $work, $by)
    {
        $this->pdo->prepare('INSERT INTO staff_payouts (user_id, month, amount, paid_date, method, note, activations, winpharma_completed, payable, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')->execute([
            $userId, $payout['month'], $payout['amount'], $payout['paid_date'], $payout['method'], $payout['note'],
            $work['activations'], $work['winpharma_completed'], $work['payable'], $by, date('Y-m-d H:i:s'),
        ]);
        return (int)$this->pdo->lastInsertId();
    }

    /** False when it was cancelled already. */
    public function cancel($id, $by)
    {
        $query = $this->pdo->prepare('UPDATE staff_payouts SET cancelled_by = ?, cancelled_at = ? WHERE id = ? AND cancelled_at IS NULL');
        $query->execute([$by, date('Y-m-d H:i:s'), $id]);
        return $query->rowCount() === 1;
    }

    /** Creates the table on first use. */
    public function prepareTable()
    {
        $this->pdo->exec("CREATE TABLE IF NOT EXISTS `staff_payouts` (
            `id` INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            `user_id` INT NOT NULL,
            `month` CHAR(7) NOT NULL,
            `amount` DECIMAL(12,2) NOT NULL,
            `paid_date` DATE NOT NULL,
            `method` VARCHAR(20) NOT NULL,
            `note` VARCHAR(190) NOT NULL,
            `activations` INT NOT NULL,
            `winpharma_completed` INT NOT NULL,
            `payable` DECIMAL(12,2) NOT NULL,
            `created_by` VARCHAR(100) NOT NULL,
            `created_at` DATETIME NOT NULL,
            `cancelled_by` VARCHAR(100) NULL,
            `cancelled_at` DATETIME NULL,
            KEY `by_user` (`user_id`, `month`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    }

    private static function shown(array $row)
    {
        return array_merge($row, [
            'id' => (string)$row['id'],
            'user_id' => (string)$row['user_id'],
            'amount' => (float)$row['amount'],
            'payable' => (float)$row['payable'],
            'activations' => (int)$row['activations'],
            'winpharma_completed' => (int)$row['winpharma_completed'],
        ]);
    }

    /** No table yet means that nothing was paid yet. */
    private function rows($sql, array $params)
    {
        try {
            $query = $this->pdo->prepare($sql);
            $query->execute($params);
            return $query->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            if ($e->getCode() !== self::TABLE_MISSING) {
                throw $e;
            }
            return [];
        }
    }
}
