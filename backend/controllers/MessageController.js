const express = require('express');
const db = require('../database');
const MessageLog = require('../models/MessageLog');
const MessageTemplate = require('../models/MessageTemplate');
const Student = require('../models/Student');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { nameOfUser } = require('../utils/academicHelpers');
const { audit } = require('../utils/audit');
const { fail } = require('../utils/errors');
const { prepareMessage, recipientOf } = require('../utils/messageHelpers');
const { MESSAGES, unknownIn } = require('../utils/messageTexts');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const route = express.Router();
const KEYS = Object.keys(MESSAGES);
const LANGUAGES = ['so', 'en'];

//#region templates
route.get('/templates', verifyRoles(Roles.message_templateRoles), async (req, res) => {
  const own = await scoped(MessageTemplate, req.tenant.clientId).findAll();
  const changed = (key, language) => own.find((row) => row.key === key && row.language === language)?.body;
  return res.json(
    KEYS.map((key) => ({
      key,
      placeholders: MESSAGES[key].placeholders,
      changed: LANGUAGES.some((language) => changed(key, language) !== undefined),
      so: changed(key, 'so') ?? MESSAGES[key].so,
      en: changed(key, 'en') ?? MESSAGES[key].en,
    }))
  );
});

const body = fields.optionalText(1500);

/** Saves the texts of one message. An empty one becomes the usual text again. */
route.put('/templates/:key', verifyRoles(Roles.message_templateRoles), async (req, res) => {
  const templates = scoped(MessageTemplate, req.tenant.clientId);
  const { key } = parse(z.object({ key: z.enum(KEYS) }), req.params);
  const input = parse(z.object({ so: body, en: body }), req.body);
  const languages = LANGUAGES.filter((language) => input[language] !== undefined);
  if (languages.some((language) => unknownIn(key, input[language] ?? '').length)) throw fail('UNKNOWN_PLACEHOLDER');

  await db.transaction(async (transaction) => {
    for (const language of languages) {
      await templates.destroy({ where: { key, language }, transaction });
      if (input[language] && input[language] !== MESSAGES[key][language]) {
        await templates.create({ key, language, body: input[language] }, { transaction });
      }
    }
    await audit(
      req,
      { action: 'message.template.update', entity: 'message_template', newValue: { message: key } },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

//#region sending
const messageSchema = z
  .object({
    template: z.enum(KEYS).default('general'),
    student_id: fields.optionalId,
    parent_id: fields.optionalId,
    user_id: fields.optionalId,
    language: z.enum(LANGUAGES).optional(),
    // What some messages are about
    payment_id: fields.optionalId,
    term_id: fields.optionalId,
    date: fields.optionalDate,
    from: fields.optionalDate,
    to: fields.optionalDate,
  })
  .refine((input) => input.student_id || input.parent_id || input.user_id, 'REQUIRED');

/** The text and the phone; the browser makes the wa.me link of them. */
route.post('/prepare', verifyRoles(Roles.message_sendRoles), async (req, res) =>
  res.json(await prepareMessage(req, parse(messageSchema, req.body)))
);

/** Called when WhatsApp is opened. Whether it was sent, only the user knows. */
route.post('/log', verifyRoles(Roles.message_sendRoles), async (req, res) => {
  const input = parse(messageSchema, req.body);
  const { name, phone, student } = await recipientOf(req, input);
  await scoped(MessageLog, req.tenant.clientId).create({
    user_id: req.user.id,
    student_id: student?.id ?? null,
    recipient_name: name,
    recipient_phone: phone,
    template_key: input.template,
  });
  return res.status(201).json({ message: 'Successfully Created' });
});

const logSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  template: z.preprocess((value) => value || undefined, z.enum(KEYS).optional()),
});

route.get('/log', verifyRoles(Roles.message_templateRoles), async (req, res) => {
  const { page, template } = parse(logSchema, req.query);
  const pageSize = 25;
  const { rows, count } = await scoped(MessageLog, req.tenant.clientId).findAndCountAll({
    where: template ? { template_key: template } : {},
    include: [
      { model: User, as: 'user', attributes: ['id', 'first_name', 'last_name'] },
      { model: Student, as: 'student', attributes: ['id', 'full_name'] },
    ],
    order: [['id', 'DESC']],
    limit: pageSize,
    offset: (page - 1) * pageSize,
  });
  return res.json({
    data: rows.map((row) => ({
      id: row.id,
      at: row.createdAt,
      by: nameOfUser(row.user),
      name: row.recipient_name,
      phone: row.recipient_phone,
      student: row.student,
      template: row.template_key,
    })),
    meta: { page, pageSize, total: count },
  });
});
//#endregion

module.exports = route;
