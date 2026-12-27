<?php

require_once __DIR__ . '/../models/Staff/StaffActivity.php';

/**
 * Logs staff work on payments, delivery orders and certificate orders. The router sends every request through run(),
 * so a route is tracked by adding it to routes(). Nobody is paid from these rows.
 */
class StaffTracking
{
    const DELIVERY_STATUS = ['1' => 'Processing', '2' => 'Packed', '3' => 'Dispatched', '4' => 'Removed'];

    /**
     * route => [action, table, create|update|delete, options].
     * shared: students use this route too, so a request without a staff login is not logged.
     * id: which part of the URL is the record, 0 when not given.   names: body field => table column.
     */
    private static function routes()
    {
        $payment = StaffActivity::PAYMENT;
        $slip = StaffActivity::PAYMENT_SLIP;
        $delivery = StaffActivity::DELIVERY;
        $certificate = StaffActivity::CERTIFICATE_ORDER;
        $shared = ['shared' => true];
        $status = ['names' => ['status' => 'certificate_status']];
        return [
            'POST /student-payments-new/$' => [$payment, 'student_payment', 'create'],
            'PUT /student-payments-new/(\d+)/$' => [$payment, 'student_payment', 'update'],
            'DELETE /student-payments-new/(\d+)/$' => [$payment, 'student_payment', 'delete'],
            'POST /student-payment/' => [$payment, 'student_payment', 'create'],
            'PUT /student-payment/{id}/' => [$payment, 'student_payment', 'update'],
            'DELETE /student-payment/{id}/' => [$payment, 'student_payment', 'delete'],
            'POST /student-payment-with-status-update/' => [$payment, 'student_payment', 'create'],
            'POST /tc-payments/$' => [$payment, 'transcation_payments', 'create'],
            'PUT /tc-payments/(\d+)/$' => [$payment, 'transcation_payments', 'update'],
            'DELETE /tc-payments/(\d+)/$' => [$payment, 'transcation_payments', 'delete'],
            'POST /tc-payments/inactive/(\d+)/$' => [$payment, 'transcation_payments', 'delete'],
            'PUT /convocation-registrations/payment/(\d+)/$' => [$payment, 'transcation_payments', 'create', ['booking' => true]],
            'DELETE /convocation-registrations/(\d+)/payment/(\d+)/$' => [$payment, 'transcation_payments', 'delete', ['id' => 1]],

            'PUT /payment-portal-requests/(\d+)/$' => [$slip, 'payment_requests', 'update'],
            'PUT /payment-portal-requests/update-status/(\d+)/$' => [$slip, 'payment_requests', 'update'],
            'DELETE /payment-portal-requests/(\d+)/$' => [$slip, 'payment_requests', 'delete'],
            'PUT /payment-request/{id}/' => [$slip, 'payment_requests', 'update'],
            'DELETE /payment-request/{id}/' => [$slip, 'payment_requests', 'delete'],

            'POST /delivery_orders/' => [$delivery, 'delivery_orders', 'create', $shared],
            'PUT /delivery_orders/{id}/' => [$delivery, 'delivery_orders', 'update'],
            'PUT /delivery_orders/update-status/{id}/' => [$delivery, 'delivery_orders', 'update', $shared + ['names' => ['OrderStatus' => 'order_recived_status']]],
            'DELETE /delivery_orders/{id}/' => [$delivery, 'delivery_orders', 'delete'],

            'POST /certificate-orders/$' => [$certificate, 'cc_certificate_order', 'create', $shared],
            'PUT /certificate-orders/(\d+)/$' => [$certificate, 'cc_certificate_order', 'update'],
            'PUT /certificate-orders/update-courses/(\d+)/$' => [$certificate, 'cc_certificate_order', 'update'],
            'PUT /certificate-orders/update-status/(\d+)/$' => [$certificate, 'cc_certificate_order', 'update', $status],
            'DELETE /certificate-orders/(\d+)/$' => [$certificate, 'cc_certificate_order', 'delete'],
            'POST /cc_certificate_order/' => [$certificate, 'cc_certificate_order', 'create', $shared],
            'PUT /cc_certificate_order/{id}/' => [$certificate, 'cc_certificate_order', 'update'],
            'PUT /cc_certificate_order/{id}/status' => [$certificate, 'cc_certificate_order', 'update', $status],
            'DELETE /cc_certificate_order/{id}/' => [$certificate, 'cc_certificate_order', 'delete'],
        ];
    }

    public static function isTracked($route)
    {
        return isset(self::routes()[$route]);
    }

    /** Runs the handler of a route. A tracked change that cannot be logged is not made. */
    public static function run($pdo, $route, array $params, callable $handler)
    {
        $tracked = self::routes()[$route] ?? null;
        if (!$tracked) {
            return $handler(...$params);
        }
        $staff = StaffLogin::current($pdo);
        if (!$staff && !empty($tracked[3]['shared'])) {
            return $handler(...$params);
        }
        $body = json_decode(file_get_contents('php://input'), true);
        self::log($pdo, $staff ?? StaffActivity::NOT_KNOWN, $tracked, $params, (is_array($body) ? $body : []) + $_POST, $handler);
    }

