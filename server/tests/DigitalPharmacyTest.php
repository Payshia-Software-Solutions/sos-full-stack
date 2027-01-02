<?php
require_once __DIR__ . '/../models/DigitalPharmacy/DigitalPharmacy.php';

/** Reads the migration itself, so these tests play the patient that students get */
function digital_pharmacy_db()
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    foreach ([
        'dp_medicines (id INTEGER PRIMARY KEY, name TEXT, strength TEXT, form TEXT, unit_price INT, color TEXT, rack TEXT, is_active INT DEFAULT 1)',
        'dp_cases (id INTEGER PRIMARY KEY, patient_name TEXT, patient_name_si TEXT, age INT, gender TEXT, look TEXT DEFAULT "", greeting TEXT, greeting_si TEXT, doctor_name TEXT, time_limit_sec INT, is_active INT DEFAULT 1)',
        'dp_case_items (id INTEGER PRIMARY KEY, case_id INT, medicine_id INT, rx_line TEXT, quantity INT, morning REAL, afternoon REAL, evening REAL, night REAL, meal TEXT)',
        'dp_questions (id INTEGER PRIMARY KEY, case_id INT, question TEXT, question_si TEXT)',
        'dp_question_options (id INTEGER PRIMARY KEY, question_id INT, answer TEXT, answer_si TEXT, is_correct INT, reply TEXT, reply_si TEXT)',
        "dp_sessions (id INTEGER PRIMARY KEY, token TEXT, student_number TEXT, case_id INT, step TEXT DEFAULT 'pick', status TEXT DEFAULT 'active', mistakes INT DEFAULT 0, started_at TEXT, expires_at TEXT, finished_at TEXT, last_action_at TEXT)",
        'dp_session_events (id INTEGER PRIMARY KEY, session_id INT, step TEXT, ref_id INT, is_correct INT, answer TEXT, created_at TEXT)',
    ] as $table) {
        $pdo->exec("CREATE TABLE $table");
    }
    foreach (['2027_01_01_create_digital_pharmacy', '2027_01_02_add_digital_pharmacy_patients'] as $file) {
        preg_match_all('/^INSERT INTO .*?;$/ms', file_get_contents(__DIR__ . "/../migrations/$file.sql"), $inserts);
        foreach ($inserts[0] as $insert) $pdo->exec($insert);
    }
    return $pdo;
}

function digital_pharmacy_refuses(callable $work)
{
    try {
        $work();
    } catch (InvalidArgumentException $e) {
        return true;
    }
    return false;
}

