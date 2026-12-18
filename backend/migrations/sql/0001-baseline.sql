CREATE TABLE `Activities` (
  `id` int NOT NULL AUTO_INCREMENT,
  `activity` varchar(255) NOT NULL,
  `type` varchar(30) NOT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `added_by` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `added_by` (`added_by`),
  CONSTRAINT `Activities_ibfk_1` FOREIGN KEY (`added_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `BrandingSettings` (
  `id` int NOT NULL AUTO_INCREMENT,
  `record_client_id` int NOT NULL,
  `settings_json` text DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  `updated_by` int DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `record_client_id` (`record_client_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Clients` (
  `id` int NOT NULL AUTO_INCREMENT,
  `full_name` varchar(255) DEFAULT NULL,
  `email` varchar(255) NOT NULL,
  `phone` varchar(255) DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `licenses` double DEFAULT NULL,
  `about_client` text DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  `updated_by` int DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `added_by` (`added_by`),
  KEY `updated_by` (`updated_by`),
  CONSTRAINT `Clients_ibfk_1` FOREIGN KEY (`added_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Clients_ibfk_2` FOREIGN KEY (`updated_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Companies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `financial_reporting_period` enum('Monthly','Quarterly','Semi-Annually','Annually') DEFAULT 'Monthly',
  `country_regulatory_compliance` tinyint(1) DEFAULT 0,
  `tax_id` varchar(255) DEFAULT NULL,
  `default_tax_rate` double DEFAULT NULL,
  `tax_filing_frequency` enum('Monthly','Quarterly','Annually') DEFAULT NULL,
  `payment_terms` enum('Net 7','Net 15','Net 30','Net 45','Net 60','Due on Receipt') DEFAULT NULL,
  `phone` varchar(255) DEFAULT NULL,
  `email` varchar(255) NOT NULL,
  `website` varchar(255) DEFAULT NULL,
  `same_as_headquarters` tinyint(1) DEFAULT 0,
  `street_mailing` varchar(255) DEFAULT NULL,
  `street` varchar(255) DEFAULT NULL,
  `fiscal_year_start` datetime DEFAULT NULL,
  `accounting_basis` enum('Accrual','Cash') DEFAULT NULL,
  `base_currency` enum('ETB','USD','EUR','SOS') DEFAULT NULL,
  `company_logo` text DEFAULT NULL,
  `name` varchar(255) DEFAULT NULL,
  `legal_name` varchar(255) DEFAULT NULL,
  `business_id` varchar(255) DEFAULT NULL,
  `industry` enum('Agriculture','Banking and Finance','Construction','Education','Healthcare','Manufacturing','Retail','Technology','Other') DEFAULT NULL,
  `company_type` enum('Sole Proprietorship','Partnership','Corporation','Limited Liability Company (LLC)','Cooperative','Nonprofit') DEFAULT NULL,
  `primary_color` varchar(255) DEFAULT NULL,
  `stamp` text DEFAULT NULL,
  `city` varchar(255) DEFAULT NULL,
  `stateprovince` varchar(255) DEFAULT NULL,
  `country` varchar(255) DEFAULT NULL,
  `zippostal_code` varchar(255) DEFAULT NULL,
  `city_mailing` varchar(255) DEFAULT NULL,
  `state_province_mailing` varchar(255) DEFAULT NULL,
  `country_mailing` varchar(255) DEFAULT NULL,
  `zip_postal_mailing` varchar(255) DEFAULT NULL,
  `private_wing_time` text DEFAULT NULL,
  `isRecordArchived` tinyint(1) DEFAULT 0,
  `archived_reason` text DEFAULT NULL,
  `is_system_record` tinyint(1) DEFAULT 0,
  `is_record_active` tinyint(1) DEFAULT 1,
  `record_inactive_reason` text DEFAULT NULL,
  `record_client_id` int DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  `updated_by` int DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `record_client_id` (`record_client_id`),
  KEY `added_by` (`added_by`),
  KEY `updated_by` (`updated_by`),
  CONSTRAINT `Companies_ibfk_1` FOREIGN KEY (`record_client_id`) REFERENCES `Clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Companies_ibfk_2` FOREIGN KEY (`added_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Companies_ibfk_3` FOREIGN KEY (`updated_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Devices` (
  `id` int NOT NULL AUTO_INCREMENT,
  `device` varchar(255) NOT NULL DEFAULT '',
  `user_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `Devices_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `Users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `type` varchar(255) NOT NULL DEFAULT 'general',
  `message` varchar(255) NOT NULL,
  `link` varchar(255) DEFAULT NULL,
  `seen` tinyint(1) DEFAULT 0,
  `from_user` int DEFAULT NULL,
  `to_user` int DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `from_user` (`from_user`),
  KEY `to_user` (`to_user`),
  CONSTRAINT `Notifications_ibfk_1` FOREIGN KEY (`from_user`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Notifications_ibfk_2` FOREIGN KEY (`to_user`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `PermissionCategories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL DEFAULT '',
  `system` tinyint(1) DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Permissions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `permission` varchar(255) NOT NULL DEFAULT '',
  `grouped_under` varchar(255) DEFAULT NULL,
  `subgroup_string` varchar(255) DEFAULT NULL,
  `system` tinyint(1) DEFAULT 0,
  `category_id` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `category_id` (`category_id`),
  CONSTRAINT `Permissions_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `PermissionCategories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `RolePermissions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `system` tinyint(1) NOT NULL DEFAULT 0,
  `role_id` int DEFAULT NULL,
  `permission_id` int DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `RolePermissions_permission_id_role_id_unique` (`role_id`,`permission_id`),
  KEY `permission_id` (`permission_id`),
  KEY `added_by` (`added_by`),
  CONSTRAINT `RolePermissions_ibfk_1` FOREIGN KEY (`role_id`) REFERENCES `Roles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `RolePermissions_ibfk_2` FOREIGN KEY (`permission_id`) REFERENCES `Permissions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `RolePermissions_ibfk_3` FOREIGN KEY (`added_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Roles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `role` varchar(255) NOT NULL DEFAULT '',
  `key` varchar(50) DEFAULT NULL,
  `plural` varchar(255) DEFAULT '',
  `color` varchar(10) DEFAULT '#00000000',
  `system` tinyint(1) DEFAULT 0,
  `record_client_id` int DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  `updated_by` int DEFAULT NULL,
  `parent` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `record_client_id` (`record_client_id`),
  KEY `added_by` (`added_by`),
  KEY `updated_by` (`updated_by`),
  KEY `parent` (`parent`),
  CONSTRAINT `Roles_ibfk_1` FOREIGN KEY (`record_client_id`) REFERENCES `Clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Roles_ibfk_2` FOREIGN KEY (`added_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Roles_ibfk_3` FOREIGN KEY (`updated_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Roles_ibfk_4` FOREIGN KEY (`parent`) REFERENCES `Roles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `UserPermissions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int DEFAULT NULL,
  `permission_id` int DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UserPermissions_permission_id_user_id_unique` (`user_id`,`permission_id`),
  KEY `permission_id` (`permission_id`),
  KEY `added_by` (`added_by`),
  CONSTRAINT `UserPermissions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `Users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `UserPermissions_ibfk_2` FOREIGN KEY (`permission_id`) REFERENCES `Permissions` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `UserPermissions_ibfk_3` FOREIGN KEY (`added_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `UserUploads` (
  `id` int NOT NULL AUTO_INCREMENT,
  `filepath` varchar(350) DEFAULT NULL,
  `filename` varchar(300) DEFAULT NULL,
  `mimetype` varchar(255) DEFAULT NULL,
  `size` int DEFAULT NULL,
  `type` varchar(25) DEFAULT 'localStorage',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `Users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `first_name` varchar(255) DEFAULT '',
  `middle_name` varchar(255) DEFAULT '',
  `last_name` varchar(255) DEFAULT '',
  `username` varchar(255) DEFAULT '',
  `email` varchar(255) DEFAULT '',
  `phone` varchar(255) DEFAULT '',
  `password` varchar(255) DEFAULT NULL,
  `about_me` text DEFAULT NULL,
  `gender` enum('Male','Female') DEFAULT 'Male',
  `date_of_birth` datetime DEFAULT NULL,
  `refresh_token` varchar(255) DEFAULT '',
  `reset_password_token` varchar(255) DEFAULT '',
  `registration_token` varchar(255) DEFAULT '',
  `confirmation_token` varchar(255) DEFAULT '',
  `active` tinyint(1) DEFAULT 1,
  `blocked` tinyint(1) DEFAULT 0,
  `confirmed` tinyint(1) DEFAULT 0,
  `custom_fields` text DEFAULT NULL,
  `must_change_password` tinyint(1) NOT NULL DEFAULT 0,
  `record_client_id` int DEFAULT NULL,
  `record_company_id` int DEFAULT NULL,
  `device_otp` varchar(255) DEFAULT NULL,
  `createdAt` datetime NOT NULL,
  `updatedAt` datetime NOT NULL,
  `role_id` int DEFAULT NULL,
  `upload_id` int DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  `updated_by` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `record_client_id` (`record_client_id`),
  KEY `record_company_id` (`record_company_id`),
  KEY `role_id` (`role_id`),
  KEY `upload_id` (`upload_id`),
  KEY `added_by` (`added_by`),
  KEY `updated_by` (`updated_by`),
  CONSTRAINT `Users_ibfk_1` FOREIGN KEY (`record_client_id`) REFERENCES `Clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Users_ibfk_2` FOREIGN KEY (`record_company_id`) REFERENCES `Companies` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Users_ibfk_3` FOREIGN KEY (`role_id`) REFERENCES `Roles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Users_ibfk_4` FOREIGN KEY (`upload_id`) REFERENCES `UserUploads` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Users_ibfk_5` FOREIGN KEY (`added_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `Users_ibfk_6` FOREIGN KEY (`updated_by`) REFERENCES `Users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
