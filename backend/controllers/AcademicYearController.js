const express = require('express');
const { Op, fn, col } = require('sequelize');
const db = require('../database');
const AcademicYear = require('../models/AcademicYear');
const Class = require('../models/Class');
const ClassSubject = require('../models/ClassSubject');
const Term = require('../models/Term');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { today } = require('../utils/academicHelpers');
const { audit, changes } = require('../utils/audit');
const { fail, notFound } = require('../utils/errors');
const { scoped } = require('../utils/tenantScope');
const { z, fields, parse } = require('../utils/validate');

const termFields = { name: fields.text(30), start_date: fields.date, end_date: fields.date };
const yearFields = { name: fields.text(20), start_date: fields.date, end_date: fields.date };
const createSchema = z.object({ ...yearFields, terms: z.array(z.object(termFields)).max(6).default([]) });

const findOwn = async (Model, req, id) => {
  const row = await scoped(Model, req.tenant.clientId).findByPk(id);
  if (!row) throw notFound();
  return row;
};

const assertDates = ({ start_date: start, end_date: end }) => {
  if (start >= end) throw fail('INVALID_DATES');
};

/** Terms stay inside their year and do not overlap. Returns them by date. */
function assertTerms(year, terms) {
  const sorted = [...terms].sort((a, b) => a.start_date.localeCompare(b.start_date));
  sorted.forEach((term, index) => {
    assertDates(term);
    if (term.start_date < year.start_date || term.end_date > year.end_date) throw fail('TERM_OUTSIDE_YEAR');
    if (index && term.start_date <= sorted[index - 1].end_date) throw fail('TERMS_OVERLAP');
  });
  return sorted;
}

const termsOf = (yearId, options) =>
  Term.findAll({ ...options, where: { academic_year_id: yearId }, order: [['start_date', 'ASC']] });

/** Numbers the terms by date, so the order is right after every change. */
async function renumber(yearId, transaction) {
  const terms = await termsOf(yearId, { transaction });
  for (const [index, term] of terms.entries()) await term.update({ sequence: index + 1 }, { transaction });
}

/** Makes a year the only active one, and the term of today the current one. */
async function activate(schoolId, year, transaction) {
  await scoped(AcademicYear, schoolId).update({ is_active: false }, { where: { is_active: true }, transaction });
  await scoped(Term, schoolId).update({ is_current: false }, { where: { is_current: true }, transaction });
  await year.update({ is_active: true }, { transaction });
  const terms = await termsOf(year.id, { transaction });
  const now = today();
  const current = terms.findLast((term) => term.start_date <= now) ?? terms[0];
  if (current) await current.update({ is_current: true }, { transaction });
}

//#region years
const years = express.Router();

years.get('/', verifyRoles(Roles.year_viewRoles), async (req, res) => {
  const schoolId = req.tenant.clientId;
  const [rows, counts] = await Promise.all([
    scoped(AcademicYear, schoolId).findAll({
      include: [{ model: Term, as: 'terms' }],
      order: [
        ['start_date', 'DESC'],
        [{ model: Term, as: 'terms' }, 'sequence', 'ASC'],
      ],
    }),
    scoped(Class, schoolId).findAll({
      attributes: ['academic_year_id', [fn('COUNT', col('id')), 'classes']],
      group: ['academic_year_id'],
      raw: true,
    }),
  ]);
  const classes = new Map(counts.map((row) => [row.academic_year_id, Number(row.classes)]));
  return res.json(rows.map((year) => ({ ...year.toJSON(), classes: classes.get(year.id) ?? 0 })));
});

years.post('/', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const { terms, ...input } = parse(createSchema, req.body);
  assertDates(input);
  const sorted = assertTerms(input, terms);
  const schoolId = req.tenant.clientId;

  const year = await db.transaction(async (transaction) => {
    const isFirst = !(await scoped(AcademicYear, schoolId).count({ transaction }));
    const created = await scoped(AcademicYear, schoolId).create(input, { transaction });
    for (const [index, term] of sorted.entries()) {
      const values = { ...term, academic_year_id: created.id, sequence: index + 1 };
      await scoped(Term, schoolId).create(values, { transaction });
    }
    if (isFirst) await activate(schoolId, created, transaction);
    await audit(
      req,
      { action: 'academic.year.create', entity: 'year', entityId: created.id, newValue: input },
      { transaction }
    );
    return created;
  });
  return res.status(201).json({ id: year.id });
});

years.patch('/:id', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const input = parse(z.object(yearFields), req.body);
  assertDates(input);
  const year = await findOwn(AcademicYear, req, req.params.id);
  assertTerms(input, await termsOf(year.id));
  const difference = changes(year, input);
  await year.update(input);
  if (difference) {
    await audit(req, { action: 'academic.year.update', entity: 'year', entityId: year.id, ...difference });
  }
  return res.json({ message: 'Successfully Updated' });
});

