const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const User = require('../models/User');
const Permission = require('../models/Permission');
const Role = require('../models/Role');
const UserUpload = require('../models/UserUpload');
const { buildCompaniesPayload } = require('./tenantHelpers');
const { getBrandingForClient } = require('./brandingHelpers');
const { resolveMediaUrl } = require('./r2Storage');

// A new object every time: Sequelize writes the resolved association into it, so
// sharing one between User and Role would read role permissions from the wrong table.
const permissionInclude = () => ({ model: Permission, attributes: ['permission'], through: { attributes: [] } });

const findSessionUser = (where) =>
  User.findOne({
    where,
    include: [
      permissionInclude(),
      { model: Role, as: 'roles', attributes: ['role', 'key'], include: [permissionInclude()] },
      { model: UserUpload, as: 'url', attributes: ['filepath'] },
    ],
  });

/** What the SPA needs after login or refresh: profile, access token, branding. */
async function buildSession(req, user) {
  const permissions = [
    ...new Set([
      ...(user.Permissions ?? []).map((p) => p.permission),
      ...(user.roles?.Permissions ?? []).map((p) => p.permission),
    ]),
  ];

  const profile = {
    id: user.id,
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    username: user.username,
    phone: user.phone,
    active: user.active,
    blocked: user.blocked,
    confirmed: user.confirmed,
    role: user.roles?.role,
    role_key: user.roles?.key ?? null,
    role_id: user.role_id,
    gender: user.gender,
    date_of_birth: user.date_of_birth,
    about_me: user.about_me,
    must_change_password: Boolean(user.must_change_password),
    permissions,
    img_url: resolveMediaUrl(user.url?.filepath, req),
    client_id: user.record_client_id,
    company_id: user.record_company_id,
    companies: await buildCompaniesPayload(req, user, permissions),
  };

  const accessToken = jwt.sign(
    {
      id: profile.id,
      role: profile.role,
      role_key: profile.role_key,
      permissions,
      client: profile.client_id,
      company: profile.company_id,
      must_change_password: profile.must_change_password,
    },
    env.ACCESS_TOKEN_SECRET,
    { expiresIn: env.ACCESS_TOKEN_EXPIRES_IN, algorithm: 'HS256' }
  );

  return { user: profile, accessToken, branding: await getBrandingForClient(user.record_client_id) };
}

const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
const toMilliseconds = (value) => parseInt(value, 10) * UNIT_MS[value.slice(-1)];

const refreshCookieOptions = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
};

const setRefreshCookie = (res, token) =>
  res.cookie('somclass_rt', token, { ...refreshCookieOptions, maxAge: toMilliseconds(env.REFRESH_TOKEN_EXPIRES_IN) });

const clearRefreshCookie = (res) => res.clearCookie('somclass_rt', refreshCookieOptions);

module.exports = { findSessionUser, buildSession, setRefreshCookie, clearRefreshCookie };
