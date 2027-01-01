<?php
require_once __DIR__ . '/../models/UserCertificatePrintStatusNew.php';

function certificate_id_db(int $lockResult = 1)
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->sqliteCreateFunction('GET_LOCK', fn($name, $timeout) => $lockResult);
    $pdo->sqliteCreateFunction('RELEASE_LOCK', fn($name) => 1);
    $pdo->sqliteCreateFunction('REGEXP', fn($pattern, $value) => preg_match("/$pattern/", (string)$value));
    $pdo->exec('CREATE TABLE user_certificate_print_status (id INTEGER PRIMARY KEY, student_number TEXT, certificate_id TEXT, print_date TEXT, print_status TEXT, print_by TEXT, type TEXT, course_code TEXT)');
    return $pdo;
}

function certificate_id_create(PDO $pdo, string $type)
{
    return (new UserCertificatePrintStatusNew($pdo))->createStatus(
        ['student_number' => 'PA1', 'course_code' => 'C1', 'type' => $type, 'print_status' => 'generated', 'print_by' => 'x']
    );
}

function test_certificate_id_is_not_used_again_after_a_delete()
{
    $pdo = certificate_id_db();
    assert_same(['CREF001', 'CREF002', 'CREF003'], [certificate_id_create($pdo, 'Certificate'), certificate_id_create($pdo, 'Certificate'), certificate_id_create($pdo, 'Certificate')]);
    $pdo->exec("DELETE FROM user_certificate_print_status WHERE certificate_id = 'CREF001'");
    assert_same('CREF004', certificate_id_create($pdo, 'Certificate'));
}

function test_certificate_id_numbers_each_prefix_apart_and_by_value()
{
    $pdo = certificate_id_db();
    $pdo->exec("INSERT INTO user_certificate_print_status (certificate_id, type) VALUES ('CREF999', 'Certificate'), ('CREF1000', 'Certificate'), ('CREF9999X', 'Certificate'), ('CTR7', 'Transcript')");
    assert_same(['CREF1001', 'CTR008', 'WC001'], [certificate_id_create($pdo, 'Certificate'), certificate_id_create($pdo, 'Transcript'), certificate_id_create($pdo, 'Workshop-Certificate')]);
}

function test_certificate_is_not_saved_without_the_lock()
{
    $pdo = certificate_id_db(0);
    $message = '';
    try {
        certificate_id_create($pdo, 'Certificate');
    } catch (Exception $e) {
        $message = $e->getMessage();
    }
    assert_same('Another certificate is being generated. Please try again.', $message);
    assert_same(0, (int)$pdo->query('SELECT COUNT(*) FROM user_certificate_print_status')->fetchColumn());
}
