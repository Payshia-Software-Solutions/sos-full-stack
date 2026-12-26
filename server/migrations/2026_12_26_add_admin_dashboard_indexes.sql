-- Indexes for the admin dashboard aggregates (models/AdminDashboard.php).
-- Each one covers its query: rows are found by status and the date is read from the index,
-- so the cost follows the number of pending rows, not the size of the table.
-- Plain secondary indexes: no data changes. win_pharma_submission is the largest table (~230k rows),
-- so run this at a quiet time.

ALTER TABLE `win_pharma_submission` ADD INDEX `idx_wps_status_date` (`grade_status`, `date_time`);
ALTER TABLE `temp_lms_user` ADD INDEX `idx_tlu_status_created` (`aprroved_status`, `created_at`);
ALTER TABLE `payment_requests` ADD INDEX `idx_pr_status_created` (`payment_status`, `created_at`);
ALTER TABLE `edit_profile_temp` ADD INDEX `idx_ept_status_updated` (`active_status`, `updated_at`);
ALTER TABLE `delivery_orders` ADD INDEX `idx_do_status_date` (`current_status`, `order_date`);
ALTER TABLE `cc_certificate_order` ADD INDEX `idx_cco_status_created` (`certificate_status`, `created_at`);

-- Monthly collections: a range on paid_date
ALTER TABLE `student_payment` ADD INDEX `idx_sp_paid_date` (`paid_date`, `payment_type`, `paid_amount`);
