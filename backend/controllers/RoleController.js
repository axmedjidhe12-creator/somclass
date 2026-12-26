const express = require('express');
const { Op, fn, col } = require('sequelize');
const Client = require('../models/Client');
const Permission = require('../models/Permission');
const PermissionCategory = require('../models/PermissionCategory');
const Role = require('../models/Role');
const RolePermission = require('../models/RolePermission');
const User = require('../models/User');
const UserUpload = require('../models/UserUpload');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { audit } = require('../utils/audit');
const { fail, forbidden, notFound } = require('../utils/errors');
const { parsePermissionIds, pruneUserPermissionsForRoleChange } = require('../utils/permissionHelpers');
const { resolveMediaUrl } = require('../utils/r2Storage');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');
const {
  PLATFORM_PERMISSIONS,
  assertGrantablePermissions,
  SUPER_ADMIN,
  isSuperAdmin,
  visibleRoleWhere,
} = require('../utils/accessHelpers');

const { PLATFORM_ID } = Client;
const route = express.Router();

const permissionInclude = () => ({
  model: Permission,
  attributes: ['id', 'permission', 'category_id'],
  through: { attributes: [] },
});

const names = (permissions) => permissions.map((p) => p.permission).sort();

const byCategory = (categories, permissions) =>
  categories
    .map(({ id, name }) => ({
      id,
      category: name,
      permissions: permissions
        .filter((permission) => permission.category_id === id)
        .map(({ id: permissionId, permission }) => ({ id: permissionId, permission })),
    }))
    .filter((category) => category.permissions.length);

route.get('/', verifyRoles(Roles.role_findAllRoles), async (req, res) => {
  const [roles, categories, users, everywhere] = await Promise.all([
    Role.findAll({ where: visibleRoleWhere(req), include: [permissionInclude()], order: [['id', 'ASC']] }),
    PermissionCategory.findAll(),
    scoped(User, req.tenant.clientId).findAll({
      attributes: ['id', 'first_name', 'last_name', 'role_id'],
      include: [{ model: UserUpload, as: 'url', attributes: ['filepath'] }],
    }),
    // On the platform the users of a shared role are in the schools: count them all.
    req.tenant.platformAdmin
      ? User.findAll({ attributes: ['role_id', [fn('COUNT', col('id')), 'count']], group: ['role_id'], raw: true })
      : null,
  ]);
  const countOf = everywhere && new Map(everywhere.map((row) => [row.role_id, Number(row.count)]));
  return res.json(
    roles.map((row) => ({
      id: row.id,
      role: row.role,
      key: row.key,
      plural: row.plural,
      color: row.color,
      system: row.system,
      // Shared by every school: a change reaches all of them
      shared: row.record_client_id === null,
      editable: isEditable(req, row),
      permissions: byCategory(categories, row.Permissions),
      users: users
        .filter((user) => user.role_id === row.id)
        .map((user) => ({
          id: user.id,
          name: `${user.first_name} ${user.last_name}`.trim(),
          img_url: resolveMediaUrl(user.url?.filepath, req),
        })),
      ...(countOf && { user_count: countOf.get(row.id) ?? 0 }),
    }))
  );
});

/** Permissions that can be put in a role here, grouped for the forms. */
route.get('/permissions', verifyRoles(Roles.role_findAllRoles), async (req, res) => {
  const [categories, permissions] = await Promise.all([
    PermissionCategory.findAll(),
    Permission.findAll({
      where: req.tenant.platformAdmin ? {} : { permission: { [Op.notIn]: PLATFORM_PERMISSIONS } },
      attributes: ['id', 'permission', 'category_id'],
    }),
  ]);
  return res.json(byCategory(categories, permissions));
});

