// Sign-in: browsers a user has used before, and the second step of the platform.

const OPTIONS = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';

module.exports = {
  async up(db) {
    await db.query(`CREATE TABLE \`UserDevices\` (
      \`id\` int NOT NULL AUTO_INCREMENT,
      \`user_id\` int NOT NULL,
      \`token_hash\` char(64) NOT NULL,
      \`failed_logins\` int NOT NULL DEFAULT 0,
      \`last_failed_login_at\` datetime DEFAULT NULL,
      \`locked_until\` datetime DEFAULT NULL,
      \`last_used_at\` datetime NOT NULL,
      \`createdAt\` datetime NOT NULL,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`UserDevices_once_unique\` (\`user_id\`, \`token_hash\`),
      CONSTRAINT \`UserDevices_user_fk\` FOREIGN KEY (\`user_id\`) REFERENCES \`Users\` (\`id\`) ON DELETE CASCADE
    ) ${OPTIONS}`);
    await db.query(`CREATE TABLE \`UserTwoFactors\` (
      \`user_id\` int NOT NULL,
      \`secret\` varchar(255) NOT NULL,
      \`confirmed_at\` datetime DEFAULT NULL,
      \`last_step\` int DEFAULT NULL,
      \`recovery_codes\` text NOT NULL,
      \`createdAt\` datetime NOT NULL,
      \`updatedAt\` datetime NOT NULL,
      PRIMARY KEY (\`user_id\`),
      CONSTRAINT \`UserTwoFactors_user_fk\` FOREIGN KEY (\`user_id\`) REFERENCES \`Users\` (\`id\`) ON DELETE CASCADE
    ) ${OPTIONS}`);
  },
  async down(db) {
    await db.query('DROP TABLE `UserTwoFactors`');
    await db.query('DROP TABLE `UserDevices`');
  },
};
