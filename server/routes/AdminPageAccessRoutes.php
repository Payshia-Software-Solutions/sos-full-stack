<?php

require_once './controllers/AdminPageAccessController.php';

$adminPageAccessController = new AdminPageAccessController($GLOBALS['pdo']);

return [
    // Staff users with the admin pages each may open
    'GET /admin-access/' => [$adminPageAccessController, 'getAll'],

    // One user's pages
    'GET /admin-access/{id}/' => [$adminPageAccessController, 'getOne'],

    // Set one user's pages (pages: null gives full access)
    'PUT /admin-access/{id}/' => [$adminPageAccessController, 'update'],
];
