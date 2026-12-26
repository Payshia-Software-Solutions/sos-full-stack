<?php

require_once __DIR__ . '/../../helpers/SchemaGuard.php';

/** Saved conversations of the AI assistant. Each staff user sees only their own. */
class AiChats
{
    const LIST_LIMIT = 100;
    const TABLE_MISSING = '42S02';

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function all($userId)
    {
        return $this->read("SELECT id, title, updated_at FROM ai_chats WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT " . self::LIST_LIMIT, [$userId]);
    }

    /** The chat with its messages, or null when it is not a chat of this user. */
    public function find($id, $userId)
    {
        $chat = $this->read("SELECT id, title, updated_at FROM ai_chats WHERE id = ? AND user_id = ?", [$id, $userId])[0] ?? null;
        if (!$chat) {
            return null;
        }
        $chat['messages'] = array_map(
            fn($row) => ['id' => (string)$row['id'], 'steps' => json_decode($row['steps'] ?? '[]', true) ?: []] + $row,
            $this->read("SELECT id, role, content, steps, model, created_at FROM ai_messages WHERE chat_id = ? ORDER BY id", [$id])
        );
        return $chat;
    }

    public function create($userId, $title)
    {
        $this->ensureTables();
        $now = date('Y-m-d H:i:s');
        $this->pdo->prepare("INSERT INTO ai_chats (user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?)")->execute([$userId, $title, $now, $now]);
        return (int)$this->pdo->lastInsertId();
    }

    public function addMessage($chatId, $role, $content, array $steps = [], $model = null, array $usage = [])
    {
        $now = date('Y-m-d H:i:s');
        $this->pdo->prepare("INSERT INTO ai_messages (chat_id, role, content, steps, model, input_tokens, output_tokens, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
            ->execute([$chatId, $role, $content, $steps ? json_encode($steps, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) : null, $model, $usage['input'] ?? 0, $usage['output'] ?? 0, $now]);
        $this->pdo->prepare("UPDATE ai_chats SET updated_at = ? WHERE id = ?")->execute([$now, $chatId]);
    }

    public function delete($id, $userId)
    {
        $stmt = $this->pdo->prepare("DELETE FROM ai_chats WHERE id = ? AND user_id = ?");
        $stmt->execute([$id, $userId]);
        // The messages go with the chat (foreign key)
        return $stmt->rowCount() > 0;
    }

    private function read($sql, $params)
    {
        try {
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute($params);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            // Nobody has used the assistant yet
            if ($e->getCode() === self::TABLE_MISSING) {
                return [];
            }
            throw $e;
        }
    }

    private function ensureTables()
    {
        schemaEnsureOnce(__FILE__, 'tables', function () {
            $this->pdo->exec("CREATE TABLE IF NOT EXISTS `ai_chats` (
                `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                `user_id` INT NOT NULL,
                `title` VARCHAR(150) NOT NULL,
                `created_at` DATETIME NOT NULL,
                `updated_at` DATETIME NOT NULL,
                KEY `idx_ai_chats_user` (`user_id`, `updated_at`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
            $this->pdo->exec("CREATE TABLE IF NOT EXISTS `ai_messages` (
                `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
                `chat_id` INT NOT NULL,
                `role` VARCHAR(20) NOT NULL,
                `content` MEDIUMTEXT NOT NULL,
                `steps` MEDIUMTEXT NULL,
                `model` VARCHAR(100) NULL,
                `input_tokens` INT NOT NULL DEFAULT 0,
                `output_tokens` INT NOT NULL DEFAULT 0,
                `created_at` DATETIME NOT NULL,
                KEY `idx_ai_messages_chat` (`chat_id`),
                CONSTRAINT `fk_ai_messages_chat` FOREIGN KEY (`chat_id`) REFERENCES `ai_chats` (`id`) ON DELETE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
        });
    }
}
