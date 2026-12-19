const AuditLog = require('../models/AuditLog');

/**
 * Writes one audit record (specification 12.4). School and user come from the
 * signed-in user unless given. Never pass passwords or tokens as values.
 */
const audit = (req, { action, entity, entityId, oldValue, newValue, schoolId, userId }, options = {}) =>
  AuditLog.create(
    {
      record_client_id: schoolId === undefined ? (req.tenant?.clientId ?? null) : schoolId,
      user_id: userId === undefined ? (req.user?.id ?? null) : userId,
      action,
      entity,
      entity_id: entityId,
      old_value: oldValue,
      new_value: newValue,
      ip: req.ip,
      user_agent: req.get('user-agent')?.slice(0, 255),
    },
    options
  );

/** The fields that differ, as { oldValue, newValue }; null when nothing did. */
function changes(before, after) {
  const keys = Object.keys(after).filter(
    (key) => after[key] !== undefined && String(before[key] ?? '') !== String(after[key] ?? '')
  );
  if (!keys.length) return null;
  const pick = (source) => Object.fromEntries(keys.map((key) => [key, source[key] ?? null]));
  return { oldValue: pick(before), newValue: pick(after) };
}

module.exports = { audit, changes };
