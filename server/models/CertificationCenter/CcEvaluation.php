<?php
// models/CertificationCenter/CcEvaluation.php
require './models/Orders/DeliveryOrder.php';
require_once './models/StudentCertificates/UserCertificatePrintStatus.php';
require_once __DIR__ . '/../Settings/PaymentGateSettings.php';


class CcEvaluation extends DeliveryOrder
{
    private $pdo;
    protected $lastError;
    private $certificatePrintStatus;
    private $paymentGateSettings;

    /**
     * Per-request cache for lookups that do not depend on the course (student profile,
     * payments, enrollments, settings, game answers). getUserEnrollmentsFullDetails used to
     * re-run them once per enrolled course. An instance lives for one API request only.
     */
    private $memo = [];

    public function __construct($pdo)
    {
        parent::__construct($pdo);
        $this->pdo = $pdo; // Initialize UserCertificatePrintStatus
        $this->certificatePrintStatus = new UserCertificatePrintStatus($pdo);
        $this->paymentGateSettings = new PaymentGateSettings($pdo);
    }

    private function memo($key, callable $load)
    {
        if (!array_key_exists($key, $this->memo)) {
            $this->memo[$key] = $load();
        }
        return $this->memo[$key];
    }

    public function getPaymentGateSettings()
    {
        return $this->memo('paymentGateSettings', fn() => $this->paymentGateSettings->getSettings());
    }

