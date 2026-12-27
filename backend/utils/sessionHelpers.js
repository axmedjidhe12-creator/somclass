const { randomBytes, randomUUID, createHash } = require('crypto');
const { Op } = require('sequelize');
const jwt = require('jsonwebtoken');
const db = require('../database');
const { env } = require('../config/env');
const User = require('../models/User');
const Permission = require('../models/Permission');
const Role = require('../models/Role');
const Client = require('../models/Client');
const RefreshToken = require('../models/RefreshToken');
const UserUpload = require('../models/UserUpload');
const { audit } = require('./audit');
const { getBrandingForClient, logoUrl } = require('./brandingHelpers');
const { resolveMediaUrl } = require('./r2Storage');
const { twoFactorState } = require('./twoFactor');
const { SUPER_ADMIN, PLATFORM_PERMISSIONS } = require('./accessHelpers');
const { PLATFORM_SCOPE } = require('../seeds/permissions');

const { PLATFORM_ID } = Client;

// A new object every time: Sequelize writes the resolved association into it, so
// sharing one between User and Role would read role permissions from the wrong table.
const permissionInclude = () => ({ model: Permission, attributes: ['permission'], through: { attributes: [] } });

/** A user with role, permissions and school: everything access rules need. */
const findSessionUser = (where, options = {}) =>
  User.findOne({
    ...options,
    where,
    include: [
      permissionInclude(),
      { model: Role, as: 'roles', attributes: ['id', 'role', 'key'], include: [permissionInclude()] },
      { model: Client, as: 'ClientUser' },
      { model: UserUpload, as: 'url', attributes: ['filepath'] },
    ],
  });

const permissionsOf = (user) => [
  ...new Set([...(user.Permissions ?? []), ...(user.roles?.Permissions ?? [])].map((p) => p.permission)),
];

const canHoldSession = (user) => Boolean(user?.active && user.ClientUser?.status === 'active');

//#region where the caller works
// The school a Super Admin has entered. The browser sends it on every request
// while they are inside it; it is ignored for everyone else.
const SCHOOL_HEADER = 'x-school-id';

const tenantOf = (user, school, entered) => ({
  clientId: school.id,
  school,
  // A Super Admin inside a school
  entered,
  // A Super Admin on the platform: sees every school, grants platform rights
  platformAdmin: user.roles?.key === SUPER_ADMIN && school.id === PLATFORM_ID,
});

/** A Super Admin inside a school. */
const enteredTenant = (user, school) => tenantOf(user, school, true);

/** The user's own school; the platform for platform staff. */
const ownTenant = (user) => tenantOf(user, user.ClientUser, false);

/**
 * Where the caller works: their own school or, for a Super Admin who entered
 * one, that school. Null when the school they ask for does not exist.
 */
async function resolveTenant(req, user) {
  const requested = req.get(SCHOOL_HEADER);
  if (!requested || user.roles?.key !== SUPER_ADMIN) return ownTenant(user);
  const id = Number(requested);
  const school = Number.isSafeInteger(id) && id !== PLATFORM_ID ? await Client.findByPk(id) : null;
  return school && enteredTenant(user, school);
}

/**
 * The permissions that apply where the caller works. The platform holds no
 * school records, so school permissions are set aside there; inside a school,
 * the platform ones are.
 */
const permissionsIn = (user, tenant) =>
  permissionsOf(user).filter((name) =>
    tenant.clientId === PLATFORM_ID ? PLATFORM_SCOPE.includes(name) : !PLATFORM_PERMISSIONS.includes(name)
  );
//#endregion

/** What the browser needs to know about the signed-in user, where they work now. */
async function describeSession(req, user) {
  const tenant = req.tenant ?? ownTenant(user);
  const { school } = tenant;
  return {
    user: {
      id: user.id,
      first_name: user.first_name,
      last_name: user.last_name,
      username: user.username,
      email: user.email,
      phone: user.phone,
      gender: user.gender,
      date_of_birth: user.date_of_birth,
      about_me: user.about_me,
      language: user.language,
      role: user.roles?.role,
      role_key: user.roles?.key ?? null,
      must_change_password: user.must_change_password,
      two_factor: await twoFactorState(user),
      permissions: permissionsIn(user, tenant),
      // A Super Admin inside a school, not a member of it
      entered_school: tenant.entered,
      img_url: resolveMediaUrl(user.url?.filepath, req),
      school:
        school.id === PLATFORM_ID
          ? null
          : {
              id: school.id,
              code: school.code,
              name: school.full_name,
              currency: school.currency,
              language: school.language,
              calendar: school.calendar,
              logo_url: await logoUrl(school, req),
            },
    },
    branding: await getBrandingForClient(school.id),
  };
}

