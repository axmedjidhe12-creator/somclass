const { z } = require('zod');
const { AppError, FAILURES, fail } = require('./errors');

const blankToNull = (value) => (typeof value === 'string' && value.trim() === '' ? null : value);

/**
 * E.164, or null when it is not a phone number. Local numbers get the school's
 * country code: 0915 123 456, 915123456 and +251915123456 are the same phone.
 */
function normalizePhone(value, countryCode = '+251') {
  const raw = String(value ?? '').replace(/[\s().-]/g, '');
  if (!/^\+?\d+$/.test(raw)) return null;
  let phone = raw;
  if (raw.startsWith('00')) phone = `+${raw.slice(2)}`;
  else if (raw.startsWith('0')) phone = countryCode + raw.slice(1);
  else if (!raw.startsWith('+')) {
    phone = raw.startsWith(countryCode.slice(1)) && raw.length > 9 ? `+${raw}` : countryCode + raw;
  }
  return /^\+[1-9]\d{8,14}$/.test(phone) ? phone : null;
}

const text = (max = 255) => z.string('REQUIRED').trim().min(1, 'REQUIRED').max(max, 'REQUIRED');
const optionalText = (max = 255) => z.preprocess(blankToNull, z.string().trim().max(max).nullable()).optional();

const isoDate = z.iso.date('REQUIRED').refine((value) => value >= '1900-01-01' && value <= '2100-12-31', 'INVALID_DATE');

// As the database keeps it: "1500" becomes "1500.00"
const money = z
  .preprocess((value) => String(value ?? '').trim(), z.string().regex(/^\d{1,9}(\.\d{1,2})?$/, 'INVALID_AMOUNT'))
  .refine((value) => Number(value) > 0, 'INVALID_AMOUNT')
  .transform((value) => Number(value).toFixed(2));

const reason = (min, code) => z.string(code).trim().min(min, code).max(255, code);

const fields = {
  money,
  date: isoDate,
  optionalDate: z.preprocess(blankToNull, isoDate.nullable()).optional(),
  optionalId: z.preprocess(blankToNull, z.coerce.number().int().positive().nullable()).optional(),
  optionalNumber: (min, max) =>
    z.preprocess(blankToNull, z.coerce.number().int().min(min).max(max).nullable()).optional(),
  text,
  optionalText,
  id: z.coerce.number('REQUIRED').int('REQUIRED').positive('REQUIRED'),
  // Starts with a letter, so a username can never be mistaken for a phone.
  username: z
    .string('REQUIRED')
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9._-]{2,59}$/, 'INVALID_USERNAME'),
  email: z.preprocess(blankToNull, z.email('INVALID_EMAIL').max(255, 'INVALID_EMAIL').nullable()).optional(),
  phone: z.preprocess(blankToNull, z.string().max(30, 'INVALID_PHONE').nullable()).optional(),
  schoolCode: z
    .string('REQUIRED')
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,20}$/, 'INVALID_SCHOOL_CODE'),
  reason: reason(5, 'REASON_REQUIRED'),
  // For taking back money
  longReason: reason(10, 'LONG_REASON_REQUIRED'),
};

/** Validated body without unknown keys. Throws a 400 listing the bad fields. */
function parse(schema, input) {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;

  const details = result.error.issues.map(({ path, message }) => ({
    field: path.join('.'),
    code: FAILURES[message] ? message : 'VALIDATION_ERROR',
  }));
  const known = details.find(({ code }) => code !== 'VALIDATION_ERROR');
  if (!known) throw new AppError(400, 'VALIDATION_ERROR', `Check these fields: ${details[0].field}`, details);
  const error = fail(known.code);
  error.details = details;
  throw error;
}

/** Phone for storage: undefined = not sent, null = cleared. Throws if invalid. */
function phoneInput(value, countryCode) {
  if (value === undefined || value === null) return value;
  const phone = normalizePhone(value, countryCode);
  if (!phone) throw fail('INVALID_PHONE');
  return phone;
}

module.exports = { z, fields, parse, normalizePhone, phoneInput };
