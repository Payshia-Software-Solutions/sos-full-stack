-- Digital Pharmacy: the 3D game. It has its own tables and does not read or write any care_* table of Ceylon Pharmacy.
-- Only creates new tables, so nothing that exists changes. Run it once: the first patient is added at the end.

CREATE TABLE `dp_medicines` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `strength` VARCHAR(50) NOT NULL,
  `form` VARCHAR(30) NOT NULL,
  `unit_price` INT UNSIGNED NOT NULL COMMENT 'LKR for one tablet, capsule or bottle',
  `color` CHAR(7) NOT NULL DEFAULT '#2b8576' COMMENT 'Colour of the pack on the shelf',
  `rack` VARCHAR(20) NOT NULL DEFAULT 'other' COMMENT 'antibiotic, pain, allergy, stomach or chronic. Anything else goes on a rack named Other',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `dp_cases` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `patient_name` VARCHAR(100) NOT NULL,
  `patient_name_si` VARCHAR(100) NOT NULL DEFAULT '' COMMENT 'Sinhala. Empty: the English text is shown',
  `age` TINYINT UNSIGNED NOT NULL,
  `gender` ENUM('male','female') NOT NULL,
  `greeting` VARCHAR(500) NOT NULL COMMENT 'What the patient says at the counter',
  `greeting_si` VARCHAR(500) NOT NULL DEFAULT '' COMMENT 'Sinhala. Empty: the English text is shown',
  `doctor_name` VARCHAR(100) NOT NULL,
  `time_limit_sec` INT UNSIGNED NOT NULL DEFAULT 900,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `dp_case_items` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `case_id` INT UNSIGNED NOT NULL,
  `medicine_id` INT UNSIGNED NOT NULL,
  `rx_line` VARCHAR(255) NOT NULL COMMENT 'The line as the doctor wrote it',
  `quantity` INT UNSIGNED NOT NULL,
  `morning` DECIMAL(4,1) NOT NULL DEFAULT 0,
  `afternoon` DECIMAL(4,1) NOT NULL DEFAULT 0,
  `evening` DECIMAL(4,1) NOT NULL DEFAULT 0,
  `night` DECIMAL(4,1) NOT NULL DEFAULT 0,
  `meal` ENUM('before','with','after','any') NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_dp_items_case` (`case_id`),
  CONSTRAINT `fk_dp_items_case` FOREIGN KEY (`case_id`) REFERENCES `dp_cases` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_dp_items_medicine` FOREIGN KEY (`medicine_id`) REFERENCES `dp_medicines` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `dp_questions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `case_id` INT UNSIGNED NOT NULL,
  `question` VARCHAR(500) NOT NULL COMMENT 'What the patient asks',
  `question_si` VARCHAR(500) NOT NULL DEFAULT '' COMMENT 'Sinhala. Empty: the English text is shown',
  PRIMARY KEY (`id`),
  KEY `idx_dp_questions_case` (`case_id`),
  CONSTRAINT `fk_dp_questions_case` FOREIGN KEY (`case_id`) REFERENCES `dp_cases` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `dp_question_options` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `question_id` INT UNSIGNED NOT NULL,
  `answer` VARCHAR(500) NOT NULL,
  `answer_si` VARCHAR(500) NOT NULL DEFAULT '' COMMENT 'Sinhala. Empty: the English text is shown',
  `is_correct` TINYINT(1) NOT NULL DEFAULT 0,
  `reply` VARCHAR(500) NOT NULL COMMENT 'What the patient says back',
  `reply_si` VARCHAR(500) NOT NULL DEFAULT '' COMMENT 'Sinhala. Empty: the English text is shown',
  PRIMARY KEY (`id`),
  KEY `idx_dp_options_question` (`question_id`),
  CONSTRAINT `fk_dp_options_question` FOREIGN KEY (`question_id`) REFERENCES `dp_questions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `dp_sessions` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `token` CHAR(32) NOT NULL,
  `student_number` VARCHAR(50) NOT NULL,
  `case_id` INT UNSIGNED NOT NULL,
  `step` ENUM('pick','label','counsel','bill','pay','change','card','done') NOT NULL DEFAULT 'pick',
  `status` ENUM('active','completed','lost') NOT NULL DEFAULT 'active',
  `mistakes` INT UNSIGNED NOT NULL DEFAULT 0,
  `started_at` DATETIME NOT NULL,
  `expires_at` DATETIME NOT NULL,
  `finished_at` DATETIME DEFAULT NULL,
  `last_action_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_dp_sessions_token` (`token`),
  KEY `idx_dp_sessions_student` (`student_number`,`case_id`),
  CONSTRAINT `fk_dp_sessions_case` FOREIGN KEY (`case_id`) REFERENCES `dp_cases` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `dp_session_events` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_id` INT UNSIGNED NOT NULL,
  `step` VARCHAR(10) NOT NULL,
  `ref_id` INT UNSIGNED DEFAULT NULL COMMENT 'dp_case_items.id for pick, label and bill, dp_questions.id for counsel',
  `is_correct` TINYINT(1) NOT NULL,
  `answer` TEXT NOT NULL COMMENT 'What the student sent, as JSON',
  `created_at` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_dp_events_session` (`session_id`),
  CONSTRAINT `fk_dp_events_session` FOREIGN KEY (`session_id`) REFERENCES `dp_sessions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Shelf. Prices are examples. Several packs look or sound alike on purpose.
INSERT INTO `dp_medicines` (`id`, `name`, `strength`, `form`, `unit_price`, `color`, `rack`) VALUES
(1, 'Amoxicillin', '250 mg', 'Capsule', 12, '#c2410c', 'antibiotic'),
(2, 'Amoxicillin', '500 mg', 'Capsule', 18, '#b91c1c', 'antibiotic'),
(3, 'Co-amoxiclav', '625 mg', 'Tablet', 65, '#be185d', 'antibiotic'),
(4, 'Cloxacillin', '500 mg', 'Capsule', 20, '#a16207', 'antibiotic'),
(5, 'Paracetamol', '500 mg', 'Tablet', 4, '#1d4ed8', 'pain'),
(6, 'Paracetamol', '120 mg/5 ml', 'Syrup', 180, '#0369a1', 'pain'),
(7, 'Ibuprofen', '400 mg', 'Tablet', 8, '#7e22ce', 'pain'),
(8, 'Cetirizine', '10 mg', 'Tablet', 6, '#15803d', 'allergy'),
(9, 'Chlorphenamine', '4 mg', 'Tablet', 3, '#4d7c0f', 'allergy'),
(10, 'Omeprazole', '20 mg', 'Capsule', 10, '#6d28d9', 'stomach'),
(11, 'Metformin', '500 mg', 'Tablet', 7, '#0f766e', 'chronic'),
(12, 'Losartan', '50 mg', 'Tablet', 9, '#334155', 'chronic'),
(13, 'Atorvastatin', '10 mg', 'Tablet', 14, '#9f1239', 'chronic'),
(14, 'Salbutamol', '2 mg', 'Tablet', 2, '#0e7490', 'allergy'),
(15, 'Prednisolone', '5 mg', 'Tablet', 5, '#854d0e', 'allergy'),
(16, 'Domperidone', '10 mg', 'Tablet', 6, '#166534', 'stomach'),
(17, 'Azithromycin', '500 mg', 'Tablet', 95, '#0f766e', 'antibiotic'),
(18, 'Ciprofloxacin', '500 mg', 'Tablet', 22, '#1e40af', 'antibiotic'),
(19, 'Metronidazole', '400 mg', 'Tablet', 6, '#4d7c0f', 'antibiotic'),
(20, 'Doxycycline', '100 mg', 'Capsule', 15, '#6d28d9', 'antibiotic'),
(21, 'Cefalexin', '500 mg', 'Capsule', 28, '#9f1239', 'antibiotic'),
(22, 'Ibuprofen', '200 mg', 'Tablet', 5, '#9333ea', 'pain'),
(23, 'Diclofenac', '50 mg', 'Tablet', 6, '#c2410c', 'pain'),
(24, 'Mefenamic acid', '500 mg', 'Tablet', 12, '#a16207', 'pain'),
(25, 'Tramadol', '50 mg', 'Capsule', 25, '#334155', 'pain'),
(26, 'Loratadine', '10 mg', 'Tablet', 8, '#0369a1', 'allergy'),
(27, 'Montelukast', '10 mg', 'Tablet', 35, '#be185d', 'allergy'),
(28, 'Salbutamol', '100 mcg', 'Inhaler', 650, '#0284c7', 'allergy'),
(29, 'Beclometasone', '100 mcg', 'Inhaler', 900, '#7c2d12', 'allergy'),
(30, 'Famotidine', '20 mg', 'Tablet', 9, '#b91c1c', 'stomach'),
(31, 'Loperamide', '2 mg', 'Capsule', 10, '#15803d', 'stomach'),
(32, 'Bisacodyl', '5 mg', 'Tablet', 5, '#ca8a04', 'stomach'),
(33, 'Oral rehydration salts', '1 litre', 'Sachet', 45, '#0e7490', 'stomach'),
(34, 'Lactulose', '10 g/15 ml', 'Syrup', 850, '#854d0e', 'stomach'),
(35, 'Amlodipine', '5 mg', 'Tablet', 6, '#1d4ed8', 'chronic'),
(36, 'Aspirin', '75 mg', 'Tablet', 3, '#be123c', 'chronic'),
(37, 'Clopidogrel', '75 mg', 'Tablet', 18, '#7e22ce', 'chronic'),
(38, 'Gliclazide', '80 mg', 'Tablet', 11, '#166534', 'chronic'),
(39, 'Hydrochlorothiazide', '25 mg', 'Tablet', 4, '#c2410c', 'chronic'),
(40, 'Enalapril', '5 mg', 'Tablet', 5, '#0f766e', 'chronic');

INSERT INTO `dp_cases` (`id`, `patient_name`, `patient_name_si`, `age`, `gender`, `greeting`, `greeting_si`, `doctor_name`, `time_limit_sec`) VALUES
(1, 'Nimal Perera', 'නිමල් පෙරේරා', 34, 'male', 'Good morning. I have had a bad cough and a fever for three days. The doctor gave me this prescription.', 'සුබ උදෑසනක්. මට දවස් තුනක ඉඳන් තද කැස්සකුයි උණකුයි තියෙනවා. දොස්තර මහත්තයා මේ බෙහෙත් වට්ටෝරුව දුන්නා.', 'Dr. S. Fernando', 900);

INSERT INTO `dp_case_items` (`id`, `case_id`, `medicine_id`, `rx_line`, `quantity`, `morning`, `afternoon`, `evening`, `night`, `meal`) VALUES
(1, 1, 2, 'Cap. Amoxicillin 500 mg  1 tds p.c.  5/7', 15, 1, 1, 0, 1, 'after'),
(2, 1, 5, 'Tab. Paracetamol 500 mg  2 tds p.c.  3/7', 18, 2, 2, 0, 2, 'after'),
(3, 1, 8, 'Tab. Cetirizine 10 mg  1 nocte p.c.  5/7', 5, 0, 0, 0, 1, 'after');

INSERT INTO `dp_questions` (`id`, `case_id`, `question`, `question_si`) VALUES
(1, 1, 'Is there anything you need to ask me before I take these?', 'මම මේවා ගන්න කලින් ඔබට මගෙන් අහන්න දෙයක් තියෙනවද?'),
(2, 1, 'If I feel better after two days, can I stop the capsules?', 'දවස් දෙකකින් සනීප වුණොත් මට කැප්සියුල බොන එක නවත්වන්න පුළුවන්ද?'),
(3, 1, 'I have Panadol at home. Can I take that as well for the fever?', 'මගේ ගෙදර පැනඩෝල් තියෙනවා. උණට ඒවත් ගන්න පුළුවන්ද?'),
(4, 1, 'I drive a three-wheeler. Is there a problem with the night tablet?', 'මම ත්‍රීවීල් එකක් එළවනවා. රෑට ගන්න පෙත්තෙන් ප්‍රශ්නයක් වෙයිද?');

INSERT INTO `dp_question_options` (`question_id`, `answer`, `answer_si`, `is_correct`, `reply`, `reply_si`) VALUES
(1, 'No, these are safe for everyone.', 'නැහැ, මේවා හැමෝටම ආරක්ෂිතයි.', 0, 'Are you sure? My brother once had a bad reaction to an antibiotic.', 'ඔබට විශ්වාසද? මගේ සහෝදරයාට වරක් ප්‍රතිජීවක බෙහෙතකට තදින් අසාත්මික වුණා.'),
(1, 'Yes. Have you ever had an allergy to penicillin or any other medicine?', 'ඔව්. ඔබට කවදාහරි පෙනිසිලින් හෝ වෙනත් බෙහෙතකට අසාත්මිකතාවක් ඇති වෙලා තියෙනවද?', 1, 'No, I have never had an allergy. Thank you for checking.', 'නැහැ, මට කවදාවත් අසාත්මිකතාවක් ඇති වෙලා නැහැ. ඇහුවට ස්තුතියි.'),
(1, 'Yes. Do you want a bigger pack?', 'ඔව්. ඔබට ලොකු පැකට් එකක් ඕනෙද?', 0, 'That is not what I was worried about.', 'මට දැනගන්න ඕන වුණේ ඒක නෙවෙයි.'),
(2, 'Yes. Keep the rest for the next time you are ill.', 'ඔව්. ඉතුරු ටික ඊළඟ වතාවේ අසනීප වුණාම ගන්න තියාගන්න.', 0, 'Hmm, the doctor told me something different.', 'හ්ම්, දොස්තර මහත්තයා කිව්වේ වෙන දෙයක්.'),
(2, 'Yes, but take two together on the last day.', 'ඔව්, හැබැයි අන්තිම දවසේ දෙකක් එකට ගන්න.', 0, 'That does not sound right.', 'ඒක හරි වගේ නැහැ.'),
(2, 'No. Take all the capsules for the full 5 days, even if you feel better.', 'බැහැ. සනීප වුණත් දවස් 5ම සියලුම කැප්සියුල ගන්න.', 1, 'All right, I will finish the course.', 'හරි, මම සම්පූර්ණයෙන්ම බීලා ඉවර කරන්නම්.'),
(3, 'No. Panadol is also paracetamol, so you would take too much. Use only these tablets.', 'බැහැ. පැනඩෝල් කියන්නෙත් පැරසිටමෝල්. දෙකම ගත්තොත් මාත්‍රාව වැඩි වෙනවා. මේ පෙති විතරක් ගන්න.', 1, 'I did not know they were the same. Thank you.', 'ඒ දෙකම එකම බෙහෙත කියලා මම දැනගෙන හිටියේ නැහැ. ස්තුතියි.'),
(3, 'Yes, they are different medicines.', 'ඔව්, ඒවා වෙනස් බෙහෙත් දෙකක්.', 0, 'But the box at home says paracetamol too.', 'ඒත් ගෙදර තියෙන පෙට්ටියෙත් පැරසිටමෝල් කියලා තියෙනවානේ.'),
(3, 'Yes, but only at night.', 'ඔව්, හැබැයි රෑට විතරක්.', 0, 'I am not sure about that.', 'මට ඒක ගැන විශ්වාස නැහැ.'),
(4, 'No, it gives you more energy.', 'නැහැ, ඒකෙන් ඔබට වැඩිපුර ශක්තිය ලැබෙනවා.', 0, 'Really? I felt sleepy the last time.', 'ඇත්තද? කලින් වතාවේ මට නිදිමත දැනුණා.'),
(4, 'It can make some people sleepy. Do not drive if you feel drowsy.', 'සමහර අයට ඒකෙන් නිදිමත ඇති වෙන්න පුළුවන්. නිදිමත නම් වාහන එළවන්න එපා.', 1, 'Good to know. I will be careful.', 'කිව්ව එක හොඳයි. මම පරිස්සම් වෙන්නම්.'),
(4, 'Take it just before you drive.', 'වාහනය එළවන්න කලින්ම ඒක ගන්න.', 0, 'That sounds dangerous.', 'ඒක නම් භයානකයි වගේ.');
