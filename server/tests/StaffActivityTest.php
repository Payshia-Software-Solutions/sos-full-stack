<?php

$_ENV['DB_PASSWORD'] ??= 'test-only';
require_once __DIR__ . '/../models/Staff/StaffActivity.php';
require_once __DIR__ . '/../controllers/Staff/StaffActivityController.php';

function staff_activity_db()
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->exec("CREATE TABLE staff_activity (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INT, username TEXT, staff_name TEXT, action TEXT,
        record_id TEXT, student TEXT, old_value TEXT, new_value TEXT, detail TEXT, status TEXT, pay_key TEXT UNIQUE, paid INT DEFAULT 0, created_at TEXT)");
    $pdo->exec("CREATE TABLE temp_lms_user (id INT, index_number TEXT, aprroved_status TEXT, activated_by TEXT, activated_at TEXT)");
    $pdo->exec("CREATE TABLE users (id INT, username TEXT, fname TEXT, lname TEXT, userlevel TEXT, status TEXT)");
    $pdo->exec('CREATE TABLE staff_pay_rates (user_id INT, action TEXT, month TEXT, rate REAL, updated_by TEXT, updated_at TEXT, PRIMARY KEY (user_id, action, month))');
    $pdo->exec('CREATE TABLE staff_payouts (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INT, month TEXT, amount REAL, paid_date TEXT, method TEXT, note TEXT,
        activations INT, winpharma_completed INT, payable REAL, created_by TEXT, created_at TEXT, cancelled_by TEXT, cancelled_at TEXT)');
    $pdo->exec("CREATE TABLE win_pharma_submission (submission_id INT, index_number TEXT, grade REAL, grade_status TEXT, course_code TEXT, update_by TEXT, update_at TEXT)");
    return $pdo;
}

function staff_activity_grade(StaffActivity $log, array $staff, $submission, $old, $new)
{
    $id = $log->start($staff, StaffActivity::GRADING, $submission, 'PA1', $old, $new);
    $log->finish($id, ...StaffActivity::gradingPay($submission, $old, $new));
}

const STAFF_A = ['id' => 1, 'username' => 'A', 'fname' => 'Admin ', 'lname' => '02'];
const STAFF_B = ['id' => 2, 'username' => 'B', 'fname' => '', 'lname' => ''];

function test_staff_activity_pays_the_first_completed_once()
{
    $log = new StaffActivity(staff_activity_db());
    staff_activity_grade($log, STAFF_A, 10, 'Pending', 'Try Again');
    staff_activity_grade($log, STAFF_A, 10, 'Re-Correction', 'Completed');
    staff_activity_grade($log, STAFF_A, 10, 'Completed', 'Completed');
    staff_activity_grade($log, STAFF_B, 10, 'Completed', 'Try Again');
    staff_activity_grade($log, STAFF_B, 10, 'Try Again', 'Completed');
    // Two staff save the same pending work at the same moment
    staff_activity_grade($log, STAFF_A, 11, 'Pending', 'Completed');
    staff_activity_grade($log, STAFF_B, 11, 'Pending', 'Completed');

    $today = date('Y-m-d');
    [$a, $b] = $log->summary($today, $today);
    assert_same(['Admin 02', 2, 1], [$a['staff_name'], $a['winpharma_completed'], $a['winpharma_try_again']]);
    assert_same(['B', 0, 1], [$b['staff_name'], $b['winpharma_completed'], $b['winpharma_try_again']]);
    assert_same(3, $log->actions($today, $today, 2)['total'], 'unpaid work is still in the log');
}

function test_staff_activity_never_pays_work_completed_before_the_log()
{
    $log = new StaffActivity(staff_activity_db());
    staff_activity_grade($log, STAFF_A, 10, 'Completed', 'Try Again');
    staff_activity_grade($log, STAFF_A, 10, 'Try Again', 'Completed');
    $today = date('Y-m-d');
    assert_same(0, $log->summary($today, $today)[0]['winpharma_completed']);
}

