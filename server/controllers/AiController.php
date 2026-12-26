<?php

require_once __DIR__ . '/../models/AdminPageAccess.php';
require_once __DIR__ . '/../models/Ai/AiSettings.php';
require_once __DIR__ . '/../models/Ai/AiChats.php';
require_once __DIR__ . '/../models/Ai/AiAssistant.php';

class AiController
{
    const PAGE = '/admin/ai-assistant';
    const MAX_MESSAGE = 8000;

    private $pdo;
    private $staff;
    private $settings;
    private $chats;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        $this->staff = new AdminPageAccess($pdo);
        $this->settings = new AiSettings($pdo);
        $this->chats = new AiChats($pdo);
    }

    public function getSettings()
    {
        echo json_encode($this->settings->summary());
    }

    /** The models that a key can use. This also shows whether the key works. */
    public function getModels()
    {
        [$data, $provider, $key] = $this->settingsRequest() ?? [null, null, null];
        if (!$data) {
            return;
        }
        try {
            $models = self::provider($provider, $key)->models();
        } catch (AiException $e) {
            return $this->fail(400, $e->getMessage());
        }
        echo json_encode(['models' => $models]);
    }

    public function saveSettings()
    {
        [$data, $provider, $key] = $this->settingsRequest() ?? [null, null, null];
        if (!$data) {
            return;
        }
        $model = $data['model'] ?? null;
        if (!is_string($model) || !preg_match('/^[A-Za-z0-9][A-Za-z0-9._:-]{1,99}$/D', $model)) {
            return $this->fail(400, 'Choose a model');
        }
        $this->settings->save($provider, $model, $key, $data['admin_username']);
        echo json_encode($this->settings->summary());
    }

    public function getChats()
    {
        if ($user = $this->authorize()) {
            echo json_encode($this->chats->all($user['id']));
        }
    }

    public function getChat($id)
    {
        if (!$user = $this->authorize()) {
            return;
        }
        $chat = $this->chats->find($id, $user['id']);
        $chat ? print(json_encode($chat)) : $this->fail(404, 'This chat was not found');
    }

    public function deleteChat($id)
    {
        if (!$user = $this->authorize()) {
            return;
        }
        $this->chats->delete($id, $user['id']) ? print(json_encode(['deleted' => true])) : $this->fail(404, 'This chat was not found');
    }

    /** Answers one message. The reply is a stream of events (text/event-stream), see AiAssistant::answer. */
    public function ask()
    {
        if (!$user = $this->authorize()) {
            return;
        }
        $data = $this->body();
        $message = is_string($data['message'] ?? null) ? trim($data['message']) : '';
        if ($message === '' || mb_strlen($message) > self::MAX_MESSAGE) {
            return $this->fail(400, 'Write a message of at most ' . number_format(self::MAX_MESSAGE) . ' characters');
        }
        $ai = $this->settings->active();
        if (!$ai) {
            return $this->fail(409, 'The AI is not set up yet. An Admin can add the API key in Settings.');
        }

        $history = [];
        if (isset($data['chat_id'])) {
            $chat = $this->chats->find((int)$data['chat_id'], $user['id']);
            if (!$chat) {
                return $this->fail(404, 'This chat was not found');
            }
            $chatId = (int)$chat['id'];
            $history = self::history($chat['messages']);
        } else {
            $chatId = $this->chats->create($user['id'], mb_substr(preg_replace('/\s+/u', ' ', $message), 0, 80));
        }
        $this->chats->addMessage($chatId, 'user', $message);
        $history[] = ['role' => 'user', 'content' => $message];

        set_time_limit(600);
        // Stop is found when an event is sent, so that the part already written is saved
        ignore_user_abort(true);
        // This connection waits while the AI works
        $this->pdo->exec('SET SESSION wait_timeout = 900');
        header('Content-Type: text/event-stream');
        header('Cache-Control: no-cache, no-transform');
        header('X-Accel-Buffering: no');
        ini_set('zlib.output_compression', '0');
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        $send = function ($event, $payload) {
            echo "event: $event\ndata: " . json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) . "\n\n";
            flush();
        };
        $send('chat', ['id' => (string)$chatId]);

        try {
            $assistant = new AiAssistant(self::provider($ai['provider'], $ai['api_key'], $ai['model']), new AiDatabase());
            $result = $assistant->answer($history, function ($event, $payload) use ($send) {
                $send($event, $payload);
                if (connection_aborted()) {
                    throw new AiStopped();
                }
            });
            if ($result['content'] !== '' || $result['steps']) {
                $this->chats->addMessage($chatId, 'assistant', $result['content'], $result['steps'], $ai['model'], $result['usage']);
            }
            $result['error'] ? $send('error', ['message' => $result['error']]) : $send('done', new stdClass());
        } catch (Throwable $e) {
            error_log('AI assistant: ' . $e->getMessage());
            $send('error', ['message' => 'The answer could not be finished. Try again.']);
        }
    }

    /** Only the text goes back to the model. Two messages of one side in a row (after an error) become one. */
    public static function history(array $messages)
    {
        $history = [];
        foreach ($messages as $message) {
            if (trim($message['content']) === '') {
                continue;
            }
            $last = count($history) - 1;
            if ($last >= 0 && $history[$last]['role'] === $message['role']) {
                $history[$last]['content'] .= "\n\n" . $message['content'];
            } else {
                $history[] = ['role' => $message['role'], 'content' => $message['content']];
            }
        }
        // The new question follows, so the last one here must be an answer
        if ($history && end($history)['role'] === 'user') {
            $history[] = ['role' => 'assistant', 'content' => '(No answer was given.)'];
        }
        $history = array_slice($history, -AiAssistant::HISTORY_MESSAGES);
        if ($history && $history[0]['role'] === 'assistant') {
            array_shift($history);
        }
        return $history;
    }

    /** Full access, or this page in the list of the user */
    public static function mayUse(array $user)
    {
        return $user['pages'] === null || in_array(self::PAGE, $user['pages'], true);
    }

    private static function provider($name, $key, $model = null)
    {
        // The base URLs are for tests against a local stand-in
        if ($name === 'claude') {
            require_once __DIR__ . '/../models/Ai/ClaudeProvider.php';
            return new ClaudeProvider($key, $model, $_ENV['AI_CLAUDE_URL'] ?? null);
        }
        require_once __DIR__ . '/../models/Ai/OpenAiProvider.php';
        return new OpenAiProvider($key, $model, $_ENV['AI_OPENAI_URL'] ?? null);
    }

    /** [request, provider, API key: the new one or the saved one], or null after it sent the error */
    private function settingsRequest()
    {
        $data = $this->body();
        $admin = $this->checkPassword($data);
        if (!$admin) {
            return null;
        }
        if (!AdminPageAccess::canManage($admin)) {
            return $this->fail(403, 'Only an Admin with full access can set up the AI');
        }
        $provider = $data['provider'] ?? null;
        if (!in_array($provider, AiSettings::PROVIDERS, true)) {
            return $this->fail(400, 'Choose Claude or ChatGPT');
        }
        $key = is_string($data['api_key'] ?? null) ? trim($data['api_key']) : '';
        if ($key === '') {
            $key = $this->settings->savedKey($provider);
        }
        if (!$key || !preg_match('/^[\x21-\x7E]{8,500}$/D', $key)) {
            return $this->fail(400, 'Enter the API key');
        }
        return [$data, $provider, $key];
    }

    /** The staff user of admin_username and admin_password, or null after it sent the error */
    private function checkPassword($data)
    {
        if (!is_string($data['admin_username'] ?? null) || !is_string($data['admin_password'] ?? null)) {
            return $this->fail(400, 'admin_username and admin_password are required');
        }
        $user = $this->staff->getStaffUser('username', $data['admin_username']);
        if (!$user || !password_verify($data['admin_password'], $user['password'])) {
            return $this->fail(403, 'Your password is not correct');
        }
        return $user;
    }

    /** The staff user of the token. 401 tells the page that a new login is needed. */
    private function authorize()
    {
        $token = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '';
        $id = AdminToken::userId($token);
        $user = $id ? $this->staff->getStaffUser('id', $id) : null;
        if (!$user || !AdminToken::isValid($token, $user['password'])) {
            return $this->fail(401, 'Log in again');
        }
        if (!self::mayUse($user)) {
            return $this->fail(403, 'You do not have access to the AI assistant');
        }
        return $user;
    }

    private function body()
    {
        $data = json_decode(file_get_contents('php://input'), true);
        return is_array($data) ? $data : [];
    }

    private function fail($status, $message)
    {
        http_response_code($status);
        echo json_encode(['error' => $message]);
        return null;
    }
}
