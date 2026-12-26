<?php
// models/StudentSearch.php

/** Finds students by number, name, NIC, phone or email. One query for each search. */
class StudentSearch
{
    const LIMIT = 50;
    const MAX_WORDS = 6;
    /** Everything that a word can match */
    const TEXT = "CONCAT_WS(' ', u.username, u.userid, u.fname, u.lname, d.full_name, d.name_with_initials, d.name_on_certificate,
        d.nic, u.phone, d.telephone_1, d.telephone_2, u.email, d.e_mail)";

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** ['students' => rows, the best match first, 'more' => true when there are more than LIMIT] */
    public function search($text)
    {
        $words = self::words($text);
        if (!$words) return ['students' => [], 'more' => false];

        $exact = implode(' ', $words);
        $where = implode(' AND ', array_fill(0, count($words), self::TEXT . ' LIKE ?'));
        // The courses are read after the limit, so only for the rows that are shown
        $stmt = $this->pdo->prepare("
            SELECT s.*, (SELECT GROUP_CONCAT(sc.course_code ORDER BY sc.id DESC SEPARATOR ', ')
                         FROM student_course sc WHERE sc.student_id = s.student_id) AS courses
            FROM (
                SELECT u.username, u.userid AS student_id, u.status, u.userlevel, u.created_at,
                       COALESCE(NULLIF(TRIM(d.full_name), ''), CONCAT(u.fname, ' ', u.lname)) AS full_name,
                       d.nic, COALESCE(NULLIF(d.telephone_1, ''), u.phone) AS phone,
                       COALESCE(NULLIF(d.e_mail, ''), u.email) AS email, d.city,
                       CASE
                           WHEN ? IN (u.username, u.userid, d.nic, d.telephone_1, d.telephone_2, d.e_mail) THEN 0
                           WHEN u.username LIKE ? THEN 1
                           WHEN d.full_name LIKE ? OR u.fname LIKE ? THEN 2
                           ELSE 3
                       END AS match_order
                FROM users u
                LEFT JOIN user_full_details d ON d.username = u.username
                WHERE $where
                ORDER BY match_order, u.id DESC
                LIMIT " . (self::LIMIT + 1) . "
            ) s
            ORDER BY s.match_order, s.created_at DESC, s.username DESC");
        $start = self::like($exact) . '%';
        $stmt->execute([$exact, $start, $start, $start, ...array_map(fn($word) => '%' . self::like($word) . '%', $words)]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'students' => array_map(function ($row) {
                $row['exact'] = (int)$row['match_order'] === 0;
                unset($row['match_order']);
                return $row;
            }, array_slice($rows, 0, self::LIMIT)),
            'more' => count($rows) > self::LIMIT,
        ];
    }

    /** The words that must all match. A phone number is one word, without the 0 or 94 that some records do not have. */
    public static function words($text)
    {
        $text = trim(mb_substr((string)$text, 0, 100));
        $digits = preg_replace('/[\s+()-]/', '', $text);
        if (strlen($digits) >= 9 && ctype_digit($digits)) {
            return [strlen($digits) <= 11 ? preg_replace('/^(?:94|0)(?=\d{9}$)/', '', $digits) : $digits];
        }
        // The start of a phone number: most records have it without the 0
        if (preg_match('/^0\d{3,}$/D', $text)) {
            return [substr($text, 1)];
        }
        return mb_strlen($text) < 2 ? [] : array_slice(preg_split('/\s+/u', $text), 0, self::MAX_WORDS);
    }

    private static function like($word)
    {
        return addcslashes($word, '\\%_');
    }
}
