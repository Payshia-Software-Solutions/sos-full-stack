-- Convocation list finalize: when set, students see ceremony numbers and confirmed bookings
ALTER TABLE `convocations` ADD COLUMN `list_finalized_at` DATETIME NULL DEFAULT NULL;
