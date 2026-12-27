<?php
require_once __DIR__ . '/../models/Student/StudentProgress.php';

function student_progress_db()
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    foreach ([
        'users (username TEXT, status TEXT, verification_status TEXT, userlevel TEXT)',
        'user_full_details (id INT, username TEXT, student_id TEXT, full_name TEXT, telephone_1 TEXT)',
        'course (course_code TEXT, course_name TEXT, parent_course_id INT, criteria_list TEXT, course_fee REAL, registration_fee REAL, start_date TEXT)',
        'parent_main_course (id INT, course_name TEXT)',
        'student_course (id INT, student_id TEXT, course_code TEXT, created_at TEXT)',
        'student_payment (id INT, student_id TEXT, receipt_number TEXT, course_code TEXT, paid_amount REAL, discount_amount REAL, paid_date TEXT)',
        'delivery_orders (index_number TEXT, course_code TEXT, order_date TEXT, send_date TEXT, received_date TEXT, current_status INT, order_recived_status TEXT, delivery_id INT)',
        'delivery_setting (id INT, course_id TEXT, delivery_title TEXT, is_active INT)',
        'user_certificate_print_status (student_number TEXT, course_code TEXT, certificate_id TEXT, print_date TEXT, print_status INT, type TEXT)',
        'convocation_registrations (student_number TEXT, reference_number TEXT, course_id TEXT, batch_codes TEXT, registered_at TEXT, registration_status TEXT, payment_status TEXT)',
        'cc_certificate_order (id INT, created_by TEXT, course_code TEXT, batch_codes TEXT, created_at TEXT, certificate_status TEXT, print_status TEXT, is_active INT)',
        'student_document_verifications (id INT, student_id TEXT, status TEXT, created_at TEXT, verified_at TEXT)',
        'temp_lms_user (id INT, index_number TEXT)',
        'payment_requests (unique_number TEXT, number_type TEXT, payment_reson TEXT, payment_status TEXT, created_at TEXT)',
        'cc_criteria_list (id INT, list_name TEXT, moq INT)',
    ] as $table) {
        $pdo->exec("CREATE TABLE $table");
    }
    $pdo->exec("INSERT INTO users VALUES ('PA1', 'Active', 'Verified', 'Student'), ('PA2', 'Inactive', NULL, 'Student'), ('Admin', 'Active', NULL, 'Admin')");
    $pdo->exec("INSERT INTO user_full_details VALUES (1, 'PA1', 'PA/1/1', 'One', '071'), (2, 'PA2', 'PA/1/2', 'Two', '072'), (3, 'Admin', 'Admin', 'Admin', '')");
    $pdo->exec("INSERT INTO course VALUES ('C1', 'Batch 1', 1, '3, 6', 1000, 100, '2026-01-15'), ('C2', 'Batch 2', 1, NULL, 500, NULL, NULL)");
    $pdo->exec("INSERT INTO student_course VALUES (1, 'PA/1/1', 'C1', '2026-01-01'), (2, 'PA/1/1', 'C2', '2026-02-01'), (3, 'Admin', 'C1', '2026-01-01')");
    return $pdo;
}

function test_student_progress_works_out_what_is_due_for_each_batch()
{
    $pdo = student_progress_db();
    // The same receipt number twice counts once, the last one
    $pdo->exec("INSERT INTO student_payment VALUES (1, 'PA/1/1', 'R1', 'C1', 300, 0, '2026-01-02'), (2, 'PA/1/1', 'R1', 'C1', 400, 0, '2026-01-03'), (3, 'PA/1/1', 'R2', 'C1', 0, 50, '2026-01-09')");
    $report = (new StudentProgress($pdo))->students();
    assert_same(['PA1'], array_column($report['students'], 'number'), 'staff and students without a batch are left out');
    [$one, $two] = $report['students'][0]['courses'];
    assert_same(['C1', 650.0, 2, '2026-01-09'], [$one['code'], $one['due'], $one['payments'], $one['last_paid']]);
    assert_same(['C2', 500.0, 0, null], [$two['code'], $two['due'], $two['payments'], $two['last_paid']]);
    assert_same(['3', '6'], $report['batches'][0]['criteria']);
    assert_same(['2026-01-15', null], array_column($report['batches'], 'start_date'));
}

