<?php

/**
 * Digital Pharmacy, the 3D game. Every answer is checked here and the time is kept here.
 * A right answer is sent to the browser only after the student has found it.
 * A result has a code, and the browser shows its text in English or Sinhala.
 * A session goes pick, label, counsel, bill, pay, then change (cash) or card, and done.
 * In the bill step every medicine is scanned at the till and its quantity is typed in. The till then makes the total.
 */
class DigitalPharmacy
{
    const POINTS_PER_MISTAKE = 5;
    const TIMES = ['morning', 'afternoon', 'evening', 'night'];
    const MEALS = ['before', 'with', 'after', 'any'];

    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public static function score($mistakes)
    {
        return max(0, 100 - self::POINTS_PER_MISTAKE * (int)$mistakes);
    }

    /** The cash a patient hands over: the total, rounded up to the next note */
    public static function cash($total)
    {
        foreach ([100, 500, 1000, 5000] as $note) {
            if ($total < $note) return $note;
        }
        return (intdiv($total, 5000) + 1) * 5000;
    }

    public function cases($student)
    {
        $cases = $this->rows('SELECT id, patient_name, patient_name_si, age, gender, look, greeting, greeting_si, time_limit_sec FROM dp_cases WHERE is_active = 1 ORDER BY id');
        $best = [];
        $sql = "SELECT case_id, MIN(mistakes) AS mistakes FROM dp_sessions WHERE student_number = ? AND status = 'completed' GROUP BY case_id";
        foreach ($this->rows($sql, [$student]) as $row) {
            $best[$row['case_id']] = self::score($row['mistakes']);
        }
        return array_map(fn($case) => [
            'id' => (int)$case['id'],
            'patient_name' => $case['patient_name'],
            'patient_name_si' => $case['patient_name_si'],
            'age' => (int)$case['age'],
            'gender' => $case['gender'],
            'look' => $case['look'],
            'greeting' => $case['greeting'],
            'greeting_si' => $case['greeting_si'],
            'minutes' => (int)ceil($case['time_limit_sec'] / 60),
            'best_score' => $best[$case['id']] ?? null,
        ], $cases);
    }

    /** Goes on with the open session of this patient, or starts a new one. Null when there is no such patient. */
    public function start($student, $caseId)
    {
        $case = $this->row('SELECT id, time_limit_sec FROM dp_cases WHERE id = ? AND is_active = 1', [$caseId]);
        if (!$case) return null;

        $now = date('Y-m-d H:i:s');
        $open = $this->row("SELECT token FROM dp_sessions WHERE student_number = ? AND case_id = ? AND status = 'active' AND expires_at > ? ORDER BY id DESC LIMIT 1", [$student, $caseId, $now]);
        if ($open) return $this->state($open['token']);

        $token = bin2hex(random_bytes(16));
        $expires = date('Y-m-d H:i:s', time() + (int)$case['time_limit_sec']);
        $this->run('INSERT INTO dp_sessions (token, student_number, case_id, started_at, expires_at, last_action_at) VALUES (?, ?, ?, ?, ?, ?)', [$token, $student, $caseId, $now, $expires, $now]);
        return $this->state($token);
    }

