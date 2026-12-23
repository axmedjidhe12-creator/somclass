const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const fileUpload = require('express-fileupload');
const { rateLimit } = require('express-rate-limit');

const { env } = require('./config/env');
require('./models/associations');
const initializeModules = require('./modules');

const requestId = require('./middlewares/requestId');
const { corsOptions, allowedOrigins } = require('./middlewares/credentials');
const mobileCredentials = require('./middlewares/mobileCredentials');
const verifyJWT = require('./middlewares/verifyJWT');
const requirePasswordChange = require('./middlewares/requirePasswordChange');
const errorHandler = require('./middlewares/errorHandler');

const { health, clientErrors } = require('./controllers/HealthController');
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
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cookieParser());

//#region uploaded files
const isAllowedUploadReferer = (referer) => {
  if (!referer) return false;
  const normalized = referer.replace(/\/$/, '');
  return allowedOrigins.some((origin) => normalized === origin || normalized.startsWith(`${origin}/`));
};

const UPLOAD_FOLDERS = { common: ['common'], 'users/profile': ['users', 'profile'] };

Object.entries(UPLOAD_FOLDERS).forEach(([urlPath, folder]) => {
  app.get(`/uploads/${urlPath}/:filename`, (req, res) => {
    if (!isAllowedUploadReferer(req.headers.referer)) {
      return res.status(403).json({ error: true, message: 'You are not authorized' });
    }
    const root = path.join(__dirname, 'files', 'uploads', ...folder);
    const filePath = path.join(root, path.basename(req.params.filename));
    if (!fs.existsSync(filePath)) return res.status(404).send('File not found');

    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.sendFile(filePath);
  });
});
//#endregion

app.use(cors(corsOptions));
app.use(mobileCredentials);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));
app.use(
  fileUpload({
    useTempFiles: true,
    tempFileDir: path.join(__dirname, 'files', 'uploads', 'temp'),
    limits: { fileSize: 10 * 1024 * 1024 },
    abortOnLimit: true,
  })
);

app.locals.io = { emit: () => {} };

//#region public routes
app.use('/api/client-errors', clientErrors);
app.use('/api/auth', require('./controllers/auth/AuthController'));
app.use('/api/branding/public', brandingControllers.publicRoute);
//#endregion

//#region authenticated routes
app.use('/api', verifyJWT, requirePasswordChange);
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
