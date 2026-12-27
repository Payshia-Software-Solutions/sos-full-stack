<?php
require_once __DIR__ . '/../controllers/Student/PaymentDeleteController.php';
require_once __DIR__ . '/../helpers/StaffTracking.php';

function test_only_an_admin_user_deletes_a_payment()
{
    $pdo = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('CREATE TABLE users (id INT, username TEXT, fname TEXT, lname TEXT, password TEXT, userlevel TEXT, status TEXT)');
    $pdo->exec('CREATE TABLE admin_page_access (user_id INT, pages TEXT)');
    $pdo->exec("INSERT INTO users VALUES (1, 'admin', 'A', 'A', 'hash1', 'Admin', 'Active'), (2, 'marker', 'B', 'B', 'hash2', 'sp-winpharma', 'Active'), (3, 'old', 'C', 'C', 'hash3', 'Admin', 'Disable')");
    $pdo->exec('CREATE TABLE student_payment (id INT)');
    $pdo->exec('INSERT INTO student_payment VALUES (5), (6)');
    $delete = function ($token, $id) use ($pdo) {
        $_SERVER['HTTP_X_ADMIN_TOKEN'] = $token;
        ob_start();
        (new PaymentDeleteController($pdo))->delete($id);
        ob_end_clean();
        $code = http_response_code();
        http_response_code(200);
        return [$code, (int)$pdo->query('SELECT COUNT(*) FROM student_payment')->fetchColumn()];
    };
    try {
        assert_same([401, 2], $delete('', '5'), 'no login');
        assert_same([403, 2], $delete(AdminToken::create(2, 'hash2'), '5'), 'other staff');
        assert_same([401, 2], $delete(AdminToken::create(3, 'hash3'), '5'), 'disabled admin');
        assert_same([200, 1], $delete(AdminToken::create(1, 'hash1'), '5'), 'admin');
        assert_same([404, 1], $delete(AdminToken::create(1, 'hash1'), '5'), 'deleted before');
    } finally {
        unset($_SERVER['HTTP_X_ADMIN_TOKEN']);
    }
    // Every address that deletes a payment checks the login, and is logged
    foreach (['Student/studentPaymentRoutes.php' => 'DELETE /student-payment/{id}/', 'StudentPaymentRoutes.php' => 'DELETE /student-payments-new/(\d+)/$'] as $file => $route) {
        $old = getcwd();
        chdir(__DIR__ . '/..');
        $GLOBALS['pdo'] = $pdo;
        require_once './models/User.php';
        $routes = require './routes/' . $file;
        chdir($old);
        assert_same([true, true], [is_array($routes[$route]) && $routes[$route][0] instanceof PaymentDeleteController, StaffTracking::isTracked($route)], $route);
    }
}
