<?php

class PaymentPortalRequest
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    // Fetch all payment requests
    public function getAllRecords()
    {
        $stmt = $this->pdo->query("SELECT * FROM payment_requests");
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    const SORT_COLUMNS = ['id', 'unique_number', 'paid_amount', 'paid_date'];

    /** The WHERE clause and its values for the admin list. Every search word must match. */
    public static function searchConditions(array $input)
    {
        $text = fn($key) => is_string($input[$key] ?? null) ? trim($input[$key]) : '';
        $conditions = [];
        $values = [];
        foreach (['payment_status', 'payment_reson', 'number_type'] as $column) {
            if ($text($column) !== '') {
                $conditions[] = "$column = ?";
                $values[] = $text($column);
            }
        }
        foreach (array_slice(preg_split('/\s+/', $text('search'), -1, PREG_SPLIT_NO_EMPTY), 0, 5) as $word) {
            $conditions[] = '(id LIKE ? OR unique_number LIKE ? OR payment_reson LIKE ?)';
            array_push($values, ...array_fill(0, 3, '%' . addcslashes($word, '\\%_') . '%'));
        }
        return [$conditions ? 'WHERE ' . implode(' AND ', $conditions) : '', $values];
    }

    /** One page of requests, newest first unless a sort is given. A page past the end gives the last page. */
    public function search(array $input)
    {
        [$where, $values] = self::searchConditions($input);
        $size = max(1, min(100, (int) ($input['page_size'] ?? 25)));
        $page = max(1, min(1000000, (int) ($input['page'] ?? 1)));
        $column = in_array($input['sort'] ?? '', self::SORT_COLUMNS, true) ? $input['sort'] : 'id';
        $direction = ($input['direction'] ?? '') === 'asc' ? 'ASC' : 'DESC';
        $order = $column === 'id' ? "id $direction" : "$column $direction, id DESC";

        $run = function ($sql) use ($values) {
            $stmt = $this->pdo->prepare($sql);
            $stmt->execute($values);
            return $stmt;
        };
        $fetch = fn($page) => $run("SELECT * FROM payment_requests $where ORDER BY $order LIMIT $size OFFSET " . ($page - 1) * $size)
            ->fetchAll(PDO::FETCH_ASSOC);

        $rows = $fetch($page);
        $isLastPage = count($rows) < $size && ($rows || $page === 1);
        $total = $isLastPage
            ? ($page - 1) * $size + count($rows)
            : (int) $run("SELECT COUNT(*) FROM payment_requests $where")->fetchColumn();
        if (!$rows && $total > 0) {
            $rows = $fetch((int) ceil($total / $size));
        }
        return ['rows' => $rows, 'total' => $total];
    }

    /** How many requests there are for each status and reason. */
    public function countByStatusAndReason()
    {
        return $this->pdo->query(
            "SELECT payment_status, payment_reson, COUNT(*) AS count FROM payment_requests GROUP BY payment_status, payment_reson"
        )->fetchAll(PDO::FETCH_ASSOC);
    }

    // Fetch a payment request by ID
    public function getRecordById($id)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM payment_requests WHERE id = :id");
        $stmt->execute(['id' => $id]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }


    public function getRecordByUnique($unique_number)
    {
        $stmt = $this->pdo->prepare("
            SELECT p.*, 
                   (SELECT COUNT(*) FROM payment_requests WHERE hash_value = p.hash_value) AS duplicate_count,
                   (SELECT GROUP_CONCAT(DISTINCT unique_number SEPARATOR ', ') FROM payment_requests WHERE hash_value = p.hash_value AND id != p.id) AS duplicate_refs
            FROM payment_requests p 
            WHERE p.unique_number = :unique_number
        ");
        $stmt->execute(['unique_number' => $unique_number]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getPaymentRequestRecordsByReason($unique_number, $reason)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM payment_requests WHERE unique_number = :unique_number AND payment_reson = :reason");
        $stmt->execute(['unique_number' => $unique_number, 'reason' => $reason]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function createRecord($data)
    {
        // Check if 'payment_status' is set in the data array, if not set it to 'Pending'
        if (!isset($data['payment_status'])) {
            $data['payment_status'] = 'Pending';
        }

        // Prepare the INSERT SQL statement
        $sql = "INSERT INTO payment_requests 
                (unique_number, number_type, payment_reson, paid_amount, payment_reference, bank, branch, slip_path, paid_date, created_at, is_active, hash_value, payment_status) 
            VALUES 
                (:unique_number, :number_type, :payment_reson, :paid_amount, :payment_reference, :bank, :branch, :slip_path, :paid_date, :created_at, :is_active, :hash_value, :payment_status)";

        // Prepare and execute the query
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($data);

        // Get the last inserted ID
        $lastInsertId = $this->pdo->lastInsertId();

        // Fetch the inserted record
        $selectSql = "SELECT id, unique_number, number_type, payment_reson, paid_amount, payment_reference, bank, branch, slip_path, paid_date, created_at, is_active, hash_value, payment_status 
                  FROM payment_requests 
                  WHERE id = :id";
        $stmtSelect = $this->pdo->prepare($selectSql);
        $stmtSelect->execute(['id' => $lastInsertId]);

        // Return the inserted record
        return $stmtSelect->fetch(PDO::FETCH_ASSOC);
    }


    public function updateRecord($id, $data)
    {
        // Check if 'payment_status' is set in the data array, if not set it to 'Pending'
        if (!isset($data['payment_status'])) {
            $data['payment_status'] = 'Pending';
        }

        $data['id'] = $id;

        // Prepare the UPDATE SQL statement
        $sql = "UPDATE payment_requests SET 
                unique_number = :unique_number, 
                number_type = :number_type, 
                payment_reson = :payment_reson, 
                paid_amount = :paid_amount, 
                payment_reference = :payment_reference, 
                bank = :bank, 
                branch = :branch, 
                slip_path = :slip_path, 
                paid_date = :paid_date, 
                created_at = :created_at, 
                is_active = :is_active, 
                hash_value = :hash_value, 
                payment_status = :payment_status
            WHERE id = :id";

        // Prepare and execute the query
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($data);

        // Fetch the updated record
        $selectSql = "SELECT id, unique_number, number_type, payment_reson, paid_amount, payment_reference, bank, branch, slip_path, paid_date, created_at, is_active, hash_value, payment_status 
                  FROM payment_requests 
                  WHERE id = :id";
        $stmtSelect = $this->pdo->prepare($selectSql);
        $stmtSelect->execute(['id' => $id]);

        // Return the updated record
        return $stmtSelect->fetch(PDO::FETCH_ASSOC);
    }

    // Update payment status by ID
    public function updatePaymentStatus($id, $status)
    {
        $stmt = $this->pdo->prepare("UPDATE payment_requests SET payment_status = :status WHERE id = :id");
        $stmt->execute(['status' => $status, 'id' => $id]);

        // Fetch the updated record
        $selectSql = "SELECT id, unique_number, number_type, payment_reson, paid_amount, payment_reference, bank, branch, slip_path, paid_date, created_at, is_active, hash_value, payment_status 
                  FROM payment_requests 
                  WHERE id = :id";
        $stmtSelect = $this->pdo->prepare($selectSql);
        $stmtSelect->execute(['id' => $id]);

        // Return the updated record
        return $stmtSelect->fetch(PDO::FETCH_ASSOC);
    }


    // Delete a payment request
    public function deleteRecord($id)
    {
        $stmt = $this->pdo->prepare("DELETE FROM payment_requests WHERE id = :id");
        $stmt->execute(['id' => $id]);
    }

    public function checkHashDupplicate($generated_hash)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM payment_requests WHERE hash_value = ?");
        $stmt->execute([$generated_hash]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getRecordByNumberType($numberType)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM payment_requests WHERE number_type = :number_type");
        $stmt->execute(['number_type' => $numberType]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}
