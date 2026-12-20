const express = require('express');
const { Op } = require('sequelize');
const Announcement = require('../models/Announcement');
const Class = require('../models/Class');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { today, activeYear, concernedClassIds, nameOfUser, viewerOf } = require('../utils/academicHelpers');
const { audit, changes } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const route = express.Router();
const GROUP_OF = { office: 'staff', teacher: 'staff', parent: 'parents', student: 'students' };

const schema = z.object({
  title: fields.text(120),
  body: fields.text(3000),
  audience: z.enum(['all', 'staff', 'parents', 'students', 'class'], 'REQUIRED'),
  class_id: fields.optionalId,
  published_at: fields.optionalDate,
  expires_at: fields.optionalDate,
});

/** Announcements of today that are meant for the caller. */
async function forCaller(req) {
  const now = today();
  return {
    published_at: { [Op.lte]: now },
    [Op.and]: [
      { [Op.or]: [{ expires_at: null }, { expires_at: { [Op.gte]: now } }] },
      {
        [Op.or]: [
          { audience: ['all', GROUP_OF[viewerOf(req)]] },
          { audience: 'class', class_id: await concernedClassIds(req) },
        ],
      },
    ],
  };
}

/** For the caller; with `all` every one, also past and coming, for whoever writes them. */
route.get('/', verifyRoles(Roles.announcement_viewRoles), async (req, res) => {
  const all = req.query.all === '1' && req.user.permissions.includes('announcements.manage');
  const rows = await scoped(Announcement, req.tenant.clientId).findAll({
    where: all ? {} : await forCaller(req),
    include: [
      { model: Class, as: 'class', attributes: ['id', 'name'] },
      { model: User, as: 'author', attributes: ['id', 'first_name', 'last_name'] },
    ],
    order: [
      ['published_at', 'DESC'],
      ['id', 'DESC'],
    ],
    limit: 100,
  });
  return res.json(
    rows.map(({ id, title, body, audience, class_id, class: ofClass, published_at, expires_at, author }) => ({
      id,
      title,
      body,
      audience,
      class_id,
      class: ofClass?.name ?? null,
      published_at,
      expires_at,
      author: nameOfUser(author),
    }))
  );
});

//#region writing them
async function checked(req) {
  const input = parse(schema, req.body);
  input.published_at ??= today();
  if (input.expires_at && input.expires_at < input.published_at) throw fail('INVALID_DATES');
  if (input.audience !== 'class') return { ...input, class_id: null };
  if (!input.class_id) throw fail('REQUIRED');
  const found = await scoped(Class, req.tenant.clientId).findByPk(input.class_id);
  if (!found) throw notFound();
  if (found.academic_year_id !== (await activeYear(req.tenant.clientId))?.id) throw fail('CLASS_NOT_IN_ACTIVE_YEAR');
  return input;
}

async function findOwn(req) {
  const row = await scoped(Announcement, req.tenant.clientId).findByPk(req.params.id);
  if (!row) throw notFound();
  return row;
}

const log = (req, verb, row, values) =>
  audit(req, { action: `announcement.${verb}`, entity: 'announcement', entityId: row.id, ...values });

route.post('/', verifyRoles(Roles.announcement_saveRoles), async (req, res) => {
  const input = await checked(req);
  const row = await scoped(Announcement, req.tenant.clientId).create({ ...input, added_by: req.user.id });
  await log(req, 'create', row, { newValue: { title: row.title, audience: row.audience } });
  return res.status(201).json({ id: row.id });
});

route.put('/:id', verifyRoles(Roles.announcement_saveRoles), async (req, res) => {
  const row = await findOwn(req);
  const input = await checked(req);
  const difference = changes(row, input);
  if (difference) {
    await row.update(input);
    await log(req, 'update', row, difference);
  }
  return res.json({ message: 'Successfully Updated' });
});

route.delete('/:id', verifyRoles(Roles.announcement_saveRoles), async (req, res) => {
  const row = await findOwn(req);
  await row.destroy();
  await log(req, 'delete', row, { oldValue: { title: row.title } });
  return res.json({ message: 'Successfully Deleted' });
});
//#endregion

module.exports = route;
