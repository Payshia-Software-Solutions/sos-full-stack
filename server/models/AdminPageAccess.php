<?php

require_once __DIR__ . '/../helpers/SchemaGuard.php';

/**
 * Which admin pages each staff user may open.
 * One row per limited user. No row means full access, so existing users keep working.
 */
class AdminPageAccess
{
    const MAX_PAGES = 300;
    const TABLE_MISSING = '42S02';

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** Staff users with their page lists. pages is null for full access. */
    public function getStaff()
    {
        $columns = "u.id, u.username, u.fname, u.lname, u.userlevel";
        $where = "u.userlevel != 'Student' AND u.status = 'Active' ORDER BY u.fname, u.lname";
        $rows = $this->queryWithFallback(
            "SELECT $columns, a.pages, a.updated_by, a.updated_at
             FROM users u LEFT JOIN admin_page_access a ON a.user_id = u.id WHERE $where",
            "SELECT $columns, NULL AS pages, NULL AS updated_by, NULL AS updated_at FROM users u WHERE $where",
            []
        )->fetchAll(PDO::FETCH_ASSOC);

        return array_map(function ($row) {
            $row['id'] = (string)$row['id'];
            $row['pages'] = self::decodePages($row['pages']);
            return $row;
        }, $rows);
    }

    /** The user row plus its page list, or null when there is no such active staff user. */
    public function getStaffUser($column, $value)
    {
        $column = $column === 'username' ? 'username' : 'id';
        $where = "u.$column = ? AND u.userlevel != 'Student' AND u.status = 'Active'";
        $row = $this->queryWithFallback(
            "SELECT u.id, u.username, u.password, u.userlevel, a.pages
             FROM users u LEFT JOIN admin_page_access a ON a.user_id = u.id WHERE $where",
            "SELECT u.id, u.username, u.password, u.userlevel, NULL AS pages FROM users u WHERE $where",
            [$value]
        )->fetch(PDO::FETCH_ASSOC);
        if (!$row) {
            return null;
        }
        $row['pages'] = self::decodePages($row['pages']);
        return $row;
    }

    public function save($userId, $pages, $updatedBy)
    {
        schemaEnsureOnce(__FILE__, 'table', function () {
            $this->pdo->exec("CREATE TABLE IF NOT EXISTS `admin_page_access` (
                `user_id` INT NOT NULL PRIMARY KEY,
                `pages` TEXT NOT NULL,
                `updated_by` VARCHAR(50) NOT NULL,
                `updated_at` DATETIME NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        });

        if ($pages === null) {
            $this->pdo->prepare("DELETE FROM admin_page_access WHERE user_id = ?")->execute([$userId]);
            return;
        }
        $this->pdo->prepare("INSERT INTO admin_page_access (user_id, pages, updated_by, updated_at) VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE pages = VALUES(pages), updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)")
            ->execute([$userId, json_encode($pages, JSON_UNESCAPED_SLASHES), $updatedBy, date('Y-m-d H:i:s')]);
    }

    /** Only an Admin who is not limited can change access, so a limited user can never widen it. */
    public static function canManage(array $user)
    {
        return $user['userlevel'] === 'Admin' && $user['pages'] === null;
    }

    /** Returns a clean page list, null for full access, or false when the input is not valid. */
    public static function validatePages($pages)
    {
        if ($pages === null) {
            return null;
        }
        if (!is_array($pages) || count($pages) > self::MAX_PAGES) {
            return false;
        }
        foreach ($pages as $page) {
            if (!is_string($page) || !preg_match('#^/admin(/[a-z0-9-]+)+$#D', $page)) {
                return false;
            }
        }
        $pages = array_values(array_unique($pages));
        sort($pages);
        return $pages;
    }

    /** A row whose list cannot be read limits the user to nothing. It never means full access. */
    public static function decodePages($json)
    {
        if ($json === null) {
            return null;
        }
        $pages = json_decode($json, true);
        return is_array($pages) ? $pages : [];
    }

    /** The table is created on the first save. Until then nobody is limited. */
    private function queryWithFallback($sql, $fallbackSql, array $params)
    {
        try {
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute($params);
        } catch (PDOException $e) {
            if ($e->getCode() !== self::TABLE_MISSING) {
                throw $e;
            }
            $stmt = $this->pdo->prepare($fallbackSql);
            $stmt->execute($params);
        }
        return $stmt;
    }
}
