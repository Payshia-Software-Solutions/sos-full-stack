<?php

require_once './controllers/AdminDashboardController.php';

$adminDashboardController = new AdminDashboardController($GLOBALS['pdo']);

return [
    // Work queues, ticket and lead counts
    'GET /admin-dashboard/summary/' => [$adminDashboardController, 'getSummary'],

    // Collections and outstanding balance
    'GET /admin-dashboard/finance/' => [$adminDashboardController, 'getFinance'],
];
