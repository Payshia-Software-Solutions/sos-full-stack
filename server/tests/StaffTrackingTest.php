<?php

require_once __DIR__ . '/StaffActivityTest.php';
require_once __DIR__ . '/../helpers/StaffTracking.php';

function staff_tracking_run($pdo, array $tracked, array $params, array $body, callable $handler)
{
    http_response_code(200);
    ob_start();
    try {
        StaffTracking::log($pdo, STAFF_A, $tracked, $params, $body, $handler);
    } catch (RuntimeException $e) {
        // The router lets it through too
    }
    $answer = ob_get_clean();
    http_response_code(200);
    return [$pdo->query('SELECT * FROM staff_activity ORDER BY id DESC LIMIT 1')->fetch(PDO::FETCH_ASSOC), $answer];
}

function staff_tracking_db()
{
    $pdo = staff_activity_db();
    $pdo->exec("CREATE TABLE delivery_orders (id INT, index_number TEXT, current_status TEXT, order_recived_status TEXT, course_code TEXT, tracking_number TEXT, cod_amount TEXT, city TEXT)");
    $pdo->exec("INSERT INTO delivery_orders VALUES (7, 'PA1', '2', '', 'CPCC31', 'PENDING', '350.00', 'Galle')");
    $pdo->exec("CREATE TABLE student_payment (id INT, student_id TEXT, paid_amount TEXT, course_code TEXT)");
    $pdo->exec("INSERT INTO student_payment VALUES (3, 'PA/36/369', '5000', 'CPCC31')");
    $pdo->exec("CREATE TABLE user_full_details (student_id TEXT, username TEXT)");
    $pdo->exec("INSERT INTO user_full_details VALUES ('PA/36/369', 'PA36369')");
    return $pdo;
}

const TRACK_DELIVERY = ['delivery_order', 'delivery_orders', 'update'];

function test_staff_tracking_saves_the_values_before_and_after()
{
    $pdo = staff_tracking_db();
    [$row] = staff_tracking_run($pdo, TRACK_DELIVERY, ['7'], ['current_status' => '3', 'tracking_number' => 'TR9'], fn() => print('{}'));
    assert_same(['7', 'PA1', 'Packed', 'Dispatched', 'done', 0], [$row['record_id'], $row['student'], $row['old_value'], $row['new_value'], $row['status'], (int)$row['paid']]);
    assert_same('CPCC31 · Tracking TR9 · COD Rs. 350.00', $row['detail']);
    [$row] = staff_tracking_run($pdo, TRACK_DELIVERY, ['7'], ['city' => 'Kandy', 'cod_amount' => 350], fn() => print('{}'));
    assert_same('Packed (changed: city)', $row['new_value']);
    [$row] = staff_tracking_run($pdo, ['payment', 'student_payment', 'delete'], ['3'], [], fn() => $pdo->exec('DELETE FROM student_payment'));
    assert_same(['PA36369', 'Rs. 5,000.00 · CPCC31', 'Deleted', 'done'], [$row['student'], $row['old_value'], $row['new_value'], $row['status']]);
}

function test_staff_tracking_writes_the_row_before_the_change()
{
    $pdo = staff_tracking_db();
    $status = null;
    [$row, $answer] = staff_tracking_run($pdo, ['payment', 'student_payment', 'create'], [], ['student_id' => 'PA2', 'paid_amount' => '100'], function () use ($pdo, &$status) {
        $status = $pdo->query('SELECT status FROM staff_activity')->fetchColumn();
        echo '{"id":55}';
    });
    assert_same(['started', 'done', '55', 'PA2', '{"id":55}'], [$status, $row['status'], $row['record_id'], $row['student'], $answer]);
}

function test_staff_tracking_does_not_count_work_that_was_not_saved()
{
    $pdo = staff_tracking_db();
    [$row] = staff_tracking_run($pdo, TRACK_DELIVERY, ['7'], [], fn() => http_response_code(400));
    assert_same('refused', $row['status']);
    [$row] = staff_tracking_run($pdo, TRACK_DELIVERY, ['99'], [], fn() => print('{}'));
    assert_same('refused', $row['status'], 'there is no such order');
    [$row] = staff_tracking_run($pdo, TRACK_DELIVERY, ['7'], [], fn() => http_response_code(500));
    assert_same('refused', $row['status'], 'the order is the same as before');
    [$row] = staff_tracking_run($pdo, TRACK_DELIVERY, ['7'], [], function () use ($pdo) {
        $pdo->exec("UPDATE delivery_orders SET city = 'Matara'");
        http_response_code(500);
    });
    assert_same('failed', $row['status'], 'half made');
    [$row] = staff_tracking_run($pdo, TRACK_DELIVERY, ['7'], [], function () { throw new RuntimeException('x'); });
    assert_same('failed', $row['status']);
    $today = date('Y-m-d');
    $sum = (new StaffActivity($pdo))->summary($today, $today)[0];
    assert_same([0, 2], [$sum['delivery_orders'], $sum['needs_check']]);
}

function test_staff_tracking_makes_no_change_that_it_cannot_log()
{
    $pdo = staff_tracking_db();
    $pdo->exec('DROP TABLE staff_activity');
    $called = false;
    ob_start();
    StaffTracking::log($pdo, STAFF_A, TRACK_DELIVERY, ['7'], [], function () use (&$called) { $called = true; });
    ob_end_clean();
    http_response_code(200);
    assert_same(false, $called);
}

/** A route that is renamed would silently stop being tracked. */
function test_staff_tracking_knows_only_routes_that_exist()
{
    $source = '';
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator(__DIR__ . '/../routes')) as $file) {
        $source .= $file->isFile() ? file_get_contents($file) : '';
    }
    $routes = (new ReflectionMethod('StaffTracking', 'routes'));
    $routes->setAccessible(true);
    foreach (array_keys($routes->invoke(null)) as $route) {
        assert_same(true, str_contains($source, "'$route'"), $route);
    }
}
