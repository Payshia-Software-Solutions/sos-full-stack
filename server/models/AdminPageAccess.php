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
    const STAFF_LEVELS = ['Admin', 'Instructor', 'sp-winpharma'];
    const STUDENT = 'Student';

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
            "SELECT u.id, u.username, u.fname, u.lname, u.password, u.userlevel, a.pages
             FROM users u LEFT JOIN admin_page_access a ON a.user_id = u.id WHERE $where",
            "SELECT u.id, u.username, u.fname, u.lname, u.password, u.userlevel, NULL AS pages FROM users u WHERE $where",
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

    /** An active student who can become staff, or null. */
    public function getStudent($username)
    {
        $stmt = $this->pdo->prepare("SELECT id, username, fname, lname FROM users WHERE username = ? AND userlevel = ? AND status = 'Active'");
        $stmt->execute([$username, self::STUDENT]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    public function usernameExists($username)
    {
        $stmt = $this->pdo->prepare("SELECT 1 FROM users WHERE username = ? OR userid = ? LIMIT 1");
        $stmt->execute([$username, $username]);
        return (bool)$stmt->fetchColumn();
    }

    public function setLevel($userId, $level)
    {
        $this->pdo->prepare("UPDATE users SET userlevel = ? WHERE id = ?")->execute([$level, $userId]);
    }

    /**
     * Creates a staff account that is not a student.
     * The users table has no transactions, and a user without a page list has full access. So the account
     * stays disabled until its page list is saved.
     */
    public function createStaff(array $user, $level, $pages, $createdBy)
    {
        $this->pdo->prepare("INSERT INTO users
            (status_id, userid, fname, lname, batch_id, username, phone, email, password, userlevel, status, created_by, created_at, batch_lock)
            VALUES ('', ?, ?, ?, '', ?, ?, ?, ?, ?, 'Disable', ?, ?, 'Active')")
            ->execute([
                $user['username'], $user['fname'], $user['lname'], $user['username'], $user['phone'], $user['email'],
                password_hash($user['password'], PASSWORD_DEFAULT), $level, $createdBy, date('Y-m-d H:i:s'),
            ]);
        $id = (int)$this->pdo->lastInsertId();
        $this->save($id, $pages, $createdBy);
        $this->pdo->prepare("UPDATE users SET status = 'Active' WHERE id = ?")->execute([$id]);
        return $id;
    }

    /** The clean values of a new account, or a string with the reason why they are not valid. */
    public static function validateNewStaff(array $data)
    {
        $user = [];
        foreach (['username', 'fname', 'lname', 'phone', 'email', 'password'] as $key) {
            $value = $data[$key] ?? '';
            if (!is_string($value)) {
                return "$key is not valid";
            }
            $user[$key] = $key === 'password' ? $value : trim($value);
        }
        if (!preg_match('/^[A-Za-z][A-Za-z0-9._-]{2,49}$/D', $user['username'])) {
            return 'The username needs 3 to 50 letters, numbers, dots or dashes, and starts with a letter';
        }
        if (stripos($user['username'], 'PA') === 0 && preg_match('/\d/', $user['username'])) {
            return 'A username such as PA12345 is a student number. Choose another one';
        }
        foreach (['fname', 'lname'] as $key) {
            // The users table cannot store Sinhala or Tamil letters
            if (!preg_match('/^[\x20-\x7E]{1,50}$/D', $user[$key])) {
                return 'Write the first and last name in English letters, 50 at most';
            }
        }
        if ($user['phone'] !== '' && !preg_match('/^0\d{9}$/D', $user['phone'])) {
            return 'The phone number needs 10 digits, such as 0712345678';
        }
        if ($user['email'] !== '' && !filter_var($user['email'], FILTER_VALIDATE_EMAIL)) {
            return 'The email address is not valid';
        }
        if (strlen($user['password']) < 8 || strlen($user['password']) > 72) {
            return 'The password needs 8 to 72 characters';
        }
        return $user;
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