// Only for a year made by mistake: classes hold it back.
years.delete('/:id', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const year = await findOwn(AcademicYear, req, req.params.id);
  if (year.is_active) throw fail('YEAR_IS_ACTIVE');
  await db.transaction(async (transaction) => {
    await Term.destroy({ where: { academic_year_id: year.id }, transaction });
    await year.destroy({ transaction });
    await audit(
      req,
      { action: 'academic.year.delete', entity: 'year', entityId: year.id, oldValue: { name: year.name } },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Deleted' });
});

years.post('/:id/activate', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const year = await findOwn(AcademicYear, req, req.params.id);
  if (!year.is_active) {
    await db.transaction(async (transaction) => {
      await activate(req.tenant.clientId, year, transaction);
      await audit(req, { action: 'academic.year.activate', entity: 'year', entityId: year.id }, { transaction });
    });
  }
  return res.json({ message: 'Successfully Updated' });
});

/** Copies classes with their subjects and teachers. Existing names are skipped. */
years.post('/:id/copy-structure', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const { from_year_id: fromId } = parse(z.object({ from_year_id: fields.id }), req.body);
  const schoolId = req.tenant.clientId;
  const target = await findOwn(AcademicYear, req, req.params.id);
  const source = await findOwn(AcademicYear, req, fromId);

  const copied = await db.transaction(async (transaction) => {
    const existing = await scoped(Class, schoolId).findAll({ where: { academic_year_id: target.id }, transaction });
    const names = new Set(existing.map(({ name }) => name.toLowerCase()));
    const classes = await scoped(Class, schoolId).findAll({
      where: { academic_year_id: source.id },
      include: [{ model: ClassSubject, as: 'class_subjects' }],
      transaction,
    });
    const missing = classes.filter(({ name }) => !names.has(name.toLowerCase()));
    for (const { grade_level, section, name, capacity, class_teacher_id, class_subjects: subjects } of missing) {
      const created = await scoped(Class, schoolId).create(
        { academic_year_id: target.id, grade_level, section, name, capacity, class_teacher_id },
        { transaction }
      );
      for (const { subject_id, teacher_id, grading_template_id } of subjects) {
        const values = { class_id: created.id, subject_id, teacher_id, grading_template_id };
        await scoped(ClassSubject, schoolId).create(values, { transaction });
      }
    }
    const newValue = { from: source.name, classes: missing.length };
    await audit(req, { action: 'academic.year.copy', entity: 'year', entityId: target.id, newValue }, { transaction });
    return missing.length;
  });
  return res.json({ classes: copied });
});

years.post('/:id/terms', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const input = parse(z.object(termFields), req.body);
  const year = await findOwn(AcademicYear, req, req.params.id);
  const existing = await termsOf(year.id);
  assertTerms(year, [...existing, input]);

  const term = await db.transaction(async (transaction) => {
    const created = await scoped(Term, req.tenant.clientId).create(
      {
        ...input,
        academic_year_id: year.id,
        sequence: existing.length + 1,
        is_current: year.is_active && !existing.length,
      },
      { transaction }
    );
    await renumber(year.id, transaction);
    await audit(
      req,
      { action: 'academic.term.create', entity: 'term', entityId: created.id, newValue: input },
      { transaction }
    );
    return created;
  });
  return res.status(201).json({ id: term.id });
});
//#endregion

//#region terms
const terms = express.Router();

terms.patch('/:id', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const input = parse(z.object(termFields), req.body);
  const term = await findOwn(Term, req, req.params.id);
  const year = await findOwn(AcademicYear, req, term.academic_year_id);
  const others = await Term.findAll({ where: { academic_year_id: year.id, id: { [Op.ne]: term.id } } });
  assertTerms(year, [...others, input]);

  const difference = changes(term, input);
  await db.transaction(async (transaction) => {
    await term.update(input, { transaction });
    await renumber(year.id, transaction);
    if (!difference) return;
    await audit(
      req,
      { action: 'academic.term.update', entity: 'term', entityId: term.id, ...difference },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Updated' });
});

terms.delete('/:id', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const term = await findOwn(Term, req, req.params.id);
  if (term.is_current) throw fail('TERM_IS_CURRENT');
  await db.transaction(async (transaction) => {
    await term.destroy({ transaction });
    await renumber(term.academic_year_id, transaction);
    await audit(
      req,
      { action: 'academic.term.delete', entity: 'term', entityId: term.id, oldValue: { name: term.name } },
      { transaction }
    );
  });
  return res.json({ message: 'Successfully Deleted' });
});

terms.post('/:id/set-current', verifyRoles(Roles.year_saveRoles), async (req, res) => {
  const term = await findOwn(Term, req, req.params.id);
  const year = await findOwn(AcademicYear, req, term.academic_year_id);
  if (!year.is_active) throw fail('YEAR_NOT_ACTIVE');
  if (!term.is_current) {
    await db.transaction(async (transaction) => {
      const schoolTerms = scoped(Term, req.tenant.clientId);
      await schoolTerms.update({ is_current: false }, { where: { is_current: true }, transaction });
      await term.update({ is_current: true }, { transaction });
      await audit(req, { action: 'academic.term.activate', entity: 'term', entityId: term.id }, { transaction });
    });
  }
  return res.json({ message: 'Successfully Updated' });
});
//#endregion

module.exports = { years, terms };
