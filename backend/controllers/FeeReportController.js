const express = require('express');
const AcademicYear = require('../models/AcademicYear');
const BillingPeriod = require('../models/BillingPeriod');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { today, requireActiveYear } = require('../utils/academicHelpers');
const { audit } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const { officeOnly } = require('../utils/feeHelpers');
const { SORTS, outstanding, withParents, collections, byPeriod, byClass } = require('../utils/feeReports');
const { buildWorkbook } = require('../utils/reportSheet');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const reports = express.Router();
const owing = express.Router();

const unlessBlank = (schema) => z.preprocess((value) => value || undefined, schema);
const owingFields = {
  q: z.string().trim().max(100).default(''),
  classId: fields.optionalId,
  // At least this many billing periods past their due date
  months: unlessBlank(z.coerce.number().int().min(0).max(24).default(0)),
  sort: unlessBlank(z.enum(Object.keys(SORTS)).default('amount')),
};
const dayFields = { from: unlessBlank(fields.date.optional()), to: unlessBlank(fields.date.optional()) };
const yearFields = { yearId: fields.optionalId };
const classFields = { ...yearFields, billingPeriodId: fields.optionalId };

function daysOf(query) {
  const { from, to } = parse(z.object(dayFields), query);
  const start = from ?? to ?? today();
  const end = to ?? start;
  if (start > end) throw fail('INVALID_DATES');
  return [start, end];
}

async function yearIdOf(req) {
  const schoolId = req.tenant.clientId;
  const { yearId } = parse(z.object(yearFields), req.query);
  if (!yearId) return (await requireActiveYear(schoolId)).id;
  const year = await scoped(AcademicYear, schoolId).findByPk(yearId);
  if (!year) throw notFound();
  return year.id;
}

/** Each report by name: its rows and totals for one request. */
const REPORTS = {
  outstanding: async (req) => outstanding(req.tenant.clientId, parse(z.object(owingFields), req.query)),
  daily: (req) => collections(req.tenant.clientId, ...daysOf(req.query)),
  period: async (req) => byPeriod(req.tenant.clientId, await yearIdOf(req)),
  'by-class': async (req) => {
    const schoolId = req.tenant.clientId;
    const { billingPeriodId } = parse(z.object(classFields), req.query);
    const period = billingPeriodId ? await scoped(BillingPeriod, schoolId).findByPk(billingPeriodId) : null;
    if (billingPeriodId && !period) throw notFound();
    return byClass(schoolId, period?.academic_year_id ?? (await yearIdOf(req)), period?.id);
  },
};

const PAGE_SIZE = 20;

owing.get('/', verifyRoles(Roles.fee_invoiceViewRoles), officeOnly, async (req, res) => {
  const { page } = parse(z.object({ page: z.coerce.number().int().min(1).default(1) }), req.query);
  const { rows, totals } = await REPORTS.outstanding(req);
  const data = await withParents(req.tenant.clientId, rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE));
  return res.json({ data, totals, meta: { page, pageSize: PAGE_SIZE, total: rows.length } });
});

for (const name of ['daily', 'period', 'by-class']) {
  reports.get(`/${name}`, verifyRoles(Roles.fee_reportRoles), officeOnly, async (req, res) =>
    res.json(await REPORTS[name](req))
  );
}

/** The same figures as an Excel file. */
reports.get('/export', verifyRoles(Roles.fee_reportRoles), officeOnly, async (req, res) => {
  const { report, lang } = parse(
    z.object({ report: z.enum(Object.keys(REPORTS), 'REQUIRED'), lang: z.enum(['so', 'en']).default('so') }),
    req.query
  );
  const { rows, totals } = await REPORTS[report](req);
  const withPhones = report === 'outstanding' ? await withParents(req.tenant.clientId, rows) : rows;
  const file = await buildWorkbook(report, withPhones, totals, lang);
  await audit(req, { action: 'fee.report.export', entity: 'report', newValue: { report, rows: rows.length } });
  res.attachment(`${report}-${today()}.xlsx`);
  return res.send(file);
});

module.exports = { reports, owing };
