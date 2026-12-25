<?php
require_once __DIR__ . '/../../helpers/SchemaGuard.php';

use Carbon\Carbon;

class Course
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        schemaEnsureOnce(__FILE__, 'ensureColumns', fn() => $this->ensureColumns());
    }

    private function ensureColumns()
    {
        try {
            $cols = $this->pdo->query("SHOW COLUMNS FROM course")->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('allowed_schedules', $cols)) {
                $this->pdo->exec("ALTER TABLE course ADD COLUMN `allowed_schedules` TEXT NULL AFTER `criteria_list`");
            }
            if (!in_array('allowed_qualifications', $cols)) {
                $this->pdo->exec("ALTER TABLE course ADD COLUMN `allowed_qualifications` TEXT NULL AFTER `allowed_schedules`");
            }
            // Completion date printed on certificates / transcripts of the batch ({{COMPLETED_DATE}})
            if (!in_array('completion_date', $cols)) {
                $this->pdo->exec("ALTER TABLE course ADD COLUMN `completion_date` DATE NULL AFTER `end_date`");
            }
        } catch (\Exception $e) {
            // Silently continue
        }
    }

    public function getAllRecords()
    {
        $stmt = $this->pdo->query("SELECT * FROM course");
        $courses = [];

        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $courseCode = $row['course_code'];
            $courses[$courseCode] = $row;
        }

        return $courses;
    }

    public function getRecordById($id)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM course WHERE id = :id AND display = 1");
        $stmt->execute(['id' => $id]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function getRecordByParentId($id)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM course WHERE parent_course_id = :parent_course_id");
        $stmt->execute(['parent_course_id' => $id]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function createRecord($data)
    {
        if (!isset($data['created_at'])) {
            $data['created_at'] = date('Y-m-d H:i:s');
        }
        if (!array_key_exists('criteria_list', $data)) {
            $data['criteria_list'] = null;
        }
        if (!array_key_exists('allowed_schedules', $data)) {
            $data['allowed_schedules'] = null;
        }
        if (!array_key_exists('allowed_qualifications', $data)) {
            $data['allowed_qualifications'] = null;
        }

        // Auto-generate course_code if missing or empty
        if (empty($data['course_code'])) {
            $cStmt = $this->pdo->query("SELECT course_code FROM course WHERE course_code LIKE 'CPCC%'");
            $maxNum = 0;
            while ($row = $cStmt->fetch(PDO::FETCH_ASSOC)) {
                if (preg_match('/CPCC(\d+)/i', $row['course_code'], $m)) {
                    $num = (int)$m[1];
                    if ($num > $maxNum) $maxNum = $num;
                }
            }
            $data['course_code'] = 'CPCC' . ($maxNum + 1);
        }

        // If instructor_id is missing, inherit from parent course or fallback to default
        if (empty($data['instructor_id'])) {
            if (!empty($data['parent_course_id'])) {
                $pStmt = $this->pdo->prepare("SELECT instructor_id FROM parent_main_course WHERE id = :pid");
                $pStmt->execute(['pid' => $data['parent_course_id']]);
                $parent = $pStmt->fetch(PDO::FETCH_ASSOC);
                if ($parent && !empty($parent['instructor_id'])) {
                    $data['instructor_id'] = $parent['instructor_id'];
                }
            }
            if (empty($data['instructor_id'])) {
                $data['instructor_id'] = 'Dr. H.M.D.K. FONSEKA';
            }
        }

        $sql = "INSERT INTO course 
                (course_name, parent_course_id, course_code, instructor_id, course_description, course_duration, course_fee, registration_fee, other, created_at, created_by, enroll_key, certification, mini_description, course_img, CertificateImagePath, criteria_list, whatsapp_link, allowed_schedules, allowed_qualifications) 
                VALUES 
                (:course_name, :parent_course_id, :course_code, :instructor_id, :course_description, :course_duration, :course_fee, :registration_fee, :other, :created_at, :created_by, :enroll_key, :certification, :mini_description, :course_img, :CertificateImagePath, :criteria_list, :whatsapp_link, :allowed_schedules, :allowed_qualifications)";

        $stmt = $this->pdo->prepare($sql);
        
        $params = [
            ':course_name' => $data['course_name'] ?? '',
            ':parent_course_id' => !empty($data['parent_course_id']) ? $data['parent_course_id'] : null,
            ':course_code' => $data['course_code'],
            ':instructor_id' => !empty($data['instructor_id']) ? $data['instructor_id'] : 'Dr. H.M.D.K. FONSEKA',
            ':course_description' => $data['course_description'] ?? '',
            ':course_duration' => $data['course_duration'] ?? '',
            ':course_fee' => $data['course_fee'] ?? 0,
            ':registration_fee' => $data['registration_fee'] ?? 0,
            ':other' => $data['other'] ?? '',
            ':created_at' => $data['created_at'],
            ':created_by' => $data['created_by'] ?? 'Admin',
            ':enroll_key' => $data['enroll_key'] ?? '',
            ':certification' => $data['certification'] ?? '',
            ':mini_description' => $data['mini_description'] ?? '',
            ':course_img' => $data['course_img'] ?? '',
            ':CertificateImagePath' => $data['CertificateImagePath'] ?? null,
            ':criteria_list' => $data['criteria_list'] ?? null,
            ':whatsapp_link' => $data['whatsapp_link'] ?? null,
            ':allowed_schedules' => $data['allowed_schedules'] ?? null,
            ':allowed_qualifications' => $data['allowed_qualifications'] ?? null
        ];
        
        $stmt->execute($params);
    }

    public function updateRecord($id, $data)
    {
        if (!isset($data['update_at'])) $data['update_at'] = date('Y-m-d H:i:s');
        if (!array_key_exists('criteria_list', $data)) $data['criteria_list'] = null;
        if (!array_key_exists('other', $data)) $data['other'] = '';
        if (!array_key_exists('update_by', $data)) $data['update_by'] = 'Admin';
        if (!array_key_exists('CertificateImagePath', $data)) $data['CertificateImagePath'] = null;
        if (!array_key_exists('parent_course_id', $data)) $data['parent_course_id'] = null;
        if (!array_key_exists('whatsapp_link', $data)) $data['whatsapp_link'] = null;
        if (!array_key_exists('allowed_schedules', $data)) $data['allowed_schedules'] = null;
        if (!array_key_exists('allowed_qualifications', $data)) $data['allowed_qualifications'] = null;

        if (empty($data['instructor_id'])) {
            $existing = $this->getRecordById($id);
            if ($existing && !empty($existing['instructor_id'])) {
                $data['instructor_id'] = $existing['instructor_id'];
            } elseif (!empty($data['parent_course_id'])) {
                $pStmt = $this->pdo->prepare("SELECT instructor_id FROM parent_main_course WHERE id = :pid");
                $pStmt->execute(['pid' => $data['parent_course_id']]);
                $parent = $pStmt->fetch(PDO::FETCH_ASSOC);
                $data['instructor_id'] = $parent['instructor_id'] ?? 'Dr. H.M.D.K. FONSEKA';
            } else {
                $data['instructor_id'] = 'Dr. H.M.D.K. FONSEKA';
            }
        }

        // completion_date is only changed when the request sends it, so other edit screens keep it
        $hasCompletion = array_key_exists('completion_date', $data);
        $completionSql = $hasCompletion ? ', completion_date = :completion_date' : '';

        $sql = "UPDATE course SET 
                    course_name = :course_name, 
                    parent_course_id = :parent_course_id,
                    course_code = :course_code, 
                    instructor_id = :instructor_id,
                    course_description = :course_description, 
                    course_duration = :course_duration,
                    course_fee = :course_fee, 
                    registration_fee = :registration_fee,
                    other = :other,
                    update_by = :update_by, 
                    update_at = :update_at,
                    enroll_key = :enroll_key,
                    certification = :certification,
                    mini_description = :mini_description,
                    course_img = :course_img,
                    CertificateImagePath = :CertificateImagePath,
                    criteria_list = :criteria_list,
                    whatsapp_link = :whatsapp_link,
                    allowed_schedules = :allowed_schedules,
                    allowed_qualifications = :allowed_qualifications
                    {$completionSql}
                WHERE id = :id";

        $stmt = $this->pdo->prepare($sql);
        
        // Only pass expected params to prevent PDO "Invalid parameter number"
        $params = [
            ':course_name' => $data['course_name'] ?? null,
            ':parent_course_id' => $data['parent_course_id'] ?? null,
            ':course_code' => $data['course_code'] ?? null,
            ':instructor_id' => $data['instructor_id'] ?? null,
            ':course_description' => $data['course_description'] ?? null,
            ':course_duration' => $data['course_duration'] ?? null,
            ':course_fee' => $data['course_fee'] ?? null,
            ':registration_fee' => $data['registration_fee'] ?? null,
            ':other' => $data['other'] ?? null,
            ':update_by' => $data['update_by'] ?? null,
            ':update_at' => $data['update_at'] ?? null,
            ':enroll_key' => $data['enroll_key'] ?? null,
            ':certification' => $data['certification'] ?? null,
            ':mini_description' => $data['mini_description'] ?? null,
            ':course_img' => $data['course_img'] ?? null,
            ':CertificateImagePath' => $data['CertificateImagePath'] ?? null,
            ':criteria_list' => $data['criteria_list'] ?? null,
            ':whatsapp_link' => $data['whatsapp_link'] ?? null,
            ':allowed_schedules' => $data['allowed_schedules'] ?? null,
            ':allowed_qualifications' => $data['allowed_qualifications'] ?? null,
            ':id' => $id
        ];
        if ($hasCompletion) {
            $params[':completion_date'] = !empty($data['completion_date']) ? $data['completion_date'] : null;
        }
        $stmt->execute($params);
    }

    public function deleteRecord($id)
    {
        $stmt = $this->pdo->prepare("UPDATE course SET display = 0 WHERE id = :id");
        $stmt->execute(['id' => $id]);
    }

    public function getRecordByCourseCode($course_code)
    {
        $query = "SELECT * FROM course WHERE course_code = :course_code";
        $stmt = $this->pdo->prepare($query);
        $stmt->execute(['course_code' => $course_code]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($result) {
            error_log("Query successful, found record: " . json_encode($result));
            return [$course_code => $result]; // Keyed by course_code
        } else {
            error_log("Query returned no results for course_code: $course_code");
            return []; // Return empty array if no result
        }
    }
}
