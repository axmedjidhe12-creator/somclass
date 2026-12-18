/**
 * Tenant-scoped access to a model. Every query on a school-owned table must go
 * through this, so a forgotten `where` cannot leak another school's data:
 *
 *   const student = await scoped(Student, req.tenant.clientId).findByPk(id);
 *   if (!student) throw notFound(); // same answer for other schools' ids
 *
 * The school column is `record_client_id` (the specification's `school_id`).
 */
const COLUMN = 'record_client_id';

function scoped(Model, schoolId) {
  if (!schoolId) throw new Error('schoolId is required');
  if (!Model.rawAttributes[COLUMN]) throw new Error(`${Model.name} has no ${COLUMN} column`);

  // AND the school on, instead of merging keys, so a caller's `where` can
  // neither replace it nor be dropped (it may contain Symbol keys like Op.or).
  const { Op } = Model.sequelize.Sequelize;
  const withSchool = (options = {}) => ({
    ...options,
    where: { [Op.and]: [options.where ?? {}, { [COLUMN]: schoolId }] },
  });
  const withoutSchool = (values) => {
    const rest = { ...values };
    delete rest[COLUMN];
    return rest;
  };

  return {
    findAll: (options) => Model.findAll(withSchool(options)),
    findAndCountAll: (options) => Model.findAndCountAll(withSchool(options)),
    findOne: (options) => Model.findOne(withSchool(options)),
    findByPk: (id, options = {}) =>
      Model.findOne(withSchool({ ...options, where: { [Op.and]: [options.where ?? {}, { id: id ?? null }] } })),
    count: (options) => Model.count(withSchool(options)),
    create: (values, options) => Model.create({ ...values, [COLUMN]: schoolId }, options),
    update: (values, options) => Model.update(withoutSchool(values), withSchool(options)),
    destroy: (options) => Model.destroy(withSchool(options)),
  };
}

module.exports = { scoped };
