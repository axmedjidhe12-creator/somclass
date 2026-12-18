// Until a temporary password is replaced, the account can only change it or
// sign out. The flag comes from the access token; refreshing after the change
// issues a token without it.
const ALLOWED = [
  ['PUT', '/api/users/profile/update'],
  ['DELETE', '/api/user/logout'],
  ['GET', '/api/branding'],
];

const requirePasswordChange = (req, res, next) => {
  if (!req.user?.must_change_password) return next();
  if (ALLOWED.some(([method, path]) => req.method === method && `${req.baseUrl}${req.path}` === path)) return next();

  return res.status(403).json({
    error: true,
    code: 'PASSWORD_CHANGE_REQUIRED',
    message: 'Change your temporary password before continuing.',
  });
};

module.exports = requirePasswordChange;
