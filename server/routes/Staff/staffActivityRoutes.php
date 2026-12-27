<?php

require_once './controllers/Staff/StaffActivityController.php';

$staffActivityController = new StaffActivityController($GLOBALS['pdo']);

// These need the admin_token of the login in the X-Admin-Token header
return [
    'GET /staff-activity/' => [$staffActivityController, 'summary'],
    'GET /staff-activity/pay-rates/' => [$staffActivityController, 'payRates'],
    'PUT /staff-activity/pay-rates/' => [$staffActivityController, 'savePayRates'],
    'POST /staff-activity/payouts/{id}/cancel/' => [$staffActivityController, 'cancelPayout'],
    'GET /staff-activity/{id}/pay/' => [$staffActivityController, 'staff'],
    'POST /staff-activity/{id}/payouts/' => [$staffActivityController, 'payOut'],
    'GET /staff-activity/{id}/' => [$staffActivityController, 'actions'],
];
