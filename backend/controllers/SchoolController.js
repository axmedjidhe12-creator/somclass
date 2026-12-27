const express = require('express');
const { Op, fn, col } = require('sequelize');
const db = require('../database');
const AcademicYear = require('../models/AcademicYear');
const Client = require('../models/Client');
const Role = require('../models/Role');
const User = require('../models/User');
const { acceptFile } = require('../middlewares/acceptFile');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { today, activeYear } = require('../utils/academicHelpers');
const { audit, changes } = require('../utils/audit');
const { logoUrl } = require('../utils/brandingHelpers');
const { DATASETS, exportData } = require('../utils/dataExport');
const { fail, forbidden, notFound } = require('../utils/errors');
const { hashPassword, temporaryPassword } = require('../utils/passwordPolicy');
const { readPhoto, replacePhoto } = require('../utils/photoHelpers');
const { revokeUserSessions, describeSession, enteredTenant } = require('../utils/sessionHelpers');
const { resetPassword } = require('../utils/userHelpers');
const { SCHOOL_ADMIN } = require('../utils/accessHelpers');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse, phoneInput } = require('../utils/validate');

const { PLATFORM_ID } = Client;
const ATTRIBUTES = [
  'id', 'code', 'full_name', 'motto', 'email', 'phone', 'address',
  'country_code', 'currency', 'status', 'suspended_reason', 'createdAt',
  'receipt_prefix', 'billing_cutoff_day', 'weekend_days', 'pass_mark',
  'language', 'calendar', 'show_rank', 'logo_id',
];

const profileFields = {
  full_name: fields.text(150),
  motto: fields.optionalText(),
  phone: fields.phone,
  email: fields.email,
  address: fields.optionalText(),
};
// Only the school itself decides how it bills and which days it is open.
const ownFields = {
  ...profileFields,
  receipt_prefix: z
    .preprocess(
      (value) => (typeof value === 'string' && !value.trim() ? null : value),
      z.string().trim().toUpperCase().regex(/^[A-Z0-9]{1,10}$/, 'INVALID_RECEIPT_PREFIX').nullable()
    )
    .optional(),
  weekend_days: z
    .array(z.coerce.number().int().min(1).max(7))
    .max(6)
    .transform((days) => [...new Set(days)].sort()),
  language: z.enum(['so', 'en']),
  calendar: z.enum(['gregorian', 'ethiopian']),
  show_rank: z.union([z.boolean(), z.stringbool()]),
  pass_mark: z.coerce.number('REQUIRED').int('REQUIRED').min(1, 'REQUIRED').max(100, 'REQUIRED'),
  billing_cutoff_day: z.coerce.number('REQUIRED').int('REQUIRED').min(1, 'REQUIRED').max(31, 'REQUIRED'),
};
const schoolFields = {
  ...profileFields,
  code: fields.schoolCode,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  country_code: z.string().regex(/^\+[1-9]\d{0,3}$/),
};
const createSchema = z.object({
  ...schoolFields,
  currency: schoolFields.currency.default('ETB'),
  country_code: schoolFields.country_code.default('+251'),
  admin: z.object({
    first_name: fields.text(100),
    last_name: fields.text(100),
    username: fields.username,
    phone: fields.phone,
    email: fields.email,
  }),
});

async function saveSchool(req, school, input) {
  input.phone = phoneInput(input.phone, input.country_code ?? school.country_code);
  const difference = changes(school, input);
  if (!difference) return;
  await school.update({ ...input, updated_by: req.user.id });
  await audit(req, { action: 'settings.change', entity: 'school', entityId: school.id, ...difference });
}

//#region platform: every school, for the Super Admin
const platform = express.Router();

async function findSchool(id) {
  const school = await Client.findOne({
    where: { [Op.and]: [{ id }, { id: { [Op.ne]: PLATFORM_ID } }] },
    attributes: ATTRIBUTES,
  });
  if (!school) throw notFound();
  return school;
}