function test_digital_pharmacy_serves_a_patient_from_start_to_end()
{
    $pdo = digital_pharmacy_db();
    $game = new DigitalPharmacy($pdo);
    $token = $game->start('PA1', 1)['token'];
    $play = fn($data) => $game->answer($token, $data);

    assert_same('wrong_medicine', $play(['step' => 'pick', 'medicine_id' => 1, 'quantity' => 15])['code'], 'wrong strength');
    assert_same('wrong_quantity', $play(['step' => 'pick', 'medicine_id' => 2, 'quantity' => 10])['code'], 'wrong quantity');
    $play(['step' => 'pick', 'medicine_id' => 2, 'quantity' => 15]);
    assert_same(false, $play(['step' => 'pick', 'medicine_id' => 2, 'quantity' => 15])['correct'], 'the same medicine twice');
    $play(['step' => 'pick', 'medicine_id' => 5, 'quantity' => 18]);
    assert_same('label', $play(['step' => 'pick', 'medicine_id' => 8, 'quantity' => 5])['session']['step']);

    $label = fn($id, $m, $a, $n) => ['step' => 'label', 'item_id' => $id, 'morning' => $m, 'afternoon' => $a, 'evening' => 0, 'night' => $n, 'meal' => 'after'];
    assert_same(['morning', 'meal'], $play(['morning' => 2, 'meal' => 'before'] + $label(1, 1, 1, 1))['wrong']);
    $play($label(1, 1, 1, 1));
    $play($label(2, 2, 2, 2));
    $state = $play($label(3, 0, 0, 1))['session'];
    assert_same(['counsel', 4], [$state['step'], $state['questions_left']]);

    $right = $pdo->query('SELECT question_id, id FROM dp_question_options WHERE is_correct = 1')->fetchAll(PDO::FETCH_KEY_PAIR);
    for ($i = 0; $i < 4; $i++) {
        $id = $state['question']['id'];
        $texts = array_merge([$state['question']['text_si']], array_column($state['question']['options'], 'text_si'));
        $result = $play(['step' => 'counsel', 'question_id' => $id, 'option_id' => $right[$id]]);
        assert_same([], array_keys(array_merge($texts, [$result['reply_si']]), ''), 'every text is also in Sinhala');
        $state = $result['session'];
    }
    assert_same(['bill', null], [$state['step'], $state['bill']], 'the total is not sent before the student has it');

    assert_same([1.0, 1.0, 0.0, 1.0, 'after'], array_values($state['items'][0]['label']), 'the label is sent after the student has written it');

    assert_same('scan_quantity', $play(['step' => 'bill', 'item_id' => 3, 'quantity' => 50])['code']);
    foreach ([3 => 5, 1 => 15] as $item => $quantity) $state = $play(['step' => 'bill', 'item_id' => $item, 'quantity' => $quantity])['session'];
    assert_same([[true, false, true], null], [array_column($state['items'], 'scanned'), $state['bill']], 'no total before all are scanned');
    assert_same(true, digital_pharmacy_refuses(fn() => $play(['step' => 'bill', 'item_id' => 1, 'quantity' => 15])), 'a pack is billed only once');
    $state = $play(['step' => 'bill', 'item_id' => 2, 'quantity' => 18])['session'];
    assert_same(['pay', ['total' => 372, 'cash' => 500, 'method' => 'cash']], [$state['step'], $state['bill']]);
    $state = $play(['step' => 'pay', 'method' => 'cash'])['session'];
    assert_same('change', $state['step']);
    $state = $play(['step' => 'change', 'amount' => 128])['session'];
    assert_same(['done', 'completed', 5, 75], [$state['step'], $state['status'], $state['mistakes'], $state['score']]);
    assert_same(75, $game->cases('PA1')[0]['best_score']);
    assert_same(null, $game->cases('PA2')[0]['best_score'], 'another student has no score');
}

function test_digital_pharmacy_takes_a_card_on_the_second_visit()
{
    $pdo = digital_pharmacy_db();
    $game = new DigitalPharmacy($pdo);
    $game->start('PA1', 1);
    $pdo->exec("UPDATE dp_sessions SET status = 'completed'");
    $token = $game->start('PA1', 1)['token'];
    $pdo->exec("UPDATE dp_sessions SET step = 'pay' WHERE status = 'active'");
    $play = fn($data) => $game->answer($token, $data);

    assert_same('pay_wrong', $play(['step' => 'pay', 'method' => 'cash'])['code']);
    assert_same('card', $play(['step' => 'pay', 'method' => 'card'])['session']['step']);
    assert_same('card_wrong', $play(['step' => 'card', 'amount' => 3720])['code']);
    $state = $play(['step' => 'card', 'amount' => 372])['session'];
    assert_same(['done', 'completed', 90], [$state['step'], $state['status'], $state['score']]);
}

function test_digital_pharmacy_does_not_send_the_answers()
{
    $state = (new DigitalPharmacy(digital_pharmacy_db()))->start('PA1', 1);
    assert_same([null, null, null], array_column($state['items'], 'medicine'));
    assert_same(['id', 'name', 'strength', 'form', 'color', 'rack'], array_keys($state['shelf'][0]), 'no price before the medicine is found');
    assert_same([null, null, null], array_column($state['items'], 'label'));
    assert_same([null, null], [$state['question'], $state['bill']]);
}

function test_digital_pharmacy_keeps_the_order_of_the_steps()
{
    $game = new DigitalPharmacy(digital_pharmacy_db());
    $token = $game->start('PA1', 1)['token'];
    assert_same(true, digital_pharmacy_refuses(fn() => $game->answer($token, ['step' => 'change', 'amount' => 128])));
    assert_same(true, digital_pharmacy_refuses(fn() => $game->answer($token, ['step' => 'pick', 'medicine_id' => 2, 'quantity' => 'x'])));
    assert_same(0, $game->state($token)['mistakes'], 'a refused answer is not a mistake');
    assert_same(null, $game->answer(str_repeat('0', 32), ['step' => 'pick']));
    assert_same(null, $game->start('PA1', 99));
}

