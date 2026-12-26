<?php

require_once './controllers/StudentSearchController.php';

$studentSearchController = new StudentSearchController($GLOBALS['pdo']);

return [
    // Students by number, name, NIC, phone or email: ?q=
    'GET /students/search/' => [$studentSearchController, 'search'],
];
