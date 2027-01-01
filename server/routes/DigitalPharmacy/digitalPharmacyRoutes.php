<?php

require_once __DIR__ . '/../../controllers/DigitalPharmacy/DigitalPharmacyController.php';

/**
 * The game can have a database of its own: set DP_DB_DATABASE (and DP_DB_HOST, DP_DB_USERNAME, DP_DB_PASSWORD) in .env.
 * Without it the dp_ tables are in the main database. It connects only for a request of the game.
 */
$digitalPharmacy = function () {
    $database = $_ENV['DP_DB_DATABASE'] ?? '';
    if ($database === '') return new DigitalPharmacyController($GLOBALS['pdo']);
    try {
        $pdo = new PDO(
            'mysql:host=' . ($_ENV['DP_DB_HOST'] ?? '127.0.0.1') . ";dbname=$database;charset=utf8mb4",
            $_ENV['DP_DB_USERNAME'] ?? 'root',
            $_ENV['DP_DB_PASSWORD'] ?? '',
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
        );
    } catch (PDOException $e) {
        error_log('Digital Pharmacy database: ' . $e->getMessage());
        http_response_code(500);
        echo json_encode(['error' => 'The database of Digital Pharmacy could not be reached.']);
        exit;
    }
    return new DigitalPharmacyController($pdo);
};

return [
    'GET /digital-pharmacy/cases/student/([^/]+)/$' => fn($student) => $digitalPharmacy()->cases(rawurldecode($student)),
    'POST /digital-pharmacy/sessions/$' => fn() => $digitalPharmacy()->start(),
    'GET /digital-pharmacy/sessions/([a-f0-9]{32})/$' => fn($token) => $digitalPharmacy()->state($token),
    'POST /digital-pharmacy/sessions/([a-f0-9]{32})/answer/$' => fn($token) => $digitalPharmacy()->answer($token),
];
