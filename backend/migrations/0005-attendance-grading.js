// Phase 4: attendance, holidays, grading templates and grades (specification 8.6).

const OPTIONS = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

const table = (name, columns) => `CREATE TABLE \`${name}\` (
  \`id\` int NOT NULL AUTO_INCREMENT,
  \`record_client_id\` int NOT NULL,
  ${columns.join(',\n  ')},
  \`createdAt\` datetime NOT NULL,
  \`updatedAt\` datetime NOT NULL,
  PRIMARY KEY (\`id\`),
  CONSTRAINT \`${name}_client_fk\` FOREIGN KEY (\`record_client_id\`) REFERENCES \`Clients\` (\`id\`)
) ${OPTIONS}`;

const reference = (name, column, target) =>
  `CONSTRAINT \`${name}_${column}_fk\` FOREIGN KEY (\`${column}\`) REFERENCES \`${target}\` (\`id\`)`;

const TABLES = {
  // Days without school. They do not count in attendance rates (BR-13)
  Holidays: [
    '`name` varchar(80) NOT NULL',
    '`start_date` date NOT NULL',
    '`end_date` date NOT NULL',
    'KEY `Holidays_school_dates` (`record_client_id`, `start_date`)',
  ],
  AttendanceRecords: [
    '`student_id` int NOT NULL',
    '`class_id` int NOT NULL',
    '`date` date NOT NULL',
    "`status` enum('present','absent','late','excused') NOT NULL",
    '`note` varchar(255) DEFAULT NULL',
    '`marked_by` int NOT NULL',
    'UNIQUE KEY `AttendanceRecords_once_unique` (`student_id`, `class_id`, `date`)',
    'KEY `AttendanceRecords_class_date` (`class_id`, `date`)',
    'KEY `AttendanceRecords_school_date` (`record_client_id`, `date`)',
    reference('AttendanceRecords', 'student_id', 'Students'),
    reference('AttendanceRecords', 'class_id', 'Classes'),
    reference('AttendanceRecords', 'marked_by', 'Users'),
  ],
  GradingTemplates: [
    '`name` varchar(60) NOT NULL',
    '`is_default` tinyint(1) NOT NULL DEFAULT 0',
    'UNIQUE KEY `GradingTemplates_school_name_unique` (`record_client_id`, `name`)',
  ],
  GradingComponents: [
    '`template_id` int NOT NULL',
    '`name` varchar(40) NOT NULL',
    '`max_mark` decimal(5,2) NOT NULL',
    '`sequence` tinyint NOT NULL',
    reference('GradingComponents', 'template_id', 'GradingTemplates'),
  ],
  // The sheet of one subject in one class and term. No row: nothing entered yet
  GradeSubmissions: [
    '`class_subject_id` int NOT NULL',
    '`term_id` int NOT NULL',
    // Fixed with the first grade, so a later choice cannot change old grades
    '`template_id` int NOT NULL',
    "`status` enum('draft','submitted','published') NOT NULL DEFAULT 'draft'",
    '`submitted_by` int DEFAULT NULL',
    '`submitted_at` datetime DEFAULT NULL',
    '`published_by` int DEFAULT NULL',
    // Stays after unlocking, to tell that families have seen these grades
    '`published_at` datetime DEFAULT NULL',
    'UNIQUE KEY `GradeSubmissions_once_unique` (`class_subject_id`, `term_id`)',
    'KEY `GradeSubmissions_term_status` (`term_id`, `status`)',
    reference('GradeSubmissions', 'class_subject_id', 'ClassSubjects'),
    reference('GradeSubmissions', 'term_id', 'Terms'),
    reference('GradeSubmissions', 'template_id', 'GradingTemplates'),
    reference('GradeSubmissions', 'submitted_by', 'Users'),
    reference('GradeSubmissions', 'published_by', 'Users'),
  ],
  // No row: not entered yet, which is not the same as zero (BR-10)
  GradeEntries: [
    '`student_id` int NOT NULL',
    '`class_subject_id` int NOT NULL',
    '`term_id` int NOT NULL',
    '`component_id` int NOT NULL',
    '`score` decimal(5,2) NOT NULL',
    '`entered_by` int NOT NULL',
    'UNIQUE KEY `GradeEntries_once_unique` (`student_id`, `class_subject_id`, `term_id`, `component_id`)',
    'KEY `GradeEntries_sheet` (`class_subject_id`, `term_id`)',
    'CONSTRAINT `GradeEntries_score_check` CHECK (`score` >= 0 AND `score` <= 100)',
    reference('GradeEntries', 'student_id', 'Students'),
    reference('GradeEntries', 'class_subject_id', 'ClassSubjects'),
    reference('GradeEntries', 'term_id', 'Terms'),
    reference('GradeEntries', 'component_id', 'GradingComponents'),
    reference('GradeEntries', 'entered_by', 'Users'),
  ],
};

module.exports = {
  async up(db) {
    await db.query(`ALTER TABLE \`Clients\`
      ADD COLUMN \`weekend_days\` varchar(13) NOT NULL DEFAULT '6,7',
      ADD COLUMN \`pass_mark\` tinyint NOT NULL DEFAULT 50,
      ADD COLUMN \`grade_bands\` text DEFAULT NULL`);
    for (const [name, columns] of Object.entries(TABLES)) await db.query(table(name, columns));
    // NULL: the school's default template
    await db.query(`ALTER TABLE \`ClassSubjects\`
      ADD COLUMN \`grading_template_id\` int DEFAULT NULL,
      ADD ${reference('ClassSubjects', 'grading_template_id', 'GradingTemplates')}`);
  },
  async down(db) {
    await db.query('ALTER TABLE `ClassSubjects` DROP FOREIGN KEY `ClassSubjects_grading_template_id_fk`');
    await db.query('ALTER TABLE `ClassSubjects` DROP COLUMN `grading_template_id`');
    for (const name of Object.keys(TABLES).reverse()) await db.query(`DROP TABLE \`${name}\``);
    await db.query('ALTER TABLE `Clients` DROP COLUMN `weekend_days`, DROP COLUMN `pass_mark`, DROP COLUMN `grade_bands`');
  },
};
