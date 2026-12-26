<?php

/** Where the snow falls in the winter season: one choice for the whole site. */
class SnowSettings
{
    const PLACES = ['both', 'admin', 'student', 'off'];
    const DEFAULT_PLACE = 'both';
    const NAME = 'snow_place';
    const TABLE_MISSING = '42S02';

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function place()
    {
        try {
            $query = $this->pdo->prepare('SELECT value FROM site_settings WHERE name = ?');
            $query->execute([self::NAME]);
            $place = $query->fetchColumn();
        } catch (PDOException $e) {
            if ($e->getCode() !== self::TABLE_MISSING) {
                throw $e;
            }
            $place = false;
        }
        return in_array($place, self::PLACES, true) ? $place : self::DEFAULT_PLACE;
    }

    public function save($place, $savedBy)
    {
        try {
            $this->write($place, $savedBy);
        } catch (PDOException $e) {
            if ($e->getCode() !== self::TABLE_MISSING) {
                throw $e;
            }
            $this->pdo->exec("CREATE TABLE IF NOT EXISTS `site_settings` (
                `name` VARCHAR(50) NOT NULL PRIMARY KEY,
                `value` VARCHAR(255) NOT NULL,
                `updated_by` VARCHAR(50) NOT NULL,
                `updated_at` DATETIME NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
            $this->write($place, $savedBy);
        }
    }

    private function write($place, $savedBy)
    {
        $this->pdo->prepare('REPLACE INTO site_settings (name, value, updated_by, updated_at) VALUES (?, ?, ?, ?)')
            ->execute([self::NAME, $place, $savedBy, date('Y-m-d H:i:s')]);
    }
}
