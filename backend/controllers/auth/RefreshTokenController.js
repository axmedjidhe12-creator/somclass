const jwt = require('jsonwebtoken');
const express = require('express');
const { env } = require('../../config/env');
const { findSessionUser, buildSession } = require('../../utils/sessionHelpers');

const route = express.Router();

route.post('/reqtoken', async (req, res) => {
    const refreshToken = req.cookies?.somclass_rt;
    if (!refreshToken) return res.status(401).json({ error: true, message: 'Unauthorized' });

    let decoded;
    try {
        decoded = jwt.verify(refreshToken, env.REFRESH_TOKEN_SECRET, { algorithms: ['HS256'] });
    } catch {
        return res.status(403).json({ error: true, message: 'You are forbidden' });
    }

    const user = await findSessionUser({ id: decoded.id, refresh_token: refreshToken });
    if (!user || !user.active) {
        return res.status(403).json({ error: true, message: 'You are forbidden' });
    }

    return res.json(await buildSession(req, user));
});

module.exports = route;
