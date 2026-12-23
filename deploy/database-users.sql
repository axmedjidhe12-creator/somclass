-- Run once as the MySQL root user, after replacing both passwords:
--   mysql -u root -p < database-users.sql
-- Type other passwords than these; the server has no use for the second one.

CREATE DATABASE IF NOT EXISTS somclass_prod CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- The server: rows only (SEC-20). DB_USER in .env
CREATE USER 'somclass_app'@'localhost' IDENTIFIED BY 'REPLACE_WITH_PASSWORD_1';
GRANT SELECT, INSERT, UPDATE, DELETE ON somclass_prod.* TO 'somclass_app'@'localhost';

-- Migrations, backups and restores. DB_ADMIN_USER in .env
CREATE USER 'somclass_admin'@'localhost' IDENTIFIED BY 'REPLACE_WITH_PASSWORD_2';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES, LOCK TABLES
  ON `somclass\_%`.* TO 'somclass_admin'@'localhost';
