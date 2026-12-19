// Phase 3: billing periods, fee items, discounts, invoices, payments and
// receipts (specification 8.5). Money is DECIMAL(12,2), never a float.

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
  BillingPeriods: [
    '`academic_year_id` int NOT NULL',
    '`name` varchar(40) NOT NULL',
    "`type` enum('month','term') NOT NULL",
    '`start_date` date NOT NULL',
    '`end_date` date NOT NULL',
    '`due_date` date NOT NULL',
    '`term_id` int DEFAULT NULL',
    'UNIQUE KEY `BillingPeriods_year_name_unique` (`record_client_id`, `academic_year_id`, `name`)',
    reference('BillingPeriods', 'academic_year_id', 'AcademicYears'),
    reference('BillingPeriods', 'term_id', 'Terms'),
  ],
  FeeItems: [
    '`academic_year_id` int NOT NULL',
    '`name` varchar(80) NOT NULL',
    '`amount` decimal(12,2) NOT NULL',
    "`frequency` enum('monthly','termly','one_time') NOT NULL",
    // Lower numbers are paid first within one period
    '`priority` tinyint NOT NULL DEFAULT 1',
    '`is_active` tinyint(1) NOT NULL DEFAULT 1',
    'UNIQUE KEY `FeeItems_year_name_unique` (`record_client_id`, `academic_year_id`, `name`)',
    reference('FeeItems', 'academic_year_id', 'AcademicYears'),
  ],
  // No rows for an item: it applies to every class
  FeeItemClasses: [
    '`fee_item_id` int NOT NULL',
    '`class_id` int NOT NULL',
    'UNIQUE KEY `FeeItemClasses_pair_unique` (`fee_item_id`, `class_id`)',
    reference('FeeItemClasses', 'fee_item_id', 'FeeItems'),
    reference('FeeItemClasses', 'class_id', 'Classes'),
  ],
  StudentDiscounts: [
    '`student_id` int NOT NULL',
    // NULL: every fee item
    '`fee_item_id` int DEFAULT NULL',
    "`type` enum('percent','fixed') NOT NULL",
    '`value` decimal(12,2) NOT NULL',
    '`reason` varchar(255) NOT NULL',
    '`approved_by` int DEFAULT NULL',
    '`start_period_id` int NOT NULL',
    // NULL: until it is stopped
    '`end_period_id` int DEFAULT NULL',
    '`is_active` tinyint(1) NOT NULL DEFAULT 1',
    reference('StudentDiscounts', 'student_id', 'Students'),
    reference('StudentDiscounts', 'fee_item_id', 'FeeItems'),
    reference('StudentDiscounts', 'approved_by', 'Users'),
    reference('StudentDiscounts', 'start_period_id', 'BillingPeriods'),
    reference('StudentDiscounts', 'end_period_id', 'BillingPeriods'),
  ],
  InvoiceLines: [
    '`student_id` int NOT NULL',
    '`fee_item_id` int NOT NULL',
    '`billing_period_id` int NOT NULL',
    // The class when billed, for the reports
    '`class_id` int DEFAULT NULL',
    '`gross` decimal(12,2) NOT NULL',
    '`discount` decimal(12,2) NOT NULL',
    '`net` decimal(12,2) NOT NULL',
    '`paid` decimal(12,2) NOT NULL DEFAULT 0',
    "`status` enum('unpaid','partial','paid','void') NOT NULL",
    '`due_date` date NOT NULL',
    '`void_reason` varchar(255) DEFAULT NULL',
    '`added_by` int DEFAULT NULL',
    'UNIQUE KEY `InvoiceLines_once_unique` (`record_client_id`, `student_id`, `fee_item_id`, `billing_period_id`)',
    'KEY `InvoiceLines_school_status` (`record_client_id`, `status`)',
    'CONSTRAINT `InvoiceLines_paid_check` CHECK (`paid` >= 0 AND `paid` <= `net` AND `net` = `gross` - `discount`)',
    reference('InvoiceLines', 'student_id', 'Students'),
    reference('InvoiceLines', 'fee_item_id', 'FeeItems'),
    reference('InvoiceLines', 'billing_period_id', 'BillingPeriods'),
    reference('InvoiceLines', 'class_id', 'Classes'),
  ],
  Payments: [
    '`student_id` int NOT NULL',
    '`class_id` int DEFAULT NULL',
    '`receipt_no` varchar(30) NOT NULL',
    '`amount` decimal(12,2) NOT NULL',
    // The part not yet used for an invoice: the student's credit
    '`unallocated` decimal(12,2) NOT NULL',
    // What the student still owed right after, as printed on the receipt
    '`balance_after` decimal(12,2) NOT NULL DEFAULT 0',
    "`method` enum('cash','bank','mobile_money') NOT NULL",
    '`reference` varchar(60) DEFAULT NULL',
    '`paid_on` date NOT NULL',
    '`note` varchar(255) DEFAULT NULL',
    '`received_by` int NOT NULL',
    "`status` enum('valid','cancelled') NOT NULL DEFAULT 'valid'",
    '`cancelled_by` int DEFAULT NULL',
    '`cancelled_at` datetime DEFAULT NULL',
    '`cancel_reason` varchar(255) DEFAULT NULL',
    '`idempotency_key` char(36) NOT NULL',
    'UNIQUE KEY `Payments_school_receipt_unique` (`record_client_id`, `receipt_no`)',
    'UNIQUE KEY `Payments_school_key_unique` (`record_client_id`, `idempotency_key`)',
    'KEY `Payments_school_date` (`record_client_id`, `paid_on`)',
    'CONSTRAINT `Payments_amount_check` CHECK (`amount` > 0 AND `unallocated` >= 0 AND `unallocated` <= `amount`)',
    reference('Payments', 'student_id', 'Students'),
    reference('Payments', 'class_id', 'Classes'),
    reference('Payments', 'received_by', 'Users'),
    reference('Payments', 'cancelled_by', 'Users'),
  ],
  PaymentAllocations: [
    '`payment_id` int NOT NULL',
    '`invoice_line_id` int NOT NULL',
    '`amount` decimal(12,2) NOT NULL',
    // Set when the payment is cancelled or the invoice voided
    '`reversed_at` datetime DEFAULT NULL',
    reference('PaymentAllocations', 'payment_id', 'Payments'),
    reference('PaymentAllocations', 'invoice_line_id', 'InvoiceLines'),
  ],
};

module.exports = {
  async up(db) {
    await db.query(`ALTER TABLE \`Clients\`
      ADD COLUMN \`receipt_prefix\` varchar(10) DEFAULT NULL,
      ADD COLUMN \`billing_cutoff_day\` tinyint NOT NULL DEFAULT 15`);
    for (const [name, columns] of Object.entries(TABLES)) await db.query(table(name, columns));
    await db.query(`CREATE TABLE \`ReceiptCounters\` (
      \`record_client_id\` int NOT NULL,
      \`year\` smallint NOT NULL,
      \`last_number\` int NOT NULL,
      PRIMARY KEY (\`record_client_id\`, \`year\`),
      CONSTRAINT \`ReceiptCounters_client_fk\` FOREIGN KEY (\`record_client_id\`) REFERENCES \`Clients\` (\`id\`)
    ) ${OPTIONS}`);
  },
  async down(db) {
    await db.query('DROP TABLE `ReceiptCounters`');
    for (const name of Object.keys(TABLES).reverse()) await db.query(`DROP TABLE \`${name}\``);
    await db.query('ALTER TABLE `Clients` DROP COLUMN `receipt_prefix`, DROP COLUMN `billing_cutoff_day`');
  },
};