function test_student_progress_finds_the_day_each_criterion_was_met()
{
    $pdo = student_progress_db();
    foreach (['care_start (id INT, student_id TEXT, PresCode TEXT, time TEXT, patient_status TEXT)', 'care_center_course (CourseCode TEXT, prescription_id TEXT, status TEXT)',
        'assignment (assignment_id TEXT, course_code TEXT)', 'assignment_submittion (id INT, assignment_id TEXT, created_by TEXT, created_at TEXT, grade TEXT)',
        'medi_mind_course_levels (course_code TEXT, level_id INT)', 'medi_mind_level_mediciens (level_id INT, medicine_id INT)', 'medi_mind_medicines (id INT)',
        'medi_mind_student_answers (id INT, medicine_id INT, level_id INT, correct_status TEXT, created_by TEXT, created_at TEXT)'] as $table) $pdo->exec("CREATE TABLE $table");
    $pdo->exec("INSERT INTO cc_criteria_list VALUES (2, 'Care', 2), (3, 'Test 01', 50), (6, 'Due', 0), (9, 'Hunter', 50)");
    $pdo->exec("INSERT INTO care_center_course VALUES ('D1', 'P1', 'Active'), ('D1', 'P2', 'Active'), ('D1', 'P3', 'Active'), ('D1', 'P4', 'Inactive')");
    $pdo->exec("INSERT INTO care_start VALUES (1, 'PA1', 'P1', '2026-01-09 10:00:00', 'Recovered'), (2, 'PA1', 'P2', '2026-01-05 10:00:00', 'Recovered'), (3, 'PA1', 'P3', '2026-01-20 10:00:00', 'Recovered'),
        (4, 'PA1', 'P4', '2026-01-01 10:00:00', 'Recovered'), (5, 'PA2', 'P1', '2026-01-01 10:00:00', 'Recovered'), (6, 'PA2', 'P2', '2026-01-02 10:00:00', 'Died')");
    $pdo->exec("INSERT INTO assignment VALUES ('A1', 'D1')");
    $pdo->exec("INSERT INTO assignment_submittion VALUES (1, 'A1', 'pa1', '2026-01-10 08:00:00', '20'), (2, 'A1', 'PA1', '2026-01-12 08:00:00', '80'), (3, 'A1', 'PA9', '2026-01-12 08:00:00', '80')");
    // 3 medicines, so 50% is the second one. The same medicine again does not count
    $pdo->exec("INSERT INTO medi_mind_course_levels VALUES ('D1', 7)");
    $pdo->exec("INSERT INTO medi_mind_medicines VALUES (1), (2), (3)");
    $pdo->exec("INSERT INTO medi_mind_level_mediciens VALUES (7, 1), (7, 2), (7, 3)");
    $pdo->exec("INSERT INTO medi_mind_student_answers VALUES (1, 1, 7, 'Correct', 'PA1', '2026-01-02 08:00:00'), (2, 1, 7, 'Correct', 'PA1', '2026-01-03 08:00:00'), (3, 2, 7, 'Wrong', 'PA1', '2026-01-04 08:00:00'),
        (4, 2, 7, 'Correct', 'PA1', '2026-01-08 08:00:00'), (5, 3, 7, 'Correct', 'PA1', '2026-01-09 08:00:00'), (6, 3, 7, 'Correct', 'PA2', '2026-01-09 08:00:00')");
    $pdo->exec("INSERT INTO student_payment VALUES (1, 'PA/1/1', 'R1', 'D1', 600, 0, '2026-01-02'), (2, 'PA/1/1', 'R2', 'D1', 400, 100, '2026-01-07'), (3, 'PA/1/1', 'R3', 'D1', 50, 0, '2026-02-07'),
        (4, 'PA/1/2', 'R4', 'D1', 500, 0, '2026-01-02')");
    // A name of its own, because the answer is cached
    $code = 'D' . bin2hex(random_bytes(6));
    foreach (['care_center_course.CourseCode', 'assignment.course_code', 'medi_mind_course_levels.course_code', 'student_payment.course_code'] as $place) {
        [$table, $column] = explode('.', $place);
        $pdo->exec("UPDATE $table SET $column = '$code' WHERE $column = 'D1'");
    }
    $pdo->exec("INSERT INTO course VALUES ('$code', 'Batch D', 1, '2, 3, 6, 9', 1000, 100, NULL)");
    $pdo->exec("INSERT INTO student_course VALUES (8, 'PA/1/1', '$code', '2026-01-01'), (9, 'PA/1/2', '$code', '2026-01-01')");
    $progress = new StudentProgress($pdo);
    $days = (array)$progress->doneDays($code)['days'];
    assert_same(['PA1'], array_keys($days), 'PA2 met nothing, PA9 is not in the batch');
    assert_same(['2' => '2026-01-09', '3' => '2026-01-12', '6' => '2026-01-07', '9' => '2026-01-08'], array_map('strval', (array)$days['PA1']));
    assert_same(null, $progress->doneDays('none'));
}

function test_student_progress_finds_slips_that_wait_for_a_check()
{
    $pdo = student_progress_db();
    $pdo->exec("INSERT INTO temp_lms_user VALUES (77, 'PA1')");
    $pdo->exec("INSERT INTO payment_requests VALUES ('77', 'ref_number', 'course', 'Pending', '2026-01-05 10:00:00'), ('PA1', 'student_number', 'course', 'Pending', '2026-01-04 10:00:00'),
        ('PA1', 'student_number', 'course', 'Approved', '2026-02-01 10:00:00')");
    assert_same('2026-01-05', (new StudentProgress($pdo))->students()['students'][0]['slip_waiting']);
}

function test_student_progress_splits_batches_into_small_queries()
{
    assert_same([['A', 'B'], ['C'], ['D']], StudentProgress::chunks(['A' => 5, 'B' => 5, 'C' => 30, 'D' => 1], 10));
    assert_same([], StudentProgress::chunks([], 10));
}

function test_student_progress_loads_only_the_wanted_students()
{
    $pdo = student_progress_db();
    $pdo->exec("INSERT INTO student_course VALUES (4, 'PA/1/2', 'C1', '2026-01-01')");
    $pdo->exec("INSERT INTO student_payment VALUES (1, 'PA/1/1', 'R1', 'C1', 300, 0, '2026-01-02'), (2, 'PA/1/2', 'R2', 'C1', 1100, 0, '2026-01-03')");
    $pdo->exec("INSERT INTO temp_lms_user VALUES (77, 'PA1'), (78, 'PA2')");
    $pdo->exec("INSERT INTO payment_requests VALUES ('77', 'ref_number', 'course', 'Pending', '2026-01-05 10:00:00'), ('PA2', 'student_number', 'course', 'Pending', '2026-01-06 10:00:00')");
    $progress = new StudentProgress($pdo);
    $all = $progress->students()['students'];
    assert_same(['PA1', 'PA2'], array_column($all, 'number'));
    assert_same([$all[0]], $progress->students(['PA1'])['students']);
    assert_same([$all[1]], $progress->students(['PA2'])['students']);
    assert_same([], $progress->students([])['students']);
}
