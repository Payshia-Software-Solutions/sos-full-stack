<?php

require_once __DIR__ . '/../../helpers/StaffLogin.php';

/** Deletes a payment of a student. Only for staff with the user level Admin. StaffTracking logs it. */
class PaymentDeleteController
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    public function delete($id)
    {
        $user = StaffLogin::current($this->pdo);
        if (!$user) {
            return $this->answer(401, ['error' => StaffLogin::TOO_OLD]);
        }
        if ($user['userlevel'] !== 'Admin') {
            return $this->answer(403, ['error' => 'Only an Admin user can delete a payment']);
        }
        $query = $this->pdo->prepare('DELETE FROM student_payment WHERE id = ?');
        $query->execute([$id]);
        $query->rowCount() > 0
            ? $this->answer(200, ['message' => 'Payment deleted'])
            : $this->answer(404, ['error' => 'This payment was already deleted']);
    }

    private function answer($status, array $body)
    {
        http_response_code($status);
        echo json_encode($body);
    }
}
