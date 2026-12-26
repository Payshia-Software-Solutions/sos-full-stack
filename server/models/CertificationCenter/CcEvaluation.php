<?php
// models/CertificationCenter/CcEvaluation.php
require './models/Orders/DeliveryOrder.php';
require_once './models/StudentCertificates/UserCertificatePrintStatus.php';
require_once __DIR__ . '/../Settings/PaymentGateSettings.php';
require_once __DIR__ . '/../../helpers/FileCache.php';


class CcEvaluation extends DeliveryOrder
{
    private $pdo;
    protected $lastError;
    /** Seconds. The sizes of the games change only when staff edit them. */
    const GAME_TOTALS_TTL = 600;
    private $certificatePrintStatus;
    private $paymentGateSettings;

    /**
     * Per-request cache. Each lookup reads all courses of the student in one query, so the number of
     * queries does not grow with the number of courses. An instance lives for one API request only.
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

    /** Course codes are compared like MySQL does: without case and trailing spaces. */
    private static function courseKey($courseCode)
    {
        return strtoupper(rtrim((string)$courseCode));
    }

    /** Rows of all courses => course key => rows */
    private static function groupByCourse(array $rows)
    {
        $groups = [];
        foreach ($rows as $row) $groups[self::courseKey($row['course_code'])][] = $row;
        return $groups;
    }