/** School id to its head counts and latest sign-in. */
async function usageOf(schoolIds) {
  const rows = await User.findAll({
    where: { record_client_id: schoolIds },
    attributes: [
      'record_client_id',
      [fn('COUNT', col('id')), 'users'],
      [fn('SUM', col('active')), 'active_users'],
      [fn('MAX', col('last_login_at')), 'last_activity_at'],
    ],
    group: ['record_client_id'],
    raw: true,
  });
  const usage = new Map(rows.map((row) => [row.record_client_id, row]));
  return (id) => {
    const { users = 0, active_users = 0, last_activity_at = null } = usage.get(id) ?? {};
    return { users: Number(users), active_users: Number(active_users), last_activity_at };
  };
}

platform.get('/', verifyRoles(Roles.school_findAllRoles), async (req, res) => {
  const schools = await Client.findAll({
    where: { id: { [Op.ne]: PLATFORM_ID } },
    attributes: ATTRIBUTES,
    order: [['id', 'DESC']],
  });
  const usage = await usageOf(schools.map((school) => school.id));
  return res.json(schools.map((school) => ({ ...school.toJSON(), ...usage(school.id) })));
});

platform.get('/:id', verifyRoles(Roles.school_findAllRoles), async (req, res) => {
  const school = await findSchool(req.params.id);
  const [usage, admins] = await Promise.all([
    usageOf([school.id]),
    User.findAll({
      where: { record_client_id: school.id },
      attributes: ['id', 'first_name', 'last_name', 'username', 'phone', 'active', 'last_login_at'],
      include: [{ model: Role, as: 'roles', attributes: [], where: { key: SCHOOL_ADMIN } }],
      order: [['id', 'ASC']],
    }),
  ]);
  return res.json({ ...school.toJSON(), ...usage(school.id), admins });
});

platform.post('/', verifyRoles(Roles.school_saveRoles), async (req, res) => {
  const { admin, ...input } = parse(createSchema, req.body);
  input.phone = phoneInput(input.phone, input.country_code);
  admin.phone = phoneInput(admin.phone, input.country_code);
  if (await Client.count({ where: { code: input.code } })) throw fail('SCHOOL_CODE_TAKEN');

  const password = temporaryPassword();
  const passwordHash = await hashPassword(password);
  const role = await Role.findOne({ where: { key: SCHOOL_ADMIN, record_client_id: null }, rejectOnEmpty: true });
  const by = { added_by: req.user.id, updated_by: req.user.id };

  // A school without its administrator would be unusable: both or neither.
  const school = await db.transaction(async (transaction) => {
    const created = await Client.create({ ...input, ...by }, { transaction });
    await User.create(
      {
        ...admin,
        ...by,
        role_id: role.id,
        record_client_id: created.id,
        password: passwordHash,
        must_change_password: true,
      },
      { transaction }
    );
    await audit(
      req,
      {
        action: 'school.create',
        entity: 'school',
        entityId: created.id,
        newValue: { code: created.code, name: created.full_name, admin: admin.username },
      },
      { transaction }
    );
    return created;
  });

  return res.status(201).json({
    id: school.id,
    code: school.code,
    username: admin.username,
    temporaryPassword: password,
  });
});

platform.patch('/:id', verifyRoles(Roles.school_saveRoles), async (req, res) => {
  const input = parse(z.object(schoolFields).partial(), req.body);
  await saveSchool(req, await findSchool(req.params.id), input);
  return res.json({ message: 'Successfully Updated' });
});

platform.post('/:id/suspend', verifyRoles(Roles.school_saveRoles), async (req, res) => {
  const { reason } = parse(z.object({ reason: fields.reason }), req.body);
  const school = await findSchool(req.params.id);
  await school.update({ status: 'suspended', suspended_reason: reason, updated_by: req.user.id });
  const users = await User.findAll({ where: { record_client_id: school.id }, attributes: ['id'] });
  await revokeUserSessions(users.map((user) => user.id));
  await audit(req, { action: 'school.suspend', entity: 'school', entityId: school.id, newValue: { reason } });
  return res.json({ message: 'Successfully Updated' });
});

