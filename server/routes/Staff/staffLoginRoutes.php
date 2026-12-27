<?php

require_once './helpers/StaffLogin.php';

return [
    // 401 when the admin_token does not work any more: the admin pages then ask for the password.
    // admin_token is a new token when the old one ends soon, or null.
    'GET /staff-login/' => function () {
        $user = StaffLogin::current($GLOBALS['pdo']);
        if (!$user) {
            http_response_code(401);
            echo json_encode(['error' => StaffLogin::TOO_OLD]);
            return;
        }
        echo json_encode(['admin_token' => AdminToken::endsSoon($_SERVER['HTTP_X_ADMIN_TOKEN']) ? AdminToken::create($user['id'], $user['password']) : null]);
    },
];
