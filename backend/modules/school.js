// SOMclass school features. Each phase adds its models, associations and routes
// here: academics, students, fees, attendance, grading, messaging.
const dashboardControllers = require('../controllers/DashboardController');

const associate = () => {};

const assignRoutes = (app) => {
  app.use('/api/dashboard', dashboardControllers);
};

module.exports = { associate, assignRoutes };
