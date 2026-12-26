const Permission = require('../models/Permission');
const PermissionCategory = require('../models/PermissionCategory');
const { upsertPermissions, grantRolePermissions, keepOnlyWithRole, keepOnPlatform } = require('./permissionSql');
const { ROLE_IDS } = require('./roles');

// [id, name, group]. Ids are stable: never reuse or renumber them.
// The first block is the template's own naming, still used by its screens.
// New features use the specification's keys (section 5.2).
const CATEGORIES = [
  {
    id: 1,
    name: 'General Settings',
    permissions: [
      [1, 'Preferences', ''],
      [2, 'Add Users', 'Manage Users'],
      [3, 'Edit Users', 'Manage Users'],
      [4, 'Deactivate Users', 'Manage Users'],
      [5, 'View Users', 'Manage Users'],
      [6, 'View Detail', 'Manage Users'],
      [7, 'Add Role', 'Manage Roles'],
      [8, 'Edit Role', 'Manage Roles'],
      [9, 'Delete Role', 'Manage Roles'],
      [10, 'View Role', 'Manage Roles'],
      [35, 'View Profile', 'Account'],
      [36, 'Public Access', ''],
    ],
  },
  {
    id: 2,
    name: 'Platform',
    permissions: [
      [16, 'platform.schools.view', ''],
      [17, 'platform.schools.manage', ''],
      [18, 'platform.audit.view', ''],
    ],
  },
  {
    id: 20,
    name: 'Academics',
    permissions: [
      [100, 'academics.years.manage', 'Academics'],
      [101, 'academics.classes.view', 'Academics'],
      [102, 'academics.classes.manage', 'Academics'],
      [103, 'academics.subjects.manage', 'Academics'],
      [104, 'academics.assignments.manage', 'Academics'],
    ],
  },
  {
    id: 21,
    name: 'Students & Parents',
    permissions: [
      [110, 'students.view', 'Students'],
      [111, 'students.manage', 'Students'],
      [112, 'students.import', 'Students'],
      [113, 'students.promote', 'Students'],
      [114, 'students.export', 'Students'],
      [115, 'parents.view', 'Parents'],
      [116, 'parents.manage', 'Parents'],
    ],
  },
  {
    id: 22,
    name: 'Fees',
    permissions: [
      [120, 'fees.structure.view', 'Fees'],
      [121, 'fees.structure.manage', 'Fees'],
      [122, 'fees.discounts.manage', 'Fees'],
      [123, 'fees.invoices.view', 'Fees'],
      [124, 'fees.invoices.generate', 'Fees'],
      [125, 'fees.payments.view', 'Fees'],
      [126, 'fees.payments.create', 'Fees'],
      [127, 'fees.payments.cancel', 'Fees'],
      [128, 'fees.reports.view', 'Fees'],
    ],
  },
  {
    id: 23,
    name: 'Attendance',
    permissions: [
      [130, 'attendance.take', 'Attendance'],
      [131, 'attendance.view', 'Attendance'],
      [132, 'attendance.edit_past', 'Attendance'],
      [133, 'attendance.reports.view', 'Attendance'],
    ],
  },
  {
    id: 24,
    name: 'Grading & Reports',
    permissions: [
      [140, 'grading.templates.manage', 'Grading'],
      [141, 'grades.enter', 'Grading'],
      [142, 'grades.view', 'Grading'],
      [143, 'grades.submit', 'Grading'],
      [144, 'grades.publish', 'Grading'],
      [145, 'grades.unlock', 'Grading'],
      [146, 'reportcards.view', 'Reports'],
      [147, 'reportcards.generate', 'Reports'],
      [148, 'reports.academic.view', 'Reports'],
    ],
  },
  {
    id: 25,
    name: 'Communication & Audit',
    permissions: [
      [150, 'messages.send', 'Messaging'],
      [151, 'messages.templates.manage', 'Messaging'],
      [152, 'announcements.view', 'Messaging'],
      [153, 'announcements.manage', 'Messaging'],
      [154, 'audit.view', 'Audit'],
    ],
  },
  {
    id: 26,
    name: 'Self-service',
    permissions: [
      [160, 'self.children.view', 'Self-service'],
      [161, 'self.records.view', 'Self-service'],
      [162, 'self.profile.manage', 'Self-service'],
    ],
  },
];

const allPermissions = CATEGORIES.flatMap((category) => category.permissions.map(([, name]) => name));
const inCategories = (...ids) =>
  CATEGORIES.filter((c) => ids.includes(c.id)).flatMap((c) => c.permissions.map(([, name]) => name));

const BASELINE = ['View Profile', 'Public Access', 'self.profile.manage', 'announcements.view'];

