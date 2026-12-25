<?php
require_once './models/StudentCertificates/UserCertificatePrintStatus.php';

class UserCertificatePrintStatusController
{
    private $model;

    public function __construct($pdo)
    {
        $this->model = new UserCertificatePrintStatus($pdo);
    }

    // Get all records
    public function getAllRecords()
    {
        $records = $this->model->getAllRecords();
        echo json_encode($records);
    }

    // Get a record by ID
    public function getRecordById($id)
    {
        $record = $this->model->getRecordById($id);
        if ($record) {
            echo json_encode($record);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'Record not found']);
        }
    }

    // Get records by Student Number
    public function getRecordsByStudentNumber($studentNumber)
    {
        $records = $this->model->getRecordsByStudentNumber($studentNumber);
        if ($records) {
            echo json_encode($records);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'No records found for the given student number']);
        }
    }

    // Get records by Student Number  and CourseCode
    public function getRecordsByStudentNumberAndCourseCode($studentNumber, $courseCode)
    {
        $records = $this->model->getRecordsByStudentNumberCourseCode($studentNumber, $courseCode);
        if ($records) {
            echo json_encode($records);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'No records found for the given student number']);
        }
    }

    // Get records by Certificate ID
    public function getRecordsByCertificateId($certificateId)
    {
        $records = $this->model->getRecordsByCertificateId($certificateId);
        if ($records) {
            echo json_encode($records);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'No records found for the given certificate ID']);
        }
    }

    // Get records by Print Status
    public function getRecordsByPrintStatus($printStatus)
    {
        $records = $this->model->getRecordsByPrintStatus($printStatus);
        if ($records) {
            echo json_encode($records);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'No records found for the given print status']);
        }
    }

    // Create a new record
    public function createRecord()
    {
        $data = json_decode(file_get_contents("php://input"), true);

        if ($this->validateData($data)) {
            $success = $this->model->createRecord($data);
            if ($success) {
                http_response_code(201);
                echo json_encode(['message' => 'Record created successfully']);
            } else {
                http_response_code(500);
                echo json_encode(['error' => 'Failed to create record']);
            }
        } else {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid data']);
        }
    }

    // Update an existing record
    public function updateRecord($id)
    {
        $data = json_decode(file_get_contents("php://input"), true);

        if ($this->validateData($data)) {
            $success = $this->model->updateRecord($id, $data);
            if ($success) {
                echo json_encode(['message' => 'Record updated successfully']);
            } else {
                http_response_code(500);
                echo json_encode(['error' => 'Failed to update record']);
            }
        } else {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid data']);
        }
    }

    // Records for many students: POST { student_numbers: [...] }
    public function getRecordsByStudentNumbers()
    {
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $studentNumbers = $data['student_numbers'] ?? [];
        if (!is_array($studentNumbers)) {
            http_response_code(400);
            echo json_encode(['error' => 'student_numbers must be an array']);
            return;
        }
        $records = $this->model->getRecordsByStudentNumbers($studentNumbers);
        if (isset($records['error'])) {
            http_response_code(500);
            echo json_encode(['error' => $records['error']]);
            return;
        }
        echo json_encode($records);
    }

    // Mark a certificate as printed: POST { certificate_id, print_by }
    // Mark a transcript as printed: POST { type: 'Transcript', student_number, course_code, print_by }
    // Bulk: POST { items: [ {certificate_id} | {type:'Transcript', student_number, course_code} ], print_by }
    public function markPrinted()
    {
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        if (isset($data['items'])) {
            if (!is_array($data['items'])) {
                http_response_code(400);
                echo json_encode(['error' => 'items must be an array']);
                return;
            }
            $printBy = trim($data['print_by'] ?? '') ?: 'Admin';
            $results = [];
            $failed = 0;
            foreach ($data['items'] as $item) {
                if (($item['type'] ?? '') === 'Transcript') {
                    $sn = trim($item['student_number'] ?? '');
                    $cc = trim($item['course_code'] ?? '');
                    $r = ($sn !== '' && $cc !== '')
                        ? $this->model->markTranscriptPrinted($sn, $cc, $printBy)
                        : ['error' => 'student_number and course_code are required'];
                } else {
                    $cid = trim($item['certificate_id'] ?? '');
                    $r = $cid !== '' ? $this->model->markPrinted($cid, $printBy) : ['error' => 'certificate_id is required'];
                    if (!is_array($r)) $r = ['certificate_id' => $cid, 'updated' => $r];
                }
                if (isset($r['error'])) $failed++;
                $results[] = $r;
            }
            echo json_encode(['success' => $failed === 0, 'failed' => $failed, 'results' => $results]);
            return;
        }

        if (($data['type'] ?? '') === 'Transcript') {
            $studentNumber = trim($data['student_number'] ?? '');
            $courseCode = trim($data['course_code'] ?? '');
            if ($studentNumber === '' || $courseCode === '') {
                http_response_code(400);
                echo json_encode(['error' => 'student_number and course_code are required']);
                return;
            }
            $result = $this->model->markTranscriptPrinted($studentNumber, $courseCode, trim($data['print_by'] ?? '') ?: 'Admin');
            if (isset($result['error'])) {
                http_response_code(500);
                echo json_encode(['error' => $result['error']]);
                return;
            }
            echo json_encode(['success' => true] + $result);
            return;
        }

        $certificateId = trim($data['certificate_id'] ?? '');
        if ($certificateId === '') {
            http_response_code(400);
            echo json_encode(['error' => 'certificate_id is required']);
            return;
        }
        $printBy = trim($data['print_by'] ?? '') ?: 'Admin';
        $result = $this->model->markPrinted($certificateId, $printBy);
        if (is_array($result)) {
            http_response_code(500);
            echo json_encode(['error' => $result['error']]);
            return;
        }
        echo json_encode(['success' => true, 'updated' => $result]);
    }

    // Delete a record
    public function deleteRecord($id)
    {
        $success = $this->model->deleteRecord($id);
        if ($success) {
            echo json_encode(['message' => 'Record deleted successfully']);
        } else {
            http_response_code(500);
            echo json_encode(['error' => 'Failed to delete record']);
        }
    }

    // Validate incoming data before inserting/updating
    private function validateData($data)
    {
        // Basic validation for required fields
        return isset(
            $data['student_number'],
            $data['certificate_id'],
            $data['print_date'],
            $data['print_status'],
            $data['print_by'],
            $data['type'],
            $data['course_code']
        ) && $this->validateDataTypes($data);
    }

    // Additional validation for data types, dates, and formats
    private function validateDataTypes($data)
    {
        // Example: Check if 'print_date' is in valid date format
        if (!strtotime($data['print_date'])) {
            return false;
        }

        // Example: Check if 'print_status' is a valid boolean
        if (!in_array($data['print_status'], [0, 1], true)) {
            return false;
        }

        // Add more validation checks for other fields as necessary

        return true;
    }
}
