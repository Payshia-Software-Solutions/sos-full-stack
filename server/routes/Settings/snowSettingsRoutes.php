<?php

require_once './controllers/Settings/SnowSettingsController.php';

$snowSettingsController = new SnowSettingsController($GLOBALS['pdo']);

return [
    'GET /snow-settings/' => [$snowSettingsController, 'get'],
    'PUT /snow-settings/' => [$snowSettingsController, 'save'],
];
