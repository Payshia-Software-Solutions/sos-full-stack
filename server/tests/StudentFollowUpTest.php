<?php
$_ENV['DB_PASSWORD'] ??= 'test-only';
require_once __DIR__ . '/../models/Student/StudentFollowUp.php';
require_once __DIR__ . '/../models/Student/StudentProgress.php';
require_once __DIR__ . '/../controllers/Student/StudentFollowUpController.php';

/** SQLite has other CREATE TABLE words, so the tests make the tables themselves. */
class StudentFollowUpForTest extends StudentFollowUp
{
    protected function prepareTables()
    {
    }
}

function student_follow_up()
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('CREATE TABLE student_follow_ups (id INTEGER PRIMARY KEY AUTOINCREMENT, student_number TEXT, course_code TEXT, staff_id INT, staff_name TEXT, stage_start TEXT, due_start REAL,
        assigned_by TEXT, assigned_at TEXT, ended_at TEXT, ended_by TEXT, stage_end TEXT, due_end REAL, active_key TEXT UNIQUE)');
    $pdo->exec('CREATE TABLE student_follow_up_calls (id INTEGER PRIMARY KEY AUTOINCREMENT, assignment_id INT, staff_id INT, staff_name TEXT, result TEXT, note TEXT, call_back TEXT, created_at TEXT)');
    return new StudentFollowUpForTest($pdo);
}

const FOLLOW_A = ['id' => 5, 'name' => 'A'];
const FOLLOW_B = ['id' => 6, 'name' => 'B'];

function follow_up_student($number, $code = 'C1', $stage = 'payment', $due = 1000.0)
{
    return ['number' => $number, 'code' => $code, 'stage' => $stage, 'due' => $due];
}

function test_follow_up_shares_students_evenly_and_keeps_a_student_with_one_person()
{
    $follow = student_follow_up();
    $students = [follow_up_student('PA1'), follow_up_student('PA1', 'C2'), follow_up_student('PA2'), follow_up_student('PA3'), follow_up_student('PA4')];
    assert_same(5, $follow->assign($students, [FOLLOW_A, FOLLOW_B], 'Admin')['assigned']);
    assert_same(['PA1', 'PA3'], $follow->activeNumbers(5));
    assert_same(['PA2', 'PA4'], $follow->activeNumbers(6));

    // PA1 is with A for C1 and C2. Giving only C1 to B would make two people call the student
    $result = $follow->assign([follow_up_student('PA1')], [FOLLOW_B], 'Admin');
    assert_same([0, [['number' => 'PA1', 'staff_name' => 'A', 'code' => 'C2']]], [$result['assigned'], $result['skipped']]);
    assert_same(1, $follow->assign([follow_up_student('PA1')], [FOLLOW_A], 'Admin')['kept']);
}

function test_follow_up_keeps_what_the_first_person_reached()
{
    $follow = student_follow_up();
    $follow->assign([follow_up_student('PA1')], [FOLLOW_A], 'Admin');
    $follow->assign([follow_up_student('PA1', 'C1', 'learning', 0.0)], [FOLLOW_B], 'Admin');
    [$new, $old] = $follow->assignments();
    assert_same(['A', 'payment', 'learning', 0.0], [$old['staff_name'], $old['stage_start'], $old['stage_end'], $old['due_end']]);
    assert_same(['B', 'learning', null], [$new['staff_name'], $new['stage_start'], $new['ended_at']]);
    assert_same(1, $follow->remove([follow_up_student('PA1', 'C1', 'finished', 0.0)], 'Admin'));
    assert_same(0, $follow->remove([follow_up_student('PA1', 'C1', 'finished', 0.0)], 'Admin'));
    assert_same([], $follow->activeNumbers());
}

function test_follow_up_takes_calls_only_from_the_person_who_has_the_student()
{
    $follow = student_follow_up();
    $follow->assign([follow_up_student('PA1')], [FOLLOW_A], 'Admin');
    $call = ['result' => 'no_answer', 'note' => '', 'call_back' => null];
    assert_same(false, $follow->addCall(1, $call, FOLLOW_B, false));
    assert_same(true, $follow->addCall(1, $call, FOLLOW_A, false));
    assert_same(true, $follow->addCall(1, ['result' => 'promised'] + $call, FOLLOW_B, true), 'a manager');
    assert_same(['promised', 'no_answer'], array_column($follow->assignments(5)[0]['calls'], 'result'));
    assert_same([], $follow->assignments(6));
    $follow->remove([follow_up_student('PA1')], 'Admin');
    assert_same(false, $follow->addCall(1, $call, FOLLOW_A, false), 'the assignment has ended');
}

function test_follow_up_checks_what_the_browser_sends()
{
    $call = fn($data) => StudentFollowUpController::checkedCall($data, '2026-12-27');
    assert_same(['result' => 'call_back', 'note' => 'x', 'call_back' => '2026-12-27'], $call(['result' => 'call_back', 'note' => ' x ', 'call_back' => '2026-12-27']));
    foreach ([null, ['result' => 'done'], ['result' => 'call_back'], ['result' => 'promised', 'call_back' => '2026-12-26'], ['result' => 'promised', 'call_back' => '2027-02-30'], ['result' => 'promised', 'note' => str_repeat('a', 501)]] as $wrong) {
        assert_same(true, is_string($call($wrong)));
    }
    $students = fn($rows) => StudentFollowUpController::checkedStudents(['students' => $rows]);
    assert_same([follow_up_student('PA1')], $students([follow_up_student('PA1')]));
    foreach ([[], [follow_up_student("PA1' OR 1")], [follow_up_student('PA1', 'C1', 'nowhere')], [['due' => '5'] + follow_up_student('PA1')], array_fill(0, 1001, follow_up_student('PA1'))] as $wrong) {
        assert_same(true, is_string($students($wrong)));
    }
}

function test_progress_gives_staff_only_the_scores_of_their_students()
{
    $work = ['hunter' => (object)['PA1' => 5, 'PA2' => 6], 'grades' => ['PA1|C1' => [1, 2, 3], 'PA12|C1' => [4, 5, 6]], 'hunter_pro_batches' => ['C1']];
    assert_same('{"hunter":{"PA1":5},"grades":{"PA1|C1":[1,2,3]},"hunter_pro_batches":["C1"]}', json_encode(StudentProgress::pick($work, ['pa1'])));
    assert_same('{}', json_encode(StudentProgress::pick($work, [])['hunter']));
}
