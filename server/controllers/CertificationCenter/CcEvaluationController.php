<?php
// controllers/CertificationCenter/CcCertificateListController.php

require_once './models/CertificationCenter/CcEvaluation.php';
require_once './models/CertificationCenter/StudentSummaryBulk.php';

class CcEvaluationController
{
    public $model;
    private $summaryBulk;
    public function __construct($pdo)
    {
        $this->model = new CcEvaluation($pdo);
        $this->summaryBulk = new StudentSummaryBulk($pdo);
    }

    /**
     * Light student info (names, batches, assignment average) for many students at once.
     * Body: { "student_numbers": ["PA32429", ...] }  (max 500)
     */
    public function GetStudentsSummaryBulk()
    {
        $data = json_decode(file_get_contents('php://input'), true);
        $numbers = $data['student_numbers'] ?? null;
        if (!is_array($numbers) || empty($numbers)) {
            http_response_code(400);
            echo json_encode(['error' => 'student_numbers must be a non-empty array']);
            return;
        }
        if (count($numbers) > 500) {
            http_response_code(400);
            echo json_encode(['error' => 'At most 500 student_numbers per request']);
            return;
        }
        try {
            http_response_code(200);
            echo json_encode(['students' => (object)$this->summaryBulk->getSummaries($numbers)]);
        } catch (PDOException $e) {
            http_response_code(500);
            echo json_encode(['error' => 'Database error: ' . $e->getMessage()]);
        }
    }

    public function GetCeylonPharmacyRecoveredCount($CourseCode, $loggedUser)
    {
        // Call the model method
        $recoveredPatients = $this->model->GetRecoveredPatientsByCourse($CourseCode, $loggedUser);

        // Respond with JSON
        http_response_code(200);
        echo json_encode($recoveredPatients);
    }


    public function GetPharmaHunterProgress($loggedUser)
    {
        // Call the model method
        $hunterProgress = $this->model->HunterProgress($loggedUser);

        // Respond with JSON
        http_response_code(200);
        echo json_encode($hunterProgress);
    }

    public function getHunterProProgress($courseCode, $loggedUser)
    {
        // Call the model method
        $hunterProProgress = $this->model->getHunterProProgress($courseCode, $loggedUser);

        // Respond with JSON
        http_response_code(200);
        echo json_encode($hunterProProgress);
    }

    public function GetAssignmentGrades($courseCode, $loggedUser)
    {
        // Call the model method
        $assignmentGrades = $this->model->calculateAssignmentsGrades($courseCode, $loggedUser);

        // Respond with JSON
        http_response_code(200);
        echo json_encode($assignmentGrades);
    }

    public function GetStudentBalance($loggedUser)
    {
        // Call the model method
        $studentBalance = $this->model->GetStudentBalance($loggedUser);

        // Respond with JSON
        http_response_code(200);
        echo json_encode($studentBalance);
    }

    public function GetCertificationEvaluation($courseCode, $loggedUser)
    {

        $recoveredPatients = $this->model->GetRecoveredPatientsByCourse($courseCode, $loggedUser);
        $hunterProgress = $this->model->HunterProgress($loggedUser);
        $hunterProProgress = $this->model->getHunterProProgress($courseCode, $loggedUser);
        $assignmentGrades = $this->model->calculateAssignmentsGrades($courseCode, $loggedUser);
        $studentBalance = $this->model->GetStudentBalance($loggedUser);
        $studentInfo = $this->model->GetLmsStudentsByUserName($loggedUser);

        // Respond with JSON
        http_response_code(200);
        echo json_encode([
            'title' => 'Certificate Evaluation',
            'studentInfo' => $studentInfo,
            'recoveredPatients' => $recoveredPatients,
            'hunterProgress' => $hunterProgress,
            'hunterProProgress' => $hunterProProgress,
            'assignmentGrades' => $assignmentGrades,
            'studentBalance' => $studentBalance,
        ]);
    }

    public function GetStudentFullDetails($loggedUser)
    {
        $studentInfo = $this->model->GetLmsStudentsByUserName($loggedUser);
        if (isset($studentInfo['error'])) {
            http_response_code(500);
            echo json_encode(['error' => $studentInfo['error'], 'message' => 'The student record did not load']);
            return;
        }
        $studentBalance = $this->model->GetStudentBalance($loggedUser);
        $studentEnrollments = $this->model->getUserEnrollmentsFullDetails($loggedUser);
        $pendingPaymentRequests = $this->model->getPendingPaymentRequests($loggedUser);

        // Respond with JSON
        http_response_code(200);
        echo json_encode([
            'title' => 'Student Full Information',
            'studentInfo' => $studentInfo,
            'studentBalance' => $studentBalance,
            'studentEnrollments' => $studentEnrollments,
            'pendingPaymentRequests' => $pendingPaymentRequests,
            'paymentGateSettings' => $this->model->getPaymentGateSettings(),
        ]);
    }

    // Lean version of GetStudentFullDetails for certificate / transcript printing:
    // only the enrollment(s) matching $courseCodes, and only the metrics their criteria need.
    // Same response shape (studentInfo, studentEnrollments) so the print page reads it unchanged.
    public function GetStudentPrintInfo($loggedUser, array $courseCodes)
    {
        $studentInfo = $this->model->GetLmsStudentsByUserName($loggedUser);
        $studentEnrollments = $this->model->getUserEnrollmentsFullDetails($loggedUser, $courseCodes);

        if (isset($studentEnrollments['error'])) {
            http_response_code(500);
            echo json_encode(['error' => $studentEnrollments['error']]);
            return;
        }

        http_response_code(200);
        echo json_encode([
            'title' => 'Student Print Information',
            'studentInfo' => $studentInfo,
            'studentEnrollments' => $studentEnrollments,
        ]);
    }
}
