const Notification = require("../models/Notification");
const User = require("../models/User");
const express = require("express");
const route = express.Router();
const { anyUser } = require("../middlewares/verifyRoles");

/** Current user's notifications only — role-scoped by to_user. */
route.get("/", anyUser, async (req, res) => {
  try {
    const notifications = await Notification.findAll({
      where: { to_user: req.user.id },
      order: [
        ["seen", "ASC"],
        ["createdAt", "DESC"],
      ],
      limit: 50,
      include: [
        {
          model: User,
          as: "from",
          attributes: ["id", "first_name", "last_name"],
          required: false,
        },
      ],
    });
    res.json(notifications);
  } catch (err) {
    console.error("GET /api/notifications failed:", err?.message || err);
    return res
      .status(500)
      .send({ error: true, message: err?.message || "Something went wrong" });
  }
});

route.get("/unread-count", anyUser, async (req, res) => {
  try {
    const count = await Notification.count({
      where: { to_user: req.user.id, seen: false },
    });
    res.json({ count });
  } catch (err) {
    console.error("GET /api/notifications/unread-count failed:", err?.message || err);
    return res
      .status(500)
      .send({ error: true, message: err?.message || "Something went wrong" });
  }
});

route.put("/seen", anyUser, async (req, res) => {
  try {
    const { id, all } = req.body || {};

    if (all) {
      await Notification.update(
        { seen: true },
        { where: { to_user: req.user.id, seen: false } }
      );
      return res.json({ message: "All notifications marked as read" });
    }

    if (!id) {
      return res.json({ error: true, message: "id is required" });
    }

    const notification = await Notification.findOne({
      where: { id, to_user: req.user.id },
    });
    if (!notification) {
      return res.json({ error: true, message: "Notification not found" });
    }

    notification.seen = true;
    await notification.save();
    return res.json({ message: "Marked as read", notification });
  } catch (err) {
    return res
      .status(500)
      .send({ error: true, message: "Something went wrong" });
  }
});

module.exports = route;
