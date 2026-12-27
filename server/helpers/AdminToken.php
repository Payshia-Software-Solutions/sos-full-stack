<?php

/**
 * The API has no sessions. For requests that cost money or read everything, a staff user gets a signed token
 * when they log in. It expires, and changing the password ends it.
 */
class AdminToken
{
    const DAYS = 30;
    /** A token with fewer days left is replaced while its user works. */
    const RENEW_DAYS = 20;

    /** A key that only this server can make. Without the .env file, a copy of the database is of no use. */
    public static function key($purpose)
    {
        $secret = $_ENV['DB_PASSWORD'] ?? '';
        if ($secret === '') {
            throw new RuntimeException('DB_PASSWORD is not set, so nothing can be signed or encrypted');
        }
        return hash_hkdf('sha256', $secret, 32, "sos-$purpose");
    }

    public static function create($userId, $passwordHash, $now = null)
    {
        $payload = $userId . '.' . (($now ?? time()) + self::DAYS * 86400);
        return $payload . '.' . self::sign($payload, $passwordHash);
    }

    /** The user ID inside the token when it has not expired. The signature still has to be checked. */
    public static function userId($token, $now = null)
    {
        return is_string($token) && preg_match('/^(\d{1,10})\.(\d{1,12})\.[a-f0-9]{64}$/D', $token, $m) && (int)$m[2] > ($now ?? time())
            ? (int)$m[1] : null;
    }

    public static function endsSoon($token, $now = null)
    {
        return (int)explode('.', $token)[1] < ($now ?? time()) + self::RENEW_DAYS * 86400;
    }

    public static function isValid($token, $passwordHash)
    {
        $end = strrpos($token, '.');
        return hash_equals(self::sign(substr($token, 0, $end), $passwordHash), substr($token, $end + 1));
    }

    private static function sign($payload, $passwordHash)
    {
        return hash_hmac('sha256', "$payload|$passwordHash", self::key('admin-token'));
    }
}
