<?php

require_once __DIR__ . '/AdminToken.php';
require_once __DIR__ . '/../models/AdminPageAccess.php';

/** The staff user who sent the request, proven by the admin_token of the login. A name in the request body proves nothing. */
class StaffLogin
{
    const TOO_OLD = 'Your login has ended. Enter your password, then try again.';

    /** The active staff user, or null when the X-Admin-Token header is missing, expired or not valid. */
    public static function current($pdo)
    {
        $token = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '';
        $id = AdminToken::userId($token);
        $user = $id ? (new AdminPageAccess($pdo))->getStaffUser('id', $id) : null;
        return $user && AdminToken::isValid($token, $user['password']) ? $user : null;
    }

    /** The username of the login, or the name that the browser sent when there is no staff login. */
    public static function username($pdo, $sent = '')
    {
        return self::current($pdo)['username'] ?? $sent;
    }

    public static function name(array $user)
    {
        return trim(trim($user['fname'] ?? '') . ' ' . trim($user['lname'] ?? '')) ?: $user['username'];
    }
}
