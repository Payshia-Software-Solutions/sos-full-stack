<?php

require_once './controllers/AdminDashboardController.php';

$adminDashboardController = new AdminDashboardController($GLOBALS['pdo']);

return [
    // Work queues, ticket and lead counts
    'GET /admin-dashboard/summary/' => [$adminDashboardController, 'getSummary'],

    // Money received and students enrolled in each of the last 12 months
    'GET /admin-dashboard/income/' => [$adminDashboardController, 'getMonthlyIncome'],
    'GET /admin-dashboard/enrollments/' => [$adminDashboardController, 'getMonthlyEnrollments'],

    'GET /admin-dashboard/batches/' => [$adminDashboardController, 'getNewestBatches'],
    'GET /admin-dashboard/convocation/' => [$adminDashboardController, 'getConvocation'],
    'GET /admin-dashboard/convocation/(\d+)/' => [$adminDashboardController, 'getConvocation'],
];