    public function GetRecoveredPatientsByCourse($CourseCode, $loggedUser)
    {
        $recoveredCount = 0;

        // Fetch all relevant data at once using a JOIN to combine `care_center_course` and `care_start`
        $stmt = $this->pdo->prepare("
            SELECT ccc.`id`, ccc.`CourseCode`, ccc.`prescription_id`, cs.`patient_status`, cs.`time`
            FROM `care_center_course` ccc
            LEFT JOIN `care_start` cs ON ccc.`prescription_id` = cs.`PresCode` AND cs.`student_id` = ?
            WHERE ccc.`CourseCode` LIKE ? AND ccc.`status` = 'Active' AND cs.`patient_status` IN ('Pending', 'Recovered')
        ");
        $stmt->execute([$loggedUser, $CourseCode]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as $row) {
            $patientStatus = $row['patient_status'];

            // Check if the status is "Recovered"
            if ($patientStatus === "Recovered") {
                $recoveredCount++;
            }
        }

        return [
            'title' => "Ceylon Pharmacy",
            'userName' => $loggedUser,
            "recoveredCount" => $recoveredCount
        ];
    }

    public function HunterMedicinesCount()
    {
        $stmt = $this->pdo->query("SELECT COUNT(*) as medicine_count FROM `hunter_medicine` WHERE `active_status` NOT LIKE 'Deleted'");
        return $stmt->fetchColumn();
    }

    public function HunterSavedAnswersAggregated($studentNumber)
    {
        $stmt = $this->pdo->prepare("
            SELECT 
                SUM(CASE WHEN `answer_status` = 'Correct' THEN 1 ELSE 0 END) AS correct_count,
                SUM(CASE WHEN `answer_status` = 'Wrong' THEN 1 ELSE 0 END) AS incorrect_count,
                SUM(CASE WHEN `answer_status` = 'Correct' AND `score_type` = 'Jem' THEN 1 ELSE 0 END) AS gem_count,
                SUM(CASE WHEN `answer_status` = 'Correct' AND `score_type` = 'Coin' THEN 1 ELSE 0 END) AS coin_count
            FROM 
                `hunter_saveanswer` 
            WHERE 
                `index_number` = ?
        ");
        $stmt->execute([$studentNumber]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    // Optimized HunterProgress method
    public function HunterProgress($loggedUser, $attemptPerMedicine = 10)
    {
        // Fetch medicine count in one query
        $medicineCount = $this->HunterMedicinesCount();

        // Fetch saved answers data in one query
        $savedCounts = $this->HunterSavedAnswersAggregated($loggedUser);

        $correctCount = $savedCounts['correct_count'] ?? 0;
        $wrongCount = $savedCounts['incorrect_count'] ?? 0;
        $gemCount = $savedCounts['gem_count'] ?? 0;
        $coinCount = $savedCounts['coin_count'] ?? 0;

        // Calculate derived values
        $pendingCount = max(0, $medicineCount * $attemptPerMedicine - $correctCount);

        if ($coinCount >= 50) {
            $gemCount += intdiv($coinCount, 50);
            $coinCount %= 50;
        }

        $progressValue = ($medicineCount > 0)
            ? min(100, ($correctCount / ($medicineCount * $attemptPerMedicine)) * 100)
            : 0;

        return [
            'title' => "Pharma Hunter",
            'userName' => $loggedUser,
            'correctCount' => $correctCount,
            'pendingCount' => $pendingCount,
            'wrongCount' => $wrongCount,
            'gemCount' => $gemCount,
            'coinCount' => $coinCount,
            'ProgressValue' => $progressValue
        ];
    }


    // Hunter Pro
    // Get the number of Hunter Pro attempts allowed
    private function getHunterProAttempts()
    {
        return $this->memo('hunterProAttempts', function () {
            $stmt = $this->pdo->query("SELECT `value` FROM `settings` WHERE `setting` = 'HunterProAttempt' LIMIT 1");
            return (int) $stmt->fetchColumn();
        });
    }

    // Get the count of correct attempts for a user
    private function getHPCorrectAttempts($indexNumber)
    {
        return $this->memo("hpCorrect|$indexNumber", function () use ($indexNumber) {
            $stmt = $this->pdo->prepare("
                SELECT COUNT(*) AS correct_count
                FROM `hp_save_answer`
                WHERE `index_number` = ? AND `answer_status` = 'Correct'
            ");
            $stmt->execute([$indexNumber]);
            return (int) $stmt->fetchColumn();
        });
    }

    // Get all submissions grouped by medicine for a user
    private function getAllSubmissionsByMedicine($indexNumber)
    {
        return $this->memo("hpByMedicine|$indexNumber", function () use ($indexNumber) {
            $stmt = $this->pdo->prepare("
                SELECT `medicine_id`, COUNT(`medicine_id`) AS attempt_count
                FROM `hp_save_answer`
                WHERE `index_number` = ?
                GROUP BY `medicine_id`
            ");
            $stmt->execute([$indexNumber]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        });
    }

    // Get all submissions for a user
    private function getAllSubmissions($indexNumber)
    {
        return $this->memo("hpAll|$indexNumber", function () use ($indexNumber) {
            $stmt = $this->pdo->prepare("
                SELECT `medicine_id`, `answer_status`
                FROM `hp_save_answer`
                WHERE `index_number` = ?
            ");
            $stmt->execute([$indexNumber]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        });
    }



    // Calculate Hunter Pro progress
    public function getHunterProProgress($courseCode, $indexNumber)
    {
        try {
            // Get Medicines Count
            $stmt = $this->pdo->prepare("
                SELECT COUNT(*) AS medicine_count 
                FROM `hp_course_medicine` 
                WHERE `status` = 'Active' AND `CourseCode` = ?
            ");
            $stmt->execute([$courseCode]);
            $medicineCount = (int) $stmt->fetchColumn();

            if ($medicineCount === 0) {
                return [
                    'report-title' => "Pharma Hunter Pro",
                    'studentNumber' => $indexNumber,
                    'courseCode' => $courseCode, // Course Code
                    'progressValue' => 0,
                    'pendingCount' => 0,
                    'correctCount' => 0,
                    'gemCount' => 0,
                    'coinCount' => 0,
                    'results' => [
                        'progressPercentage' => 0,
                        'pendingCount' => 0,
                        'correctCount' => 0,
                        'gemCount' => 0,
                        'coinCount' => 0
                    ]
                ];
            }

            // Get Hunter Pro Attempts
            $attemptsPerMedicine = $this->getHunterProAttempts();

            // Get correct attempts and submissions
            $correctAttempts = $this->getHPCorrectAttempts($indexNumber);
            $allSubmissionsByMedicine = $this->getAllSubmissionsByMedicine($indexNumber);
            $allSubmissions = $this->getAllSubmissions($indexNumber);

            // Count correct / incorrect answers per medicine in one pass
            // (was a full scan of all submissions for every medicine)
            $answerCounts = [];
            foreach ($allSubmissions as $item) {
                $key = (string) $item['medicine_id'];
                if (!isset($answerCounts[$key])) $answerCounts[$key] = ['correct' => 0, 'incorrect' => 0];
                if ($item['answer_status'] === 'Correct') $answerCounts[$key]['correct']++;
                elseif ($item['answer_status'] === 'In-Correct') $answerCounts[$key]['incorrect']++;
            }

            // Calculate total coin and gem counts
            $totalCoin = $totalGem = 0;
            foreach ($allSubmissionsByMedicine as $submission) {
                $counts = $answerCounts[(string) $submission['medicine_id']] ?? ['correct' => 0, 'incorrect' => 0];
                $correct = $counts['correct'];
                $incorrect = $counts['incorrect'];

                if ($correct >= $incorrect) {
                    $gemCount = $correct - $incorrect;
                    $coinCount = $incorrect;
                } else {
                    $gemCount = 0;
                    $coinCount = $correct;
                }

                $totalCoin += $coinCount;
                $totalGem += $gemCount;
            }

            // Convert coins to gems
            $totalGem += intdiv($totalCoin, 50);
            $totalCoin %= 50;

            // Calculate progress
            $pendingCount = max(0, ($medicineCount * $attemptsPerMedicine) - $correctAttempts);
            $progressValue = min(100, ($correctAttempts / ($medicineCount * $attemptsPerMedicine)) * 100);

            return [
                'title' => "Pharma Hunter Pro",
                'studentNumber' => $indexNumber,
                'courseCode' => $courseCode,
                'medicineCount' => $medicineCount,
                'attemptsPerMedicine' => $attemptsPerMedicine,
                'totalAttempts' => $medicineCount * $attemptsPerMedicine,
                'results' => [
                    'progressPercentage' => $progressValue,
                    'pendingCount' => $pendingCount,
                    'correctCount' => $correctAttempts,
                    'gemCount' => $totalGem,
                    'coinCount' => $totalCoin
                ]

            ];
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }


    // Assignments


    /**
     * Fetch assignments by course code.
     */
    public function fetchAssignmentsByCourseId($course_code)
    {
        try {
            $query = "SELECT * FROM `assignment` WHERE `course_code` = :course_code";
            $stmt = $this->pdo->prepare($query);
            $stmt->bindParam(':course_code', $course_code, PDO::PARAM_STR);
            $stmt->execute();

            $resultArray = [];
            while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $resultArray[$row['assignment_id']] = $row;
            }
            return $resultArray;
        } catch (PDOException $e) {
            $this->lastError = $e->getMessage();
            return null;
        }
    }

    /**
     * Fetch assignment submissions by student ID.
     */
    public function fetchSubmissionsByStudentId($student_id)
    {
        return $this->memo("assignmentSubmissions|$student_id", fn() => $this->fetchSubmissionsByStudentIdUncached($student_id));
    }

    private function fetchSubmissionsByStudentIdUncached($student_id)
    {
        try {
            $query = "SELECT * FROM `assignment_submittion` WHERE `created_by` = :student_id";
            $stmt = $this->pdo->prepare($query);
            $stmt->bindParam(':student_id', $student_id, PDO::PARAM_STR);
            $stmt->execute();

            $resultArray = [];
            while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $resultArray[$row['assignment_id']] = $row;
            }
            return $resultArray;
        } catch (PDOException $e) {
            $this->lastError = $e->getMessage();
            return ['error' => $this->lastError];
        }
    }

    /**
     * Calculate grading information for a course and student.
     */
    public function calculateAssignmentsGrades($course_code, $student_id)
    {
        $assignments = $this->fetchAssignmentsByCourseId($course_code);
        $submissions = $this->fetchSubmissionsByStudentId($student_id);

        $totalGrade = 0;
        $result = [];

        foreach ($assignments as $assignment) {
            $submissionInfo = $submissions[$assignment['assignment_id']] ?? [];
            $gradeValue = !empty($submissionInfo) ? $submissionInfo['grade'] : 0;
            $gradeValue = (float) $gradeValue;

            $totalGrade += $gradeValue;

            $result[] = [
                'assignment_id' => $assignment['assignment_id'],
                'assignment_name' => $assignment['assignment_name'],
                'grade' => number_format($gradeValue, 2),
            ];
        }

        $assignmentCount = count($assignments) > 0 ? count($assignments) : 1;
        $averageGrade = number_format($totalGrade / $assignmentCount, 2);

        return [
            'assignments' => $result,
            'average_grade' => $averageGrade,
        ];
    }


    // Get Student Balance
    /**
     * Get LMS Batches.
     *
     * @return array
     */
    public function getLmsBatches()
    {
        return $this->memo('lmsBatches', fn() => $this->getLmsBatchesUncached());
    }

    private function getLmsBatchesUncached()
    {
        $ArrayResult = [];

        try {
            $sql = "SELECT `id`, `course_name`, `course_code`, `instructor_id`, `course_description`, `course_duration`, `course_fee`, `registration_fee`, `other`, `created_at`, `created_by`, `update_by`, `update_at`, `enroll_key`, `display`, `CertificateImagePath`, `course_img`, `certification`, `mini_description` FROM `course` ORDER BY `id` DESC";
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute();
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($rows as $row) {
                $ArrayResult[$row['course_code']] = $row;
            }
        } catch (PDOException $e) {
            return ["error" => $e->getMessage()];
        }

        return $ArrayResult;
    }


    /**
     * Get student balance.
     *
     * @param string $userName
     * @return array
     */
    public function GetStudentBalance($userName)
    {
        $totalPaymentAmount = $TotalStudentPaymentRecords = $studentBalance = $TotalRegistrationFee = 0;
        $paymentRecords = $this->getStudentPaymentDetails($userName);
        $studentEnrollments = $this->getUserEnrollments($userName);
        $courseList = $this->getLmsBatches();

        if (!empty($studentEnrollments)) {
            foreach ($studentEnrollments as $selectedArray) {
                $totalCourseFee = 0;
                $courseDetails = $courseList[$selectedArray['course_code']];
                $totalCourseFee = $courseDetails['course_fee'] + $courseDetails['registration_fee'];
                $TotalRegistrationFee += $courseDetails['registration_fee'];
                $totalPaymentAmount += $totalCourseFee;
            }
        }

        if (!empty($paymentRecords)) {
            foreach ($paymentRecords as $selectedArray) {
                $paymentRecord = 0;
                $paymentRecord = ($selectedArray['paid_amount'] + $selectedArray['discount_amount']);
                $TotalStudentPaymentRecords += $paymentRecord;
            }
        }

        $studentBalance = $totalPaymentAmount - $TotalStudentPaymentRecords;

        // Construct Result Array
        return [
            'title' => "Student Payment Details",
            'userName' => $userName,
            'totalPaymentAmount' => $totalPaymentAmount,
            'TotalStudentPaymentRecords' => $TotalStudentPaymentRecords,
            'studentBalance' => $studentBalance,
            'TotalRegistrationFee' => $TotalRegistrationFee,
            'paymentRecords' => $paymentRecords,
        ];
    }


    /**
     * Balance for one course. Callers looping over many courses can pass the
     * already-fetched payments, enrollments and course list to skip re-querying them.
     */
    public function GetStudentBalanceCourseCode($userName, $CourseCode, $paymentRecords = null, $studentEnrollments = null, $courseList = null)
    {
        $totalPaymentAmount = $TotalStudentPaymentRecords = $studentBalance = $TotalRegistrationFee = 0;
        $paymentRecords = $paymentRecords ?? $this->getStudentPaymentDetails($userName);
        $studentEnrollments = $studentEnrollments ?? $this->getUserEnrollments($userName);
        $courseList = $courseList ?? $this->getLmsBatches();

        if (!empty($studentEnrollments)) {
            foreach ($studentEnrollments as $selectedArray) {
                if ($selectedArray['course_code'] !== $CourseCode) {
                    continue; // Skip if course code does not match
                }
                $totalCourseFee = 0;
                $courseDetails = $courseList[$selectedArray['course_code']];
                $totalCourseFee = $courseDetails['course_fee'] + $courseDetails['registration_fee'];
                $TotalRegistrationFee += $courseDetails['registration_fee'];
                $totalPaymentAmount += $totalCourseFee;
            }
        }

        if (!empty($paymentRecords)) {
            foreach ($paymentRecords as $selectedArray) {
                if ($selectedArray['course_code'] !== $CourseCode) {
                    continue; // Skip if course code does not match
                }
                $paymentRecord = 0;
                $paymentRecord = ($selectedArray['paid_amount'] + $selectedArray['discount_amount']);
                $TotalStudentPaymentRecords += $paymentRecord;
            }
        }

        $studentBalance = $totalPaymentAmount - $TotalStudentPaymentRecords;

        // Construct Result Array
        return [
            'title' => "Student Payment Details",
            'userName' => $userName,
            'totalPaymentAmount' => $totalPaymentAmount,
            'TotalStudentPaymentRecords' => $TotalStudentPaymentRecords,
            'studentBalance' => $studentBalance,
            'TotalRegistrationFee' => $TotalRegistrationFee,
            'paymentRecords' => $paymentRecords,
        ];
    }


    /**
     * Get user enrollments.
     *
     * @param string $userName
     * @return array
     */
    public function getUserEnrollments($userName)
    {
        return $this->memo("enrollments|$userName", fn() => $this->getUserEnrollmentsUncached($userName));
    }

    private function getUserEnrollmentsUncached($userName)
    {
        $ArrayResult = [];
        try {
            $studentData = $this->GetLmsStudentsByUserName($userName);
            if (!$studentData) return [];
            $studentId = $studentData['student_id'];
            $sql = "SELECT 
    sc.id,
    sc.course_code,
    sc.student_id,
    sc.enrollment_key,
    sc.created_at,
    c.parent_course_id
FROM 
    student_course sc
JOIN 
    course c ON sc.course_code = c.course_code
WHERE 
    sc.student_id LIKE ?
ORDER BY 
    sc.id DESC;
";
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute([$studentId]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($rows as $row) {
                $ArrayResult[] = $row;
            }
        } catch (PDOException $e) {
            return ["error" => $e->getMessage()];
        }

        return $ArrayResult;
    }

    /**
     * Get student payment details.
     *
     * @param string $userName
     * @return array
     */
    public function getStudentPaymentDetails($userName)
    {
        return $this->memo("payments|$userName", fn() => $this->getStudentPaymentDetailsUncached($userName));
    }

    private function getStudentPaymentDetailsUncached($userName)
    {
        $ArrayResult = [];

        try {
            $studentData = $this->GetLmsStudentsByUserName($userName);
            if (!$studentData) return [];
            $studentId = $studentData['student_id'];
            $sql = "SELECT * FROM `student_payment` WHERE `student_id` LIKE ?";
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute([$studentId]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

            foreach ($rows as $row) {
                $ArrayResult[$row['receipt_number']] = $row;
            }
        } catch (PDOException $e) {
            return ["error" => $e->getMessage()];
        }

        return $ArrayResult;
    }

    /**
     * Get student details by username.
     *
     * @param string $userName
     * @return array
     */
    public function GetLmsStudentsByUserName($userName)
    {
        return $this->memo("student|$userName", fn() => $this->GetLmsStudentsByUserNameUncached($userName));
    }

    private function GetLmsStudentsByUserNameUncached($userName)
    {
        $ArrayResult = [];
        try {
            global $link;
            $sql = "SELECT ufd.`id`, ufd.`student_id`, ufd.`username`, ufd.`civil_status`, ufd.`first_name`, ufd.`last_name`, ufd.`gender`, ufd.`address_line_1`, ufd.`address_line_2`, ufd.`city`, ufd.`district`, ufd.`postal_code`, ufd.`telephone_1`, ufd.`telephone_2`, ufd.`nic`, ufd.`e_mail`, ufd.`birth_day`, ufd.`updated_by`, ufd.`updated_at`, ufd.`full_name`, ufd.`name_with_initials`, ufd.`name_on_certificate`, COALESCE(u.status, 'Active') as `status` FROM `user_full_details` ufd LEFT JOIN `users` u ON (u.username = ufd.username OR u.userid = ufd.student_id) WHERE ufd.`username` = ? OR ufd.`student_id` = ? ORDER BY ufd.`id` DESC";
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute([$userName, $userName]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($row) {
                // Return immediately if found
                return $row;
            } else {
                // Fallback for admin or system users not in user_full_details
                $sqlFallback = "SELECT `id`, `userid` as student_id, `username`, `status`, '' as civil_status, `fname` as first_name, `lname` as last_name, '' as gender, '' as address_line_1, '' as address_line_2, '' as city, '' as district, '' as postal_code, `phone` as telephone_1, '' as telephone_2, '' as nic, `email` as e_mail, '' as birth_day, '' as updated_by, `created_at` as updated_at, CONCAT(`fname`, ' ', `lname`) as full_name, '' as name_with_initials, '' as name_on_certificate FROM `users` WHERE `username` = ? OR `userid` = ? ORDER BY `id` DESC";
                $stmtFallback = $this->pdo->prepare($sqlFallback);
                $stmtFallback->execute([$userName, $userName]);
                $fallbackRow = $stmtFallback->fetch(PDO::FETCH_ASSOC);
                if ($fallbackRow) {
                    return $fallbackRow;
                }
            }
        } catch (PDOException $e) {
            return ["error" => $e->getMessage()];
        }

        return null;
    }

    public function GetMediMindProgress($courseCode, $userName) {
        try {
            // 1. Get total tasks
            $stmtTotal = $this->pdo->prepare("
                SELECT 
                    SUM(medicine_count) as total_tasks
                FROM (
                    SELECT 
                        cl.level_id,
                        (SELECT COUNT(*) 
                         FROM medi_mind_level_mediciens lm 
                         INNER JOIN medi_mind_medicines m ON lm.medicine_id = m.id
                         WHERE lm.level_id = cl.level_id) as medicine_count
                    FROM medi_mind_course_levels cl
                    WHERE cl.course_code = ?
                ) level_stats
            ");
            $stmtTotal->execute([$courseCode]);
            $totalTasks = (int)$stmtTotal->fetchColumn();

            // 2. Get student specific stats
            $stmt = $this->pdo->prepare("
                SELECT 
                    COUNT(sa.id) as total_attempts,
                    SUM(CASE WHEN sa.correct_status = 'Correct' THEN 1 ELSE 0 END) as correct_answers,
                    SUM(CASE WHEN sa.correct_status = 'Wrong' THEN 1 ELSE 0 END) as wrong_answers,
                    COUNT(DISTINCT CASE 
                        WHEN sa.correct_status = 'Correct' 
                        AND EXISTS (
                            SELECT 1 
                            FROM medi_mind_course_levels cl2 
                            JOIN medi_mind_level_mediciens lm2 ON cl2.level_id = lm2.level_id 
                            WHERE cl2.course_code = ? 
                            AND lm2.level_id = sa.level_id 
                            AND lm2.medicine_id = sa.medicine_id
                        )
                        THEN CONCAT(sa.level_id, '-', sa.medicine_id)
                        ELSE NULL 
                    END) as unique_correct_tasks
                FROM medi_mind_student_answers sa
                WHERE sa.created_by = ?
                  AND EXISTS (
                      SELECT 1 FROM medi_mind_course_levels cl 
                      WHERE cl.course_code = ? AND cl.level_id = sa.level_id
                  )
            ");
            $stmt->execute([$courseCode, $userName, $courseCode]);
            $stats = $stmt->fetch(PDO::FETCH_ASSOC);

            $correct = (int)($stats['correct_answers'] ?? 0);
            $wrong = (int)($stats['wrong_answers'] ?? 0);
            $balance = ($correct * 10) - ($wrong * 2);
            $progressPercentage = $totalTasks > 0 ? round(($stats['unique_correct_tasks'] / $totalTasks) * 100, 2) : 0;

            return [
                'title' => 'Medi Mind',
                'userName' => $userName,
                'courseCode' => $courseCode,
                'correctCount' => $correct,
                'wrongCount' => $wrong,
                'balance' => $balance,
                'progressPercentage' => $progressPercentage,
                'totalTasks' => $totalTasks,
                'completedTasks' => (int)($stats['unique_correct_tasks'] ?? 0)
            ];
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    /**
     * @param array|null $onlyCourseCodes Lean mode (print-info): keep only enrollments whose batch code or
     *        parent course code is in this list, and compute only the metrics their criteria need.
     *        Eligibility, grade lock and grades use exactly the same logic as the full version.
     */
    public function getUserEnrollmentsFullDetails($userName, $onlyCourseCodes = null)
    {
        $ArrayResult = [];
        $lean = is_array($onlyCourseCodes);
        try {
            $studentData = $this->GetLmsStudentsByUserName($userName);
            if (!$studentData) return [];
            $studentId = $studentData['student_id'];
            $sql = "SELECT 
                    sc.`id`, 
                    sc.`course_code`, 
                    sc.`student_id`, 
                    sc.`enrollment_key`, 
                    sc.`created_at`, 
                    c.`course_name` AS `batch_name`,
                    c.`parent_course_id` AS `parent_course_id`,
                    c.`criteria_list` AS `criteria_list`,
                    c.`course_fee` AS `course_fee`,
                    c.`registration_fee` AS `registration_fee`,
                    c.`course_duration` AS `course_duration`,
                    p.`course_name` AS `parent_course_name`,
                    p.`course_code` AS `parent_course_code`
                FROM 
                    `student_course` AS sc
                INNER JOIN 
                    `course` AS c 
                    ON sc.`course_code` = c.`course_code`
                LEFT JOIN 
                    `parent_main_course` AS p 
                    ON c.`parent_course_id` = p.`id`
                WHERE 
                    sc.`student_id` LIKE ?
                ORDER BY 
                    sc.`id` DESC
        ";
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute([$studentId]);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

            if ($lean) {
                $wanted = array_filter(array_map(fn($c) => strtoupper(trim((string) $c)), $onlyCourseCodes), 'strlen');
                $matched = array_values(array_filter($rows, fn($r) =>
                    in_array(strtoupper((string) $r['course_code']), $wanted, true) ||
                    in_array(strtoupper((string) ($r['parent_course_code'] ?? '')), $wanted, true)
                ));
                // No match: keep every enrollment so the caller's fallback behaves as before
                if (!empty($matched)) $rows = $matched;
            }

            // Criteria ids needed by the kept enrollments (lean mode skips metrics nobody needs)
            $neededCriteria = [];
            foreach ($rows as $r) {
                if (!empty($r['criteria_list'])) {
                    foreach (array_map('trim', explode(',', $r['criteria_list'])) as $cid) $neededCriteria[(int) $cid] = true;
                }
            }
            $needs = fn(array $ids) => !$lean || count(array_intersect_key($neededCriteria, array_flip($ids))) > 0;

            // Course-independent data: fetch once, not once per enrollment
            $hunterProgress = ($rows && $needs([1])) ? $this->HunterProgress($userName) : null;
            $paymentRecords = $rows ? $this->getStudentPaymentDetails($userName) : [];
            $studentEnrollments = $rows ? $this->getUserEnrollments($userName) : [];
            $courseList = $rows ? $this->getLmsBatches() : [];
            $gateSettings = $rows ? $this->getPaymentGateSettings() : null;

            // All criteria used by any enrolled course, in one query (was one query per course)
            $allCriteriaIds = [];
            foreach ($rows as $r) {
                if (!empty($r['criteria_list'])) {
                    foreach (array_map('trim', explode(',', $r['criteria_list'])) as $cid) $allCriteriaIds[$cid] = true;
                }
            }
            $criteriaById = [];
            if (!empty($allCriteriaIds)) {
                $ids = array_keys($allCriteriaIds);
                $placeholders = implode(',', array_fill(0, count($ids), '?'));
                $criteriaStmt = $this->pdo->prepare("SELECT * FROM `cc_criteria_list` WHERE id IN ($placeholders) ORDER BY id");
                $criteriaStmt->execute($ids);
                foreach ($criteriaStmt->fetchAll(PDO::FETCH_ASSOC) as $c) $criteriaById[(string) $c['id']] = $c;
            }

            foreach ($rows as $row) {
                $recoveredPatients = $needs([2, 8]) ? $this->GetRecoveredPatientsByCourse($row['course_code'], $userName) : null;
                $hunterProProgress = $needs([7]) ? $this->getHunterProProgress($row['course_code'], $userName) : null;
                $assignmentGrades = $this->calculateAssignmentsGrades($row['course_code'], $userName);
                $deliveryOrders = $lean ? [] : $this->getRecordByIndexNumberAndCourse($userName, $row['course_code']);
                $certificateRecords = $lean ? [] : $this->certificatePrintStatus->getRecordsByStudentNumberCourseCode($userName, $row['course_code']);
                $studentBalance = $this->GetStudentBalanceCourseCode($userName, $row['course_code'], $paymentRecords, $studentEnrollments, $courseList);
                $mediMindProgress = $needs([9]) ? $this->GetMediMindProgress($row['course_code'], $userName) : null;

                // Append the data to the course details
                $row['ceylon_pharmacy'] = $recoveredPatients;
                $row['pharma_hunter'] = $hunterProgress;
                $row['pharma_hunter_pro'] = $hunterProProgress;
                $row['medi_mind'] = $mediMindProgress;
                $row['assignment_grades'] = $assignmentGrades;
                $row['deliveryOrders'] = $deliveryOrders;
                $row['certificateRecords'] = $certificateRecords;
                $row['studentBalanceDetails'] = $studentBalance;
                $row['studentBalance'] = $studentBalance['studentBalance'];

                $gateEval = $this->paymentGateSettings->evaluateLock($studentBalance['studentBalance'], $gateSettings);
                $row['payment_gate'] = $gateEval;
                $row['is_grade_locked'] = $gateEval['is_locked'];

                // echo "Balance - " . $studentBalance['studentBalance'];

                $criteriaIds = [];

                if (!empty($row['criteria_list'])) {
                    $criteriaIds = array_map('trim', explode(',', $row['criteria_list']));
                }

                if (!empty($criteriaIds)) {
                    // Same rows the old per-course "WHERE id IN (...)" returned: each id once, ordered by id
                    $criteriaList = [];
                    foreach ($criteriaById as $cid => $c) {
                        if (in_array((string) $cid, $criteriaIds, true)) $criteriaList[] = $c; // keys become ints
                    }

                    foreach ($criteriaList as &$criteria) {
                        $criteriaResult = [
                            'completed' => false,
                            'currentValue' => 0,
                            'requiredValue' => (int) ($criteria['moq'] ?? 0)
                        ];

                        switch ((int) $criteria['id']) {
                            case 1: // Pharmer Hunter Game
                                $criteriaResult['currentValue'] = (int) ($row['pharma_hunter']['correctCount'] ?? 0);
                                break;

                            case 2: // Ceylon Pharmacy
                                $criteriaResult['currentValue'] = (int) ($row['ceylon_pharmacy']['recoveredCount'] ?? 0);
                                break;

                            case 3: // Assignment 01
                                $criteriaResult['currentValue'] = isset($row['assignment_grades']['assignments'][0]['grade']) ? (float) $row['assignment_grades']['assignments'][0]['grade'] : 0;
                                break;

                            case 4: // Assignment 02
                                $criteriaResult['currentValue'] = isset($row['assignment_grades']['assignments'][1]['grade']) ? (float) $row['assignment_grades']['assignments'][1]['grade'] : 0;
                                break;

                            case 5: // Assignment 03
                                $criteriaResult['currentValue'] = isset($row['assignment_grades']['assignments'][2]['grade']) ? (float) $row['assignment_grades']['assignments'][2]['grade'] : 0;
                                break;

                            case 6: // Due Payments
                                $criteriaResult['currentValue'] = (float) ($studentBalance['studentBalance']);
                                break;
                            case 7: // Pharmer Hunter Pro
                                $criteriaResult['currentValue'] = (int) ($row['pharma_hunter_pro']['results']['correctCount'] ?? 0);
                                break;
                            case 8: // Ceylon Pharmacy Advanced
                                $criteriaResult['currentValue'] = (int) ($row['ceylon_pharmacy']['results']['correctCount'] ?? 0);
                                break;

                            case 9: // Medi Mind
                                $criteriaResult['currentValue'] = (int) ($row['medi_mind']['progressPercentage'] ?? 0);
                                break;
                        }

                        if ((int) $criteria['id'] === 6) {
                            // For Due Payments, check if balance is zero
                            $criteriaResult['completed'] = ($criteriaResult['currentValue'] <= 0);
                        } else {
                            $criteriaResult['completed'] = ($criteriaResult['currentValue'] >= $criteriaResult['requiredValue']);
                        }

                        $criteria['evaluation'] = $criteriaResult;
                    }
                    unset($criteria); // important to unset reference

                    // 🌟 Now after evaluating all criteria, check eligibility
                    $allCriteriaCompleted = true;
                    $failedCriteriaReasons = [];

                    foreach ($criteriaList as $criteria) {
                        if (empty($criteria['evaluation']['completed']) || $criteria['evaluation']['completed'] !== true) {
                            $allCriteriaCompleted = false;
                            $reason = "Failed criteria ID {$criteria['id']}";
                            if (!empty($criteria['list_name'])) {
                                $reason .= " ({$criteria['list_name']})";
                            }
                            $failedCriteriaReasons[] = $reason;
                        }
                    }

                    $row['certificate_eligibility'] = $allCriteriaCompleted;

                    if (!$allCriteriaCompleted) {
                        $row['certificate_eligibility_reasons'] = $failedCriteriaReasons;
                    }

                    $row['criteria_details'] = $criteriaList;
                } else {
                    $row['criteria_details'] = [];
                    $row['certificate_eligibility'] = false;
                    $row['certificate_eligibility_reasons'] = ["No criteria available"];
                }

                if (!empty($row['is_grade_locked'])) {
                    $row['assignment_grades'] = [
                        'assignments' => [],
                        'average_grade' => '0',
                        'is_locked' => true,
                        'message' => 'Results withheld pending payment clearance'
                    ];
                }

                // Add the updated row to the result array
                $ArrayResult[$row['course_code']] = $row;
            }
        } catch (PDOException $e) {
            return ["error" => $e->getMessage()];
        }

        return $ArrayResult;
    }

    public function getPendingPaymentRequests($userName)
    {
        try {
            $studentData = $this->GetLmsStudentsByUserName($userName);
            $actualStudentId = $studentData ? $studentData['student_id'] : $userName;
            $actualUserName = $studentData ? $studentData['username'] : $userName;

            // First, find if this user has a temp_lms_user ID (which is used as unique_number for initial registration slips)
            $stmtTemp = $this->pdo->prepare("SELECT id FROM temp_lms_user WHERE index_number = :userName OR index_number = :studentId");
            $stmtTemp->execute(['userName' => $actualUserName, 'studentId' => $actualStudentId]);
            $tempId = $stmtTemp->fetchColumn();

            $sql = "SELECT * FROM payment_requests WHERE payment_status = 'Pending' AND (unique_number = :userName OR unique_number = :studentId";
            $params = ['userName' => $actualUserName, 'studentId' => $actualStudentId];

            if ($tempId) {
                $sql .= " OR (unique_number = :tempId AND number_type = 'ref_number')";
                $params['tempId'] = $tempId;
            }
            $sql .= ")";

            $stmt = $this->pdo->prepare($sql);
            $stmt->execute($params);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return [];
        }
    }
}