function test_staff_activity_counts_only_finished_work()
{
    $pdo = staff_activity_db();
    $log = new StaffActivity($pdo);
    $log->finish($log->start(STAFF_A, StaffActivity::ACTIVATION, 5, 'PA1', 'Not Approved', 'Approved'), 'activation:5', true);
    $log->start(STAFF_A, StaffActivity::ACTIVATION, 6, 'PA2', 'Not Approved', 'Approved');
    $log->fail($log->start(STAFF_A, StaffActivity::ACTIVATION, 7, 'PA3', 'Not Approved', 'Approved'));
    $today = date('Y-m-d');
    $row = $log->summary($today, $today)[0];
    assert_same([1, 1], [$row['activations'], $row['needs_check']], 'the started one can still be at work');
    $pdo->exec("UPDATE staff_activity SET created_at = '2026-01-31 23:59:59' WHERE record_id = '6'");
    $row = $log->summary('2026-01-01', '2026-01-31')[0];
    assert_same([0, 1], [$row['activations'], $row['needs_check']], 'the last day is included');
}

function test_staff_activity_counts_activations_from_before_the_log_once()
{
    $pdo = staff_activity_db();
    $pdo->exec("INSERT INTO users VALUES (8, 'Admin', 'System', 'Administrator', 'Admin', 'Active'), (2, 'B', 'Admin ', '03', 'staff', 'Active'), (3, 'PA1', 'Admin', '03', 'Student', 'Active'),
        (4, 'C', 'No', 'Work', 'staff', 'Active'), (5, 'D', 'Old', 'Staff', 'staff', 'Disable')");
    $pdo->exec("INSERT INTO temp_lms_user VALUES (1, 'PA1', 'Approved', 'Admin', '2026-12-01 08:00:00'), (2, 'PA2', 'Approved', 'System Administrator', '2026-12-31 23:00:00'),
        (3, 'PA3', 'Approved', 'Admin 03', '2026-12-05 08:00:00'), (4, 'PA4', 'Approved', 'Admin', NULL), (5, 'PA5', 'Approved', 'Admin', '2026-11-30 08:00:00'),
        (6, 'PA6', 'Approved', 'Admin 03', '2026-12-06 08:00:00'), (7, 'PA7', 'Approved', 'Somebody', '2026-12-06 08:00:00')");
    $log = new StaffActivity($pdo);
    $log->finish($log->start(['id' => 2, 'username' => 'B', 'fname' => 'Admin', 'lname' => '03'], StaffActivity::ACTIVATION, 6, 'PA6', 'Not Approved', 'Approved'), 'activation:6', true);
    $pdo->exec("UPDATE staff_activity SET created_at = '2026-12-06 08:00:00'");
    $counts = array_column($log->summary('2026-12-01', '2026-12-31'), 'activations', 'staff_name');
    assert_same(['Admin 03' => 2, 'No staff login' => 1, 'No Work' => 0, 'System Administrator' => 2], $counts);
    $actions = $log->actions('2026-12-01', '2026-12-31', '2');
    assert_same([2, ['PA6', 'PA3']], [$actions['total'], array_column($actions['rows'], 'student')]);
}

function test_staff_activity_counts_gradings_from_before_the_log_once()
{
    $pdo = staff_activity_db();
    $pdo->exec("INSERT INTO users VALUES (1, 'A', 'Admin', '02', 'staff', 'Active'), (9, 'PA9', 'Left', 'Staff', 'Student', 'Active')");
    $add = $pdo->prepare('INSERT INTO win_pharma_submission VALUES (?, ?, 80, ?, ?, ?, ?)');
    foreach ([[1, 'Completed', 'A', '12-01'], [2, 'Completed', 'a', '12-31'], [3, 'Try Again', 'A', '12-05'], [4, 'Completed', 'A', '11-30'], [5, 'Pending', 'A', '12-05'], [6, 'Completed', 'A', '12-06'], [7, 'Completed', 'PA9', '12-07']] as [$id, $status, $by, $day]) {
        $add->execute([$id, "PA$id", $status, 'CPCC31', $by, "2026-$day 10:00:00.000000"]);
    }
    $log = new StaffActivity($pdo);
    staff_activity_grade($log, STAFF_A, 6, 'Pending', 'Completed');
    $pdo->exec("UPDATE staff_activity SET created_at = '2026-12-06 10:00:00'");
    $row = $log->summary('2026-12-01', '2026-12-31')[0];
    assert_same([3, 1, '2026-12-31 10:00:00'], [$row['winpharma_completed'], $row['winpharma_try_again'], $row['last_activity']]);
    assert_same(['Left Staff', 1], [$log->summary('2026-12-01', '2026-12-31')[1]['staff_name'], $log->summary('2026-12-01', '2026-12-31')[1]['winpharma_completed']]);
    $actions = $log->actions('2026-12-01', '2026-12-31', '1');
    assert_same([4, 2], [$log->actions('2026-12-01', '2026-12-31', '1', 2)['total'], count($log->actions('2026-12-01', '2026-12-31', '1', 2)['rows'])]);
    assert_same([4, ['PA2', 'PA1', 'PA3', 'PA1']], [$actions['total'], array_column($actions['rows'], 'student')]);
}

function test_staff_token_is_renewed_only_when_it_ends_soon()
{
    $now = 1800000000;
    $token = AdminToken::create(8, 'hash', $now);
    assert_same([false, true], [AdminToken::endsSoon($token, $now + 9 * 86400), AdminToken::endsSoon($token, $now + 11 * 86400)]);
}

function test_staff_pay_rate_of_a_month()
{
    $rates = new StaffPayRates(staff_activity_db());
    $of = fn($user, $month) => $rates->rate($user, 'activation', $month);
    $rates->save(0, 'activation', '2026-10', 50, 'Admin');
    $rates->save(0, 'activation', '2026-12', 60, 'Admin');
    $rates->save(1, 'activation', '2026-11', 75.5, 'Admin');
    $rates->save(1, 'activation', '2027-01', null, 'Admin');
    assert_same([null, 50.0, 50.0, 60.0], [$of(2, '2026-09'), $of(2, '2026-10'), $of(2, '2026-11'), $of(2, '2027-02')], 'for everyone, until it changes');
    assert_same([50.0, 75.5, 75.5, 60.0], [$of(1, '2026-10'), $of(1, '2026-11'), $of(1, '2026-12'), $of(1, '2027-01')], 'the own rate goes first, until it ends');
    assert_same(null, $rates->rate(1, 'winpharma_grading', '2026-12'));
}

function test_staff_activity_pays_each_month_with_its_own_rate()
{
    $pdo = staff_activity_db();
    $pdo->exec("INSERT INTO users VALUES (1, 'A', 'Admin', '02', 'staff', 'Active')");
    $pdo->exec("INSERT INTO win_pharma_submission VALUES (1, 'PA1', 80, 'Completed', 'C', 'A', '2026-10-05 10:00:00'), (2, 'PA2', 80, 'Completed', 'C', 'A', '2026-11-05 10:00:00'),
        (3, 'PA3', 80, 'Completed', 'C', 'A', '2026-12-05 10:00:00'), (4, 'PA4', 80, 'Try Again', 'C', 'A', '2026-12-05 10:00:00'), (5, 'PA5', 80, 'Completed', 'C', 'Nobody', '2026-12-05 10:00:00')");
    $log = new StaffActivity($pdo);
    $log->finish($log->start(STAFF_A, StaffActivity::ACTIVATION, 9, 'PA9', '', 'Approved'), 'activation:9', true);
    $pdo->exec("UPDATE staff_activity SET created_at = '2026-12-06 08:00:00'");
    $log->savePayRates(STAFF_A, '2026-11', [['user_id' => 0, 'action' => 'winpharma_grading', 'rate' => 2.5], ['user_id' => 0, 'action' => 'activation', 'rate' => 50.0]]);
    $log->savePayRates(STAFF_A, '2026-12', [['user_id' => 1, 'action' => 'winpharma_grading', 'rate' => 4.0]]);
    $pdo->exec("UPDATE staff_activity SET created_at = '2027-05-01 08:00:00' WHERE action = 'pay_rate'");
    [$row, $unknown] = $log->summary('2026-10-01', '2026-12-31');
    assert_same([56.5, 1], [$row['payable'], $row['no_rate']], '2.50 + 4.00 + 50.00, and October has no rate');
    assert_same([0.0, 1], [$unknown['payable'], $unknown['no_rate']], 'there is nobody to pay');
    $amounts = array_column($log->actions('2026-10-01', '2026-12-31', '1')['rows'], 'amount', 'student');
    ksort($amounts);
    assert_same(['PA1' => null, 'PA2' => 2.5, 'PA3' => 4.0, 'PA4' => null, 'PA9' => 50.0], $amounts, 'the report adds up to the same');
    $changes = $pdo->query("SELECT old_value, new_value, detail, status FROM staff_activity WHERE action = 'pay_rate' ORDER BY id DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
    assert_same(['No own rate', 'Rs. 4.00', 'Admin 02, WinPharma completed, from 2026-12', 'done'], array_values($changes));
}

function test_staff_pay_rates_from_the_page_are_checked()
{
    $check = fn($rate, $month = '2026-12', $action = 'activation') => StaffActivityController::checkedRates(['month' => $month, 'rates' => [['user_id' => '3', 'action' => $action, 'rate' => $rate]]]);
    assert_same([['user_id' => 3, 'action' => 'activation', 'rate' => 12.35]], $check(12.35));
    assert_same(null, $check(null)[0]['rate']);
    foreach ([$check(-1), $check('5'), $check(1.234), $check(100001), $check(5, '2026-13'), $check(5, '2026-12', 'payment'), StaffActivityController::checkedRates(null)] as $wrong) {
        assert_same(null, $wrong);
    }
}

/** The table exists in the tests, and SQLite cannot read the MySQL statement that creates it. */
function staff_payouts_log($pdo)
{
    $log = new StaffActivity($pdo);
    (new ReflectionProperty(StaffActivity::class, 'payouts'))->setValue($log, new class($pdo) extends StaffPayouts {
        public function prepareTable()
        {
        }
    });
    return $log;
}

function staff_payout($month, $amount)
{
    return ['month' => $month, 'amount' => $amount, 'paid_date' => '2026-12-20', 'method' => 'Cash', 'note' => ''];
}

function test_staff_payouts_never_go_above_what_is_left_for_the_month()
{
    $pdo = staff_activity_db();
    $pdo->exec("INSERT INTO users VALUES (1, 'A', 'Admin', '02', 'staff', 'Active'), (2, 'B', 'Admin', '03', 'staff', 'Active')");
    $pdo->exec("INSERT INTO win_pharma_submission VALUES (1, 'PA1', 80, 'Completed', 'C', 'A', '2026-10-05 10:00:00'), (2, 'PA2', 80, 'Completed', 'C', 'A', '2026-11-05 10:00:00'), (3, 'PA3', 80, 'Completed', 'C', 'A', '2026-11-30 23:00:00')");
    $log = staff_payouts_log($pdo);
    $log->savePayRates(STAFF_B, '2026-10', [['user_id' => 0, 'action' => 'winpharma_grading', 'rate' => 33.35]]);

    assert_same('Only LKR 66.70 is left to pay for 2026-11', $log->payOut(STAFF_B, 1, staff_payout('2026-11', 66.71)));
    assert_same(null, $log->payOut(STAFF_B, 1, staff_payout('2026-11', 40.0)));
    assert_same('Only LKR 26.70 is left to pay for 2026-11', $log->payOut(STAFF_B, 1, staff_payout('2026-11', 26.71)));
    assert_same(null, $log->payOut(STAFF_B, 1, staff_payout('2026-11', 26.7)));
    assert_same('Nothing is left to pay for 2026-11', $log->payOut(STAFF_B, 1, staff_payout('2026-11', 0.01)));
    assert_same('Nothing is left to pay for 2026-09', $log->payOut(STAFF_B, 1, staff_payout('2026-09', 1)));
    assert_same('This staff member was not found', $log->payOut(STAFF_B, 0, staff_payout('2026-11', 1)));

    $show = fn($rows) => array_map(fn($row) => [$row['month'], $row['winpharma_completed'], $row['payable'], $row['paid'], $row['balance']], $rows);
    assert_same([['2026-11', 2, 66.7, 66.7, 0.0], ['2026-10', 1, 33.35, 0.0, 33.35]], $show($log->months(1, '2026-10', '2026-12')));

    assert_same(null, $log->cancelPayout(STAFF_B, 1));
    assert_same('This payout was cancelled already', $log->cancelPayout(STAFF_B, 1));
    assert_same('This payout was not found', $log->cancelPayout(STAFF_B, 99));
    $page = $log->staff(1, '2026-10-01', '2026-11-30');
    assert_same([100.05, 26.7, 73.35], [$page['staff']['payable'], $page['staff']['paid'], $page['staff']['balance']], 'a cancelled payout does not count');
    assert_same([[26.7, null], [40.0, 'B']], array_map(fn($row) => [$row['amount'], $row['cancelled_by']], $page['payouts']), 'but it stays in the list');
    assert_same(null, $log->staff(77, '2026-10-01', '2026-11-30'));

    $logged = $pdo->query("SELECT record_id, old_value, new_value, detail, status FROM staff_activity WHERE action = 'payout'")->fetchAll(PDO::FETCH_NUM);
    assert_same([['1', '', 'Rs. 40.00', 'Admin 02, for 2026-11, Cash', 'done'], ['2', '', 'Rs. 26.70', 'Admin 02, for 2026-11, Cash', 'done'],
        ['1', 'Rs. 40.00', 'Cancelled', 'Admin 02, for 2026-11, Cash', 'done'], ['1', 'Rs. 40.00', 'Cancelled', 'Admin 02, for 2026-11, Cash', 'refused']], $logged);
}

function test_staff_payouts_count_only_with_whole_months()
{
    $pdo = staff_activity_db();
    $pdo->exec("INSERT INTO users VALUES (1, 'A', 'Admin', '02', 'staff', 'Active'), (5, 'E', 'Left', 'Staff', 'staff', 'Disable')");
    $pdo->exec("INSERT INTO staff_payouts (user_id, month, amount, activations, winpharma_completed, payable) VALUES (5, '2026-10', 70, 0, 0, 70)");
    $log = staff_payouts_log($pdo);
    $of = fn($from, $to) => array_map(fn($row) => [$row['staff_name'], $row['paid'], $row['balance']], $log->summary($from, $to));
    assert_same([['Admin 02', 0.0, 0.0], ['Left Staff', 70.0, -70.0]], $of('2026-10-01', '2026-10-31'), 'a payout shows even when the work is gone');
    assert_same([['Admin 02', null, null]], $of('2026-10-02', '2026-10-31'));
    assert_same([['Admin 02', null, null]], $of('2026-10-01', '2026-10-30'));
    $today = date('Y-m-d');
    assert_same(0.0, $log->summary(date('Y-m-01'), $today)[0]['paid'], 'this month up to today');
}

function test_staff_payout_from_the_page_is_checked()
{
    $good = ['month' => '2026-12', 'amount' => 1500.55, 'paid_date' => '2026-12-27', 'method' => 'Cash', 'note' => ' Paid '];
    $check = fn($change) => StaffActivityController::checkedPayout($change + $good, '2026-12-27');
    assert_same(['month' => '2026-12', 'amount' => 1500.55, 'paid_date' => '2026-12-27', 'method' => 'Cash', 'note' => 'Paid'], $check([]));
    foreach ([['month' => '2027-01'], ['month' => '2026-13'], ['amount' => 0], ['amount' => -5], ['amount' => '5'], ['amount' => 1.234], ['paid_date' => '2026-12-28'], ['paid_date' => '2026-02-30'], ['method' => 'Gold'], ['note' => str_repeat('a', 191)]] as $wrong) {
        assert_same(true, is_string($check($wrong)), json_encode($wrong));
    }
    assert_same(true, is_string(StaffActivityController::checkedPayout(null, '2026-12-27')));
}
