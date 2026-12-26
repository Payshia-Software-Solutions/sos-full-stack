<?php
// helpers/KycHelper.php

/**
 * Returns true when the student's identity verification (KYC) is approved.
 *
 * Checks, in order: users.verification_status, the latest
 * student_document_verifications.status, and user_full_details.verification_status.
 * Student numbers are matched with and without slashes (e.g. PA/24/001 and PA24001).
 * Any DB error counts as not verified.
 */
function isStudentKycVerified(PDO $pdo, $studentNumber)
{
    $studentNumber = trim((string) $studentNumber);
    if ($studentNumber === '') {
        return false;
    }

    $approved = ['verified', 'approved'];

    try {
        $identifiers = [$studentNumber];
        $noSlash = str_replace('/', '', $studentNumber);
        if (!empty($noSlash)) $identifiers[] = $noSlash;
        if (preg_match('/^([A-Za-z]+)(\d{2})(\d{3,})$/', $studentNumber, $m)) {
            $identifiers[] = $m[1] . '/' . $m[2] . '/' . $m[3];
        }
        $identifiers = array_values(array_unique(array_filter($identifiers)));
        $placeholders = implode(',', array_fill(0, count($identifiers), '?'));

        // 1. users table
        $stmt = $pdo->prepare("
            SELECT verification_status
            FROM users
            WHERE username IN ($placeholders) OR userid IN ($placeholders)
            LIMIT 1
        ");
        $stmt->execute(array_merge($identifiers, $identifiers));
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row && in_array(strtolower(trim($row['verification_status'] ?? '')), $approved, true)) {
            return true;
        }

        // 2. latest KYC document submission
        $stmt = $pdo->prepare("
            SELECT status
            FROM student_document_verifications
            WHERE student_id IN ($placeholders)
            ORDER BY id DESC LIMIT 1
        ");
        $stmt->execute($identifiers);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row && in_array(strtolower(trim($row['status'] ?? '')), $approved, true)) {
            return true;
        }

        // 3. user_full_details table
        $stmt = $pdo->prepare("
            SELECT verification_status
            FROM user_full_details
            WHERE username IN ($placeholders) OR student_id IN ($placeholders)
            LIMIT 1
        ");
        $stmt->execute(array_merge($identifiers, $identifiers));
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($row && in_array(strtolower(trim($row['verification_status'] ?? '')), $approved, true)) {
            return true;
        }
    } catch (Exception $e) {
        error_log('KYC check failed for ' . $studentNumber . ': ' . $e->getMessage());
    }

    return false;
}