const TEACHER = [
  ...BASELINE,
  'academics.classes.view',
  'students.view',
  'attendance.take',
  'attendance.view',
  'grades.enter',
  'grades.view',
  'grades.submit',
  'reportcards.view',
  'messages.send',
];

// What a platform account can use while it is on the platform, outside any
// school: users, roles, schools and the platform's own audit log.
const PLATFORM_SCOPE = [...inCategories(1, 2), 'self.profile.manage'];

// They mark a parent's or student's own account, so no administrator has them.
const OWN_RECORDS_ONLY = ['self.children.view', 'self.records.view'];

// Only the Super Admin shapes roles (owner's decision of 2026-12-26). The API
// refuses everyone else, and seeding takes these from any other role or user.
const ROLE_MANAGEMENT = ['Add Role', 'Edit Role', 'Delete Role'];

// Specification 5.3. "own" cells (teacher, parent, student) also need an
// ownership check in the feature itself: assigned class, linked child or self.
const ROLE_PERMISSIONS = {
  // Everything, by the owner's decision of 2026-12-25 (the specification gave
  // only the platform). School permissions apply once the Super Admin enters a
  // school; on the platform they are set aside (see PLATFORM_SCOPE).
  super_admin: allPermissions.filter((name) => !OWN_RECORDS_ONLY.includes(name)),
  // Sees the roles but does not change them: the Super Admin does.
  school_admin: [
    ...inCategories(1, 20, 21, 22, 23, 24, 25).filter((name) => !ROLE_MANAGEMENT.includes(name)),
    'self.profile.manage',
  ],
  accountant: [
    ...BASELINE,
    'academics.classes.view',
    'students.view',
    'fees.structure.view',
    'fees.invoices.view',
    'fees.invoices.generate',
    'fees.payments.view',
    'fees.payments.create',
    'fees.reports.view',
    'messages.send',
  ],
  teacher: TEACHER,
  // View only: parents never record payments or generate invoices.
  parent: [
    ...BASELINE,
    'students.view',
    'fees.invoices.view',
    'fees.payments.view',
    'attendance.view',
    'grades.view',
    'reportcards.view',
    'self.children.view',
  ],
  student: [
    ...BASELINE,
    'students.view',
    'attendance.view',
    'grades.view',
    'reportcards.view',
    'self.records.view',
  ],
  registrar: [
    ...BASELINE,
    'academics.classes.view',
    'students.view',
    'students.manage',
    'students.import',
    'parents.view',
    'parents.manage',
  ],
  class_teacher: [...TEACHER, 'attendance.reports.view', 'reportcards.generate', 'reports.academic.view'],
  academic_coordinator: [
    ...BASELINE,
    'academics.classes.view',
    'students.view',
    'attendance.view',
    'grades.view',
    'grades.publish',
    'reportcards.view',
    'reportcards.generate',
    'reports.academic.view',
  ],
};

/**
 * A role gets its default permissions once, when a permission is new. After
 * that the Super Admin decides what each role holds, and seeding again after a
 * deploy never undoes it. The Super Admin's own role always holds everything,
 * and it alone the right to shape roles.
 */
async function seedPermissions() {
  const idByName = new Map();
  const known = new Set((await Permission.findAll({ attributes: ['id'] })).map((row) => row.id));

  const permissionRows = [];
  for (const { id: categoryId, name, permissions } of CATEGORIES) {
    await PermissionCategory.upsert({ id: categoryId, name, system: 1 });
    for (const [id, permission, group] of permissions) {
      idByName.set(permission, id);
      permissionRows.push([id, permission, 1, categoryId, group]);
    }
  }
  await upsertPermissions(permissionRows);

  const grants = [];
  for (const [roleKey, names] of Object.entries(ROLE_PERMISSIONS)) {
    for (const name of new Set(names)) {
      if (!idByName.has(name)) throw new Error(`Unknown permission "${name}" for role ${roleKey}`);
      const id = idByName.get(name);
      if (roleKey === 'super_admin' || !known.has(id)) grants.push([ROLE_IDS[roleKey], id, 1]);
    }
  }
  if (grants.length) await grantRolePermissions(grants);
  // Earlier releases gave them to the School Admin.
  await keepOnlyWithRole(ROLE_MANAGEMENT.map((name) => idByName.get(name)), ROLE_IDS.super_admin);
  // The roles of schools could be given platform permissions by mistake.
  await keepOnPlatform(inCategories(2).map((name) => idByName.get(name)), ROLE_IDS.super_admin);
}

module.exports = { seedPermissions, ROLE_PERMISSIONS, PLATFORM_SCOPE, ROLE_MANAGEMENT, allPermissions };
