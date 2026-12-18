const { randomUUID } = require('crypto');
const logger = require('../utils/logger');

const requestId = (req, res, next) => {
  req.id = randomUUID();
  res.setHeader('X-Request-Id', req.id);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    logger.info('request', {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl.split('?')[0],
      status: res.statusCode,
      ms: Math.round(Number(process.hrtime.bigint() - startedAt) / 1e6),
      userId: req.user?.id,
      schoolId: req.tenant?.clientId,
    });
  });
  next();
};

module.exports = requestId;
