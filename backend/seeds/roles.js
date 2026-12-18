const Role = require('../models/Role');

// System roles (specification 5.1): templates shared by every school, so they
// have no record_client_id. Ids are stable; code must use `key`.
const SYSTEM_ROLES = [
  { id: 1, key: 'super_admin', role: 'Super Admin', plural: 'Super Admins', color: '#6366f1' },
  { id: 2, key: 'school_admin', role: 'School Admin', plural: 'School Admins', color: '#0f766e' },
  { id: 3, key: 'accountant', role: 'Accountant', plural: 'Accountants', color: '#b45309' },
  { id: 4, key: 'teacher', role: 'Teacher', plural: 'Teachers', color: '#0369a1' },
  { id: 5, key: 'parent', role: 'Parent', plural: 'Parents', color: '#7c3aed' },
  { id: 6, key: 'student', role: 'Student', plural: 'Students', color: '#15803d' },
  { id: 7, key: 'registrar', role: 'Registrar', plural: 'Registrars', color: '#be185d' },
  { id: 8, key: 'class_teacher', role: 'Class Teacher', plural: 'Class Teachers', color: '#0891b2' },
  { id: 9, key: 'academic_coordinator', role: 'Academic Coordinator', plural: 'Academic Coordinators', color: '#4d7c0f' },
];

const ROLE_IDS = Object.fromEntries(SYSTEM_ROLES.map((role) => [role.key, role.id]));

async function seedRoles() {
  for (const role of SYSTEM_ROLES) {
    const parent = role.key === 'super_admin' ? null : ROLE_IDS.super_admin;
    await Role.upsert({ ...role, system: 1, record_client_id: null, parent });
  }
}

module.exports = { seedRoles, SYSTEM_ROLES, ROLE_IDS };
