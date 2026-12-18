const express = require('express');
const { Op } = require('sequelize');
const Client = require('../models/Client');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { tenantWhere } = require('../utils/accessHelpers');
const { scoped } = require('../utils/tenantScope');

const route = express.Router();
const PLATFORM_CLIENT_ID = 1;

/** Role-aware numbers for the main dashboard. School figures come per phase. */
route.get('/overview', verifyRoles(Roles.dashboard_viewRoles), async (req, res) => {
  if (req.tenant.isSuperAdmin) {
    const [schools, users, activeUsers] = await Promise.all([
      Client.count({ where: { id: { [Op.ne]: PLATFORM_CLIENT_ID } } }),
      User.count({ where: tenantWhere(req) }),
      User.count({ where: tenantWhere(req, { active: true }) }),
    ]);
    return res.json({ scope: 'platform', stats: { schools, users, active_users: activeUsers } });
  }

  // Head counts are for staff who manage users, not for parents or students.
  if (!req.user.permissions.includes('View Users')) return res.json({ scope: 'user', stats: {} });

  const schoolUsers = scoped(User, req.tenant.clientId);
  const [users, activeUsers] = await Promise.all([
    schoolUsers.count(),
    schoolUsers.count({ where: { active: true } }),
  ]);
  return res.json({ scope: 'school', stats: { users, active_users: activeUsers } });
});

module.exports = route;
