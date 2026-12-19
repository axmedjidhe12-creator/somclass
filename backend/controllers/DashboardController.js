const express = require('express');
const { Op } = require('sequelize');
const Client = require('../models/Client');
const User = require('../models/User');
const verifyRoles = require('../middlewares/verifyRoles');
const Roles = require('../roles');
const { scoped } = require('../utils/tenantScope');

const route = express.Router();

/** Role-aware numbers for the main dashboard. School figures come per phase. */
route.get('/overview', verifyRoles(Roles.dashboard_viewRoles), async (req, res) => {
  if (req.tenant.isSuperAdmin) {
    const notPlatform = { [Op.ne]: Client.PLATFORM_ID };
    const [schools, activeSchools, activeUsers] = await Promise.all([
      Client.count({ where: { id: notPlatform } }),
      Client.count({ where: { id: notPlatform, status: 'active' } }),
      User.count({ where: { record_client_id: notPlatform, active: true } }),
    ]);
    return res.json({
      scope: 'platform',
      stats: { schools, active_schools: activeSchools, active_users: activeUsers },
    });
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
