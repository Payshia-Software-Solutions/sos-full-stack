<?php
// models/ConvocationRegistration.php

require_once __DIR__ . '/ConvocationAutoMedals.php';

class ConvocationRegistration
{
    private $pdo;

    public function __construct($pdo)
    {
        $this->pdo = $pdo;
    }

    // Get all registrations
    public function getAllRegistrations()
    {
        $sql = "
SELECT 
    cr.*,
    u.full_name,
    -- user_full_details has no `address` column: build it from the address parts
    CONCAT_WS(', ', NULLIF(u.address_line_1, ''), NULLIF(u.address_line_2, ''), NULLIF(u.city, '')) AS address,
    u.telephone_1,
    u.telephone_2,
    u.name_on_certificate,
    u.e_mail,
    p.package_name,
    p.price,
    p.parent_seat_count,
    p.student_seat,
    p.vip_seat,
    p.garland,
    p.scroll,
    p.graduation_cloth,
    p.certificate_file,
    p.photo_package,
    p.video_360,
    p.refreshments,
    p.is_active AS package_is_active,
    GROUP_CONCAT(cmt.name ORDER BY cmt.id SEPARATOR ', ') AS medal_name,
    GROUP_CONCAT(cmt.color ORDER BY cmt.id SEPARATOR ', ') AS medal_color
FROM convocation_registrations cr
LEFT JOIN packages p ON cr.package_id = p.package_id
LEFT JOIN user_full_details u ON cr.student_number = u.username
LEFT JOIN convocation_medal_types cmt ON FIND_IN_SET(cmt.id, cr.medal_type_id)
GROUP BY cr.registration_id;
";

        $stmt = $this->pdo->query($sql);
        return $this->attachCourseMedals($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    // ---------------------------------------------------------------------
    // Per-batch medals (convocation_registration_medals)
    // ---------------------------------------------------------------------

    /**
     * Attach `course_medals` (array of {course_id, course_code, medal_type_id, name, color, source})
     * to one registration row or a list of rows.
     * The medal_type_id 0 override marker is never included. For convocations in `auto`
     * medal mode the calculated auto medals are added (not saved).
     */
    public function attachCourseMedals($rows)
    {
        if (empty($rows)) return $rows;
        $single = isset($rows['registration_id']);
        $list = $single ? [$rows] : $rows;

        $ids = array_values(array_unique(array_filter(array_column($list, 'registration_id'))));
        $byReg = [];
        $overrideBatches = [];
        if (!empty($ids)) {
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $query = function ($withSource) use ($placeholders, $ids) {
                $stmt = $this->pdo->prepare("
                    SELECT crm.registration_id, crm.course_id, crm.course_code, crm.medal_type_id, cmt.name, cmt.color"
                    . ($withSource ? ", crm.source" : ", 'manual' AS source") . "
                    FROM convocation_registration_medals crm
                    LEFT JOIN convocation_medal_types cmt ON cmt.id = crm.medal_type_id
                    WHERE crm.registration_id IN ($placeholders)
                    ORDER BY crm.registration_id, crm.course_code, crm.medal_type_id
                ");
                $stmt->execute($ids);
                return $stmt->fetchAll(PDO::FETCH_ASSOC);
            };
            try {
                try {
                    $medalRows = $query(true);
                } catch (PDOException $e) {
                    // `source` column not migrated yet: every stored medal is manual
                    $medalRows = $query(false);
                }
                foreach ($medalRows as $m) {
                    $rid = $m['registration_id'];
                    if ($m['source'] === 'override') $overrideBatches[$rid][$m['course_code']] = true;
                    // medal_type_id 0 only marks an override with no medal left: not a medal
                    if ((int)$m['medal_type_id'] <= 0) continue;
                    unset($m['registration_id']);
                    $byReg[$rid][] = $m;
                }
            } catch (PDOException $e) {
                // Table not migrated yet: behave as if no per-batch medals exist
                error_log('convocation_registration_medals lookup failed: ' . $e->getMessage());
            }
            $this->addLiveAutoMedals($list, $byReg);
        }

        foreach ($list as &$row) {
            $row['course_medals'] = $byReg[$row['registration_id']] ?? [];
            // Batches changed by hand, including ones left with no medal ("Reset to auto" applies)
            $row['override_batches'] = array_keys($overrideBatches[$row['registration_id']] ?? []);
        }
        unset($row);

        return $single ? $list[0] : $list;
    }

    /** In `auto` medal mode, add the calculated auto medals of each registration's convocation. */
    private function addLiveAutoMedals(array $list, array &$byReg)
    {
        $regsByConv = [];
        foreach ($list as $row) {
            if (!empty($row['convocation_id'])) $regsByConv[(int)$row['convocation_id']][] = (int)$row['registration_id'];
        }
        if (empty($regsByConv)) return;
        try {
            $auto = new ConvocationAutoMedals($this->pdo);
            $types = [];
            foreach ($this->pdo->query("SELECT id, name, color FROM convocation_medal_types")->fetchAll(PDO::FETCH_ASSOC) as $t) {
                $types[(int)$t['id']] = $t;
            }
            foreach ($regsByConv as $convId => $regIds) {
                if ($auto->getMode($convId) !== 'auto') continue;
                foreach ($auto->autoNow($convId, $regIds) as $regId => $byCode) {
                    foreach ($byCode as $code => $a) {
                        foreach ($a['types'] as $t) {
                            $byReg[$regId][] = [
                                'course_id' => $a['course_id'],
                                'course_code' => $code,
                                'medal_type_id' => $t,
                                'name' => $types[$t]['name'] ?? null,
                                'color' => $types[$t]['color'] ?? null,
                                'source' => 'auto',
                            ];
                        }
                    }
                }
            }
        } catch (PDOException $e) {
            // Medal rules not migrated yet: no live auto medals
            error_log('live auto medals failed: ' . $e->getMessage());
        }
    }

    /**
     * Save the medals an admin set by hand for a registration.
     * $courseMedals is the full desired state: list of ['course_id' => .., 'course_code' => .., 'medal_type_id' => ..].
     * $resetToAuto: course codes whose override is dropped so auto medals apply again.
     * Ruled medals unchanged from the auto medals stay auto; changed ones become overrides;
     * unruled ones (merit) are manual (see MedalRules::handEdit).
     * Also keeps convocation_registrations.medal_type_id in sync (union of all medals)
     * so older views/exports continue to work.
     */
    public function saveCourseMedals($registration_id, array $courseMedals, array $resetToAuto = [])
    {
        $registration_id = (int)$registration_id;
        if (!$this->hasMedalSourceColumn()) {
            // Auto medals migration not applied yet: keep the old full-replace save
            return $this->saveCourseMedalsLegacy($registration_id, $courseMedals);
        }
        $stmt = $this->pdo->prepare("SELECT convocation_id, course_id FROM convocation_registrations WHERE registration_id = ?");
        $stmt->execute([$registration_id]);
        $reg = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
        $convId = (int)($reg['convocation_id'] ?? 0);
        $bookingCourseIds = array_values(array_filter(array_map('trim', explode(',', (string)($reg['course_id'] ?? ''))), 'strlen'));

        $auto = new ConvocationAutoMedals($this->pdo);
        $current = $auto->storedRows([$registration_id]);
        $autoNow = $convId ? ($auto->autoNow($convId, [$registration_id])[$registration_id] ?? []) : [];
        $rules = $convId ? $auto->rulesByCourseId($convId) : [];

        $selected = [];
        foreach ($courseMedals as $cm) {
            $courseId = trim((string)($cm['course_id'] ?? ''));
            $courseCode = trim((string)($cm['course_code'] ?? ''));
            $medalId = (int)($cm['medal_type_id'] ?? 0);
            if ($courseId === '' || $courseCode === '' || $medalId <= 0) continue;
            $selected[$courseCode]['course_id'] = $courseId;
            $selected[$courseCode]['types'][] = $medalId;
        }
        $rows = MedalRules::handEdit($selected, $current, $autoNow, $rules, array_map('strval', $resetToAuto), $bookingCourseIds);

        $ownTx = !$this->pdo->inTransaction();
        if ($ownTx) $this->pdo->beginTransaction();
        try {
            $del = $this->pdo->prepare("DELETE FROM convocation_registration_medals WHERE registration_id = ?");
            $del->execute([$registration_id]);

            $ins = $this->pdo->prepare("
                INSERT IGNORE INTO convocation_registration_medals (registration_id, course_id, course_code, medal_type_id, source)
                VALUES (?, ?, ?, ?, ?)
            ");
            foreach ($rows as $r) {
                $ins->execute([$registration_id, $r['course_id'], $r['course_code'], $r['medal_type_id'], $r['source']]);
            }
            $auto->syncUnionColumn([$registration_id]);

            if ($ownTx) $this->pdo->commit();
            return true;
        } catch (Exception $e) {
            if ($ownTx && $this->pdo->inTransaction()) $this->pdo->rollBack();
            throw $e;
        }
    }

    /** True once the auto medals migration added convocation_registration_medals.source. */
    private function hasMedalSourceColumn(): bool
    {
        static $has = null;
        if ($has === null) {
            $has = (bool)$this->pdo->query("SHOW COLUMNS FROM convocation_registration_medals LIKE 'source'")->fetch();
        }
        return $has;
    }

    /** Pre-migration save: replace all medals of the registration (no source column). */
    private function saveCourseMedalsLegacy(int $registration_id, array $courseMedals)
    {
        $ownTx = !$this->pdo->inTransaction();
        if ($ownTx) $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare("DELETE FROM convocation_registration_medals WHERE registration_id = ?")->execute([$registration_id]);
            $ins = $this->pdo->prepare("INSERT IGNORE INTO convocation_registration_medals (registration_id, course_id, course_code, medal_type_id) VALUES (?, ?, ?, ?)");
            $union = [];
            foreach ($courseMedals as $cm) {
                $courseId = trim((string)($cm['course_id'] ?? ''));
                $courseCode = trim((string)($cm['course_code'] ?? ''));
                $medalId = (int)($cm['medal_type_id'] ?? 0);
                if ($courseId === '' || $courseCode === '' || $medalId <= 0) continue;
                $ins->execute([$registration_id, $courseId, $courseCode, $medalId]);
                $union[$medalId] = true;
            }
            $ids = array_keys($union);
            sort($ids);
            $this->pdo->prepare("UPDATE convocation_registrations SET medal_type_id = ? WHERE registration_id = ?")
                ->execute([!empty($ids) ? implode(',', $ids) : null, $registration_id]);
            if ($ownTx) $this->pdo->commit();
            return true;
        } catch (Exception $e) {
            if ($ownTx && $this->pdo->inTransaction()) $this->pdo->rollBack();
            throw $e;
        }
    }

    /**
     * Remove medals belonging to courses no longer in the booking, then resync the union column.
     */
    public function pruneCourseMedals($registration_id, $courseIdsCsv)
    {
        try {
            $keep = array_values(array_filter(array_map('trim', explode(',', (string)$courseIdsCsv)), 'strlen'));
            $sql = "DELETE FROM convocation_registration_medals WHERE registration_id = ?";
            if (!empty($keep)) {
                $sql .= " AND course_id NOT IN (" . implode(',', array_fill(0, count($keep), '?')) . ")";
            }
            $del = $this->pdo->prepare($sql);
            $del->execute(array_merge([(int)$registration_id], $keep));
            if ($del->rowCount() > 0) {
                (new ConvocationAutoMedals($this->pdo))->syncUnionColumn([(int)$registration_id]);
            }
            return true;
        } catch (PDOException $e) {
            error_log('pruneCourseMedals failed: ' . $e->getMessage());
            return false;
        }
    }

    public function getCountsBySessions($ceremonyId)
    {
        $stmt = $this->pdo->prepare("SELECT `session`, COUNT(registration_id) AS `sessionCounts` FROM convocation_registrations WHERE `convocation_id` = ? GROUP BY `session`");
        $stmt->execute([$ceremonyId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function getAdditionalSeatsCountsBySessions($sessionId, $ceremonyId)
    {
        $stmt = $this->pdo->prepare("SELECT SUM(additional_seats) AS `total_additional_seats` FROM convocation_registrations WHERE `session` = ? AND `convocation_id` = ?");
        $stmt->execute([$sessionId, $ceremonyId]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    // Get all registrations for a specific course
    public function getRegistrationByStudentNumber($student_number)
    {
        $stmt = $this->pdo->prepare("
            SELECT cr.*, 
                   GROUP_CONCAT(cmt.name ORDER BY cmt.id SEPARATOR ', ') AS medal_name, 
                   GROUP_CONCAT(cmt.color ORDER BY cmt.id SEPARATOR ', ') AS medal_color
            FROM convocation_registrations cr
            LEFT JOIN convocation_medal_types cmt ON FIND_IN_SET(cmt.id, cr.medal_type_id)
            WHERE cr.student_number = ?
            GROUP BY cr.registration_id
        ");
        $stmt->execute([$student_number]);
        return $this->attachListFinalized($this->attachCourseMedals($stmt->fetchAll(PDO::FETCH_ASSOC)));
    }

    /**
     * Add list_finalized (bool) to each row: true once the row's convocation list is finalized.
     * Reads convocations with SELECT * so it works before the list_finalized_at migration (then false).
     */
    public function attachListFinalized($rows)
    {
        if (empty($rows)) return $rows;
        $ids = array_values(array_unique(array_filter(array_column($rows, 'convocation_id'))));
        $finalized = [];
        if (!empty($ids)) {
            $stmt = $this->pdo->prepare("SELECT * FROM `convocations` WHERE `id` IN (" . implode(',', array_fill(0, count($ids), '?')) . ")");
            $stmt->execute($ids);
            foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $c) $finalized[(string)$c['id']] = !empty($c['list_finalized_at']);
        }
        foreach ($rows as &$r) $r['list_finalized'] = $finalized[(string)($r['convocation_id'] ?? '')] ?? false;
        unset($r);
        return $rows;
    }

    // Get all registrations for a specific course and session
    public function GetCeremonyNumberByStudentNumber($student_number)
    {
        $stmt = $this->pdo->prepare("SELECT ceremony_number FROM convocation_registrations WHERE student_number = ?");
        $stmt->execute([$student_number]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }


    // Create a new registration (reference_number set after insert)
    public function createRegistration($student_number, $course_id, $package_id, $event_id = null, $payment_status = 'pending', $payment_amount = null, $registration_status = 'pending', $hash_value = null, $image_path = null, $additional_seats = null, $session = 1, $convocation_id = null, $refreshment_tokens = 0, $medal_type_id = null, $batch_codes = null)
    {
        // Insert without reference_number initially
        $stmt = $this->pdo->prepare("
            INSERT INTO convocation_registrations (student_number, course_id, batch_codes, package_id, event_id, payment_status, payment_amount, registration_status, hash_value, image_path, additional_seats, session, convocation_id, refreshment_tokens, medal_type_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        $stmt->execute([$student_number, $course_id, $batch_codes, $package_id, $event_id, $payment_status, $payment_amount, $registration_status, $hash_value, $image_path, $additional_seats, $session, $convocation_id, $refreshment_tokens, !empty($medal_type_id) ? (string)$medal_type_id : null]);

        $registration_id = $this->pdo->lastInsertId();

        // Update reference_number to match registration_id
        $stmt = $this->pdo->prepare("
            UPDATE convocation_registrations 
            SET reference_number = ? 
            WHERE registration_id = ?
        ");
        $stmt->execute([$registration_id, $registration_id]);

        return $registration_id;
    }


    // Validate duplicate registration
    public function validateDuplicate($student_number)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM convocation_registrations WHERE student_number = ?");
        $stmt->execute([$student_number]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function checkHashDupplicate($generated_hash)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM convocation_registrations WHERE hash_value = ?");
        $stmt->execute([$generated_hash]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    // Read a single registration by ID
    public function getRegistrationById($registration_id)
    {
        $stmt = $this->pdo->prepare("
            SELECT cr.*, 
                   GROUP_CONCAT(cmt.name ORDER BY cmt.id SEPARATOR ', ') AS medal_name, 
                   GROUP_CONCAT(cmt.color ORDER BY cmt.id SEPARATOR ', ') AS medal_color
            FROM convocation_registrations cr
            LEFT JOIN convocation_medal_types cmt ON FIND_IN_SET(cmt.id, cr.medal_type_id)
            WHERE cr.registration_id = ?
            GROUP BY cr.registration_id
        ");
        $stmt->execute([$registration_id]);
        return $this->attachCourseMedals($stmt->fetch(PDO::FETCH_ASSOC));
    }

    // Read a single registration by reference number (same as ID now)
    public function getRegistrationByReference($reference_number)
    {
        $stmt = $this->pdo->prepare("
            SELECT cr.*, 
                   GROUP_CONCAT(cmt.name ORDER BY cmt.id SEPARATOR ', ') AS medal_name, 
                   GROUP_CONCAT(cmt.color ORDER BY cmt.id SEPARATOR ', ') AS medal_color
            FROM convocation_registrations cr
            LEFT JOIN convocation_medal_types cmt ON FIND_IN_SET(cmt.id, cr.medal_type_id)
            WHERE cr.reference_number = ?
            GROUP BY cr.registration_id
        ");
        $stmt->execute([$reference_number]);
        return $this->attachCourseMedals($stmt->fetch(PDO::FETCH_ASSOC));
    }

    public function getPayableAmount($reference_number)
    {
        $stmt = $this->pdo->prepare("SELECT 
        cr.*, 
        p.package_name, 
        p.price, 
        p.parent_seat_count, 
        p.garland, 
        p.graduation_cloth, 
        p.photo_package, 
        p.is_active, 
        p.created_at AS package_created_at, 
        p.updated_at AS package_updated_at,
        c.parent_seat_price,
        c.refreshment_token_price
    FROM convocation_registrations cr
    LEFT JOIN packages p ON cr.package_id = p.package_id
    LEFT JOIN convocations c ON cr.convocation_id = c.id
    WHERE cr.reference_number = ?");

        $stmt->execute([$reference_number]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$row) {
            return null; // or throw an exception if preferred
        }

        $seatRate = (isset($row['parent_seat_price']) && $row['parent_seat_price'] !== null)
            ? (float)$row['parent_seat_price']
            : (defined('PARENT_SEAT_RATE') ? PARENT_SEAT_RATE : 750);
        $tokenRate = (isset($row['refreshment_token_price']) && $row['refreshment_token_price'] !== null)
            ? (float)$row['refreshment_token_price']
            : 0;

        $dueAmount = (float)$row['price']
            + (((int)($row['additional_seats'] ?? 0)) * $seatRate)
            + (((int)($row['refreshment_tokens'] ?? 0)) * $tokenRate);
        return $dueAmount;
    }

    // Update a registration
    public function updateRegistration($registration_id, $student_number, $course_id, $package_id, $event_id, $payment_status, $payment_amount, $registration_status, $convocation_id, $session, $additional_seats, $refreshment_tokens = 0, $medal_type_id = null)
    {
        $stmt = $this->pdo->prepare("
            UPDATE convocation_registrations 
            SET student_number = ?, course_id = ?, package_id = ?, event_id = ?, payment_status = ?, payment_amount = ?, registration_status = ?, convocation_id = ?, session = ?, additional_seats = ?, refreshment_tokens = ?, medal_type_id = ?
            WHERE registration_id = ?
        ");
        return $stmt->execute([$student_number, $course_id, $package_id, $event_id, $payment_status, $payment_amount, $registration_status, $convocation_id, $session, $additional_seats, $refreshment_tokens, !empty($medal_type_id) ? (string)$medal_type_id : null, $registration_id]);
    }

    // Delete a registration
    public function deleteRegistration($registration_id)
    {
        $stmt = $this->pdo->prepare("DELETE FROM convocation_registrations WHERE registration_id = ?");
        return $stmt->execute([$registration_id]);
    }

    // Update only the registration_status of a registration
    public function updateRegistrationStatus($reference_number, $registration_status)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET registration_status = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([$registration_status, $reference_number]);
    }

    public function updatePayment($reference_number, $payment_status, $payment_amount)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET payment_status = ?, payment_amount = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([$payment_status, $payment_amount, $reference_number]);
    }


    public function updateSession($reference_number, $session)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET session = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([$session, $reference_number]);
    }

    public function updateAdditionalSeats($reference_number, $additional_seats)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET additional_seats = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([$additional_seats, $reference_number]);
    }

    public function updateRefreshmentTokens($reference_number, $refreshment_tokens)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET refreshment_tokens = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([$refreshment_tokens, $reference_number]);
    }

    public function updateMedalType($reference_number, $medal_type_id)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET medal_type_id = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([!empty($medal_type_id) ? (string)$medal_type_id : null, $reference_number]);
    }

    public function updatePackages($reference_number, $package_id)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET package_id = ?
        WHERE reference_number = ?

    ");
        return $stmt->execute([$package_id, $reference_number]);
    }

    public function GetListbyCourseAndSession($courseId, $session)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM convocation_registrations WHERE FIND_IN_SET(?, course_id) AND `session` = ?");
        $stmt->execute([$courseId, $session]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function GetListbyCourse($courseId)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM convocation_registrations WHERE FIND_IN_SET(?, course_id)");
        $stmt->execute([$courseId]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function GetListbySession($session)
    {
        $stmt = $this->pdo->prepare("SELECT * FROM convocation_registrations WHERE `session` = ?");
        $stmt->execute([$session]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function updateCeremonyNumber($reference_number, $ceremony_number)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET ceremony_number = ?, registration_status = 'confirmed'
        WHERE reference_number = ?
    ");
        return $stmt->execute([$ceremony_number, $reference_number]);
    }


    public function updateCertificatePrintStatus($certificate_print_status, $certificate_id, $reference_number)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET certificate_print_status = ?, certificate_id = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([$certificate_print_status, $certificate_id, $reference_number]);
    }

    // Update advanced certificate print status
    public function updateAdvancedCertificatePrintStatus($advanced_print_status, $advancedcertificate_id, $reference_number)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET advanced_print_status = ?, advanced_id = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([$advanced_print_status, $advancedcertificate_id, $reference_number]);
    }

    public function updateCertificatePrintStatusCourier($advanced_print_status, $certificate_id, $reference_number)
    {
        $stmt = $this->pdo->prepare("
        UPDATE `cc_certificate_order`
        SET `certificate_id` = ?, `certificate_status` = ?
        WHERE `id` = ?;
    ");
        return $stmt->execute([$certificate_id, $advanced_print_status, $reference_number]);
    }

    public function updateAdvancedCertificatePrintStatusCourier($advanced_print_status, $certificate_id, $reference_number)
    {
        $stmt = $this->pdo->prepare("
        UPDATE `cc_certificate_order`
        SET `advanced_id` = ?, `advanced_id_status` = ?
        WHERE `id` = ?;
    ");
        return $stmt->execute([$certificate_id, $advanced_print_status, $reference_number]);
    }





    public function updateCourses($reference_number, $course_id)
    {
        $stmt = $this->pdo->prepare("
        UPDATE convocation_registrations 
        SET course_id = ?
        WHERE reference_number = ?
    ");
        return $stmt->execute([$course_id, $reference_number]);
    }
    /**
     * Active bookings of one convocation with the student's latest profile names.
     * One row per booking; skips the medal joins the full list does.
     */
    /** The convocation held last (latest held_on, then highest id), or null if none. */
    public function getLatestConvocationId()
    {
        $id = $this->pdo->query("SELECT id FROM convocations ORDER BY held_on DESC, id DESC LIMIT 1")->fetchColumn();
        return $id === false ? null : (int) $id;
    }

    public function getNamesByConvocationId($convocationId)
    {
        // Two indexed queries joined in PHP, O(bookings + profiles).
        // A SQL join on username cannot use idx_ufd_username: user_full_details.username is
        // latin1 and convocation_registrations.student_number is utf8mb4, so MySQL scanned
        // every profile for every booking and hit max_statement_time.
        $stmt = $this->pdo->prepare("
            SELECT registration_id, reference_number, student_number, convocation_id
            FROM convocation_registrations
            WHERE convocation_id = ?
              AND registration_status NOT IN ('rejected', 'canceled', 'Rejected', 'Canceled')
            ORDER BY student_number
        ");
        $stmt->execute([$convocationId]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        if (!$rows) {
            return [];
        }

        $usernames = array_values(array_unique(array_column($rows, 'student_number')));
        $profiles = [];
        // Bound string values convert to the column's charset, so the username index is used.
        foreach (array_chunk($usernames, 1000) as $chunk) {
            $in = implode(',', array_fill(0, count($chunk), '?'));
            $p = $this->pdo->prepare("
                SELECT id, username, name_on_certificate, name_with_initials, telephone_1
                FROM user_full_details
                WHERE username IN ($in)
            ");
            $p->execute($chunk);
            foreach ($p->fetchAll(PDO::FETCH_ASSOC) as $u) {
                $key = strtoupper($u['username']);
                // Keep the latest profile row per student.
                if (!isset($profiles[$key]) || (int) $u['id'] > (int) $profiles[$key]['id']) {
                    $profiles[$key] = $u;
                }
            }
        }

        foreach ($rows as &$row) {
            $u = $profiles[strtoupper($row['student_number'])] ?? null;
            $row['name_on_certificate'] = $u['name_on_certificate'] ?? null;
            $row['name_with_initials'] = $u['name_with_initials'] ?? null;
            $row['telephone_1'] = $u['telephone_1'] ?? null;
        }
        unset($row);
        return $rows;
    }

    public function getRegistrationsByConvocationId($convocationId)
    {
        $stmt = $this->pdo->prepare("
            SELECT cr.*, u.name_on_certificate, u.name_with_initials, u.telephone_1, 
                   GROUP_CONCAT(cmt.name ORDER BY cmt.id SEPARATOR ', ') AS medal_name, 
                   GROUP_CONCAT(cmt.color ORDER BY cmt.id SEPARATOR ', ') AS medal_color 
            FROM convocation_registrations cr
            LEFT JOIN user_full_details u ON cr.student_number = u.username 
            LEFT JOIN convocation_medal_types cmt ON FIND_IN_SET(cmt.id, cr.medal_type_id)
            WHERE cr.convocation_id = ?
            GROUP BY cr.registration_id
        ");
        $stmt->execute([$convocationId]);
        return $this->attachCourseMedals($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    public function updateDeletedPayment($registration_id, $paymentStatus, $newPaymentAmount){
        $stmt = $this->pdo->prepare("
            UPDATE convocation_registrations 
            SET payment_status = ?, payment_amount = ?
            WHERE registration_id = ?
        ");
        return $stmt->execute([$paymentStatus, $newPaymentAmount, $registration_id]);
    }

    public function getActiveRegistrationByStudentAndConvocation($studentNumber, $convocationId)
    {
        $stmt = $this->pdo->prepare("
            SELECT * FROM convocation_registrations 
            WHERE student_number = ? AND convocation_id = ? AND registration_status NOT IN ('rejected', 'canceled', 'Rejected', 'Canceled')
            LIMIT 1
        ");
        $stmt->execute([$studentNumber, $convocationId]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function getSessionCount($convocationId, $session)
    {
        $stmt = $this->pdo->prepare("
            SELECT COUNT(*) AS total 
            FROM convocation_registrations 
            WHERE convocation_id = ? AND `session` = ? AND registration_status NOT IN ('rejected', 'canceled', 'Rejected', 'Canceled')
        ");
        $stmt->execute([$convocationId, $session]);
        return (int) $stmt->fetchColumn();
    }
}

// End of ConvocationRegistration class
// Note: This class assumes that the PDO connection is passed to it when instantiated.
