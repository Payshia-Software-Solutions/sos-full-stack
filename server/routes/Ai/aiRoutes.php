<?php

require_once './controllers/AiController.php';

$aiController = new AiController($GLOBALS['pdo']);

return [
    // Which AI is used. Never sends the API key.
    'GET /ai/settings/' => [$aiController, 'getSettings'],
    // Needs the password of an Admin with full access
    'PUT /ai/settings/' => [$aiController, 'saveSettings'],
    'POST /ai/models/' => [$aiController, 'getModels'],

    // These need the admin_token of the login in the X-Admin-Token header
    'GET /ai/chats/' => [$aiController, 'getChats'],
    'GET /ai/chats/{id}/' => [$aiController, 'getChat'],
    'DELETE /ai/chats/{id}/' => [$aiController, 'deleteChat'],
    'POST /ai/ask/' => [$aiController, 'ask'],
];
