const { Op } = require('sequelize');
const Role = require('../models/Role');
const Permission = require('../models/Permission');
const { fail, forbidden, notFound } = require('./errors');

const SUPER_ADMIN = 'super_admin';
const SCHOOL_ADMIN = 'school_admin';

// Permissions that reach beyond one school. Only a Super Admin may hold or
// grant them.
const PLATFORM_PERMISSIONS = ['platform.schools.view', 'platform.schools.manage', 'platform.audit.view'];

/** Roles the caller can see: their own custom ones and the built-in ones. */
const visibleRoleWhere = (req) => ({
  [Op.or]: [
    { record_client_id: req.tenant.clientId },
    {
      record_client_id: null,
      system: 1,
      key: req.tenant.platformAdmin ? SUPER_ADMIN : { [Op.ne]: SUPER_ADMIN },
    },
  ],
});

const isAdmin = (req) => [SUPER_ADMIN, SCHOOL_ADMIN].includes(req.user.role_key);

/**
 * Staff who may edit users or roles but are not administrators cannot hand out,
 * or take over an account with, anything they do not have themselves.
 */
function assertWithinOwnRights(req, permissionNames) {
  if (isAdmin(req)) return;
  if (permissionNames.some((name) => !name.startsWith('self.') && !req.user.permissions.includes(name))) {
    throw forbidden();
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
  assertWithinOwnRights,
  assertGrantablePermissions,
  findAssignableRole,
  assertNotSelf,
};
