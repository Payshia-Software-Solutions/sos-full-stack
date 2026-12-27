<?php

require_once __DIR__ . '/../../helpers/AdminToken.php';
require_once __DIR__ . '/../../models/AdminPageAccess.php';
require_once __DIR__ . '/../../models/Settings/SnowSettings.php';

class SnowSettingsController
{
    private $settings;
    private $staff;

    public function __construct($pdo)
    {
        $this->settings = new SnowSettings($pdo);
        $this->staff = new AdminPageAccess($pdo);
    }

    public function get()
    {
        echo json_encode(['place' => $this->settings->place()]);
    }

    /** Needs the admin_token of the login of an Admin with full access, in the X-Admin-Token header. */
    public function save()
    {
        $token = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '';
        $id = AdminToken::userId($token);
        $user = $id ? $this->staff->getStaffUser('id', $id) : null;
        if (!$user || !AdminToken::isValid($token, $user['password'])) {
            return $this->fail(401, 'Your login has ended. Enter your password, then try again.');
        }
        if (!AdminPageAccess::canManage($user)) {
            return $this->fail(403, 'Only an Admin with full access can change this');
        }
        $data = json_decode(file_get_contents('php://input'), true);
        $place = is_array($data) ? ($data['place'] ?? null) : null;
        if (!in_array($place, SnowSettings::PLACES, true)) {
            return $this->fail(400, 'Choose where the snow falls');
        }
        $this->settings->save($place, $user['username']);
        $this->get();
    }

    private function fail($status, $message)
    {
        http_response_code($status);
        echo json_encode(['error' => $message]);
    }
}