function test_digital_pharmacy_loses_the_patient_when_the_time_is_over()
{
    $pdo = digital_pharmacy_db();
    $game = new DigitalPharmacy($pdo);
    $token = $game->start('PA1', 1)['token'];
    assert_same($token, $game->start('PA1', 1)['token'], 'an open session goes on');

    $pdo->exec("UPDATE dp_sessions SET expires_at = '2026-01-01 00:00:00'");
    $result = $game->answer($token, ['step' => 'pick', 'medicine_id' => 2, 'quantity' => 15]);
    assert_same([false, 'lost', false], [$result['correct'], $result['session']['status'], $result['session']['items'][0]['picked']]);
    assert_same(true, $game->start('PA1', 1)['token'] !== $token, 'the next try is a new session');
}

function test_digital_pharmacy_cash_is_always_more_than_the_total()
{
    assert_same([100, 500, 500, 1000, 5000, 10000], array_map(['DigitalPharmacy', 'cash'], [99, 100, 372, 500, 4999, 5000]));
}

/** Plays every patient with the answers of the database, so a new patient cannot get stuck */
function test_digital_pharmacy_every_patient_can_be_served_without_a_mistake()
{
    $pdo = digital_pharmacy_db();
    $game = new DigitalPharmacy($pdo);
    $right = $pdo->query('SELECT question_id, id FROM dp_question_options WHERE is_correct = 1')->fetchAll(PDO::FETCH_KEY_PAIR);
    $cases = $game->cases('PA1');
    assert_same(6, count($cases));
    foreach ($cases as $case) {
        $name = $case['patient_name'];
        if ($case['look']) assert_same(true, is_file(__DIR__ . "/../../client/public/digital-pharmacy/{$case['look']}.glb"), "$name has a 3D model");
        $token = $game->start('PA1', $case['id'])['token'];
        $items = $pdo->query("SELECT * FROM dp_case_items WHERE case_id = {$case['id']} ORDER BY id")->fetchAll(PDO::FETCH_ASSOC);
        foreach ($items as $item) $state = $game->answer($token, ['step' => 'pick', 'medicine_id' => $item['medicine_id'], 'quantity' => $item['quantity']])['session'];
        foreach ($items as $item) $state = $game->answer($token, ['step' => 'label', 'item_id' => $item['id']] + $item)['session'];
        while ($state['step'] === 'counsel') {
            $id = $state['question']['id'];
            assert_same(3, count($state['question']['options']), "$name: three answers to question $id");
            $texts = array_merge([$case['patient_name_si'], $case['greeting_si'], $state['question']['text_si']], array_column($state['question']['options'], 'text_si'));
            $result = $game->answer($token, ['step' => 'counsel', 'question_id' => $id, 'option_id' => $right[$id]]);
            assert_same(false, in_array('', array_merge($texts, [$result['reply_si']]), true), "$name: every text is also in Sinhala");
            $state = $result['session'];
        }
        foreach ($items as $item) $state = $game->answer($token, ['step' => 'bill', 'item_id' => $item['id'], 'quantity' => $item['quantity']])['session'];
        $game->answer($token, ['step' => 'pay', 'method' => 'cash']);
        $state = $game->answer($token, ['step' => 'change', 'amount' => $state['bill']['cash'] - $state['bill']['total']])['session'];
        assert_same(['completed', 0], [$state['status'], $state['mistakes']], $name);
    }
}

function test_digital_pharmacy_takes_the_evening_for_the_last_dose()
{
    $pdo = digital_pharmacy_db();
    $game = new DigitalPharmacy($pdo);
    $token = $game->start('PA1', 3)['token'];
    $pdo->exec("UPDATE dp_sessions SET step = 'label'");
    $label = fn($id, $m, $e, $n, $meal) => $game->answer($token, ['step' => 'label', 'item_id' => $id, 'morning' => $m, 'afternoon' => 0, 'evening' => $e, 'night' => $n, 'meal' => $meal]);

    assert_same(['evening'], $label(6, 1, 1, 1, 'after')['wrong'], 'not in the evening and at night');
    $result = $label(6, 1, 1, 0, 'after');
    assert_same([1.0, 0.0, 1.0, 0.0, 'after'], array_values($result['session']['items'][0]['label']), 'the cover keeps what the student has written');
    assert_same(['evening', 'night'], $label(8, 0, 1, 0, 'any')['wrong'], 'nocte is only at night');
    assert_same(true, $label(8, 0, 0, 1, 'with')['correct'], 'without a word about meals every choice is right');
    assert_same(true, digital_pharmacy_refuses(fn() => $label(7, 1, 0, 0, 'sometimes')));
}