    /** Everything the browser may know now. Null when the token is unknown. */
    public function state($token)
    {
        $session = $this->session($token);
        if (!$session) return null;

        $case = $this->row('SELECT * FROM dp_cases WHERE id = ?', [$session['case_id']]);
        $items = $this->items($session['case_id']);
        $picked = $this->solved($session['id'], 'pick');
        $labels = $this->labels($session['id']);
        $answered = $this->solved($session['id'], 'counsel');
        $scanned = $this->solved($session['id'], 'bill');
        $step = $session['step'];

        $state = [
            'token' => $session['token'],
            'step' => $step,
            'status' => $session['status'],
            'seconds_left' => max(0, strtotime($session['expires_at']) - time()),
            'mistakes' => (int)$session['mistakes'],
            'score' => self::score($session['mistakes']),
            'patient' => [
                'name' => $case['patient_name'],
                'age' => (int)$case['age'],
                'gender' => $case['gender'],
                'greeting' => $case['greeting'],
                'doctor' => $case['doctor_name'],
            ],
            'date' => substr($session['started_at'], 0, 10),
            'items' => array_map(function ($item) use ($picked, $labels, $scanned) {
                $isPicked = in_array((int)$item['id'], $picked, true);
                $label = $labels[(int)$item['id']] ?? null;
                return [
                    'id' => (int)$item['id'],
                    'rx_line' => $item['rx_line'],
                    'picked' => $isPicked,
                    'labelled' => $label !== null,
                    'scanned' => in_array((int)$item['id'], $scanned, true),
                    'label' => $label,
                    'medicine' => $isPicked ? self::medicine($item, $item['medicine_id']) + [
                        'quantity' => (int)$item['quantity'],
                        'unit_price' => (int)$item['unit_price'],
                    ] : null,
                ];
            }, $items),
            'shelf' => array_map(
                fn($m) => self::medicine($m, $m['id']) + ['rack' => $m['rack']],
                // A medicine that was switched off later stays on the shelf of a patient who needs it
                $this->rows('SELECT * FROM dp_medicines WHERE is_active = 1 OR id IN (SELECT medicine_id FROM dp_case_items WHERE case_id = ?) ORDER BY name, id', [$session['case_id']])
            ),
            'question' => null,
            'questions_left' => 0,
            'bill' => null,
        ];

        if ($step === 'counsel') {
            $open = array_values(array_filter($this->questions($session['case_id']), fn($q) => !in_array((int)$q['id'], $answered, true)));
            $options = $this->rows('SELECT id, answer, answer_si FROM dp_question_options WHERE question_id = ?', [$open[0]['id']]);
            // Mixed by the token: the same order each time this session loads, another order in the next session
            usort($options, fn($a, $b) => strcmp(md5($token . $a['id']), md5($token . $b['id'])));
            $state['question'] = [
                'id' => (int)$open[0]['id'],
                'text' => $open[0]['question'],
                'text_si' => $open[0]['question_si'],
                'options' => array_map(fn($o) => ['id' => (int)$o['id'], 'text' => $o['answer'], 'text_si' => $o['answer_si']], $options),
            ];
            $state['questions_left'] = count($open);
        }
        if (in_array($step, ['pay', 'change', 'card', 'done'], true)) {
            $total = self::total($items);
            $state['bill'] = ['total' => $total, 'cash' => self::cash($total), 'method' => $this->method($session)];
        }
        return $state;
    }

