<?php

require_once './models/StudentPayment.php';

class StudentPaymentControllerNew
{
    private $model;
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        $this->model = new StudentPaymentNew($pdo);
    }

    // Get payment statistics
    public function getStats()
    {
        $courseCode = isset($_GET['course_code']) ? $_GET['course_code'] : null;
        if ($courseCode === 'all') $courseCode = null;
        echo json_encode($this->model->getPaymentStats($courseCode));
    }

    /** The dates with these names from the URL, or null after a 400 answer when one is not a date. */
    private function datesFromQuery(array $names)
    {
        $dates = array_map(fn($name) => $_GET[$name] ?? '', $names);
        foreach ($dates as $date) {
            $parsed = is_string($date) ? DateTime::createFromFormat('!Y-m-d', $date) : false;
            if (!$parsed || $parsed->format('Y-m-d') !== $date) {
                http_response_code(400);
                echo json_encode(['error' => implode(', ', $names) . ' must be dates like 2026-12-31']);
                return null;
            }
        }
        return $dates;
    }

    // Money received, waived and owed per batch between two dates
    public function getReport()
    {
        $dates = $this->datesFromQuery(['from', 'to', 'previous_from', 'previous_to']);
        if ($dates) echo json_encode($this->model->getReport(...$dates));
    }

    // Get all student payments, or those between ?from= and ?to=
    public function getAll()
    {
        if (isset($_GET['from']) || isset($_GET['to'])) {
            $dates = $this->datesFromQuery(['from', 'to']);
            if ($dates) echo json_encode($this->model->getBetween(...$dates));
            return;
        }
        echo json_encode($this->model->getAll());
    }

    // Get student payment by ID
    public function getById($id)
    {
        $payment = $this->model->getById($id);
        if ($payment) {
            echo json_encode($payment);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'Payment record not found']);
        }
    }

    // Check student payment by student ID and course code
    public function checkPayment()
    {
        $studentId = isset($_GET['student_id']) ? $_GET['student_id'] : null;
        $courseCode = isset($_GET['course_code']) ? $_GET['course_code'] : null;

        if (!$studentId || !$courseCode) {
            http_response_code(400);
            echo json_encode(['error' => 'student_id and course_code are required']);
            return;
        }

        $payments = $this->model->getByStudentIdAndCourse($studentId, $courseCode);
        echo json_encode($payments);
    }

    // Create new student payment
    public function create()
    {
        $data = json_decode(file_get_contents("php://input"), true);

        if ($data && isset($data['course_code'], $data['student_id'], $data['paid_amount'], $data['discount_amount'], $data['payment_status'], $data['payment_type'], $data['paid_date'], $data['created_by'])) {
            $data['created_by'] = StaffLogin::username($this->pdo, $data['created_by']);
            $id = $this->model->create($data);
            http_response_code(201);
            echo json_encode(['message' => 'Payment created successfully', 'id' => $id]);
        } else {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid input']);
        }
    }

    // Update student payment
    public function update($id)
    {
        $data = json_decode(file_get_contents("php://input"), true);

        if ($data && isset($data['course_code'], $data['student_id'], $data['paid_amount'], $data['discount_amount'], $data['payment_status'], $data['payment_type'], $data['paid_date'], $data['created_by'])) {
            $existing = $this->model->getById($id);
            if (!$existing) {
                http_response_code(404);
                echo json_encode(['error' => 'Payment record not found']);
                return;
            }

            $this->model->update($id, $data);
            echo json_encode(['message' => 'Payment updated successfully']);
        } else {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid input']);
        }
    }

    // Delete student payment
    public function delete($id)
    {
        $existing = $this->model->getById($id);
        if (!$existing) {
            http_response_code(404);
            echo json_encode(['error' => 'Payment record not found']);
            return;
        }

        $this->model->delete($id);
        echo json_encode(['message' => 'Payment deleted successfully']);
    }
}
