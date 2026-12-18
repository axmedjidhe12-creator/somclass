const express = require('express');
const User = require('../../models/User');
const { clearRefreshCookie } = require('../../utils/sessionHelpers');

const route = express.Router();

route.delete('/logout', async (req, res) => {
    await User.update({ refresh_token: '' }, { where: { id: req.user.id } });
    clearRefreshCookie(res);
    return res.json({ message: 'Successfully Logged Out' });
});

module.exports = route;