platform.post('/:id/activate', verifyRoles(Roles.school_saveRoles), async (req, res) => {
  const school = await findSchool(req.params.id);
  await school.update({ status: 'active', suspended_reason: null, updated_by: req.user.id });
  await audit(req, { action: 'school.activate', entity: 'school', entityId: school.id });
  return res.json({ message: 'Successfully Updated' });
});

platform.post('/:id/reset-admin-password', verifyRoles(Roles.school_saveRoles), async (req, res) => {
  const { userId } = parse(z.object({ userId: fields.id }), req.body);
  const school = await findSchool(req.params.id);
  const user = await User.findOne({
    where: { id: userId, record_client_id: school.id },
    include: [{ model: Role, as: 'roles', where: { key: SCHOOL_ADMIN } }],
  });
  if (!user) throw notFound();
  return res.json({ code: school.code, username: user.username, temporaryPassword: await resetPassword(req, user) });
});

/**
 * The Super Admin enters a school to work in it as its administrator would.
 * The browser then names the school on every request (SCHOOL_HEADER). The
 * school's own activity log shows who came in.
 */
platform.post('/:id/enter', verifyRoles(Roles.school_enterRoles), async (req, res) => {
  if (!req.tenant.platformAdmin) throw forbidden();
  const school = await Client.findOne({ where: { [Op.and]: [{ id: req.params.id }, { id: { [Op.ne]: PLATFORM_ID } }] } });
  if (!school) throw notFound();
  await audit(req, { action: 'school.enter', entity: 'school', entityId: school.id, schoolId: school.id });
  req.tenant = enteredTenant(req.sessionUser, school);
  return res.json(await describeSession(req, req.sessionUser));
});
//#endregion

//#region own school, for the School Admin
const own = express.Router();

own.get('/', verifyRoles(Roles.school_ownRoles), async (req, res) => {
  const school = await Client.findByPk(req.tenant.clientId, { attributes: ATTRIBUTES });
  return res.json({ ...school.toJSON(), logo_url: await logoUrl(school, req) });
});

// The code, currency and status stay with the platform.
own.patch('/', verifyRoles(Roles.school_ownRoles), async (req, res) => {
  await saveSchool(req, req.tenant.school, parse(z.object(ownFields).partial(), req.body));
  return res.json({ message: 'Successfully Updated' });
});

/** Without a file the logo is removed. */
own.put('/logo', verifyRoles(Roles.school_ownRoles), acceptFile, async (req, res) => {
  const { school } = req.tenant;
  const logo = await readPhoto(req);
  await replacePhoto(school, logo, 'logo_id');
  const newValue = { logo: logo ? 'changed' : null };
  await audit(req, { action: 'settings.change', entity: 'school', entityId: school.id, newValue });
  return res.json({ logo_url: await logoUrl(school, req) });
});

const exportSchema = z.object({
  yearId: fields.optionalId,
  lang: z.enum(['so', 'en']).default('so'),
});

/** Everything the school keeps here, so it never depends on us for its own data. */
own.get('/export/:dataset', verifyRoles(Roles.school_ownRoles), verifyRoles(Roles.student_exportRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const { dataset } = parse(z.object({ dataset: z.enum(DATASETS) }), req.params);
  const { yearId, lang } = parse(exportSchema, req.query);
  const year = yearId ? await scoped(AcademicYear, schoolId).findByPk(yearId) : await activeYear(schoolId);
  if (yearId && !year) throw notFound();
  const file = await exportData(schoolId, dataset, year?.id, lang);
  await audit(req, { action: 'data.export', entity: 'school', entityId: schoolId, newValue: { dataset, year: year?.name ?? null } });
  res.attachment(`somclass-${dataset}-${today()}.xlsx`);
  return res.send(file);
});
//#endregion

module.exports = { platform, own };
