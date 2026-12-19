const fs = require('fs');
const path = require('path');

// Phase 1: school codes and status, per-school usernames and phones, refresh
// token families, login lockout and the audit log.
//
// Also drops template tables SOMclass does not use: a school is one `Clients`
// row, so `Companies` only repeated it; `Activities` is replaced by `AuditLogs`.

const DROPPED = ['Activities', 'Devices', 'Companies'];

const baselineTable = (name) => {
  const sql = fs.readFileSync(path.join(__dirname, 'sql', '0001-baseline.sql'), 'utf8');
  return sql.split(/;\r?\n/).find((statement) => statement.includes(`CREATE TABLE \`${name}\``));
};

const run = async (db, statements) => {
  for (const statement of statements) await db.query(statement);
};

module.exports = {
  up: (db) =>
    run(db, [
      `ALTER TABLE \`Clients\`
         MODIFY \`email\` varchar(255) DEFAULT NULL,
         ADD \`code\` varchar(20) DEFAULT NULL AFTER \`id\`,
         ADD \`motto\` varchar(255) DEFAULT NULL,
         ADD \`country_code\` varchar(5) NOT NULL DEFAULT '+251',
         ADD \`currency\` char(3) NOT NULL DEFAULT 'ETB',
         ADD \`status\` enum('active','suspended') NOT NULL DEFAULT 'active',
         ADD \`suspended_reason\` varchar(255) DEFAULT NULL`,
      // Client 1 is the platform itself: no code, so no school login reaches it.
      "UPDATE `Clients` SET `code` = CONCAT('SCHOOL', `id`) WHERE `id` <> 1",
      'ALTER TABLE `Clients` ADD UNIQUE KEY `Clients_code_unique` (`code`)',

      `ALTER TABLE \`Users\`
         DROP FOREIGN KEY \`Users_ibfk_2\`,
         DROP KEY \`record_company_id\`,
         DROP COLUMN \`record_company_id\`,
         DROP COLUMN \`refresh_token\`,
         DROP COLUMN \`reset_password_token\`,
         DROP COLUMN \`registration_token\`,
         DROP COLUMN \`confirmation_token\`,
         DROP COLUMN \`device_otp\`,
         MODIFY \`username\` varchar(60) DEFAULT NULL,
         MODIFY \`phone\` varchar(20) DEFAULT NULL,
         MODIFY \`email\` varchar(255) DEFAULT NULL,
         ADD \`language\` enum('en','so') DEFAULT NULL,
         ADD \`failed_logins\` int NOT NULL DEFAULT 0,
         ADD \`last_failed_login_at\` datetime DEFAULT NULL,
         ADD \`locked_until\` datetime DEFAULT NULL,
         ADD \`last_login_at\` datetime DEFAULT NULL`,
      "UPDATE `Users` SET `phone` = NULL WHERE `phone` = ''",
      "UPDATE `Users` SET `email` = NULL WHERE `email` = ''",
      `ALTER TABLE \`Users\`
         ADD UNIQUE KEY \`Users_school_username_unique\` (\`record_client_id\`, \`username\`),
         ADD UNIQUE KEY \`Users_school_phone_unique\` (\`record_client_id\`, \`phone\`)`,

      `CREATE TABLE \`RefreshTokens\` (
         \`id\` int NOT NULL AUTO_INCREMENT,
         \`user_id\` int NOT NULL,
         \`token_hash\` char(64) NOT NULL,
         \`family_id\` char(36) NOT NULL,
         \`expires_at\` datetime NOT NULL,
         \`revoked_at\` datetime DEFAULT NULL,
         \`rotated\` tinyint(1) NOT NULL DEFAULT 0,
         \`user_agent\` varchar(255) DEFAULT NULL,
         \`ip\` varchar(45) DEFAULT NULL,
         \`createdAt\` datetime NOT NULL,
         PRIMARY KEY (\`id\`),
         UNIQUE KEY \`RefreshTokens_hash_unique\` (\`token_hash\`),
         KEY \`RefreshTokens_family\` (\`family_id\`),
         KEY \`RefreshTokens_user\` (\`user_id\`),
         CONSTRAINT \`RefreshTokens_user_fk\` FOREIGN KEY (\`user_id\`) REFERENCES \`Users\` (\`id\`) ON DELETE CASCADE
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

      `CREATE TABLE \`AuditLogs\` (
         \`id\` int NOT NULL AUTO_INCREMENT,
         \`record_client_id\` int DEFAULT NULL,
         \`user_id\` int DEFAULT NULL,
         \`action\` varchar(60) NOT NULL,
         \`entity\` varchar(40) DEFAULT NULL,
         \`entity_id\` int DEFAULT NULL,
         \`old_value\` text DEFAULT NULL,
         \`new_value\` text DEFAULT NULL,
         \`ip\` varchar(45) DEFAULT NULL,
         \`user_agent\` varchar(255) DEFAULT NULL,
         \`createdAt\` datetime NOT NULL,
         PRIMARY KEY (\`id\`),
         KEY \`AuditLogs_school_time\` (\`record_client_id\`, \`createdAt\`),
         KEY \`AuditLogs_user\` (\`user_id\`),
         CONSTRAINT \`AuditLogs_client_fk\` FOREIGN KEY (\`record_client_id\`) REFERENCES \`Clients\` (\`id\`),
         CONSTRAINT \`AuditLogs_user_fk\` FOREIGN KEY (\`user_id\`) REFERENCES \`Users\` (\`id\`)
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

      ...DROPPED.map((name) => `DROP TABLE \`${name}\``),
    ]),

  // Restores the structure; rows of the dropped tables do not come back.
  down: (db) =>
    run(db, [
      ...DROPPED.map(baselineTable),
      'DROP TABLE `AuditLogs`',
      'DROP TABLE `RefreshTokens`',
      `ALTER TABLE \`Users\`
         DROP KEY \`Users_school_username_unique\`,
         DROP KEY \`Users_school_phone_unique\`,
         DROP COLUMN \`language\`,
         DROP COLUMN \`failed_logins\`,
         DROP COLUMN \`last_failed_login_at\`,
         DROP COLUMN \`locked_until\`,
         DROP COLUMN \`last_login_at\`,
         MODIFY \`username\` varchar(255) DEFAULT '',
         MODIFY \`phone\` varchar(255) DEFAULT '',
         MODIFY \`email\` varchar(255) DEFAULT '',
         ADD \`refresh_token\` varchar(255) DEFAULT '',
         ADD \`reset_password_token\` varchar(255) DEFAULT '',
         ADD \`registration_token\` varchar(255) DEFAULT '',
         ADD \`confirmation_token\` varchar(255) DEFAULT '',
         ADD \`device_otp\` varchar(255) DEFAULT NULL,
         ADD \`record_company_id\` int DEFAULT NULL,
         ADD KEY \`record_company_id\` (\`record_company_id\`),
         ADD CONSTRAINT \`Users_ibfk_2\` FOREIGN KEY (\`record_company_id\`) REFERENCES \`Companies\` (\`id\`) ON DELETE SET NULL ON UPDATE CASCADE`,
      "UPDATE `Clients` SET `email` = '' WHERE `email` IS NULL",
      `ALTER TABLE \`Clients\`
         DROP KEY \`Clients_code_unique\`,
         DROP COLUMN \`code\`,
         DROP COLUMN \`motto\`,
         DROP COLUMN \`country_code\`,
         DROP COLUMN \`currency\`,
         DROP COLUMN \`status\`,
         DROP COLUMN \`suspended_reason\`,
         MODIFY \`email\` varchar(255) NOT NULL`,
    ]),
};