    /**
     * Checks one answer. Null when the token is unknown.
     * Throws InvalidArgumentException when the answer does not fit the step of the session.
     */
    public function answer($token, array $data)
    {
        $this->pdo->beginTransaction();
        try {
            // This write also locks the session, so two quick taps are checked one after the other
            $this->run('UPDATE dp_sessions SET last_action_at = ? WHERE token = ?', [date('Y-m-d H:i:s'), $token]);
            $session = $this->session($token);
            if (!$session) {
                $this->pdo->rollBack();
                return null;
            }
            if ($session['status'] !== 'active') {
                $result = ['correct' => false, 'code' => $session['status'] === 'lost' ? 'lost' : 'served'];
            } else {
                if (($data['step'] ?? null) !== $session['step']) {
                    throw new InvalidArgumentException('This step is not open now.');
                }
                $result = $this->check($session, $data);
            }
            $this->pdo->commit();
        } catch (Throwable $e) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            throw $e;
        }
        return $result + ['session' => $this->state($token)];
    }

    private function check($session, $data)
    {
        $items = $this->items($session['case_id']);
        switch ($session['step']) {
            case 'pick':
                $medicineId = self::whole($data, 'medicine_id');
                $quantity = self::whole($data, 'quantity');
                $done = $this->solved($session['id'], 'pick');
                $match = null;
                foreach ($items as $item) {
                    if ((int)$item['medicine_id'] === $medicineId && !in_array((int)$item['id'], $done, true)) {
                        $match = $item;
                        break;
                    }
                }
                if (!$match) {
                    return $this->record($session, null, false, $data, 'wrong_medicine');
                }
                if ((int)$match['quantity'] !== $quantity) {
                    return $this->record($session, $match['id'], false, $data, 'wrong_quantity');
                }
                return $this->record($session, $match['id'], true, $data, 'picked', count($items), 'label');

            case 'label':
                $item = self::find($items, self::whole($data, 'item_id'));
                if (in_array((int)$item['id'], $this->solved($session['id'], 'label'), true)) {
                    throw new InvalidArgumentException('This label is already on the pack.');
                }
                if (!in_array($data['meal'] ?? null, self::MEALS, true)) throw new InvalidArgumentException('Unknown meal.');
                foreach (self::TIMES as $time) {
                    if (!is_numeric($data[$time] ?? null)) throw new InvalidArgumentException("$time must be a number.");
                }
                // Two or three times a day: the last dose may also be written in the evening
                if ($item['morning'] > 0 && $item['evening'] == 0 && $data['night'] == 0) {
                    $item['evening'] = $item['night'];
                    $item['night'] = 0;
                }
                $wrong = [];
                foreach (self::TIMES as $time) {
                    if ((float)$data[$time] !== (float)$item[$time]) $wrong[] = $time;
                }
                if ($item['meal'] !== 'any' && $data['meal'] !== $item['meal']) $wrong[] = 'meal';
                return $this->record($session, $item['id'], !$wrong, $data, $wrong ? 'label_wrong' : 'label_right', count($items), 'counsel') + ['wrong' => $wrong];

            case 'counsel':
                $questions = $this->questions($session['case_id']);
                $question = self::find($questions, self::whole($data, 'question_id'));
                if (in_array((int)$question['id'], $this->solved($session['id'], 'counsel'), true)) {
                    throw new InvalidArgumentException('This question is already answered.');
                }
                $option = $this->row('SELECT is_correct, reply, reply_si FROM dp_question_options WHERE id = ? AND question_id = ?', [self::whole($data, 'option_id'), $question['id']]);
                if (!$option) throw new InvalidArgumentException('Unknown answer.');
                return $this->record($session, $question['id'], (bool)$option['is_correct'], $data, 'reply', count($questions), 'bill') + ['reply' => $option['reply'], 'reply_si' => $option['reply_si']];

            case 'bill':
                $item = self::find($items, self::whole($data, 'item_id'));
                if (in_array((int)$item['id'], $this->solved($session['id'], 'bill'), true)) {
                    throw new InvalidArgumentException('This medicine is already on the bill.');
                }
                $right = self::whole($data, 'quantity') === (int)$item['quantity'];
                return $this->record($session, $item['id'], $right, $data, $right ? 'scanned' : 'scan_quantity', count($items), 'pay');

            case 'pay':
                $method = $this->method($session);
                $right = ($data['method'] ?? null) === $method;
                return $this->record($session, 1, $right, $data, $right ? 'pay_right' : 'pay_wrong', 1, $method === 'cash' ? 'change' : 'card');

            case 'card':
                $right = self::whole($data, 'amount') === self::total($items);
                return $this->record($session, 1, $right, $data, $right ? 'card_right' : 'card_wrong', 1, 'done');

            case 'change':
                $total = self::total($items);
                $right = self::whole($data, 'amount') === self::cash($total) - $total;
                return $this->record($session, 1, $right, $data, $right ? 'change_right' : 'change_wrong', 1, 'done');
        }
        throw new InvalidArgumentException('This step is not open now.');
    }

    /** Saves one answer. When it is the last right one of the step ($needed of them), the session moves on. */
    private function record($session, $refId, $correct, $data, $code, $needed = 0, $next = null)
    {
        $now = date('Y-m-d H:i:s');
        $this->run('INSERT INTO dp_session_events (session_id, step, ref_id, is_correct, answer, created_at) VALUES (?, ?, ?, ?, ?, ?)', [$session['id'], $session['step'], $refId, $correct ? 1 : 0, json_encode($data), $now]);
        if (!$correct) {
            $this->run('UPDATE dp_sessions SET mistakes = mistakes + 1 WHERE id = ?', [$session['id']]);
        } elseif (count($this->solved($session['id'], $session['step'])) >= $needed) {
            // A patient without questions goes straight to the bill
            if ($next === 'counsel' && !$this->questions($session['case_id'])) $next = 'bill';
            $this->run('UPDATE dp_sessions SET step = ? WHERE id = ?', [$next, $session['id']]);
            if ($next === 'done') $this->run("UPDATE dp_sessions SET status = 'completed', finished_at = ? WHERE id = ?", [$now, $session['id']]);
        }
        return ['correct' => $correct, 'code' => $code];
    }

    /** Also marks a session whose time is over as lost */
    private function session($token)
    {
        $session = $this->row('SELECT * FROM dp_sessions WHERE token = ?', [$token]);
        if ($session && $session['status'] === 'active' && strtotime($session['expires_at']) <= time()) {
            $this->run("UPDATE dp_sessions SET status = 'lost', finished_at = expires_at WHERE id = ? AND status = 'active'", [$session['id']]);
            $session['status'] = 'lost';
        }
        return $session;
    }

    /** How this patient pays: with cash on the first visit, with a card on the next one, and so on */
    private function method($session)
    {
        $before = $this->row('SELECT COUNT(*) AS visits FROM dp_sessions WHERE student_number = ? AND case_id = ? AND id < ?', [$session['student_number'], $session['case_id'], $session['id']]);
        return $before['visits'] % 2 ? 'card' : 'cash';
    }

    private function items($caseId)
    {
        return $this->rows('SELECT i.*, m.name, m.strength, m.form, m.color, m.unit_price FROM dp_case_items i JOIN dp_medicines m ON m.id = i.medicine_id WHERE i.case_id = ? ORDER BY i.id', [$caseId]);
    }

    private function questions($caseId)
    {
        return $this->rows('SELECT id, question, question_si FROM dp_questions WHERE case_id = ? ORDER BY id', [$caseId]);
    }

    /** The items or questions this session has answered right in a step */
    private function solved($sessionId, $step)
    {
        $rows = $this->rows('SELECT DISTINCT ref_id FROM dp_session_events WHERE session_id = ? AND step = ? AND is_correct = 1', [$sessionId, $step]);
        return array_map('intval', array_column($rows, 'ref_id'));
    }

    /** What the student has written on the covers, by item */
    private function labels($sessionId)
    {
        $labels = [];
        foreach ($this->rows("SELECT ref_id, answer FROM dp_session_events WHERE session_id = ? AND step = 'label' AND is_correct = 1", [$sessionId]) as $row) {
            $answer = json_decode($row['answer'], true);
            $labels[(int)$row['ref_id']] = array_map(fn($time) => (float)$answer[$time], array_combine(self::TIMES, self::TIMES)) + ['meal' => $answer['meal']];
        }
        return $labels;
    }

    private static function total($items)
    {
        return (int)array_sum(array_map(fn($i) => $i['quantity'] * $i['unit_price'], $items));
    }

    private static function medicine($row, $id)
    {
        return ['id' => (int)$id, 'name' => $row['name'], 'strength' => $row['strength'], 'form' => $row['form'], 'color' => $row['color']];
    }

    private static function find($rows, $id)
    {
        foreach ($rows as $row) {
            if ((int)$row['id'] === $id) return $row;
        }
        throw new InvalidArgumentException('Unknown item.');
    }

    private static function whole($data, $key)
    {
        $value = filter_var($data[$key] ?? null, FILTER_VALIDATE_INT);
        if ($value === false || $value < 0) throw new InvalidArgumentException("$key must be a whole number.");
        return $value;
    }

    private function run($sql, $values = [])
    {
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($values);
        return $stmt;
    }

    private function rows($sql, $values = [])
    {
        return $this->run($sql, $values)->fetchAll(PDO::FETCH_ASSOC);
    }

    private function row($sql, $values = [])
    {
        return $this->run($sql, $values)->fetch(PDO::FETCH_ASSOC) ?: null;
    }
}
