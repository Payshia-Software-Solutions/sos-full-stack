<?php

/**
 * What one activation or one completed WinPharma submission pays, in LKR, for each month.
 * A rate counts from its month until a later month has another one. The rate of a staff user goes before the rate
 * for everyone. NULL ends the rate: a staff user then gets the rate for everyone again.
 */
class StaffPayRates
{
    const EVERYONE = 0;
    const MAX_RATE = 100000;
    const TABLE_MISSING = '42S02';

    private $pdo;
    /** [action][user ID][month] => rate or null, the months in order */
    private $rates = null;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** The rate that this user has of their own in this month, or null. */
    public function own($userId, $action, $month)
    {
        $found = null;
        foreach ($this->all()[$action][(int)$userId] ?? [] as $from => $rate) {
            if ($from > $month) {
                break;
            }
            $found = $rate;
        }
        return $found;
    }

    /** What this user gets for one piece of work in this month, or null when no rate was set. */
    public function rate($userId, $action, $month)
    {
        return $this->own($userId, $action, $month) ?? $this->own(self::EVERYONE, $action, $month);
    }

    public function save($userId, $action, $month, $rate, $by)
    {
        $this->pdo->prepare('REPLACE INTO staff_pay_rates (user_id, action, month, rate, updated_by, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$userId, $action, $month, $rate, $by, date('Y-m-d H:i:s')]);
        $this->rates = null;
    }

    /** Creates the table on first use. Not inside a transaction: MySQL would end it. */
    public function prepareTable()
    {
        try {
            $this->pdo->query('SELECT 1 FROM staff_pay_rates LIMIT 1')->fetchAll();
        } catch (PDOException $e) {
            if ($e->getCode() !== self::TABLE_MISSING) {
                throw $e;
            }
            $this->pdo->exec("CREATE TABLE IF NOT EXISTS `staff_pay_rates` (
                `user_id` INT NOT NULL,
                `action` VARCHAR(40) NOT NULL,
                `month` CHAR(7) NOT NULL,
                `rate` DECIMAL(10,2) NULL,
                `updated_by` VARCHAR(100) NOT NULL,
                `updated_at` DATETIME NOT NULL,
                PRIMARY KEY (`user_id`, `action`, `month`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        }
    }

    private function all()
    {
        if ($this->rates === null) {
            $this->rates = [];
            try {
                foreach ($this->pdo->query('SELECT user_id, action, month, rate FROM staff_pay_rates ORDER BY month')->fetchAll(PDO::FETCH_ASSOC) as $row) {
                    $this->rates[$row['action']][(int)$row['user_id']][$row['month']] = $row['rate'] === null ? null : (float)$row['rate'];
                }
            } catch (PDOException $e) {
                if ($e->getCode() !== self::TABLE_MISSING) {
                    throw $e;
                }
            }
        }
        return $this->rates;
    }
}
