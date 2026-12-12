-- Student list cutoff: bookings registered after it go to the bottom of the list, in booking order
ALTER TABLE `convocations` ADD COLUMN `list_cutoff_at` DATETIME NULL DEFAULT NULL;
