<?php

require_once './controllers/StudentPaymentController.php';
require_once './controllers/Student/PaymentDeleteController.php';

$pdo = $GLOBALS['pdo'];
$studentPaymentController = new StudentPaymentControllerNew($pdo);

return [
    // Get stats
    'GET /student-payments-new/stats/$' => function () use ($studentPaymentController) {
        $studentPaymentController->getStats();
    },

    // Report per batch between two dates
    'GET /student-payments-new/report/$' => function () use ($studentPaymentController) {
        $studentPaymentController->getReport();
    },

    // Get all student payments
    'GET /student-payments-new/$' => function () use ($studentPaymentController) {
        $studentPaymentController->getAll();
    },

    // Check payment by student_id and course_code
    'GET /student-payments-new/check-payment/$' => function () use ($studentPaymentController) {
        $studentPaymentController->checkPayment();
    },

    // Get student payment by ID
    'GET /student-payments-new/(\d+)/$' => function ($id) use ($studentPaymentController) {
        $studentPaymentController->getById($id);
    },

    // Create a new student payment
    'POST /student-payments-new/$' => function () use ($studentPaymentController) {
        $studentPaymentController->create();
    },

    // Update student payment
    'PUT /student-payments-new/(\d+)/$' => function ($id) use ($studentPaymentController) {
        $studentPaymentController->update($id);
    },

    // Delete student payment, only for an Admin user
    'DELETE /student-payments-new/(\d+)/$' => [new PaymentDeleteController($pdo), 'delete'],
];
