<?php

$_ENV['DB_PASSWORD'] ??= 'test-only';
require_once __DIR__ . '/../controllers/AiController.php';
require_once __DIR__ . '/../models/Ai/OpenAiProvider.php';

function test_ai_sql_allows_normal_select_queries()
{
    foreach ([
        "SELECT username, fname FROM users WHERE userlevel = 'Student' LIMIT 5;",
        'SELECT COUNT(*) AS n FROM `student_course`',
        'SELECT count( * ), SUM(paid_amount * 2) FROM student_payment',
        'SELECT a.price * `b`.`qty`, 3 * (1 + 2) FROM a JOIN b ON a.id = b.id',
        "WITH t AS (SELECT id FROM course) SELECT id FROM t",
        "SELECT subject FROM tickets WHERE description LIKE '%my password; -- is /* lost */ @home%'",
        'SELECT refreshment_token_price, refreshment_tokens FROM convocations',
        'SELECT 1 FROM `update` WHERE grade_status = "Pending"',
        "SELECT 'it''s', 'a\\'b' FROM course",
    ] as $sql) {
        assert_same(null, ReadOnlySql::reasonToRefuse($sql), $sql);
    }
}

function test_ai_sql_refuses_everything_else()
{
    foreach ([
        '', ';', 'DELETE FROM users', "UPDATE users SET status = 'x'", 'SHOW TABLES', 'CALL x()', '(SELECT 1)', 'SET @a = 1',
        'SELECT 1; DELETE FROM users', 'SELECT 1;;',
        'SELECT * FROM users', 'SELECT*FROM users', 'SELECT u.* FROM users u', 'SELECT id, * FROM users', 'SELECT DISTINCT * FROM users',
        'SELECT SQL_NO_CACHE * FROM users', 'SELECT 1, 2 UNION SELECT * FROM reset', 'WITH t (a, b) AS (SELECT * FROM users) SELECT a FROM t',
        'SELECT EXISTS (SELECT * FROM users)', 'SELECT * LIMIT 1',
        'SELECT password FROM users', 'SELECT u.`PASSWORD` AS x FROM users u', 'SELECT temp_password FROM users', 'SELECT token FROM reset_token',
        'SELECT id FROM reset_token', 'SELECT otp FROM x', 'SELECT hash_value FROM payment_requests', 'SELECT master_passkey FROM exam_master',
        'SELECT api_key FROM ai_settings', 'SELECT provider FROM ai_settings', 'SELECT content FROM ai_messages',
        'SELECT 1 FROM users a JOIN users b USING (password)',
        'SELECT TABLE_NAME FROM information_schema.TABLES', 'SELECT User FROM `mysql`.user', 'SELECT id FROM other_db.users',
        "SELECT 1 INTO OUTFILE '/tmp/x'", 'SELECT id FROM users FOR UPDATE', 'SELECT id FROM users LOCK IN SHARE MODE',
        'SELECT SLEEP(5)', 'SELECT sleep (5)', "SELECT LOAD_FILE('/etc/passwd')", 'SELECT BENCHMARK(1, 1)',
        'SELECT 1 /* x */', 'SELECT /*!50000 id */ 1', 'SELECT 1 -- x', 'SELECT 1 # x', 'SELECT @@version', 'SELECT @a := 1', "SELECT 'open", 'SELECT `open',
    ] as $sql) {
        assert_same(true, is_string(ReadOnlySql::reasonToRefuse($sql, ['other_db'])), $sql);
    }
}

function test_ai_token_works_until_it_expires_or_the_password_changes()
{
    $token = AdminToken::create(7, 'hash-1', 1000);
    assert_same(7, AdminToken::userId($token, 1000 + 29 * 86400));
    assert_same(null, AdminToken::userId($token, 1000 + 30 * 86400), 'expired');
    assert_same(true, AdminToken::isValid($token, 'hash-1'));
    assert_same(false, AdminToken::isValid($token, 'hash-2'), 'new password');
    assert_same(false, AdminToken::isValid('8' . substr($token, 1), 'hash-1'), 'other user');
    assert_same(null, AdminToken::userId('', 0));
    assert_same(null, AdminToken::userId(['x'], 0));
}

function test_ai_key_is_encrypted()
{
    $stored = AiSettings::encrypt('sk-secret-1');
    assert_same(false, strpos(base64_decode($stored), 'sk-secret'));
    assert_same('sk-secret-1', AiSettings::decrypt($stored));
    assert_same(false, $stored === AiSettings::encrypt('sk-secret-1'), 'a new nonce each time');
    assert_same(null, AiSettings::decrypt(substr($stored, 0, -4) . 'AAAA'), 'changed');
    assert_same(null, AiSettings::decrypt('x'));
}

