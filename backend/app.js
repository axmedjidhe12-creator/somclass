const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const fileUpload = require('express-fileupload');
const CryptoJS = require('crypto-js');
const { rateLimit } = require('express-rate-limit');

const { env } = require('./config/env');
require('./models/associations');
const initializeModules = require('./modules');

const requestId = require('./middlewares/requestId');
const { corsOptions, allowedOrigins } = require('./middlewares/credentials');
const mobileCredentials = require('./middlewares/mobileCredentials');
const verifyJWT = require('./middlewares/verifyJWT');
const requirePasswordChange = require('./middlewares/requirePasswordChange');
const tenantScope = require('./middlewares/tenantScope');
const errorHandler = require('./middlewares/errorHandler');

const brandingControllers = require('./controllers/BrandingController');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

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

//#region optional payload encryption
if (env.ENABLE_ENCRYPTION) {
  const unencryptedRoutes = [
    '/api/user/token/reqtoken',
    '/api/user/logout',
    '/api/auth/login',
    '/api/branding/public',
  ];

  app.use((req, res, next) => {
    if (unencryptedRoutes.includes(req.path)) return next();

    if (req.body?.data) {
      try {
        const bytes = CryptoJS.AES.decrypt(req.body.data, `${env.SECRET_KEY}req_sec`);
        req.body = JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
      } catch {
        return res.status(400).json({ error: true, message: 'Invalid request' });
      }
    }

    const originalJson = res.json;
    res.json = function json(data) {
      const encrypted = data
        ? CryptoJS.AES.encrypt(JSON.stringify(data), `${env.SECRET_KEY}sec_res`).toString()
        : null;
      return originalJson.call(this, encrypted);
    };
    return next();
  });
}
//#endregion

app.locals.io = { emit: () => {} };

//#region public routes
app.use('/api/auth', require('./controllers/auth/AuthController'));
app.use('/api/user/token', require('./controllers/auth/RefreshTokenController'));
app.use('/api/branding/public', brandingControllers.publicRoute);
//#endregion

//#region authenticated routes
app.use('/api', verifyJWT, requirePasswordChange, tenantScope);
app.use('/api/user', require('./controllers/auth/LogoutController'));
app.use('/api/users', require('./controllers/UserController'));
app.use('/api/roles', require('./controllers/RoleController'));
app.use('/api/notifications', require('./controllers/NotificationController'));
app.use('/api/companies', require('./controllers/CompanyController'));
app.use('/api/clients', require('./controllers/ClientController'));
app.use('/api/branding', brandingControllers);

// Feature modules (backend/modules/*)
initializeModules(app);
//#endregion

app.use((req, res) => res.status(404).json({ error: true, code: 'NOT_FOUND', message: 'Not found' }));
app.use(errorHandler);

module.exports = app;
