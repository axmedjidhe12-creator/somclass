const { Op } = require('sequelize');
const Role = require('../models/Role');
const Permission = require('../models/Permission');
const { forbidden, notFound } = require('./errors');

const SUPER_ADMIN = 'super_admin';

// Permissions that reach beyond one school. Only a Super Admin may hold or
// grant them.
const PLATFORM_PERMISSIONS = ['Manage Clients', 'Manage Companies'];

/** `where` for records the caller may touch: everything, or only their school. */
const tenantWhere = (req, where = {}) =>
  req.tenant.isSuperAdmin ? where : { ...where, record_client_id: req.tenant.clientId };

/** School a new record belongs to. Only a Super Admin may choose another one. */
const writableClientId = (req, requested) =>
  req.tenant.isSuperAdmin ? requested || req.tenant.clientId : req.tenant.clientId;

/** The role, if the caller may give it to a user. Throws otherwise. */
async function findAssignableRole(req, roleId) {
  const role = roleId ? await Role.findOne({ where: { id: roleId } }) : null;
  if (!role) throw notFound("Role doesn't exist");
  if (req.tenant.isSuperAdmin) return role;

  const ownRole = role.record_client_id === req.tenant.clientId;
  const systemTemplate = role.record_client_id === null && Boolean(role.system);
  if (role.key === SUPER_ADMIN || !(ownRole || systemTemplate)) throw notFound("Role doesn't exist");
  return role;
}

/** Throws when a school user tries to hand out a platform permission. */
async function assertGrantablePermissions(req, permissionIds) {
  if (req.tenant.isSuperAdmin || !permissionIds.length) return;
  const blocked = await Permission.count({
    where: { id: { [Op.in]: permissionIds }, permission: { [Op.in]: PLATFORM_PERMISSIONS } },
  });
  if (blocked > 0) throw forbidden('You cannot grant platform permissions.');
}

module.exports = {
  SUPER_ADMIN,
  PLATFORM_PERMISSIONS,
  tenantWhere,
  writableClientId,
  findAssignableRole,
  assertGrantablePermissions,
};
