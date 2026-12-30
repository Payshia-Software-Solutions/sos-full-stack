-- Give PA32665 (CPCC31) a new certificate ID. CREF5084 was given to two students in the same second on
-- 2026-12-29: PA32096 (row 7172) keeps it, PA32665 (row 7173) gets the next free number.
--
-- Only this one row changes. Older certificates that share an ID are left as they are: they are already printed.
-- Deploy the new UserCertificatePrintStatusNew.php first. Run this whole file in one go: the lock and the
-- variables belong to the connection. A second run changes nothing.
-- Afterwards print the certificate of PA32665 again.

-- The lock createStatus() takes, so no certificate gets the same number meanwhile
SET @locked = GET_LOCK('sos_certificate_id_number', 30);

SET @new_id = (
    SELECT CONCAT('CREF', MAX(CAST(SUBSTRING(certificate_id, 5) AS UNSIGNED)) + 1)
    FROM `user_certificate_print_status`
    WHERE certificate_id REGEXP '^CREF[0-9]+$'
);

-- print_status 0: the certificate with the new ID is not printed yet
UPDATE `user_certificate_print_status`
SET certificate_id = @new_id, print_status = 0
WHERE id = 7173 AND student_number = 'PA32665' AND certificate_id = 'CREF5084' AND @locked = 1;

SELECT RELEASE_LOCK('sos_certificate_id_number');

-- Expected: PA32096 with CREF5084 and PA32665 with the new ID
SELECT id, student_number, certificate_id, course_code, print_date, print_status
FROM `user_certificate_print_status` WHERE id IN (7172, 7173);
