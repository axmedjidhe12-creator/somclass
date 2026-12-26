const { Op } = require('sequelize');
const Role = require('../models/Role');
const Permission = require('../models/Permission');
const { fail, forbidden, notFound } = require('./errors');

const SUPER_ADMIN = 'super_admin';
const SCHOOL_ADMIN = 'school_admin';

// Permissions that reach beyond one school. Only a Super Admin may hold or
// grant them.
const PLATFORM_PERMISSIONS = ['platform.schools.view', 'platform.schools.manage', 'platform.audit.view'];

/**
 * Roles the caller can see. Roles without a school (record_client_id NULL) are
 * shared by every school: the built-in ones and those the Super Admin made. A
 * school also sees custom roles of its own, made before only the Super Admin
 * could. The Super Admin's role is seen on the platform only.
 */
const visibleRoleWhere = (req) =>
  req.tenant.platformAdmin
    ? { record_client_id: { [Op.or]: [null, req.tenant.clientId] } }
    : {
        [Op.or]: [
          { record_client_id: req.tenant.clientId },
          { record_client_id: null, [Op.or]: [{ key: null }, { key: { [Op.ne]: SUPER_ADMIN } }] },
        ],
      };

const isSuperAdmin = (req) => req.user.role_key === SUPER_ADMIN;

/**
 * Everyone but the Super Admin, the School Admin included, can hand out, or
 * take over an account with, only what they have themselves. So what the Super
 * Admin gives a role is as far as anyone in a school can reach.
 */
function assertWithinOwnRights(req, permissionNames) {
  if (isSuperAdmin(req)) return;
  if (permissionNames.some((name) => !name.startsWith('self.') && !req.user.permissions.includes(name))) {
    throw fail('BEYOND_OWN_RIGHTS');
  }
}

/** Throws unless the caller may grant every one of these permission ids. */
async function assertGrantablePermissions(req, permissionIds) {
  if (!permissionIds.length) return;
  const rows = await Permission.findAll({ where: { id: permissionIds }, attributes: ['permission'] });
  const names = rows.map((row) => row.permission);
  if (names.length !== permissionIds.length) throw notFound();
  if (!req.tenant.platformAdmin && names.some((name) => PLATFORM_PERMISSIONS.includes(name))) throw forbidden();
  assertWithinOwnRights(req, names);
}

/**
 * Only the Super Admin gives a user rights beyond their role. Anyone else may
 * only leave them as they are (`current`: the names the user has now).
 */
async function assertExtraPermissions(req, permissionIds, current = []) {
  if (isSuperAdmin(req)) return;
  const rows = permissionIds.length
    ? await Permission.findAll({ where: { id: permissionIds }, attributes: ['permission'] })
    : [];
  const asked = rows.map((row) => row.permission).sort();
  if (asked.length !== permissionIds.length || String(asked) !== String([...current].sort())) throw forbidden();
}

/** The role, if the caller may give it to a user. Throws otherwise. */
async function findAssignableRole(req, roleId) {
  const role = await Role.findOne({
    where: { [Op.and]: [{ id: roleId }, visibleRoleWhere(req)] },
    include: [{ model: Permission, attributes: ['permission'], through: { attributes: [] } }],
  });
  if (!role) throw notFound();
  assertWithinOwnRights(
    req,
    role.Permissions.map((permission) => permission.permission)
  );
  return role;
}

const assertNotSelf = (req, userId) => {
  if (Number(userId) === req.user.id) throw fail('OWN_ACCOUNT');
};

module.exports = {
  SUPER_ADMIN,
  SCHOOL_ADMIN,
  PLATFORM_PERMISSIONS,
  visibleRoleWhere,
  isSuperAdmin,
  assertWithinOwnRights,
  assertGrantablePermissions,
  assertExtraPermissions,
  findAssignableRole,
  assertNotSelf,
};
