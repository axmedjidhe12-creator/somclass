const express = require('express');
const { Op } = require('sequelize');
const Permission = require('../models/Permission');
const PermissionCategory = require('../models/PermissionCategory');
const Role = require('../models/Role');
const RolePermission = require('../models/RolePermission');
const User = require('../models/User');
const UserUpload = require('../models/UserUpload');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { audit } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const { parsePermissionIds, pruneUserPermissionsForRoleChange } = require('../utils/permissionHelpers');
const { resolveMediaUrl } = require('../utils/r2Storage');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');
const {
  PLATFORM_PERMISSIONS,
  assertGrantablePermissions,
  assertWithinOwnRights,
  visibleRoleWhere,
} = require('../utils/accessHelpers');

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
  const [roles, categories, users] = await Promise.all([
    Role.findAll({ where: visibleRoleWhere(req), include: [permissionInclude()], order: [['id', 'ASC']] }),
    PermissionCategory.findAll(),
    scoped(User, req.tenant.clientId).findAll({
      attributes: ['id', 'first_name', 'last_name', 'role_id'],
      include: [{ model: UserUpload, as: 'url', attributes: ['filepath'] }],
    }),
  ]);
  return res.json(
    roles.map(({ id, role, key, plural, color, system, Permissions }) => ({
      id,
      role,
      key,
      plural,
      color,
      system,
      permissions: byCategory(categories, Permissions),
      users: users
        .filter((user) => user.role_id === id)
        .map((user) => ({
          id: user.id,
          name: `${user.first_name} ${user.last_name}`.trim(),
          img_url: resolveMediaUrl(user.url?.filepath, req),
        })),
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

/** A custom role of the caller's school. Built-in roles are shared: read only. */
async function findOwnRole(req, id) {
  const role = await Role.findOne({
    where: { [Op.and]: [{ id }, visibleRoleWhere(req)] },
    include: [permissionInclude()],
  });
  if (!role) throw notFound();
  if (role.record_client_id !== req.tenant.clientId) throw fail('SYSTEM_ROLE');
  assertWithinOwnRights(req, names(role.Permissions));
  return role;
}

async function setPermissions(req, role, permissionIds) {
  await RolePermission.destroy({ where: { role_id: role.id } });
  await RolePermission.bulkCreate(
    permissionIds.map((permission_id) => ({ role_id: role.id, permission_id, system: 0, added_by: req.user.id }))
  );
}

route.post('/', verifyRoles(Roles.role_createRoles), async (req, res) => {
  const { permissions, ...input } = parse(createSchema, req.body);
  const permissionIds = parsePermissionIds(permissions);
  await assertGrantablePermissions(req, permissionIds);
  const role = await scoped(Role, req.tenant.clientId).create({
    ...input,
    added_by: req.user.id,
    updated_by: req.user.id,
  });
  await setPermissions(req, role, permissionIds);
  await audit(req, { action: 'role.create', entity: 'role', entityId: role.id, newValue: { role: role.role } });
  return res.status(201).json({ id: role.id, message: 'Successfully Created' });
});

route.put('/', verifyRoles(Roles.role_saveRoles), async (req, res) => {
  const { id, permissions, ...input } = parse(updateSchema, req.body);
  const role = await findOwnRole(req, id);
  const before = names(role.Permissions);
  const permissionIds = permissions === undefined ? null : parsePermissionIds(permissions);
  if (permissionIds) await assertGrantablePermissions(req, permissionIds);

  await role.update({ ...input, updated_by: req.user.id });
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
  const role = await findOwnRole(req, id);
  if (await User.count({ where: { role_id: role.id } })) throw fail('ROLE_IN_USE');
  await RolePermission.destroy({ where: { role_id: role.id } });
  await role.destroy();
  await audit(req, { action: 'role.delete', entity: 'role', entityId: role.id, oldValue: { role: role.role } });
  return res.json({ message: 'Successfully Deleted' });
});

module.exports = route;