const signAccessToken = (user) =>
  jwt.sign({ sid: user.record_client_id, role: user.roles?.key ?? null }, env.ACCESS_TOKEN_SECRET, {
    subject: String(user.id),
    jwtid: randomUUID(),
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN,
    algorithm: 'HS256',
  });

//#region refresh tokens
const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
const REFRESH_MS = parseInt(env.REFRESH_TOKEN_EXPIRES_IN, 10) * UNIT_MS[env.REFRESH_TOKEN_EXPIRES_IN.slice(-1)];

// Reloading the page during a refresh, or losing the answer on a weak network,
// leaves the browser holding the token that was just replaced. Within this time
// that is treated as a retry; later it is treated as a stolen token.
const RETRY_MS = 10_000;

const COOKIE = 'somclass_rt';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
  path: '/api/auth',
};
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

async function issueRefreshToken(req, userId, familyId, transaction) {
  const token = randomBytes(32).toString('base64url');
  await RefreshToken.create(
    {
      user_id: userId,
      token_hash: hashToken(token),
      family_id: familyId,
      expires_at: new Date(Date.now() + REFRESH_MS),
      user_agent: req.get('user-agent')?.slice(0, 255),
      ip: req.ip,
    },
    { transaction }
  );
  return token;
}

const revokeWhere = (where, transaction) =>
  RefreshToken.update({ revoked_at: new Date() }, { where: { ...where, revoked_at: null }, transaction });

/** Signs a user out everywhere, or everywhere except one session. */
const revokeUserSessions = (userIds, { exceptFamily, transaction } = {}) =>
  revokeWhere({ user_id: userIds, ...(exceptFamily && { family_id: { [Op.ne]: exceptFamily } }) }, transaction);

const sendSession = async (req, res, user, refreshToken) => {
  res.cookie(COOKIE, refreshToken, { ...cookieOptions, maxAge: REFRESH_MS });
  return res.json({ ...(await describeSession(req, user)), accessToken: signAccessToken(user) });
};

async function startSession(req, res, user) {
  await RefreshToken.destroy({ where: { user_id: user.id, expires_at: { [Op.lt]: new Date() } } });
  return sendSession(req, res, user, await issueRefreshToken(req, user.id, randomUUID()));
}

/** The caller's session, from the cookie: { row, user } or null. */
async function findCookieSession(req) {
  const token = req.cookies?.[COOKIE];
  return token ? RefreshToken.findOne({ where: { token_hash: hashToken(token) } }) : null;
}

/** Replaces the refresh token in the cookie. Returns { user, token } or null. */
async function rotateSession(req) {
  const presented = req.cookies?.[COOKIE];
  if (!presented) return null;

  return db.transaction(async (transaction) => {
    const row = await RefreshToken.findOne({
      where: { token_hash: hashToken(presented) },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!row || row.expires_at < new Date()) return null;
    const family = { family_id: row.family_id };

    if (row.revoked_at) {
      const isRetry =
        row.rotated &&
        Date.now() - row.revoked_at.getTime() <= RETRY_MS &&
        (await RefreshToken.count({ where: { ...family, revoked_at: null }, transaction })) > 0;
      if (!isRetry) {
        const [revoked] = await revokeWhere(family, transaction);
        // Reuse after an ordinary logout revokes nothing and is not an incident.
        if (revoked) {
          const owner = await User.findByPk(row.user_id, { transaction });
          await audit(
            req,
            { action: 'auth.session.reuse', entity: 'user', entityId: owner.id, userId: owner.id, schoolId: owner.record_client_id },
            { transaction }
          );
        }
        return null;
      }
    }

    const user = await findSessionUser({ id: row.user_id }, { transaction });
    if (!canHoldSession(user)) {
      await revokeWhere(family, transaction);
      return null;
    }
    if (!row.revoked_at) await row.update({ revoked_at: new Date(), rotated: true }, { transaction });
    return { user, token: await issueRefreshToken(req, user.id, row.family_id, transaction) };
  });
}

async function endSession(req, res) {
  const row = await findCookieSession(req);
  if (row) await revokeWhere({ family_id: row.family_id });
  res.clearCookie(COOKIE, cookieOptions);
}
//#endregion

module.exports = {
  findSessionUser,
  permissionsOf,
  permissionsIn,
  canHoldSession,
  SCHOOL_HEADER,
  ownTenant,
  enteredTenant,
  resolveTenant,
  describeSession,
  sendSession,
  startSession,
  rotateSession,
  endSession,
  findCookieSession,
  revokeUserSessions,
};
