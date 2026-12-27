<?php
require_once __DIR__ . '/../models/Student/StudentJourney.php';

function student_journey_db()
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    foreach ([
        'users (username TEXT, verification_status TEXT)',
        'leads (id INT, student_number TEXT, source TEXT, status TEXT, created_at TEXT)',
        'temp_lms_user (id INT, index_number TEXT, created_at TEXT, selected_course TEXT, batch_preference TEXT, aprroved_status TEXT, activated_by TEXT, activated_at TEXT)',
        'parent_main_course (id INT, course_name TEXT)',
        'payment_requests (id INT, unique_number TEXT, number_type TEXT, payment_reson TEXT, paid_amount REAL, paid_date TEXT, created_at TEXT, payment_status TEXT)',
        'student_document_verifications (id INT, student_id TEXT, status TEXT, created_at TEXT, verified_by TEXT, verified_at TEXT, rejection_reason TEXT)',
        'win_pharma_submission (index_number TEXT, course_code TEXT, date_time TEXT)',
        'course_assignments_submissions (created_by TEXT, course_code TEXT, created_at TEXT, is_active INT)',
        'delivery_setting (course_id TEXT, delivery_title TEXT, is_active INT)',
    ] as $table) {
        $pdo->exec("CREATE TABLE $table");
    }
    $pdo->exec("INSERT INTO users VALUES ('PA1', 'Verified'), ('PA2', 'Unverified')");
    return $pdo;
}

function test_student_journey_without_old_records_guesses_nothing()
{
    $journey = (new StudentJourney(student_journey_db()))->get('PA2');
    assert_same([null, null, [], null, []], [$journey['lead'], $journey['registration'], $journey['slips'], $journey['verification'], $journey['activity']]);
    assert_same([false, true], [$journey['user_verified'], (new StudentJourney(student_journey_db()))->get('PA1')['user_verified']]);
    assert_same(null, (new StudentJourney(student_journey_db()))->get('PA3'), 'no such student');
}

function test_student_journey_finds_the_slips_of_the_registration()
{
    $pdo = student_journey_db();
    $pdo->exec("INSERT INTO parent_main_course VALUES (1, 'Pharmacy')");
    $pdo->exec("INSERT INTO temp_lms_user VALUES (77, 'PA1', '2026-01-02', '1', NULL, 'Approved', 'Admin', NULL)");
    $pdo->exec("INSERT INTO payment_requests VALUES
        (1, 'PA1', 'student_number', 'course', 500, '2026-02-01', '2026-02-01', 'Pending'),
        (2, '77', 'ref_number', 'course', 1000, '2026-01-02', '2026-01-02', 'Approved'),
        (3, '77', 'student_number', 'course', 1, '2026-01-01', '2026-01-01', 'Approved'),
        (4, 'PA1', 'student_number', 'convocation', 1, '2026-01-01', '2026-01-01', 'Approved'),
        (5, '78', 'ref_number', 'course', 1, '2026-01-01', '2026-01-01', 'Approved'),
        (6, '', 'ref_number', 'course', 1, '2026-01-01', '2026-01-01', 'Approved')");
    $journey = (new StudentJourney($pdo))->get('PA1');
    assert_same('Pharmacy', $journey['registration']['selected_course']);
    assert_same(null, $journey['registration']['activated_at']);
    assert_same([2, 1], array_map('intval', array_column($journey['slips'], 'id')));
}

function test_student_journey_joins_the_work_of_a_course()
{
    $pdo = student_journey_db();
    $pdo->exec("INSERT INTO win_pharma_submission VALUES ('PA1', 'CPCC1', '2026-03-05'), ('PA1', 'CPCC1', '2026-03-09'), ('PA2', 'CPCC1', '2026-09-09')");
    $pdo->exec("INSERT INTO course_assignments_submissions VALUES ('PA1', 'cpcc1', '2026-03-01', 1), ('PA1', 'CPCC1', '2026-04-01', 0)");
    $pdo->exec("INSERT INTO delivery_setting VALUES ('CPCC1', 'Study Pack', 1), ('CPCC2', 'Certificate Only', 1), ('CPCC3', 'Certificate Course In Pharmacy Study Pack', 1)");
    $journey = (new StudentJourney($pdo))->get('PA1');
    assert_same([['course_code' => 'CPCC1', 'first' => '2026-03-01', 'last' => '2026-03-09']], $journey['activity']);
    assert_same(['CPCC1', 'CPCC3'], $journey['pack_courses']);
}

function test_student_journey_finds_the_student_with_the_slash_the_router_leaves()
{
    // The router ends every address with a slash, and {student_number} takes that slash too
    preg_match('#^/student-journey/([a-zA-Z0-9_\-\/]+)/?$#', '/student-journey/PA1/', $matches);
    assert_same('PA1/', $matches[1]);
    assert_same(true, (new StudentJourney(student_journey_db()))->get($matches[1])['user_verified'] ?? null);
}
