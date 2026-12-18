const { SUPER_ADMIN } = require('../utils/accessHelpers');

// The school always comes from the signed token, never from the request.
const tenantScope = (req, res, next) => {
  req.tenant = {
    clientId: req.user?.client ?? null,
    companyId: req.user?.company ?? null,
    isSuperAdmin: req.user?.role_key === SUPER_ADMIN,
  };
  next();
};

module.exports = tenantScope;