    public static function log($pdo, array $staff, array $tracked, array $params, array $body, callable $handler)
    {
        [$action, $table, $change] = $tracked;
        $options = $tracked[3] ?? [];
        $activity = new StaffActivity($pdo);
        try {
            if (!empty($options['booking'])) {
                $booking = self::row($pdo, 'convocation_registrations', 'reference_number', $params[0]);
                $body = ['student_number' => $booking['student_number'] ?? '', 'reference_key' => "Convocation booking $params[0]", 'payment_amount' => $body['payment_amount'] ?? 0];
            }
            $recordId = $change === 'create' ? '' : $params[$options['id'] ?? 0];
            $before = $change === 'create' ? null : self::row($pdo, $table, 'id', $recordId);
            foreach ($options['names'] ?? [] as $field => $column) {
                if (isset($body[$field])) {
                    $body[$column] = $body[$field];
                }
            }
            $after = $change === 'delete' ? $before ?? [] : array_merge($before ?? [], $body);
            [$student, $new, $detail] = self::describe($table, $after);
            [$owner, $old] = $before ? self::describe($table, $before) : [$student, ''];
            if ($change === 'delete') {
                $new = 'Deleted';
            } elseif ($before && $new === $old) {
                $changed = self::changedFields($before, $body);
                $new .= $changed ? ' (changed: ' . implode(', ', $changed) . ')' : ' (no change)';
            }
            $owner = $table === 'student_payment' ? self::studentNumber($pdo, $owner) : $owner;
            $id = $activity->start($staff, $action, $recordId, $owner, $old, $new, $detail);
        } catch (Throwable $e) {
            error_log("Staff activity was not logged, so the change was not made: " . $e->getMessage());
            http_response_code(503);
            $message = 'This change could not be recorded, so nothing was saved. Try again.';
            echo json_encode(['error' => $message, 'message' => $message]);
            return;
        }

        ob_start();
        try {
            $handler(...$params);
        } catch (Throwable $e) {
            $activity->fail($id);
            throw $e;
        } finally {
            $answer = json_decode(ob_get_flush(), true);
        }

        $code = (int)http_response_code();
        if ($code >= 400 && $code < 500 || $change !== 'create' && !$before) {
            $activity->refuse($id);
        } elseif ($code >= 500) {
            $before && self::isUnchanged($pdo, $table, $before) ? $activity->refuse($id) : $activity->fail($id);
        } else {
            if ($change === 'create' && is_array($answer)) {
                $activity->created($id, $answer['id'] ?? $answer['reference_number'] ?? $answer['transaction_id'] ?? '');
            }
            $activity->finish($id);
        }
    }

    /** student_payment has the student ID (PA/36/369). Staff know the student by the student number (PA36369). */
    private static function studentNumber($pdo, $studentId)
    {
        return self::row($pdo, 'user_full_details', 'student_id', $studentId)['username'] ?? $studentId;
    }

    private static function isUnchanged($pdo, $table, array $before)
    {
        try {
            return self::row($pdo, $table, 'id', $before['id']) === $before;
        } catch (PDOException $e) {
            return false;
        }
    }

    private static function row($pdo, $table, $key, $value)
    {
        $query = $pdo->prepare("SELECT * FROM `$table` WHERE `$key` = ? LIMIT 1");
        $query->execute([$value]);
        return $query->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    /** [student, value, detail] of a record, for a person to read. */
    private static function describe($table, array $row)
    {
        $get = fn($key) => is_array($row[$key] ?? '') ? implode(', ', array_filter($row[$key], 'is_scalar')) : trim((string)($row[$key] ?? ''));
        $rupees = fn($key) => 'Rs. ' . number_format((float)$get($key), 2);
        $join = fn(...$parts) => implode(' · ', array_filter($parts));
        switch ($table) {
            case 'student_payment':
                $discount = (float)$get('discount_amount') ? 'discount ' . $rupees('discount_amount') : '';
                return [$get('student_id'), $join($rupees('paid_amount'), $discount, $get('course_code')), $join($get('payment_type'), $get('receipt_number'), $get('payment_reference'))];
            case 'transcation_payments':
                return [$get('student_number'), $rupees('payment_amount'), $join($get('reference_key'), $get('transaction_id'))];
            case 'payment_requests':
                // A new registration has no student number yet, only its own number
                $student = ($get('number_type') === 'ref_number' ? 'Registration ' : '') . $get('unique_number');
                return [$student, $get('payment_status') ?: 'Pending', $join($rupees('paid_amount'), $get('payment_reson'), $get('payment_reference'))];
            case 'delivery_orders':
                $status = self::DELIVERY_STATUS[$get('current_status')] ?? $get('current_status');
                return [$get('index_number'), $join($status, $get('order_recived_status')), $join($get('course_code'), self::tracking($get('tracking_number')), 'COD ' . $rupees('cod_amount'))];
            default:
                return [$get('created_by'), $get('certificate_status') ?: 'Pending', $join('Courses ' . $get('course_code'), self::tracking($get('tracking_number')), $get('courier_service'))];
        }
    }

    private static function tracking($number)
    {
        return $number === '' || strtoupper($number) === 'PENDING' ? '' : "Tracking $number";
    }

    private static function changedFields(array $before, array $body)
    {
        $plain = fn($value) => is_numeric($value) ? (string)(float)$value : trim(is_array($value) ? implode(',', array_filter($value, 'is_scalar')) : (string)$value);
        $changed = array_filter(array_keys(array_intersect_key($body, $before)), fn($key) => $plain($body[$key]) !== $plain($before[$key]));
        return array_map(fn($key) => str_replace('_', ' ', $key), array_values($changed));
    }
}
