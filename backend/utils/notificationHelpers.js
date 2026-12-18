const Notification = require('../models/Notification');

/**
 * Create a single in-app notification for one user.
 * Failures are logged and never throw — callers should not break business flows.
 */
async function notifyUser({
  toUserId,
  fromUserId = null,
  type = 'general',
  message,
  link = null,
  io = null,
}) {
  if (!toUserId || !message) return null;
  if (fromUserId && Number(fromUserId) === Number(toUserId)) return null;

  try {
    const notification = await Notification.create({
      to_user: toUserId,
      from_user: fromUserId || null,
      type,
      message,
      link,
      seen: false,
    });

    if (io?.emit) {
      io.emit('newNotification', {
        ...notification.toJSON(),
        to_user: toUserId,
      });
    }

    return notification;
  } catch (err) {
    console.error('notifyUser failed:', err?.message || err);
    return null;
  }
}

module.exports = { notifyUser };
