<?php
// helpers/CertificateConflictHelper.php

/**
 * One certificate per student per course: a course may be claimed either by a
 * convocation booking or by a certificate order, never both, and never twice.
 *
 * Everything is compared as parent_main_course id. Bookings store parent ids.
 * Certificate orders store either parent ids (student order page) or course codes
 * (older/admin records); codes are resolved to their parent id through the course table.
 * Rejected / cancelled bookings and orders do not count.
 *
 * Returns null when there is no conflict, otherwise
 * ['course' => name, 'type' => 'booking'|'order', 'reference' => ref, 'parent_id' => id].
 */
/**
 * $exclude skips the record being edited: ['type' => 'booking'|'order', 'id' => its id].
 */
function findCertificateCourseConflict(PDO $pdo, $studentNumber, array $requestedIds, ?array $exclude = null)
{
    $requested = certificateConflictToParentIds($pdo, $requestedIds);
    if (empty($requested)) return null;

    // parent id => what already claims it
    $existing = [];

    $bookStmt = $pdo->prepare("
        SELECT registration_id, reference_number, course_id
        FROM convocation_registrations
        WHERE student_number = ?
          AND LOWER(TRIM(COALESCE(registration_status, ''))) NOT IN ('rejected', 'canceled', 'cancelled')
    ");
    $bookStmt->execute([$studentNumber]);
    foreach ($bookStmt->fetchAll(PDO::FETCH_ASSOC) as $b) {
        if ($exclude && $exclude['type'] === 'booking' && (string) $b['registration_id'] === (string) $exclude['id']) continue;
        foreach (certificateConflictSplit($b['course_id']) as $parentId) {
            $existing[$parentId] = $existing[$parentId] ?? ['type' => 'booking', 'reference' => $b['reference_number']];
        }
    }

    $orderStmt = $pdo->prepare("
        SELECT id, course_code
        FROM cc_certificate_order
        WHERE created_by = ?
          AND LOWER(TRIM(COALESCE(certificate_status, ''))) NOT IN ('rejected', 'canceled', 'cancelled')
    ");
    $orderStmt->execute([$studentNumber]);
    foreach ($orderStmt->fetchAll(PDO::FETCH_ASSOC) as $o) {
        if ($exclude && $exclude['type'] === 'order' && (string) $o['id'] === (string) $exclude['id']) continue;
        foreach (certificateConflictToParentIds($pdo, certificateConflictSplit($o['course_code'])) as $parentId) {
            $existing[$parentId] = $existing[$parentId] ?? ['type' => 'order', 'reference' => $o['id']];
        }
    }

    foreach ($requested as $parentId) {
        if (!isset($existing[$parentId])) continue;
        $hit = $existing[$parentId];

        $nameStmt = $pdo->prepare("SELECT course_name FROM parent_main_course WHERE id = ?");
        $nameStmt->execute([$parentId]);
        $courseName = $nameStmt->fetchColumn() ?: "Course {$parentId}";

        return ['course' => $courseName, 'type' => $hit['type'], 'reference' => $hit['reference'], 'parent_id' => $parentId];
    }
    return null;
}

function certificateConflictSplit($value)
{
    return array_values(array_filter(array_map('trim', explode(',', (string) $value)), fn($v) => $v !== ''));
}

/** Map a list of course codes and/or parent ids to unique parent ids. */
function certificateConflictToParentIds(PDO $pdo, array $ids)
{
    $ids = array_values(array_unique(array_filter(array_map(fn($v) => trim((string) $v), $ids), fn($v) => $v !== '')));
    if (empty($ids)) return [];

    $in = implode(',', array_fill(0, count($ids), '?'));
    $stmt = $pdo->prepare("SELECT course_code, parent_course_id FROM course WHERE course_code IN ($in)");
    $stmt->execute($ids);
    $parentByCode = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        if (!empty($row['parent_course_id'])) {
            $parentByCode[$row['course_code']] = (string) $row['parent_course_id'];
        }
    }

    $result = [];
    foreach ($ids as $id) {
        $result[$parentByCode[$id] ?? $id] = true; // not a known course code: already a parent id
    }
    return array_keys($result);
}

/**
 * Every place where one student's certificate for one course is claimed more than once
 * (two bookings, two orders, or a booking and an order). Same rules as
 * findCertificateCourseConflict. Used by the admin duplicates report.
 *
 * needs_action is true while part of the duplicate can still be stopped: some order for
 * that course has not reached Completed / Delivered / Dispatched yet, or the duplicate
 * is two bookings.
 */
function findAllCertificateDuplicates(PDO $pdo)
{
    $parentByCode = [];
    foreach ($pdo->query("SELECT course_code, parent_course_id FROM course WHERE parent_course_id IS NOT NULL AND parent_course_id <> ''") as $r) {
        $parentByCode[$r['course_code']] = (string) $r['parent_course_id'];
    }
    $courseNames = $pdo->query("SELECT id, course_name FROM parent_main_course")->fetchAll(PDO::FETCH_KEY_PAIR);

    $inactive = "NOT IN ('rejected', 'canceled', 'cancelled')";
    $claims = []; // student => parent id => claims

    // Saved batch(es) of one course within a booking/order's batch_codes, or null if none saved
    $batchFor = function ($batchCodes, $parentId) use ($parentByCode) {
        $codes = array_filter(certificateConflictSplit($batchCodes), fn($c) => ($parentByCode[$c] ?? null) === (string) $parentId);
        return $codes ? implode(',', $codes) : null;
    };

    $bookings = $pdo->query("
        SELECT student_number, reference_number, course_id, batch_codes, registration_status, payment_status
        FROM convocation_registrations
        WHERE LOWER(TRIM(COALESCE(registration_status, ''))) $inactive
    ");
    foreach ($bookings as $b) {
        $student = strtoupper(trim($b['student_number']));
        foreach (array_unique(certificateConflictSplit($b['course_id'])) as $parentId) {
            $claims[$student][$parentId][] = [
                'type' => 'booking',
                'reference' => (string) $b['reference_number'],
                'status' => $b['registration_status'],
                'payment_status' => $b['payment_status'],
                'created_at' => null,
                'batch' => $batchFor($b['batch_codes'], $parentId),
            ];
        }
    }

    $orders = $pdo->query("
        SELECT id, created_by, course_code, batch_codes, certificate_status, created_at
        FROM cc_certificate_order
        WHERE LOWER(TRIM(COALESCE(certificate_status, ''))) $inactive
    ");
    foreach ($orders as $o) {
        $student = strtoupper(trim($o['created_by']));
        $parentIds = array_unique(array_map(fn($t) => $parentByCode[$t] ?? $t, certificateConflictSplit($o['course_code'])));
        foreach ($parentIds as $parentId) {
            $claims[$student][$parentId][] = [
                'type' => 'order',
                'reference' => (string) $o['id'],
                'status' => $o['certificate_status'],
                'payment_status' => null,
                'created_at' => $o['created_at'],
                'batch' => $batchFor($o['batch_codes'], $parentId),
            ];
        }
    }

    $finishedOrder = ['completed', 'delivered', 'dispatched'];
    $result = [];
    foreach ($claims as $student => $byCourse) {
        foreach ($byCourse as $parentId => $list) {
            if (count($list) < 2) continue;

            $types = array_count_values(array_column($list, 'type'));
            $kind = isset($types['booking'], $types['order'])
                ? 'booking_order'
                : (isset($types['order']) ? 'order_order' : 'booking_booking');

            $needsAction = $kind === 'booking_booking';
            foreach ($list as $c) {
                if ($c['type'] === 'order' && !in_array(strtolower(trim((string) $c['status'])), $finishedOrder, true)) {
                    $needsAction = true;
                    break;
                }
            }

            $result[] = [
                'student_number' => $student,
                'course_id' => (string) $parentId,
                'course_name' => $courseNames[$parentId] ?? "Course {$parentId}",
                'kind' => $kind,
                'needs_action' => $needsAction,
                'claims' => $list,
            ];
        }
    }

    usort($result, fn($a, $b) => [$b['needs_action'], $a['student_number']] <=> [$a['needs_action'], $b['student_number']]);
    return $result;
}

/**
 * The batch codes (course.course_code) a booking/order is for, worked out on the server from the
 * student's real enrollments, never trusted blindly from the browser.
 *
 * $courseIds: parent course ids and/or batch codes, as sent in course_id.
 * $requestedBatchCodes: the batches the student picked on the page (optional).
 *
 * For each requested course: a picked batch is used if the student is really enrolled in it;
 * otherwise, if the student has exactly one batch of that course, that batch is used.
 * If the student has several batches and none was picked, the course gets no batch (null) so an
 * admin can decide. Returns a comma separated list, or null when nothing could be resolved.
 */
function resolveStudentBatchCodes(PDO $pdo, $studentNumber, array $courseIds, array $requestedBatchCodes = [])
{
    $studentNumber = trim((string) $studentNumber);
    if ($studentNumber === '' || empty($courseIds)) return null;

    $stmt = $pdo->prepare("
        SELECT sc.course_code, c.parent_course_id
        FROM student_course sc
        JOIN course c ON c.course_code = sc.course_code
        WHERE sc.student_id IN (?, (SELECT userid FROM users WHERE username = ? LIMIT 1))
        ORDER BY sc.id
    ");
    $stmt->execute([$studentNumber, $studentNumber]);

    $batchesByParent = []; // parent id => [batch codes]
    $parentByBatch = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $code = trim((string) $row['course_code']);
        $parent = (string) $row['parent_course_id'];
        $batchesByParent[$parent][] = $code;
        $parentByBatch[$code] = $parent;
    }

    $picked = array_map(fn($v) => trim((string) $v), $requestedBatchCodes);
    $result = [];
    foreach ($courseIds as $id) {
        $id = trim((string) $id);
        if ($id === '') continue;

        if (isset($parentByBatch[$id])) { // course_id already holds a batch code
            $result[$id] = true;
            continue;
        }

        $candidates = array_values(array_unique($batchesByParent[$id] ?? []));
        $chosen = array_values(array_intersect($candidates, $picked));
        if (!empty($chosen)) {
            foreach ($chosen as $c) $result[$c] = true;
        } elseif (count($candidates) === 1) {
            $result[$candidates[0]] = true;
        }
    }

    return empty($result) ? null : implode(',', array_keys($result));
}

/**
 * Named DB lock so the conflict check and the insert/update for one key run one request at a time
 * (stops double-submits). Returns false if the lock was not obtained within $timeout seconds.
 */
function certificateAcquireLock(PDO $pdo, $key, $timeout = 10)
{
    $stmt = $pdo->prepare("SELECT GET_LOCK(?, ?)");
    $stmt->execute([substr('sos_' . $key, 0, 64), (int) $timeout]);
    return (int) $stmt->fetchColumn() === 1;
}

function certificateReleaseLock(PDO $pdo, $key)
{
    try {
        $pdo->prepare("SELECT RELEASE_LOCK(?)")->execute([substr('sos_' . $key, 0, 64)]);
    } catch (Exception $e) {
        error_log("certificateReleaseLock($key) failed: " . $e->getMessage());
    }
}

/** Lock key for everything that claims a certificate for one student (bookings and orders). */
function certificateStudentLockKey($studentNumber)
{
    return 'cert_' . md5(strtoupper(trim((string) $studentNumber)));
}