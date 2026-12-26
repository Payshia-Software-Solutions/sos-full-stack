<?php

require_once __DIR__ . '/../../helpers/SchemaGuard.php';
require_once __DIR__ . '/../../helpers/AdminToken.php';

/** Which AI the assistant uses. One row per provider; the API key is stored encrypted and never sent back. */
class AiSettings
{
    const PROVIDERS = ['claude', 'openai'];
    const TABLE_MISSING = '42S02';

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    /** Safe to show: no keys. */
    public function summary()
    {
        $rows = $this->rows();
        $providers = [];
        foreach (self::PROVIDERS as $provider) {
            $providers[$provider] = ['model' => $rows[$provider]['model'] ?? null, 'has_key' => isset($rows[$provider])];
        }
        $active = array_keys(array_filter($rows, fn($row) => (int)$row['is_active'] === 1))[0] ?? null;
        return ['provider' => $active, 'providers' => $providers];
    }

    /** ['provider', 'model', 'api_key'] of the AI in use, or null when it is not set up. */
    public function active()
    {
        foreach ($this->rows() as $provider => $row) {
            if ((int)$row['is_active'] === 1) {
                $key = self::decrypt($row['api_key']);
                return $key === null ? null : ['provider' => $provider, 'model' => $row['model'], 'api_key' => $key];
            }
        }
        return null;
    }

    public function savedKey($provider)
    {
        $row = $this->rows()[$provider] ?? null;
        return $row ? self::decrypt($row['api_key']) : null;
    }

    /** Saves the model and key, and makes this provider the one in use. */
    public function save($provider, $model, $apiKey, $savedBy)
    {
        schemaEnsureOnce(__FILE__, 'table', function () {
            $this->pdo->exec("CREATE TABLE IF NOT EXISTS `ai_settings` (
                `provider` VARCHAR(20) NOT NULL PRIMARY KEY,
                `model` VARCHAR(100) NOT NULL,
                `api_key` TEXT NOT NULL,
                `is_active` TINYINT NOT NULL DEFAULT 0,
                `updated_by` VARCHAR(50) NOT NULL,
                `updated_at` DATETIME NOT NULL
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        });
        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare("INSERT INTO ai_settings (provider, model, api_key, is_active, updated_by, updated_at) VALUES (?, ?, ?, 1, ?, ?)
                ON DUPLICATE KEY UPDATE model = VALUES(model), api_key = VALUES(api_key), is_active = 1,
                    updated_by = VALUES(updated_by), updated_at = VALUES(updated_at)")
                ->execute([$provider, $model, self::encrypt($apiKey), $savedBy, date('Y-m-d H:i:s')]);
            $this->pdo->prepare("UPDATE ai_settings SET is_active = 0 WHERE provider != ?")->execute([$provider]);
            $this->pdo->commit();
        } catch (Throwable $e) {
            $this->pdo->rollBack();
            throw $e;
        }
    }

    public static function encrypt($text)
    {
        $iv = random_bytes(12);
        $data = openssl_encrypt($text, 'aes-256-gcm', AdminToken::key('ai-settings'), OPENSSL_RAW_DATA, $iv, $tag);
        return base64_encode($iv . $tag . $data);
    }

    /** null when it was encrypted with another DB_PASSWORD: the key then has to be entered again. */
    public static function decrypt($stored)
    {
        $raw = base64_decode($stored, true);
        if ($raw === false || strlen($raw) < 29) {
            return null;
        }
        $text = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', AdminToken::key('ai-settings'), OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
        return $text === false ? null : $text;
    }

    private function rows()
    {
        try {
            $rows = $this->pdo->query("SELECT provider, model, api_key, is_active FROM ai_settings")->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            if ($e->getCode() === self::TABLE_MISSING) {
                return [];
            }
            throw $e;
        }
        return array_column($rows, null, 'provider');
    }
}
