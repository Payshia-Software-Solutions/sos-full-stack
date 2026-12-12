-- Convocation auto medals (docs/superpowers/specs/2026-12-11-convocation-auto-medals-design.md)
-- Run once by hand on each database.

CREATE TABLE IF NOT EXISTS `convocation_medal_rules` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `convocation_id` INT NOT NULL,
    `parent_course_id` INT NOT NULL,
    `medal_type_id` INT NOT NULL,
    `min_percent` DECIMAL(5,2) NOT NULL,
    `max_percent` DECIMAL(5,2) NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY `uq_rule` (`convocation_id`, `parent_course_id`, `medal_type_id`),
    KEY `idx_rule_conv_course` (`convocation_id`, `parent_course_id`)
) ENGINE=InnoDB;

-- generate: medals saved and locked by "Generate medals"; auto: calculated live, not saved
ALTER TABLE `convocations`
    ADD `medal_mode` ENUM('generate','auto') NOT NULL DEFAULT 'generate',
    ADD `medals_generated_at` DATETIME NULL;

-- auto: written by generate; manual: hand-added medal with no rule (merit);
-- override: hand change to a ruled medal (medal_type_id 0 = "no auto medal" marker)
ALTER TABLE `convocation_registration_medals`
    ADD `source` ENUM('auto','manual','override') NOT NULL DEFAULT 'manual';
