const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');

const { env } = require('./config/env');
require('./models/associations');
const initializeModules = require('./modules');

const requestId = require('./middlewares/requestId');
const corsOptions = require('./middlewares/corsOptions');
const verifyJWT = require('./middlewares/verifyJWT');
const requireAccountReady = require('./middlewares/requireAccountReady');
const errorHandler = require('./middlewares/errorHandler');

const { health, clientErrors } = require('./controllers/HealthController');
const { photo } = require('./controllers/MediaController');
const brandingControllers = require('./controllers/BrandingController');
const schoolControllers = require('./controllers/SchoolController');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.get('/api/health', health);
app.use(requestId);
if (env.RATE_LIMITING) {
  app.use(rateLimit({ windowMs: 30 * 1000, limit: 500, standardHeaders: 'draft-8', legacyHeaders: false }));
}
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
app.use(cookieParser());

app.use(cors(corsOptions));

app.locals.io = { emit: () => {} };

//#region public routes
// Anyone can send these, so they are read only when small. No route reads a file
// before it knows who sends it: see middlewares/acceptFile.js.
const smallJson = express.json({ limit: '50kb' });
app.get('/uploads/users/profile/:filename', photo);
app.use('/api/client-errors', smallJson, clientErrors);
app.use('/api/auth', smallJson, require('./controllers/auth/AuthController'));
app.use('/api/branding/public', brandingControllers.publicRoute);
//#endregion

//#region authenticated routes
app.use('/api', verifyJWT, requireAccountReady, express.json({ limit: '1mb' }));
app.use('/api/users', require('./controllers/UserController'));
app.use('/api/roles', require('./controllers/RoleController'));
app.use('/api/notifications', require('./controllers/NotificationController'));
app.use('/api/platform/schools', schoolControllers.platform);
app.use('/api/school', schoolControllers.own);
app.use('/api/audit', require('./controllers/AuditController'));
app.use('/api/branding', brandingControllers);

// Feature modules (backend/modules/*)
initializeModules(app);
//#endregion

app.use((req, res) => res.status(404).json({ error: true, code: 'NOT_FOUND', message: 'Not found' }));
app.use(errorHandler);

module.exports = app;