function test_ai_history_alternates_and_starts_with_the_user()
{
    $row = fn($role, $content) => ['role' => $role, 'content' => $content];
    assert_same([], AiController::history([]));
    assert_same([$row('user', 'a'), $row('assistant', 'b')], AiController::history([$row('user', 'a'), $row('assistant', 'b')]));
    assert_same([$row('user', "a\n\nc"), $row('assistant', '(No answer was given.)')], AiController::history([$row('user', 'a'), $row('assistant', ' '), $row('user', 'c')]));
    $long = [];
    for ($i = 0; $i < 50; $i++) {
        array_push($long, $row('user', "q$i"), $row('assistant', "a$i"));
    }
    $history = AiController::history(array_merge([$row('user', 'x'), $row('assistant', 'y')], $long, [$row('user', 'end')]));
    assert_same('user', $history[0]['role']);
    assert_same('assistant', end($history)['role']);
}

function test_ai_access_follows_the_page_list()
{
    assert_same(true, AiController::mayUse(['pages' => null]));
    assert_same(true, AiController::mayUse(['pages' => ['/admin/ai-assistant']]));
    assert_same(false, AiController::mayUse(['pages' => ['/admin/tickets']]));
}

function test_ai_openai_model_list_has_only_chat_models()
{
    foreach (['gpt-6.3-astra' => 1, 'gpt-6-luna' => 1, 'gpt-5' => 1, 'o3' => 1, 'gpt-4o' => 0, 'gpt-5-chat-latest' => 0, 'gpt-6-audio' => 0, 'text-embedding-3-large' => 0, 'gpt-image-2' => 0] as $id => $expected) {
        assert_same($expected, preg_match(OpenAiProvider::CHAT_MODELS, $id), $id);
    }
}

/** A provider that plays back prepared replies */
class FakeAiProvider
{
    public $results = [];
    public $mayUseTools = [];
    public function __construct(private array $replies)
    {
    }
    public function start($system, $tool, $history)
    {
    }
    public function step($onText, $mayUseTools)
    {
        $this->mayUseTools[] = $mayUseTools;
        $reply = count($this->replies) > 1 ? array_shift($this->replies) : $this->replies[0];
        if ($reply instanceof Throwable) {
            throw $reply;
        }
        foreach ($reply['text'] ?? [] as $text) {
            $onText($text);
        }
        return $reply + ['calls' => [], 'stop' => 'done', 'usage' => ['input' => 1, 'output' => 2]];
    }
    public function addResults($results)
    {
        $this->results[] = $results;
    }
}

class FakeAiDatabase
{
    public function schema()
    {
        return '';
    }
    public function query($sql)
    {
        return ['ok' => true, 'rows' => 1, 'text' => "ran $sql"];
    }
}

function test_ai_answer_runs_the_queries_and_reports_them()
{
    $call = fn($id, $input) => ['id' => $id, 'name' => 'run_sql', 'input' => $input];
    $provider = new FakeAiProvider([
        ['text' => ['Looking'], 'calls' => [$call('1', ['purpose' => 'Count', 'sql' => 'SELECT 1']), $call('2', ['purpose' => 'x'])]],
        ['text' => ['The ', 'answer']],
    ]);
    $events = [];
    $result = (new AiAssistant($provider, new FakeAiDatabase()))->answer([], function ($event) use (&$events) {
        $events[] = $event;
    });
    assert_same("Looking\n\nThe answer", $result['content']);
    assert_same(null, $result['error']);
    assert_same(['text', 'step', 'step_done', 'text', 'text'], $events);
    assert_same([['purpose' => 'Count', 'sql' => 'SELECT 1', 'ok' => true, 'rows' => 1]], $result['steps']);
    // Every call gets a result, also the one without a query
    assert_same(['1', '2'], array_column($provider->results[0], 'id'));
    assert_same([true, false], array_column($provider->results[0], 'ok'));
    assert_same(['input' => 2, 'output' => 4], $result['usage']);
}

function test_ai_answer_ends_after_too_many_steps_and_keeps_text_on_errors()
{
    $loop = ['calls' => [['id' => '1', 'name' => 'run_sql', 'input' => ['purpose' => 'x', 'sql' => 'SELECT 1']]]];
    $provider = new FakeAiProvider([$loop]);
    $result = (new AiAssistant($provider, new FakeAiDatabase()))->answer([], fn() => null);
    assert_same(AiAssistant::MAX_STEPS, count($provider->mayUseTools));
    assert_same(false, end($provider->mayUseTools));
    assert_same(true, is_string($result['error']));

    $broken = (new AiAssistant(new FakeAiProvider([['text' => ['Part']] + $loop, new AiException('Down')]), new FakeAiDatabase()))->answer([], fn() => null);
    assert_same(['Part', 'Down'], [$broken['content'], $broken['error']]);

    $stopped = (new AiAssistant(new FakeAiProvider([['text' => ['Part']]]), new FakeAiDatabase()))->answer([], function () {
        throw new AiStopped();
    });
    assert_same(['Part', null], [$stopped['content'], $stopped['error']]);
}
