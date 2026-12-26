<?php
require_once __DIR__ . '/../../helpers/SchemaGuard.php';

class TempLmsUser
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
            $cols = $this->pdo->query("SHOW COLUMNS FROM temp_lms_user")->fetchAll(PDO::FETCH_COLUMN);
            if (!in_array('batch_preference', $cols)) {
                $this->pdo->exec("ALTER TABLE temp_lms_user ADD COLUMN `batch_preference` VARCHAR(255) NULL AFTER `selected_course`");
            }
            if (!in_array('qualification', $cols)) {
                $this->pdo->exec("ALTER TABLE temp_lms_user ADD COLUMN `qualification` VARCHAR(255) NULL AFTER `batch_preference`");
            }
            if (!in_array('payment_slip', $cols)) {
                $this->pdo->exec("ALTER TABLE temp_lms_user ADD COLUMN `payment_slip` TEXT NULL AFTER `qualification`");
            }
        } catch (\Exception $e) {
            // Silently continue
        }
    }

    // Count all users
    public function countUsers()
    {
        $stmt = $this->pdo->query("SELECT COUNT(*) AS user_count FROM temp_lms_user");
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result['user_count'];
    }

    // Get all users
    public function getAllUsers()
    {
        $stmt = $this->pdo->query("SELECT * FROM temp_lms_user");
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    // Get a user by ID
    public function getUserById($id)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM temp_lms_user WHERE id = :id");
        $stmt->execute(['id' => $id]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    /**
     * The course name for the activation SMS of an approved registration: the batch
     * the account was activated in, or else the parent course the student chose.
     * selected_course holds a parent course id, not a batch code.
     */
    public function getActivationCourseName(array $tempUser): string
    {
        $stmt = $this->pdo->prepare("SELECT c.course_name
            FROM user_full_details u
            INNER JOIN student_course sc ON sc.student_id = u.student_id
            INNER JOIN course c ON c.course_code = sc.course_code
            WHERE u.username = ?
            ORDER BY sc.id
            LIMIT 1");
        $stmt->execute([$tempUser['index_number']]);
        $name = $stmt->fetchColumn();
        if ($name) return $name;

        $stmt = $this->pdo->prepare("SELECT course_name FROM parent_main_course WHERE id = ?");
        $stmt->execute([$tempUser['selected_course']]);
        return $stmt->fetchColumn() ?: '';
    }

    // Create a new user
    public function createUser($data)
    {
        $params = [
            'email_address' => $data['email_address'] ?? null,
            'civil_status' => $data['civil_status'] ?? null,
            'first_name' => $data['first_name'] ?? null,
            'last_name' => $data['last_name'] ?? null,
            'password' => $data['password'] ?? null,
            'nic_number' => $data['nic_number'] ?? null,
            'phone_number' => $data['phone_number'] ?? null,
            'whatsapp_number' => $data['whatsapp_number'] ?? null,
            'address_l1' => $data['address_l1'] ?? null,
            'address_l2' => $data['address_l2'] ?? null,
            'city' => $data['city'] ?? null,
            'district' => $data['district'] ?? null,
            'postal_code' => $data['postal_code'] ?? null,
            'paid_amount' => $data['paid_amount'] ?? 0,
            'aprroved_status' => $data['aprroved_status'] ?? 0,
            'created_at' => $data['created_at'] ?? date('Y-m-d H:i:s'),
            'full_name' => $data['full_name'] ?? null,
            'name_with_initials' => $data['name_with_initials'] ?? null,
            'gender' => $data['gender'] ?? null,
            'index_number' => $data['index_number'] ?? null,
            'name_on_certificate' => $data['name_on_certificate'] ?? null,
            'selected_course' => $data['selected_course'] ?? null,
            'batch_preference' => $data['batch_preference'] ?? null,
            'qualification' => $data['qualification'] ?? null,
            'payment_slip' => $data['payment_slip'] ?? null,
        ];

        $sql = "INSERT INTO temp_lms_user (
                    email_address, civil_status, first_name, last_name, password, nic_number, phone_number, 
                    whatsapp_number, address_l1, address_l2, city, district, postal_code, paid_amount, 
                    aprroved_status, created_at, full_name, name_with_initials, gender, index_number, 
                    name_on_certificate, selected_course, batch_preference, qualification, payment_slip
                ) VALUES (
                    :email_address, :civil_status, :first_name, :last_name, :password, :nic_number, :phone_number, 
                    :whatsapp_number, :address_l1, :address_l2, :city, :district, :postal_code, :paid_amount, 
                    :aprroved_status, :created_at, :full_name, :name_with_initials, :gender, :index_number, 
                    :name_on_certificate, :selected_course, :batch_preference, :qualification, :payment_slip
                )";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        // Return the auto-generated ID
        return $this->pdo->lastInsertId();
    }

    // Update a user by ID
    public function updateUser($id, $data)
    {
        $data['id'] = $id;
        
        // Filter input data to match query placeholders exactly
        $allowedKeys = [
            'id', 'email_address', 'civil_status', 'first_name', 'last_name', 'password',
            'nic_number', 'phone_number', 'whatsapp_number', 'address_l1', 'address_l2',
            'city', 'district', 'postal_code', 'paid_amount', 'aprroved_status', 'created_at',
            'full_name', 'name_with_initials', 'gender', 'index_number', 'name_on_certificate',
            'selected_course', 'batch_preference', 'qualification', 'payment_slip'
        ];
        $filteredData = array_intersect_key($data, array_flip($allowedKeys));

        $fields = [];
        foreach ($filteredData as $key => $val) {
            if ($key !== 'id') {
                $fields[] = "`$key` = :$key";
            }
        }
        if (empty($fields)) {
            return;
        }

        $sql = "UPDATE temp_lms_user SET " . implode(', ', $fields) . " WHERE id = :id";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($filteredData);
    }

    public function recordActivation($id, $activatedBy, $activatedAt)
    {
        $sql = "UPDATE temp_lms_user SET 
                    activated_by = :activated_by,
                    activated_at = :activated_at
                WHERE id = :id";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([
            'activated_by' => $activatedBy,
            'activated_at' => $activatedAt,
            'id' => $id
        ]);
        return $stmt->rowCount();
    }

    // Delete a user by ID
    public function deleteUser($id)
    {
        $stmt = $this->pdo->prepare("DELETE FROM temp_lms_user WHERE id = :id");
        $stmt->execute(['id' => $id]);
    }

    // Get users by approval status with pagination, search, and sorting
    public function getUsersByApprovalStatus($status, $limit = 10, $offset = 0, $search = '', $startDate = null, $endDate = null, $withSlips = false)
    {
        $searchParam = "%$search%";
        $whereClauses = ["t.aprroved_status = :status"];
        
        if ($search !== '') {
            $whereClauses[] = "(t.full_name LIKE :search1 OR t.email_address LIKE :search2 OR t.phone_number LIKE :search3 OR t.id LIKE :search4 OR t.index_number LIKE :search5)";
        }
        
        if ($startDate) {
            $whereClauses[] = "DATE(t.created_at) >= :start_date";
        }
        
        if ($endDate) {
            $whereClauses[] = "DATE(t.created_at) <= :end_date";
        }
        
        // Registrations with a payment slip: used for the slip filter and to list them first
        $slipStmt = $this->pdo->prepare("SELECT DISTINCT unique_number FROM payment_requests WHERE number_type = 'ref_number'");
        $slipStmt->execute();
        $slipUsers = $slipStmt->fetchAll(PDO::FETCH_COLUMN);
        
        $slipIds = [];
        foreach ($slipUsers as $uid) {
            if (is_numeric($uid)) {
                $slipIds[] = (int)$uid;
            }
        }

        if ($withSlips) {
            $whereClauses[] = count($slipIds) > 0 ? 't.id IN (' . implode(',', $slipIds) . ')' : '1 = 0';
        }

        $whereString = implode(' AND ', $whereClauses);

        // Get total count for pagination
        $countSql = "
            SELECT COUNT(DISTINCT t.id)
            FROM temp_lms_user t
            WHERE $whereString
        ";
        $countStmt = $this->pdo->prepare($countSql);
        $countStmt->bindValue(':status', $status, PDO::PARAM_STR);
        if ($search !== '') {
            $countStmt->bindValue(':search1', $searchParam, PDO::PARAM_STR);
            $countStmt->bindValue(':search2', $searchParam, PDO::PARAM_STR);
            $countStmt->bindValue(':search3', $searchParam, PDO::PARAM_STR);
            $countStmt->bindValue(':search4', $searchParam, PDO::PARAM_STR);
            $countStmt->bindValue(':search5', $searchParam, PDO::PARAM_STR);
        }
        if ($startDate) {
            $countStmt->bindValue(':start_date', $startDate, PDO::PARAM_STR);
        }
        if ($endDate) {
            $countStmt->bindValue(':end_date', $endDate, PDO::PARAM_STR);
        }
        $countStmt->execute();
        $total = $countStmt->fetchColumn();

        // Optimized sorting without schema changes:
        $orderClause = "t.id DESC";
        if ($status === 'Approved') {
            $orderClause = "t.index_number DESC";
        } elseif (count($slipIds) > 0) {
            $inList = implode(',', $slipIds);
            $orderClause = "t.id IN ($inList) DESC, t.id DESC";
        }

        $sql = "
            SELECT t.*, 
                (SELECT GROUP_CONCAT(p.slip_path SEPARATOR ',') 
                 FROM payment_requests p 
                 WHERE p.unique_number = CAST(t.id AS CHAR) AND p.number_type = 'ref_number'
                ) AS slip_paths,
                (SELECT t2.index_number 
                 FROM temp_lms_user t2 
                 WHERE t2.aprroved_status = 'Approved' 
                   AND t2.id != t.id 
                   AND (t2.email_address = t.email_address OR (t.nic_number IS NOT NULL AND t.nic_number != '' AND t2.nic_number = t.nic_number))
                 LIMIT 1
                ) AS existing_approved_index
            FROM temp_lms_user t
            WHERE $whereString
            ORDER BY $orderClause
            LIMIT :limit OFFSET :offset
        ";
        
        $stmt = $this->pdo->prepare($sql);
        $stmt->bindValue(':status', $status, PDO::PARAM_STR);
        if ($search !== '') {
            $stmt->bindValue(':search1', $searchParam, PDO::PARAM_STR);
            $stmt->bindValue(':search2', $searchParam, PDO::PARAM_STR);
            $stmt->bindValue(':search3', $searchParam, PDO::PARAM_STR);
            $stmt->bindValue(':search4', $searchParam, PDO::PARAM_STR);
            $stmt->bindValue(':search5', $searchParam, PDO::PARAM_STR);
        }
        if ($startDate) {
            $stmt->bindValue(':start_date', $startDate, PDO::PARAM_STR);
        }
        if ($endDate) {
            $stmt->bindValue(':end_date', $endDate, PDO::PARAM_STR);
        }
        $stmt->bindValue(':limit', (int)$limit, PDO::PARAM_INT);
        $stmt->bindValue(':offset', (int)$offset, PDO::PARAM_INT);
        $stmt->execute();
        
        $data = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return [
            'data' => $data,
            'total' => $total
        ];
    }

    // Get users by selected course
    public function getUsersByCourse($course)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM temp_lms_user WHERE selected_course = :course");
        $stmt->execute(['course' => $course]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    // Update user details
    public function updateUserDetails($id, $data)
    {
        $sql = "UPDATE temp_lms_user SET 
                    email_address = :email_address,
                    first_name = :first_name,
                    last_name = :last_name,
                    nic_number = :nic_number,
                    phone_number = :phone_number,
                    whatsapp_number = :whatsapp_number,
                    address_l1 = :address_l1,
                    address_l2 = :address_l2,
                    city = :city,
                    district = :district,
                    full_name = :full_name,
                    name_with_initials = :name_with_initials,
                    name_on_certificate = :name_on_certificate,
                    batch_preference = :batch_preference,
                    qualification = :qualification
                WHERE id = :id";
                
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute([
            'email_address' => $data['email_address'],
            'first_name' => $data['first_name'],
            'last_name' => $data['last_name'],
            'nic_number' => $data['nic_number'],
            'phone_number' => $data['phone_number'],
            'whatsapp_number' => $data['whatsapp_number'],
            'address_l1' => $data['address_l1'],
            'address_l2' => $data['address_l2'] ?? null,
            'city' => $data['city'] ?? null,
            'district' => $data['district'] ?? null,
            'full_name' => $data['full_name'] ?? null,
            'name_with_initials' => $data['name_with_initials'] ?? null,
            'name_on_certificate' => $data['name_on_certificate'] ?? null,
            'batch_preference' => $data['batch_preference'] ?? null,
            'qualification' => $data['qualification'] ?? null,
            'id' => $id
        ]);
        
        return $stmt->rowCount();
    }

    // Reject user
    public function rejectUser($id)
    {
        $sql = "UPDATE temp_lms_user SET aprroved_status = 'Rejected' WHERE id = :id";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute(['id' => $id]);
        return $stmt->rowCount();
    }
    // Activation counts per admin (activated_by), optionally within an activated_at datetime range (Y-m-d H:i:s)
    public function getActivationReport($startDate = null, $endDate = null)
    {
        $where = ["aprroved_status = 'Approved'"];
        $params = [];
        if ($startDate) { $where[] = "activated_at >= :start_date"; $params["start_date"] = $startDate; }
        if ($endDate) { $where[] = "activated_at <= :end_date"; $params["end_date"] = $endDate; }
        $sql = "SELECT COALESCE(NULLIF(TRIM(activated_by), ''), 'Not recorded') AS activated_by,
                       COUNT(*) AS total,
                       MIN(activated_at) AS first_activation,
                       MAX(activated_at) AS last_activation
                FROM temp_lms_user
                WHERE " . implode(" AND ", $where) . "
                GROUP BY 1
                ORDER BY total DESC";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
?>
