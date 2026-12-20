// Phase 5: report cards, messaging and announcements (specification 8.6, 8.7).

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
  ReportComments: [
    '`student_id` int NOT NULL',
    '`term_id` int NOT NULL',
    '`class_teacher_comment` varchar(500) DEFAULT NULL',
    '`director_comment` varchar(500) DEFAULT NULL',
    '`updated_by` int NOT NULL',
    'UNIQUE KEY `ReportComments_once_unique` (`student_id`, `term_id`)',
    reference('ReportComments', 'student_id', 'Students'),
    reference('ReportComments', 'term_id', 'Terms'),
    reference('ReportComments', 'updated_by', 'Users'),
  ],
  // Only what a school changed; the usual texts are in utils/messageTexts.js
  MessageTemplates: [
    '`key` varchar(40) NOT NULL',
    "`language` enum('en','so') NOT NULL",
    '`body` text NOT NULL',
    'UNIQUE KEY `MessageTemplates_once_unique` (`record_client_id`, `key`, `language`)',
  ],
  // Who wrote to whom and why. The text itself is not kept
  MessageLogs: [
    '`user_id` int NOT NULL',
    '`student_id` int DEFAULT NULL',
    '`recipient_name` varchar(150) NOT NULL',
    '`recipient_phone` varchar(20) NOT NULL',
    '`template_key` varchar(40) NOT NULL',
    "`channel` enum('wa_link','cloud_api') NOT NULL DEFAULT 'wa_link'",
    // With wa_link nobody knows whether the user pressed send: "opened"
    "`status` varchar(20) NOT NULL DEFAULT 'opened'",
    'KEY `MessageLogs_school_date` (`record_client_id`, `createdAt`)',
    reference('MessageLogs', 'user_id', 'Users'),
    // A student entered by mistake can still be deleted
    'CONSTRAINT `MessageLogs_student_id_fk` FOREIGN KEY (`student_id`) REFERENCES `Students` (`id`) ON DELETE SET NULL',
  ],
  Announcements: [
    '`title` varchar(120) NOT NULL',
    '`body` text NOT NULL',
    "`audience` enum('all','staff','parents','students','class') NOT NULL",
    '`class_id` int DEFAULT NULL',
    // First and last day on which people see it
    '`published_at` date NOT NULL',
    '`expires_at` date DEFAULT NULL',
    '`added_by` int NOT NULL',
    'KEY `Announcements_school_dates` (`record_client_id`, `published_at`)',
    reference('Announcements', 'class_id', 'Classes'),
    reference('Announcements', 'added_by', 'Users'),
  ],
};

module.exports = {
  async up(db) {
    await db.query(`ALTER TABLE \`Clients\`
      ADD COLUMN \`language\` enum('en','so') NOT NULL DEFAULT 'so',
      ADD COLUMN \`calendar\` enum('gregorian','ethiopian') NOT NULL DEFAULT 'gregorian',
      ADD COLUMN \`show_rank\` tinyint(1) NOT NULL DEFAULT 1,
      ADD COLUMN \`logo_id\` int DEFAULT NULL,
      ADD ${reference('Clients', 'logo_id', 'UserUploads')}`);
    for (const [name, columns] of Object.entries(TABLES)) await db.query(table(name, columns));
  },
  async down(db) {
    for (const name of Object.keys(TABLES).reverse()) await db.query(`DROP TABLE \`${name}\``);
    await db.query('ALTER TABLE `Clients` DROP FOREIGN KEY `Clients_logo_id_fk`');
    await db.query('ALTER TABLE `Clients` DROP COLUMN `logo_id`, DROP COLUMN `show_rank`, DROP COLUMN `calendar`, DROP COLUMN `language`');
  },
};
