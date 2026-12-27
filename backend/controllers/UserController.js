const express = require('express');
const { Op, literal } = require('sequelize');
const Role = require('../models/Role');
const User = require('../models/User');
const UserUpload = require('../models/UserUpload');
const { acceptFile } = require('../middlewares/acceptFile');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { audit, changes } = require('../utils/audit');
const { notFound } = require('../utils/errors');
const { resolveMediaUrl } = require('../utils/r2Storage');
const { readPhoto, replacePhoto } = require('../utils/photoHelpers');
const { parsePermissionIds, replaceUserExtraPermissions } = require('../utils/permissionHelpers');
const { hashPassword, temporaryPassword } = require('../utils/passwordPolicy');
const { describeSession, findSessionUser, permissionsOf, revokeUserSessions } = require('../utils/sessionHelpers');
const { scoped } = require('../utils/tenantScope');
const { assertIdentityFree, resetPassword } = require('../utils/userHelpers');
const { z, fields, parse, phoneInput } = require('../utils/validate');
const {
  findAssignableRole,
  assertGrantablePermissions,
  assertExtraPermissions,
  assertWithinOwnRights,
  assertNotSelf,
} = require('../utils/accessHelpers');

const route = express.Router();

const profileFields = {
  first_name: fields.text(100),
  last_name: fields.text(100),
  phone: fields.phone,
  email: fields.email,
  gender: z.enum(['Male', 'Female']).optional(),
  date_of_birth: z.preprocess((value) => (value === '' ? null : value), z.iso.date().nullable()).optional(),
  about_me: fields.optionalText(1000),
};
const userFields = { ...profileFields, username: fields.username, role: fields.id, permissions: z.any().optional() };

const createSchema = z.object(userFields);
const updateSchema = z.object({ ...userFields, id: fields.id }).partial().required({ id: true });
const profileSchema = z.object({ ...profileFields, language: z.enum(['en', 'so']) }).partial();

const schoolUsers = (req) => scoped(User, req.tenant.clientId);
const findSchoolUser = async (req, id) => {
  const user = await findSessionUser({ id, record_client_id: req.tenant.clientId });
  if (!user) throw notFound();
  return user;
};

/** A user of the caller's school, whose rights do not exceed the caller's. */
async function findManagedUser(req, id) {
  const user = await findSchoolUser(req, id);
  assertWithinOwnRights(req, permissionsOf(user));
  return user;
}

const names = (permissions) => permissions.map((p) => p.permission).sort();

const summary = (req, user) => ({
  id: user.id,
  first_name: user.first_name,
  last_name: user.last_name,
  full_name: `${user.first_name} ${user.last_name}`.trim(),
  username: user.username,
  email: user.email,
  phone: user.phone,
  gender: user.gender,
  active: user.active,
  role: user.roles?.role,
  role_key: user.roles?.key ?? null,
  role_id: user.role_id,
  last_login_at: user.last_login_at,
  img_url: resolveMediaUrl(user.url?.filepath, req),
});

// Logins of students and parents are managed from their own pages.
const LINKED_USERS = literal(
  '(SELECT user_id FROM Students WHERE user_id IS NOT NULL UNION SELECT user_id FROM Parents WHERE user_id IS NOT NULL)'
);

route.get('/', verifyRoles(Roles.user_findAllRoles), async (req, res) => {
  const users = await schoolUsers(req).findAll({
    where: { id: { [Op.notIn]: LINKED_USERS } },
    include: [
      { model: Role, as: 'roles', attributes: ['role', 'key'] },
      { model: UserUpload, as: 'url', attributes: ['filepath'] },
    ],
    order: [['id', 'DESC']],
  });
  return res.json(users.map((user) => summary(req, user)));
});

route.get('/:id', verifyRoles(Roles.user_findOneRoles), async (req, res) => {
  const user = await findSchoolUser(req, req.params.id);
  return res.json({
    ...summary(req, user),
    date_of_birth: user.date_of_birth,
    about_me: user.about_me,
    createdAt: user.createdAt,
    permissions: permissionsOf(user),
    // Assigned to this user on top of the role; seeds the edit form.
    direct_permissions: names(user.Permissions),
  });
});

