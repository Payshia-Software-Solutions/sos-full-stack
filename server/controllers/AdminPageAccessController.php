<?php

require_once __DIR__ . '/../models/AdminPageAccess.php';

class AdminPageAccessController
{
    private $model;

    public function __construct($pdo)
    {
        $this->model = new AdminPageAccess($pdo);
    }

    public function getAll()
    {
        echo json_encode($this->model->getStaff());
    }

    public function getOne($id)
    {
        $user = $this->model->getStaffUser('id', $id);
        if (!$user) {
            return $this->fail(404, 'Staff user not found');
        }
        echo json_encode(['pages' => $user['pages'], 'can_manage' => AdminPageAccess::canManage($user)]);
    }

    /**
     * The API has no sessions, so the admin proves who they are with their password on every save.
     */
    public function update($id)
    {
        $data = json_decode(file_get_contents('php://input'), true);
        if (
            !is_array($data) || !array_key_exists('pages', $data)
            || !is_string($data['admin_username'] ?? null) || !is_string($data['admin_password'] ?? null)
        ) {
            return $this->fail(400, 'pages, admin_username and admin_password are required');
        }

        $admin = $this->model->getStaffUser('username', $data['admin_username']);
        if (!$admin || !password_verify($data['admin_password'], $admin['password'])) {
            return $this->fail(401, 'Your password is not correct');
        }
        if (!AdminPageAccess::canManage($admin)) {
            return $this->fail(403, 'Only an Admin with full access can change page access');
        }
        // Keeps at least one Admin with full access: the one saving
        if ((int)$admin['id'] === (int)$id) {
            return $this->fail(403, 'You cannot change your own access');
        }

        $pages = AdminPageAccess::validatePages($data['pages']);
        if ($pages === false) {
            return $this->fail(400, 'The page list is not valid');
        }
        if (!$this->model->getStaffUser('id', $id)) {
            return $this->fail(404, 'Staff user not found');
        }

        $this->model->save((int)$id, $pages, $admin['username']);
        echo json_encode(['pages' => $pages]);
    }

    private function fail($status, $message)
    {
        http_response_code($status);
        echo json_encode(['error' => $message]);
    }
}