    /** Sizes of the games, the same for every student: medicines, attempts, and medicines or tasks per course. */
    private function gameTotals()
    {
        return $this->memo('gameTotals', function () {
            $key = implode('|', ['game-totals-v1', $_ENV['DB_HOST'] ?? '', $_ENV['DB_DATABASE'] ?? '']);
            return (new FileCache())->remember($key, self::GAME_TOTALS_TTL, function () {
                $totals = ['hunter' => 0, 'attempts' => 0, 'hunterPro' => [], 'mediMind' => []];
                $rows = $this->pdo->query("
                    SELECT 'hunter' AS game, '' AS code, COUNT(*) AS total FROM `hunter_medicine` WHERE `active_status` NOT LIKE 'Deleted'
                    UNION ALL
                    SELECT 'attempts', '', (SELECT `value` FROM `settings` WHERE `setting` = 'HunterProAttempt' LIMIT 1)
                    UNION ALL
                    SELECT 'hunterPro', CONVERT(`CourseCode` USING utf8mb4), COUNT(*) FROM `hp_course_medicine` WHERE `status` = 'Active' GROUP BY `CourseCode`
                    UNION ALL
                    SELECT 'mediMind', CONVERT(cl.course_code USING utf8mb4), COUNT(*)
                    FROM medi_mind_course_levels cl
                    INNER JOIN medi_mind_level_mediciens lm ON lm.level_id = cl.level_id
                    INNER JOIN medi_mind_medicines m ON m.id = lm.medicine_id
                    GROUP BY cl.course_code
                ")->fetchAll(PDO::FETCH_ASSOC);
                foreach ($rows as $row) {
                    if ($row['code'] === '') $totals[$row['game']] = (int)$row['total'];
                    else $totals[$row['game']][self::courseKey($row['code'])] = (int)$row['total'];
                }
                return $totals;
            });
        });
    }

    public function GetRecoveredPatientsByCourse($CourseCode, $loggedUser)
    {
        $recovered = $this->memo("recovered|$loggedUser", function () use ($loggedUser) {
            $stmt = $this->pdo->prepare("
                SELECT ccc.`CourseCode` AS course_code, COUNT(*) AS total
                FROM `care_start` cs
                JOIN `care_center_course` ccc ON ccc.`prescription_id` = cs.`PresCode`
                WHERE cs.`student_id` = ? AND cs.`patient_status` = 'Recovered' AND ccc.`status` = 'Active'
                GROUP BY ccc.`CourseCode`
            ");
            $stmt->execute([$loggedUser]);
            return self::groupByCourse($stmt->fetchAll(PDO::FETCH_ASSOC));
        });

        return [
            'title' => "Ceylon Pharmacy",
            'userName' => $loggedUser,
            "recoveredCount" => (int)array_sum(array_column($recovered[self::courseKey($CourseCode)] ?? [], 'total'))
        ];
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
        $medicineCount = $this->gameTotals()['hunter'];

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
    /** Answers of a student: medicine => answer status => count */
    private function hunterProAnswers($indexNumber)
    {
        return $this->memo("hpAnswers|$indexNumber", function () use ($indexNumber) {
            $stmt = $this->pdo->prepare("
                SELECT `medicine_id`, `answer_status`, COUNT(*) AS total
                FROM `hp_save_answer`
                WHERE `index_number` = ?
                GROUP BY `medicine_id`, `answer_status`
            ");
            $stmt->execute([$indexNumber]);
            $answers = [];
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
                $answers[(string)$row['medicine_id']][(string)$row['answer_status']] = (int)$row['total'];
            }
            return $answers;
        });
    }

    // Calculate Hunter Pro progress
    public function getHunterProProgress($courseCode, $indexNumber)
    {
        try {
            $medicineCount = $this->gameTotals()['hunterPro'][self::courseKey($courseCode)] ?? 0;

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

            $attemptsPerMedicine = $this->gameTotals()['attempts'];
            $correctAttempts = $totalCoin = $totalGem = 0;
            foreach ($this->hunterProAnswers($indexNumber) as $counts) {
                $correct = $counts['Correct'] ?? 0;
                $incorrect = $counts['In-Correct'] ?? 0;
                $correctAttempts += $correct;
                // Each wrong answer turns the gem of one correct answer into a coin
                $totalCoin += min($correct, $incorrect);
                $totalGem += max(0, $correct - $incorrect);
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


    /** Assignments of a course: assignment id => row */
    private function assignmentsOfCourse($course_code)
    {
        $courses = $this->memo('assignments', fn() => self::groupByCourse(
            $this->pdo->query("SELECT `assignment_id`, `assignment_name`, `course_code` FROM `assignment`")->fetchAll(PDO::FETCH_ASSOC)
        ));
        return array_column($courses[self::courseKey($course_code)] ?? [], null, 'assignment_id');
    }

    /** Assignment id => grade. With several submissions, the last one counts. */
    private function gradesOfStudent($student_id)
    {
        return $this->memo("grades|$student_id", function () use ($student_id) {
            $stmt = $this->pdo->prepare("SELECT `assignment_id`, `grade` FROM `assignment_submittion` WHERE `created_by` = ? ORDER BY `id`");
            $stmt->execute([$student_id]);
            return array_column($stmt->fetchAll(PDO::FETCH_ASSOC), 'grade', 'assignment_id');
        });
    }

    /**
     * Calculate grading information for a course and student.
     */
    public function calculateAssignmentsGrades($course_code, $student_id)
    {
        $assignments = $this->assignmentsOfCourse($course_code);
        $grades = $this->gradesOfStudent($student_id);

        $totalGrade = 0;
        $result = [];

        foreach ($assignments as $assignment) {
            $gradeValue = (float) ($grades[$assignment['assignment_id']] ?? 0);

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

        if (!empty($studentEnrollments)) {
            foreach ($studentEnrollments as $selectedArray) {
                $totalCourseFee = $selectedArray['course_fee'] + $selectedArray['registration_fee'];
                $TotalRegistrationFee += $selectedArray['registration_fee'];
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
     * already-fetched payments and enrollments to skip re-querying them.
     */
    public function GetStudentBalanceCourseCode($userName, $CourseCode, $paymentRecords = null, $studentEnrollments = null)
    {
        $totalPaymentAmount = $TotalStudentPaymentRecords = $studentBalance = $TotalRegistrationFee = 0;
        $paymentRecords = $paymentRecords ?? $this->getStudentPaymentDetails($userName);
        $studentEnrollments = $studentEnrollments ?? $this->getUserEnrollments($userName);

        if (!empty($studentEnrollments)) {
            foreach ($studentEnrollments as $selectedArray) {
                if ($selectedArray['course_code'] !== $CourseCode) {
                    continue; // Skip if course code does not match
                }
                $totalCourseFee = $selectedArray['course_fee'] + $selectedArray['registration_fee'];
                $TotalRegistrationFee += $selectedArray['registration_fee'];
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


    /** The courses of a student with their batch, fees and criteria. The newest is first. */
    private function enrollmentRows($userName)
    {
        return $this->memo("enrollments|$userName", function () use ($userName) {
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
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        });
    }

    /**
     * Get user enrollments.
     *
     * @param string $userName
     * @return array
     */
    public function getUserEnrollments($userName)
    {
        try {
            return $this->enrollmentRows($userName);
        } catch (PDOException $e) {
            return ["error" => $e->getMessage()];
        }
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
            $totalTasks = $this->gameTotals()['mediMind'][self::courseKey($courseCode)] ?? 0;

            // The student's answers are added up once per task, then shared out to the courses that have the level
            $courses = $this->memo("mediMind|$userName", function () use ($userName) {
                $stmt = $this->pdo->prepare("
                    SELECT c.course_code, SUM(a.correct_answers) AS correct_answers, SUM(a.wrong_answers) AS wrong_answers,
                           COUNT(CASE WHEN a.correct_answers > 0 THEN t.level_id END) AS unique_correct_tasks
                    FROM (
                        SELECT level_id, medicine_id,
                               SUM(CASE WHEN correct_status = 'Correct' THEN 1 ELSE 0 END) AS correct_answers,
                               SUM(CASE WHEN correct_status = 'Wrong' THEN 1 ELSE 0 END) AS wrong_answers
                        FROM medi_mind_student_answers WHERE created_by = ? GROUP BY level_id, medicine_id
                    ) a
                    JOIN (SELECT DISTINCT course_code, level_id FROM medi_mind_course_levels) c ON c.level_id = a.level_id
                    LEFT JOIN (SELECT DISTINCT level_id, medicine_id FROM medi_mind_level_mediciens) t
                        ON t.level_id = a.level_id AND t.medicine_id = a.medicine_id
                    GROUP BY c.course_code
                ");
                $stmt->execute([$userName]);
                return self::groupByCourse($stmt->fetchAll(PDO::FETCH_ASSOC));
            });
            $stats = $courses[self::courseKey($courseCode)][0] ?? [];

            $correct = (int)($stats['correct_answers'] ?? 0);
            $wrong = (int)($stats['wrong_answers'] ?? 0);
            $balance = ($correct * 10) - ($wrong * 2);
            $progressPercentage = $totalTasks > 0 ? round((($stats['unique_correct_tasks'] ?? 0) / $totalTasks) * 100, 2) : 0;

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
            $rows = $this->enrollmentRows($userName);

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
            $deliveryOrders = $rows && !$lean ? self::groupByCourse($this->getRecordByIndexNumberAndCourse($userName)) : [];
            $certificateRecords = $rows && !$lean ? $this->certificatePrintStatus->getRecordsByStudentNumberCourseCode($userName) : [];
            if (!isset($certificateRecords['error'])) $certificateRecords = self::groupByCourse($certificateRecords);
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
                $courseKey = self::courseKey($row['course_code']);
                $studentBalance = $this->GetStudentBalanceCourseCode($userName, $row['course_code'], $paymentRecords, $studentEnrollments);
                $mediMindProgress = $needs([9]) ? $this->GetMediMindProgress($row['course_code'], $userName) : null;

                // Append the data to the course details
                $row['ceylon_pharmacy'] = $recoveredPatients;
                $row['pharma_hunter'] = $hunterProgress;
                $row['pharma_hunter_pro'] = $hunterProProgress;
                $row['medi_mind'] = $mediMindProgress;
                $row['assignment_grades'] = $assignmentGrades;
                $row['deliveryOrders'] = $deliveryOrders[$courseKey] ?? [];
                $row['certificateRecords'] = isset($certificateRecords['error']) ? $certificateRecords : ($certificateRecords[$courseKey] ?? []);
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

            // The slip of the registration has the id of the temp_lms_user row as its number
            $stmt = $this->pdo->prepare("
                SELECT * FROM payment_requests WHERE payment_status = 'Pending' AND (
                    unique_number IN (?, ?)
                    OR (number_type = 'ref_number' AND unique_number = (
                        SELECT CONVERT(id USING utf8mb4) FROM temp_lms_user WHERE index_number IN (?, ?) LIMIT 1
                    ))
                )");
            $stmt->execute([$actualUserName, $actualStudentId, $actualUserName, $actualStudentId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return [];
        }
    }
}
