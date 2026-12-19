// Phase 2: academic years, terms, classes, subjects, students, parents and
// imports (specification 8.3, 8.4, 8.7).
//
// `active_flag` and `current_flag` are 1 or NULL. Unique keys ignore NULL, so
// the database itself refuses a second active year, a second current term, or a
// second active enrollment of one student in one year (BR-01, BR-21).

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
  AcademicYears: [
    '`name` varchar(20) NOT NULL',
    '`start_date` date NOT NULL',
    '`end_date` date NOT NULL',
    '`is_active` tinyint(1) NOT NULL DEFAULT 0',
    '`active_flag` tinyint GENERATED ALWAYS AS (IF(`is_active` = 1, 1, NULL)) STORED',
    'UNIQUE KEY `AcademicYears_school_name_unique` (`record_client_id`, `name`)',
    'UNIQUE KEY `AcademicYears_school_active_unique` (`record_client_id`, `active_flag`)',
  ],
  Terms: [
    '`academic_year_id` int NOT NULL',
    '`name` varchar(30) NOT NULL',
    '`sequence` tinyint NOT NULL',
    '`start_date` date NOT NULL',
    '`end_date` date NOT NULL',
    '`is_current` tinyint(1) NOT NULL DEFAULT 0',
    '`current_flag` tinyint GENERATED ALWAYS AS (IF(`is_current` = 1, 1, NULL)) STORED',
    '`published_at` datetime DEFAULT NULL',
    'UNIQUE KEY `Terms_year_name_unique` (`academic_year_id`, `name`)',
    'UNIQUE KEY `Terms_school_current_unique` (`record_client_id`, `current_flag`)',
    reference('Terms', 'academic_year_id', 'AcademicYears'),
  ],
  Classes: [
    '`academic_year_id` int NOT NULL',
    // 0 is kindergarten
    '`grade_level` tinyint NOT NULL',
    "`section` varchar(10) NOT NULL DEFAULT ''",
    '`name` varchar(40) NOT NULL',
    '`capacity` smallint DEFAULT NULL',
    '`class_teacher_id` int DEFAULT NULL',
    'UNIQUE KEY `Classes_year_name_unique` (`record_client_id`, `academic_year_id`, `name`)',
    reference('Classes', 'academic_year_id', 'AcademicYears'),
    reference('Classes', 'class_teacher_id', 'Users'),
  ],
  Subjects: [
    '`code` varchar(20) NOT NULL',
    '`name` varchar(80) NOT NULL',
    '`is_active` tinyint(1) NOT NULL DEFAULT 1',
    'UNIQUE KEY `Subjects_school_code_unique` (`record_client_id`, `code`)',
  ],
  ClassSubjects: [
    '`class_id` int NOT NULL',
    '`subject_id` int NOT NULL',
    '`teacher_id` int DEFAULT NULL',
    'UNIQUE KEY `ClassSubjects_class_subject_unique` (`class_id`, `subject_id`)',
    reference('ClassSubjects', 'class_id', 'Classes'),
    reference('ClassSubjects', 'subject_id', 'Subjects'),
    reference('ClassSubjects', 'teacher_id', 'Users'),
  ],
  Students: [
    '`student_code` varchar(30) NOT NULL',
    '`full_name` varchar(150) NOT NULL',
    "`gender` enum('male','female') NOT NULL",
    '`date_of_birth` date DEFAULT NULL',
    '`admission_date` date NOT NULL',
    "`status` enum('active','transferred','graduated','withdrawn') NOT NULL DEFAULT 'active'",
    '`upload_id` int DEFAULT NULL',
    '`user_id` int DEFAULT NULL',
    '`added_by` int DEFAULT NULL',
    '`updated_by` int DEFAULT NULL',
    'UNIQUE KEY `Students_school_code_unique` (`record_client_id`, `student_code`)',
    'KEY `Students_school_name` (`record_client_id`, `full_name`)',
    reference('Students', 'upload_id', 'UserUploads'),
    reference('Students', 'user_id', 'Users'),
  ],
  Enrollments: [
    '`student_id` int NOT NULL',
    '`class_id` int NOT NULL',
    '`academic_year_id` int NOT NULL',
    "`status` enum('active','promoted','retained','left') NOT NULL DEFAULT 'active'",
    '`start_date` date NOT NULL',
    '`end_date` date DEFAULT NULL',
    "`active_flag` tinyint GENERATED ALWAYS AS (IF(`status` = 'active', 1, NULL)) STORED",
    'UNIQUE KEY `Enrollments_one_active_unique` (`student_id`, `academic_year_id`, `active_flag`)',
    'KEY `Enrollments_class_status` (`class_id`, `status`)',
    reference('Enrollments', 'student_id', 'Students'),
    reference('Enrollments', 'class_id', 'Classes'),
    reference('Enrollments', 'academic_year_id', 'AcademicYears'),
  ],
  Parents: [
    '`full_name` varchar(150) NOT NULL',
    '`phone` varchar(20) NOT NULL',
    '`user_id` int DEFAULT NULL',
    'UNIQUE KEY `Parents_school_phone_unique` (`record_client_id`, `phone`)',
    reference('Parents', 'user_id', 'Users'),
  ],
  ParentStudents: [
    '`parent_id` int NOT NULL',
    '`student_id` int NOT NULL',
    "`relationship` enum('father','mother','guardian','other') NOT NULL DEFAULT 'guardian'",
    '`is_primary` tinyint(1) NOT NULL DEFAULT 0',
    'UNIQUE KEY `ParentStudents_pair_unique` (`parent_id`, `student_id`)',
    reference('ParentStudents', 'parent_id', 'Parents'),
    reference('ParentStudents', 'student_id', 'Students'),
  ],
  ImportJobs: [
    '`type` varchar(20) NOT NULL',
    '`file_name` varchar(255) NOT NULL',
    "`status` enum('validated','committed','failed') NOT NULL",
    '`total_rows` int NOT NULL',
    '`error_rows` int NOT NULL',
    // Kept only until the import is committed
    '`rows` longtext DEFAULT NULL',
    '`added_by` int DEFAULT NULL',
    reference('ImportJobs', 'added_by', 'Users'),
  ],
};

module.exports = {
  async up(db) {
    for (const [name, columns] of Object.entries(TABLES)) await db.query(table(name, columns));
  },
  async down(db) {
    for (const name of Object.keys(TABLES).reverse()) await db.query(`DROP TABLE \`${name}\``);
  },
};
