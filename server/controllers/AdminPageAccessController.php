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

    /** A student, to check the name before they become staff */
    public function getStudent($username)
    {
        $student = $this->model->getStudent($username);
        if (!$student) {
            return $this->fail(404, 'No active student has this username');
        }
        echo json_encode($student);
    }

    /** Changes the pages and, when userlevel is sent, the user level. The level Student ends the staff access. */
    public function update($id)
    {
        $request = $this->authorize();
        if (!$request) {
            return;
        }
        [$data, $pages, $admin] = $request;
        // Keeps at least one Admin with full access: the one saving
        if ((int)$admin['id'] === (int)$id) {
            return $this->fail(403, 'You cannot change your own access');
        }
        $level = $data['userlevel'] ?? null;
        if ($level !== null && $level !== AdminPageAccess::STUDENT && !in_array($level, AdminPageAccess::STAFF_LEVELS, true)) {
            return $this->fail(400, 'The user level is not valid');
        }
        $user = $this->model->getStaffUser('id', $id);
        if (!$user) {
            return $this->fail(404, 'Staff user not found');
        }

        $this->model->save((int)$id, $pages, $admin['username']);
        if ($level !== null && $level !== $user['userlevel']) {
            $this->model->setLevel((int)$id, $level);
        }
        echo json_encode(['pages' => $pages, 'userlevel' => $level ?? $user['userlevel']]);
    }

    /** Adds a staff user: a new account, or a student (student_username) who becomes staff */
    public function create()
    {
        $request = $this->authorize();
        if (!$request) {
            return;
        }
        [$data, $pages, $admin] = $request;
        $level = $data['userlevel'] ?? null;
        if (!in_array($level, AdminPageAccess::STAFF_LEVELS, true)) {
            return $this->fail(400, 'Choose a user level');
        }

        if (isset($data['student_username'])) {
            $student = is_string($data['student_username']) ? $this->model->getStudent(trim($data['student_username'])) : null;
            if (!$student) {
                return $this->fail(404, 'No active student has this username');
            }
            $id = (int)$student['id'];
            // Pages first: without a page list the user would have full access
            $this->model->save($id, $pages, $admin['username']);
            $this->model->setLevel($id, $level);
        } else {
            $user = AdminPageAccess::validateNewStaff($data);
            if (is_string($user)) {
                return $this->fail(400, $user);
            }
            if ($this->model->usernameExists($user['username'])) {
                return $this->fail(409, 'This username is already used');
            }
            $id = $this->model->createStaff($user, $level, $pages, $admin['username']);
        }
        http_response_code(201);
        echo json_encode(['id' => (string)$id]);
    }

    /**
     * The API has no sessions, so the admin proves who they are with their password on every save.
     * Returns [request data, clean page list, admin], or null after it sent the error.
     */
    private function authorize()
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
            return $this->fail(403, 'Only an Admin with full access can manage staff users');
        }

        $pages = AdminPageAccess::validatePages($data['pages']);
        if ($pages === false) {
            return $this->fail(400, 'The page list is not valid');
        }
        return [$data, $pages, $admin];
    }

    private function fail($status, $message)
    {
        http_response_code($status);
        echo json_encode(['error' => $message]);
    }
}