route.post('/', verifyRoles(Roles.user_createRoles), acceptFile, async (req, res) => {
  const { role: roleId, permissions, ...input } = parse(createSchema, req.body);
  const permissionIds = parsePermissionIds(permissions);
  input.phone = phoneInput(input.phone, req.tenant.school.country_code);
  const role = await findAssignableRole(req, roleId);
  await assertGrantablePermissions(req, permissionIds);
  await assertExtraPermissions(req, permissionIds);
  await assertIdentityFree(req.tenant.clientId, input);
  const photo = await readPhoto(req);

  const password = temporaryPassword();
  const user = await schoolUsers(req).create({
    ...input,
    role_id: role.id,
    password: await hashPassword(password),
    must_change_password: true,
    language: req.tenant.school.language,
    added_by: req.user.id,
    updated_by: req.user.id,
  });
  await replaceUserExtraPermissions({ userId: user.id, roleId: role.id, permissionIds, addedBy: req.user.id });
  if (photo) await replacePhoto(user, photo);
  await audit(req, {
    action: 'user.create',
    entity: 'user',
    entityId: user.id,
    newValue: { username: user.username, role: role.role },
  });
  return res.status(201).json({ id: user.id, username: user.username, temporaryPassword: password });
});

// Before PUT "/", which edits somebody else and needs a permission.
route.put('/profile', verifyRoles.anyUser, acceptFile, async (req, res) => {
  const input = parse(profileSchema, req.body);
  const user = req.sessionUser;
  // Their own school: a Super Admin inside another one stays a platform account.
  input.phone = phoneInput(input.phone, user.ClientUser.country_code);
  await assertIdentityFree(user.record_client_id, input, user.id);
  const photo = await readPhoto(req);

  await user.update({ ...input, updated_by: user.id });
  if (photo) await replacePhoto(user, photo);
  return res.json(await describeSession(req, await findSessionUser({ id: user.id })));
});

route.put('/', verifyRoles(Roles.user_saveRoles), acceptFile, async (req, res) => {
  const { id, role: roleId, permissions, ...input } = parse(updateSchema, req.body);
  const user = await findManagedUser(req, id);
  const isSelf = user.id === req.user.id;
  const newRole = roleId && roleId !== user.role_id ? await findAssignableRole(req, roleId) : null;
  // Nobody changes their own access, not even an administrator by accident.
  if (newRole) assertNotSelf(req, user.id);
  const permissionIds = permissions === undefined || isSelf ? null : parsePermissionIds(permissions);
  if (permissionIds) {
    await assertGrantablePermissions(req, permissionIds);
    await assertExtraPermissions(req, permissionIds, names(user.Permissions));
  }
  input.phone = phoneInput(input.phone, req.tenant.school.country_code);
  await assertIdentityFree(req.tenant.clientId, input, user.id);
  const photo = await readPhoto(req);

  const difference = changes(user, input);
  const before = { role: user.roles?.role, extra: names(user.Permissions) };
  await user.update({ ...input, ...(newRole && { role_id: newRole.id }), updated_by: req.user.id });
  if (permissionIds) {
    await replaceUserExtraPermissions({ userId: user.id, roleId: user.role_id, permissionIds, addedBy: req.user.id });
  }
  if (photo) await replacePhoto(user, photo);

  const about = { entity: 'user', entityId: user.id };
  if (difference) await audit(req, { ...about, action: 'user.update', ...difference });
  const after = { role: newRole?.role ?? before.role, extra: names(await user.getPermissions()) };
  if (newRole || String(before.extra) !== String(after.extra)) {
    await audit(req, { ...about, action: 'user.role.change', oldValue: before, newValue: after });
  }
  return res.json({ message: 'Successfully Updated' });
});

// Users are never deleted: their payments, grades and audit records stay.
const setActive = (active) => async (req, res) => {
  const user = await findManagedUser(req, req.params.id);
  assertNotSelf(req, user.id);
  await user.update({ active, updated_by: req.user.id });
  if (!active) await revokeUserSessions(user.id);
  await audit(req, { action: active ? 'user.activate' : 'user.deactivate', entity: 'user', entityId: user.id });
  return res.json({ message: 'Successfully Updated' });
};
route.post('/:id/deactivate', verifyRoles(Roles.user_statusRoles), setActive(false));
route.post('/:id/activate', verifyRoles(Roles.user_statusRoles), setActive(true));

route.post('/:id/reset-password', verifyRoles(Roles.user_saveRoles), async (req, res) => {
  const user = await findManagedUser(req, req.params.id);
  assertNotSelf(req, user.id);
  return res.json({ username: user.username, temporaryPassword: await resetPassword(req, user) });
});

module.exports = route;
