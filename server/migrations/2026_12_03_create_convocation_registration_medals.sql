CREATE TABLE IF NOT EXISTS `convocation_registration_medals` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `registration_id` INT NOT NULL,
    `course_id` VARCHAR(50) NOT NULL COMMENT 'Course id as stored in convocation_registrations.course_id',
    `course_code` VARCHAR(100) NOT NULL COMMENT 'Batch / enrollment course code',
    `medal_type_id` INT NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_reg_batch_medal` (`registration_id`, `course_code`, `medal_type_id`),
    KEY `idx_registration` (`registration_id`)
) ENGINE=InnoDB;