const roleFields = {
  role: fields.text(100),
  plural: fields.optionalText(100),
  color: z.string().regex(/^#[0-9a-fA-F]{6,8}$/).optional(),
  permissions: z.any().optional(),
};
const createSchema = z.object(roleFields);
const updateSchema = z.object({ ...roleFields, id: fields.id }).partial().required({ id: true });

/** Platform permissions belong only to the platform's own roles, never to a school's. */
async function assertFitsRole(clientId, permissionIds) {
  if (clientId === PLATFORM_ID || !permissionIds.length) return;
  if (await Permission.count({ where: { id: permissionIds, permission: PLATFORM_PERMISSIONS } })) {
    throw fail('PLATFORM_RIGHTS');
  }
}

/**
 * Only the Super Admin shapes roles. On the platform: the shared roles, built-in
 * ones included, so a change reaches every school, and the platform's own.
 * Inside a school: that school's own custom roles. Their own role stays whole.
 */
const isEditable = (req, role) =>
  isSuperAdmin(req) &&
  role.key !== SUPER_ADMIN &&
  (req.tenant.platformAdmin
    ? role.record_client_id === null || role.record_client_id === req.tenant.clientId
    : role.record_client_id === req.tenant.clientId);

async function findEditableRole(req, id) {
  if (!isSuperAdmin(req)) throw forbidden();
  const role = await Role.findOne({
    where: { [Op.and]: [{ id }, visibleRoleWhere(req)] },
    include: [permissionInclude()],
  });
  if (!role) throw notFound();
  if (!isEditable(req, role)) throw fail('SYSTEM_ROLE');
  return role;
}

async function setPermissions(req, role, permissionIds) {
  await RolePermission.destroy({ where: { role_id: role.id } });
  await RolePermission.bulkCreate(
    permissionIds.map((permission_id) => ({ role_id: role.id, permission_id, system: 0, added_by: req.user.id }))
  );
}

route.post('/', verifyRoles(Roles.role_createRoles), async (req, res) => {
  if (!isSuperAdmin(req)) throw forbidden();
  const { permissions, ...input } = parse(createSchema, req.body);
  const permissionIds = parsePermissionIds(permissions);
  await assertGrantablePermissions(req, permissionIds);
  // Made on the platform, a role is shared by every school.
  const clientId = req.tenant.platformAdmin ? null : req.tenant.clientId;
  await assertFitsRole(clientId, permissionIds);
  const role = await Role.create({
    ...input,
    record_client_id: clientId,
    added_by: req.user.id,
    updated_by: req.user.id,
  });
  await setPermissions(req, role, permissionIds);
  await audit(req, { action: 'role.create', entity: 'role', entityId: role.id, newValue: { role: role.role } });
  return res.status(201).json({ id: role.id, message: 'Successfully Created' });
});

route.put('/', verifyRoles(Roles.role_saveRoles), async (req, res) => {
  const { id, permissions, ...input } = parse(updateSchema, req.body);
  const role = await findEditableRole(req, id);
  const before = names(role.Permissions);
  const permissionIds = permissions === undefined ? null : parsePermissionIds(permissions);
  if (permissionIds) {
    await assertGrantablePermissions(req, permissionIds);
    await assertFitsRole(role.record_client_id, permissionIds);
  }

  // A built-in role keeps its names: they come with the system, in both languages.
  const values = role.system ? { ...(input.color && { color: input.color }) } : input;
  await role.update({ ...values, updated_by: req.user.id });
  if (permissionIds) {
    await setPermissions(req, role, permissionIds);
    // Clear direct copies on members so removed role grants cannot stick.
    await pruneUserPermissionsForRoleChange(role.id);
    const after = names(await role.getPermissions());
    await audit(req, {
      action: 'role.permissions.change',
      entity: 'role',
      entityId: role.id,
      oldValue: { removed: before.filter((name) => !after.includes(name)) },
      newValue: { role: role.role, added: after.filter((name) => !before.includes(name)) },
    });
  }
  return res.json({ message: 'Successfully Updated' });
});

route.delete('/', verifyRoles(Roles.role_destroyRoles), async (req, res) => {
  const { id } = parse(z.object({ id: fields.id }), req.body);
  const role = await findEditableRole(req, id);
  // Built-in roles are kept: the code relies on them.
  if (role.system) throw fail('SYSTEM_ROLE');
  if (await User.count({ where: { role_id: role.id } })) throw fail('ROLE_IN_USE');
  await RolePermission.destroy({ where: { role_id: role.id } });
  await role.destroy();
  await audit(req, { action: 'role.delete', entity: 'role', entityId: role.id, oldValue: { role: role.role } });
  return res.json({ message: 'Successfully Deleted' });
});

module.exports = route;
