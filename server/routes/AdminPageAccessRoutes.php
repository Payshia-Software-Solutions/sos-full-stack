<?php

require_once './controllers/AdminPageAccessController.php';

$adminPageAccessController = new AdminPageAccessController($GLOBALS['pdo']);

return [
    // Staff users with the admin pages each may open
    'GET /admin-access/' => [$adminPageAccessController, 'getAll'],

    // Add a staff user: a new account, or a student who becomes staff
    'POST /admin-access/' => [$adminPageAccessController, 'create'],

    // A student by username, before they become staff
    'GET /admin-access/student/{username}/' => [$adminPageAccessController, 'getStudent'],

    // One user's pages
    'GET /admin-access/{id}/' => [$adminPageAccessController, 'getOne'],

    // Set one user's pages (pages: null gives full access) and user level
    'PUT /admin-access/{id}/' => [$adminPageAccessController, 'update'],
];
