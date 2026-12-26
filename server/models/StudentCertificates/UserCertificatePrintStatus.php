<?php

class UserCertificatePrintStatus
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    // Fetch all records
    public function getAllRecords()
    {
        try {
            $stmt = $this->pdo->query("SELECT id, student_number, certificate_id, print_date, print_status, print_by, type, course_code FROM user_certificate_print_status");
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Fetch a record by ID
    public function getRecordById($id)
    {
        try {
            $stmt = $this->pdo->prepare("SELECT id, student_number, certificate_id, print_date, print_status, print_by, type, course_code FROM user_certificate_print_status WHERE id = :id");
            $stmt->execute(['id' => $id]);
            return $stmt->fetch(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Fetch records by Student Number
    public function getRecordsByStudentNumber($studentNumber)
    {
        try {
            $stmt = $this->pdo->prepare("
            SELECT 
                u.id, 
                u.student_number, 
                u.certificate_id, 
                u.print_date, 
                u.print_status, 
                u.print_by, 
                u.type, 
                u.course_code,
                c.parent_course_id
            FROM 
                user_certificate_print_status u
            LEFT JOIN 
                course c ON u.course_code = c.course_code
            WHERE 
                u.student_number = :student_number
        ");
            $stmt->execute(['student_number' => $studentNumber]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Fetch records by Student Number and CourseCode
    public function getRecordsByStudentNumberCourseCode($studentNumber, $courseCode = null)
    {
        // Without a course code: the records of all courses
        try {
            $stmt = $this->pdo->prepare("SELECT id, student_number, certificate_id, print_date, print_status, print_by, type, course_code FROM user_certificate_print_status WHERE student_number = :student_number" . ($courseCode === null ? '' : " AND `course_code` = :course_code"));
            $stmt->execute(['student_number' => $studentNumber] + ($courseCode === null ? [] : ['course_code' => $courseCode]));
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Fetch records by Certificate ID or Numeric ID
    public function getRecordsByCertificateId($certificateId)
    {
        try {
            $numericId = is_numeric($certificateId) ? (int)$certificateId : 0;
            $stmt = $this->pdo->prepare("SELECT id, student_number, certificate_id, print_date, print_status, print_by, type, course_code FROM user_certificate_print_status WHERE certificate_id = :certificate_id OR id = :id");
            $stmt->execute(['certificate_id' => $certificateId, 'id' => $numericId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Insert a new record
    public function createRecord($data)
    {
        try {
            $sql = "INSERT INTO user_certificate_print_status 
                    (student_number, certificate_id, print_date, print_status, print_by, type, course_code) 
                    VALUES 
                    (:student_number, :certificate_id, :print_date, :print_status, :print_by, :type, :course_code)";
            $stmt = $this->pdo->prepare($sql);
            return $stmt->execute($data);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Update an existing record
    public function updateRecord($id, $data)
    {
        try {
            $data['id'] = $id;
            $sql = "UPDATE user_certificate_print_status SET 
                        student_number = :student_number, 
                        certificate_id = :certificate_id, 
                        print_date = :print_date, 
                        print_status = :print_status, 
                        print_by = :print_by, 
                        type = :type, 
                        course_code = :course_code 
                    WHERE id = :id";
            $stmt = $this->pdo->prepare($sql);
            return $stmt->execute($data);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Fetch records (with parent_course_id) for many students in one query
    public function getRecordsByStudentNumbers(array $studentNumbers)
    {
        $studentNumbers = array_values(array_unique(array_filter(array_map('trim', $studentNumbers), 'strlen')));
        if (empty($studentNumbers)) {
            return [];
        }
        try {
            $rows = [];
            foreach (array_chunk($studentNumbers, 500) as $chunk) {
                $placeholders = implode(',', array_fill(0, count($chunk), '?'));
                $stmt = $this->pdo->prepare("
                    SELECT u.id, u.student_number, u.certificate_id, u.print_date, u.print_status,
                           u.print_by, u.type, u.course_code, c.parent_course_id
                    FROM user_certificate_print_status u
                    LEFT JOIN course c ON u.course_code = c.course_code
                    WHERE u.student_number IN ($placeholders)
                ");
                $stmt->execute($chunk);
                $rows = array_merge($rows, $stmt->fetchAll(PDO::FETCH_ASSOC));
            }
            return $rows;
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Mark a certificate as printed (print_date is kept: it is the issue date shown on the certificate)
    public function markPrinted($certificateId, $printBy)
    {
        try {
            $stmt = $this->pdo->prepare("UPDATE user_certificate_print_status SET print_status = '1', print_by = :print_by WHERE certificate_id = :certificate_id");
            $stmt->execute(['print_by' => $printBy, 'certificate_id' => $certificateId]);
            return $stmt->rowCount();
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Mark a transcript as printed for a student + course. Creates the Transcript record (CTR id) if missing.
    public function markTranscriptPrinted($studentNumber, $courseCode, $printBy)
    {
        try {
            // getByStudentNumberCourseCodeAndType returns a list of rows (fetchAll) or ['error' => ...]
            $rows = $this->getByStudentNumberCourseCodeAndType($studentNumber, $courseCode, 'Transcript');
            if (isset($rows['error'])) {
                return ['error' => $rows['error']];
            }
            $existing = is_array($rows) && !empty($rows) ? $rows[0] : null;
            if ($existing) {
                $stmt = $this->pdo->prepare("UPDATE user_certificate_print_status SET print_status = '1', print_by = :print_by WHERE id = :id");
                $stmt->execute(['print_by' => $printBy, 'id' => $existing['id']]);
                return ['certificate_id' => $existing['certificate_id'], 'created' => false];
            }

            require_once __DIR__ . '/../UserCertificatePrintStatusNew.php';
            $newModel = new UserCertificatePrintStatusNew($this->pdo);
            $certificateId = $newModel->createStatus([
                'student_number' => $studentNumber,
                'course_code' => $courseCode,
                'type' => 'Transcript',
                'print_status' => '1',
                'print_by' => $printBy,
            ]);
            return ['certificate_id' => $certificateId, 'created' => true];
        } catch (Exception $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Delete a record
    public function deleteRecord($id)
    {
        try {
            $stmt = $this->pdo->prepare("DELETE FROM user_certificate_print_status WHERE id = :id");
            return $stmt->execute(['id' => $id]);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    // Fetch records by Print Status
    public function getRecordsByPrintStatus($printStatus)
    {
        try {
            $stmt = $this->pdo->prepare("SELECT id, student_number, certificate_id, print_date, print_status, print_by, type, course_code FROM user_certificate_print_status WHERE print_status = :print_status");
            $stmt->execute(['print_status' => $printStatus]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

    public function getByStudentNumberCourseCodeAndType($studentNumber, $courseCode, $type)
    {
        try {
            $stmt = $this->pdo->prepare("
                SELECT 
                    id, 
                    student_number, 
                    certificate_id, 
                    print_date, 
                    print_status, 
                    print_by, 
                    type, 
                    course_code 
                FROM 
                    user_certificate_print_status 
                WHERE 
                    student_number = :student_number 
                    AND course_code = :course_code 
                    AND type = :type
            ");
            $stmt->execute([
                'student_number' => $studentNumber,
                'course_code' => $courseCode,
                'type' => $type
            ]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return ['error' => $e->getMessage()];
        }
    }

}
