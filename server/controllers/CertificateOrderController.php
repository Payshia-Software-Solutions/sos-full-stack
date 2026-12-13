<?php
// controllers/CertificateOrderController.php

require_once './models/CertificateOrder.php';
require_once './helpers/KycHelper.php';
require_once './helpers/CertificateConflictHelper.php';

class CertificateOrderController
{
    private $model;
    private $pdo;
    private $ftpConfig;

    // Extras price list (LKR). Keep in step with the student order page.
    const GARLAND_PRICE = 2000;
    const SCROLL_PRICE = 1000;
    const CERTIFICATE_FILE_PRICE = 750;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
        $this->model = new CertificateOrder($pdo);
        $this->ftpConfig = include('./config/ftp.php');
    }

    private function ensureDirectoryExists($ftp_conn, $dir)
    {
        $parts = explode('/', $dir);
        $path = '';
        foreach ($parts as $part) {
            if (empty($part)) {
                continue;
            }
            $path .= '/' . $part;
            if (!@ftp_chdir($ftp_conn, $path)) {
                if (!ftp_mkdir($ftp_conn, $path)) {
                    throw new Exception("Could not create directory: $path on FTP server.");
                }
            }
        }
    }

    private function uploadPaymentSlipToFTP($file, $studentNumber = '')
    {
        try {
            ini_set('memory_limit', '256M');

            $ftp_server = $this->ftpConfig['ftp_server'];
            $ftp_username = $this->ftpConfig['ftp_username'];
            $ftp_password = $this->ftpConfig['ftp_password'];
            $ftp_target_dir = '/content-provider/uploads/certificate-payment-slips/';

            if (!isset($file) || $file['error'] !== UPLOAD_ERR_OK) {
                throw new Exception("Invalid file upload.");
            }

            // Same rules as convocation slips: 5 MB, real image/PDF only
            if ($file['size'] > 5 * 1024 * 1024) {
                throw new Exception("Payment slip file size exceeds maximum limit of 5MB");
            }
            $extension = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
            if (!in_array($extension, ['jpg', 'jpeg', 'png', 'webp', 'pdf'], true)) {
                throw new Exception("Invalid file extension. Allowed formats: JPG, JPEG, PNG, WEBP, PDF");
            }
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            $mimeType = finfo_file($finfo, $file['tmp_name']);
            finfo_close($finfo);
            if (!in_array($mimeType, ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], true)) {
                throw new Exception("Invalid file type. Only genuine image and PDF files are allowed");
            }
            // Unique name so two students' "slip.jpg" never overwrite each other
            $safeStudent = preg_replace('/[^a-zA-Z0-9_\-]/', '', (string) $studentNumber);
            $fileName = ($safeStudent !== '' ? $safeStudent . '-' : '') . 'certificate-' . uniqid() . '.' . $extension;

            $tempDir = './tmp';
            if (!is_dir($tempDir)) {
                mkdir($tempDir, 0777, true);
            }

            $tempPath = $tempDir . '/' . $fileName;
            if (!move_uploaded_file($file['tmp_name'], $tempPath)) {
                throw new Exception("Failed to move uploaded file to temporary directory.");
            }

            $ftp_conn = ftp_connect($ftp_server);
            if (!$ftp_conn) {
                throw new Exception("Could not connect to FTP server.");
            }

            if (!ftp_login($ftp_conn, $ftp_username, $ftp_password)) {
                ftp_close($ftp_conn);
                throw new Exception("Could not login to FTP server.");
            }

            ftp_pasv($ftp_conn, true);

            $this->ensureDirectoryExists($ftp_conn, $ftp_target_dir);

            $remoteFilePath = $ftp_target_dir . $fileName;
            if (!ftp_put($ftp_conn, $remoteFilePath, $tempPath, FTP_BINARY)) {
                throw new Exception("Failed to upload image to FTP: $remoteFilePath");
            }

            unlink($tempPath);
            ftp_close($ftp_conn);

            return ['status' => 'success', 'message' => 'Image uploaded successfully.', 'path' => $fileName];
        } catch (Exception $e) {
            return ['status' => 'error', 'message' => $e->getMessage()];
        }
    }


    // GET all certificate orders
    public function getOrders()
    {
        $orders = $this->model->getAllOrders();
        echo json_encode($orders);
    }

    // GET all certificate orders by course code
    /**
     * Recompute batch_codes after an order's courses change: batches already saved (or sent in
     * $extraPicks) are kept for courses still on the order; new courses get the student's only batch.
     */
    private function refreshBatchCodes($orderId, array $extraPicks = [])
    {
        try {
            $stmt = $this->pdo->prepare("SELECT created_by, course_code, batch_codes FROM cc_certificate_order WHERE id = ?");
            $stmt->execute([$orderId]);
            $row = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$row) return;
            $picks = array_merge(certificateConflictSplit($row['batch_codes']), $extraPicks);
            $codes = resolveStudentBatchCodes($this->pdo, $row['created_by'], certificateConflictSplit($row['course_code']), $picks);
            if ($codes !== $row['batch_codes']) {
                $this->pdo->prepare("UPDATE cc_certificate_order SET batch_codes = ? WHERE id = ?")->execute([$codes, $orderId]);
            }
        } catch (Exception $e) {
            error_log("refreshBatchCodes(order $orderId) failed: " . $e->getMessage());
        }
    }

    /**
     * Edits must keep the one-certificate-per-course rule. Sends a 409 and returns true when a
     * course on the edited order is already claimed by another booking or order of the student.
     */
    private function rejectCourseConflict($orderId, $studentNumber, array $courseIds)
    {
        $conflict = findCertificateCourseConflict($this->pdo, $studentNumber, $courseIds, ['type' => 'order', 'id' => $orderId]);
        if (!$conflict) return false;
        $where = $conflict['type'] === 'booking' ? "convocation booking #{$conflict['reference']}" : "certificate order #{$conflict['reference']}";
        http_response_code(409);
        echo json_encode(['error' => "{$conflict['course']} is already in {$where} for this student. A certificate can only be issued once per course.", 'conflict' => $conflict]);
        return true;
    }

    public function getDuplicates()
    {
        try {
            $duplicates = findAllCertificateDuplicates($this->pdo);
            echo json_encode([
                'success' => true,
                'total' => count($duplicates),
                'needs_action' => count(array_filter($duplicates, fn($d) => $d['needs_action'])),
                'data' => $duplicates,
            ]);
        } catch (Exception $e) {
            http_response_code(500);
            echo json_encode(['success' => false, 'error' => 'Failed to load duplicates: ' . $e->getMessage()]);
        }
    }

    public function getOrdersByCourseCode($courseCode)
    {
        $orders = $this->model->getOrdersWithCourseCode($courseCode);
        if ($orders) {
            echo json_encode($orders);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'No orders found for this course code']);
        }
    }

    // GET a single certificate order by ID
    public function getOrder($order_id)
    {
        $order = $this->model->getOrderById($order_id);
        if ($order) {
            echo json_encode($order);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'Order not found']);
        }
    }

    // GET a single certificate order by Certificate ID
    public function getOrderByCertificateId($certificate_id)
    {
        $order = $this->model->getOrderByCertificateId($certificate_id);
        if ($order) {
            echo json_encode($order);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'Order not found']);
        }
    }

    // GET all certificate orders by student number
    public function getOrdersByStudentNumber($studentNumber)
    {
        $orders = $this->model->getOrdersByStudentNumber($studentNumber);
        if ($orders) {
            echo json_encode($orders);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'No orders found for this student number']);
        }
    }

    // POST create a new certificate order (no id in input)
    public function createOrder()
    {
        $data = $_POST;

        $requiredFields = [
            'created_by',
            'mobile',
            'address_line1',
            'address_line2',
            'city_id',
            'district',
            'type',
            'package_id',
            'certificate_id'
        ];

        $missingFields = [];

        foreach ($requiredFields as $field) {
            if (!isset($data[$field])) {
                $missingFields[] = $field;
            }
        }

        if (!empty($missingFields)) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing required fields', 'missing_fields' => $missingFields]);
            return;
        }

        // Students must have approved identity verification (KYC) before ordering certificates
        if (!isStudentKycVerified($this->pdo, $data['created_by'])) {
            http_response_code(403);
            echo json_encode([
                'error' => 'Student Document Verification (KYC) must be approved before you can order a certificate. Please complete your identity verification first.'
            ]);
            return;
        }

        // One certificate per course: block courses already booked for convocation or already ordered
        $requestedCourseIds = isset($data['course_id']) && is_array($data['course_id']) ? $data['course_id'] : [];
        if (empty($requestedCourseIds)) {
            http_response_code(400);
            echo json_encode(['error' => 'Select at least one course to order a certificate.']);
            return;
        }

        // One request per student at a time, so a double-submit cannot pass the conflict check twice
        $lockKey = certificateStudentLockKey($data['created_by']);
        if (!certificateAcquireLock($this->pdo, $lockKey)) {
            http_response_code(409);
            echo json_encode(['error' => 'Another request for this student is still being processed. Please wait a moment and try again.']);
            return;
        }
        try {
            $this->createOrderLocked($data, $requestedCourseIds);
        } finally {
            certificateReleaseLock($this->pdo, $lockKey);
        }
    }

    private function createOrderLocked(array $data, array $requestedCourseIds)
    {
        $conflict = findCertificateCourseConflict($this->pdo, $data['created_by'], $requestedCourseIds);
        if ($conflict) {
            $message = $conflict['type'] === 'booking'
                ? "{$conflict['course']} is already included in your convocation booking (Ref #{$conflict['reference']}). The certificate for this course will be issued through convocation, so it cannot be ordered separately."
                : "{$conflict['course']} already has a certificate order (Order #{$conflict['reference']}). A certificate can only be ordered once per course.";
            http_response_code(409);
            echo json_encode(['error' => $message, 'conflict' => $conflict]);
            return;
        }

        $courseIds = isset($data['course_id']) && is_array($data['course_id']) ? $data['course_id'] : [];
        $courseIdsString = implode(',', $courseIds);

        // --- NEW ELIGIBILITY CHECK LOGIC ---
        // Evaluate the criteria for the requested courses
        require_once './models/CertificationCenter/CcEvaluation.php';
        
        // Use the existing PDO instance from the model
        $pdo = (new ReflectionClass($this->model))->getProperty('pdo');
        $pdo->setAccessible(true);
        $db = $pdo->getValue($this->model);
        
        $ccEvaluation = new CcEvaluation($db);
        $studentEvaluations = $ccEvaluation->getUserEnrollmentsFullDetails($data['created_by']);

        $failedCourses = [];
        $failureReasons = [];

        foreach ($courseIds as $requestedCourseCode) {
            // Find evaluation matching either course_code or parent_course_id
            $evalData = null;
            foreach ($studentEvaluations as $code => $eval) {
                if (strval($code) === strval($requestedCourseCode) || (isset($eval['parent_course_id']) && strval($eval['parent_course_id']) === strval($requestedCourseCode))) {
                    $evalData = $eval;
                    break;
                }
            }

            if ($evalData !== null) {
                if (isset($evalData['certificate_eligibility']) && $evalData['certificate_eligibility'] === false) {
                    $failedCourses[] = $requestedCourseCode;
                    // Collect reasons if any exist
                    if (!empty($evalData['certificate_eligibility_reasons'])) {
                        foreach ($evalData['certificate_eligibility_reasons'] as $reason) {
                            $failureReasons[] = "Course {$requestedCourseCode}: {$reason}";
                        }
                    } else {
                        $failureReasons[] = "Course {$requestedCourseCode}: You have not met the required criteria.";
                    }
                }
            } else {
                // Not enrolled or no data found
                $failedCourses[] = $requestedCourseCode;
                $failureReasons[] = "Course {$requestedCourseCode}: Enrollment not found.";
            }
        }

        if (!empty($failedCourses)) {
            http_response_code(400);
            echo json_encode([
                'error' => 'You are not eligible for a certificate in one or more selected courses due to unmet criteria.',
                'reasons' => array_unique($failureReasons)
            ]);
            return;
        }
        // --- END ELIGIBILITY CHECK LOGIC ---

        // Never trust money or status from the browser: price comes from the extras picked,
        // and every new order starts as an active, Pending order with no COD amount.
        $garland = !empty($data['garlent']) ? 1 : 0;
        $scroll = !empty($data['scroll']) ? 1 : 0;
        $certificateFile = !empty($data['certificate_file']) ? 1 : 0;
        $paymentAmount = $garland * self::GARLAND_PRICE + $scroll * self::SCROLL_PRICE + $certificateFile * self::CERTIFICATE_FILE_PRICE;
        if ($paymentAmount > 0 && !(isset($_FILES['payment_slip']) && $_FILES['payment_slip']['error'] === UPLOAD_ERR_OK)) {
            http_response_code(400);
            echo json_encode(['error' => 'Please upload the payment slip for the selected extras.']);
            return;
        }

        // Upload the slip only after every check passed, so refused orders leave no orphan files
        $paymentSlipPath = null;
        if (isset($_FILES['payment_slip']) && $_FILES['payment_slip']['error'] === UPLOAD_ERR_OK) {
            $uploadResult = $this->uploadPaymentSlipToFTP($_FILES['payment_slip'], $data['created_by']);

            if ($uploadResult['status'] === 'error') {
                http_response_code(400);
                echo json_encode(['error' => $uploadResult['message']]);
                return;
            }

            $paymentSlipPath = $uploadResult['path'];
        }

        $order_id = $this->model->createOrder(
            $data['created_by'],
            $courseIdsString,
            $data['mobile'],
            $data['address_line1'],
            $data['address_line2'],
            $data['city_id'],
            $data['district'],
            $data['type'],
            $paymentAmount,
            $data['package_id'],
            $data['certificate_id'],
            'Pending',
            0,
            1,
            $garland,
            $scroll,
            $certificateFile,
            $paymentSlipPath,
            // Which batch each ordered course is for, checked against the student's enrollments
            resolveStudentBatchCodes($this->pdo, $data['created_by'], $courseIds, certificateConflictSplit(is_array($data['batch_codes'] ?? null) ? implode(',', $data['batch_codes']) : ($data['batch_codes'] ?? '')))
        );

        http_response_code(201);
        echo json_encode([
            'reference_number' => $order_id,
            'message' => 'Order created successfully',
        ]);
    }

    // PUT update a certificate order
    public function updateOrder($order_id)
    {
        $data = $_POST;

        if (!isset($data['created_by']) || !isset($data['course_code']) || !isset($data['certificate_id'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing required fields']);
            return;
        }

        if ($this->rejectCourseConflict($order_id, $data['created_by'], certificateConflictSplit(is_array($data['course_code']) ? implode(',', $data['course_code']) : $data['course_code']))) {
            return;
        }

        $paymentSlipPath = null;
        if (isset($_FILES['payment_slip']) && $_FILES['payment_slip']['error'] === UPLOAD_ERR_OK) {
            $uploadResult = $this->uploadPaymentSlipToFTP($_FILES['payment_slip'], $data['created_by']);

            if ($uploadResult['status'] === 'error') {
                http_response_code(400);
                echo json_encode(['error' => $uploadResult['message']]);
                return;
            }

            $paymentSlipPath = $uploadResult['path'];
        }

        $success = $this->model->updateOrder(
            $order_id,
            $data['created_by'],
            $data['course_code'],
            $data['mobile'],
            $data['address_line1'],
            $data['address_line2'],
            $data['city_id'],
            $data['district'],
            $data['type'],
            $data['payment_amount'],
            $data['package_id'],
            $data['certificate_id'],
            $data['certificate_status'],
            $data['cod_amount'] ?? 0,
            $data['is_active'] ?? 1,
            $data['garlent'] ?? 0,
            $data['scroll'] ?? 0,
            $data['certificate_file'] ?? 0,
            $paymentSlipPath
        );

        if ($success) {
            $this->refreshBatchCodes($order_id, certificateConflictSplit(is_array($data['batch_codes'] ?? null) ? implode(',', $data['batch_codes']) : ($data['batch_codes'] ?? '')));
            echo json_encode(['message' => 'Order updated successfully']);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'Order not found or update failed']);
        }
    }

    // DELETE a certificate order
    public function deleteOrder($order_id)
    {
        $success = $this->model->deleteOrder($order_id);
        if ($success) {
            echo json_encode(['message' => 'Order deleted successfully']);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'Order not found or deletion failed']);
        }
    }

    // PUT update courses in a certificate order
    public function updateCourses($orderId)
    {
        $data = json_decode(file_get_contents('php://input'), true);

        if (!isset($data['course_code'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Missing course_code']);
            return;
        }

        if (is_array($data['course_code'])) {
            $courseIds = $data['course_code'];
        } else {
            $courseIds = array_map('trim', explode(',', $data['course_code']));
        }

        $courseIdsString = implode(',', array_filter($courseIds));

        $owner = $this->pdo->prepare("SELECT created_by FROM cc_certificate_order WHERE id = ?");
        $owner->execute([$orderId]);
        $studentNumber = $owner->fetchColumn();
        if ($studentNumber === false) {
            http_response_code(404);
            echo json_encode(['error' => 'Order not found']);
            return;
        }
        if ($this->rejectCourseConflict($orderId, $studentNumber, array_filter($courseIds))) {
            return;
        }

        $success = $this->model->updateCourses($orderId, $courseIdsString);
        if ($success) {
            $this->refreshBatchCodes($orderId, certificateConflictSplit(is_array($data['batch_codes'] ?? null) ? implode(',', $data['batch_codes']) : ($data['batch_codes'] ?? '')));
            echo json_encode(['message' => 'Courses updated successfully']);
        } else {
            http_response_code(404);
            echo json_encode(['error' => 'Order not found or update failed']);
        }
    }

    // PUT update status and courier tracking for a certificate order
    public function updateStatus($orderId)
    {
        $data = json_decode(file_get_contents('php://input'), true);

        if (!isset($data['status']) || empty($data['status'])) {
            http_response_code(400);
            echo json_encode(['error' => 'Status is required']);
            return;
        }

        $status = trim($data['status']);
        $trackingNumber = isset($data['tracking_number']) ? trim($data['tracking_number']) : null;
        $courierService = isset($data['courier_service']) ? trim($data['courier_service']) : null;

        if (strcasecmp($status, 'Dispatched') === 0 && (empty($trackingNumber) || strlen($trackingNumber) === 0)) {
            http_response_code(400);
            echo json_encode(['error' => 'Tracking Number is required when changing status to Dispatched!']);
            return;
        }

        $success = $this->model->updateOrderStatus($orderId, $status, $trackingNumber, $courierService);
        if ($success) {
            echo json_encode(['status' => 'success', 'message' => 'Order status updated successfully']);
        } else {
            http_response_code(500);
            echo json_encode(['error' => 'Failed to update order status']);
        }
    }
}
