const { pipeline } = require('stream/promises');
const { fail, notFound } = require('../utils/errors');
const { isValidLink } = require('../utils/mediaLinks');
const { PHOTO_FOLDER, openObject } = require('../utils/r2Storage');

/**
 * One photo or logo. An <img> cannot send an access token, so the link itself
 * is the permission: the API gave it to someone who may see the photo, and it
 * stops working within the hour (utils/mediaLinks.js).
 */
async function photo(req, res) {
  const key = `${PHOTO_FOLDER}/${req.params.filename}`;
  if (!isValidLink(key, req.query)) throw fail('FORBIDDEN');
  const content = await openObject(key);
  if (!content) throw notFound();
  // Every photo is stored as WebP (utils/photoHelpers.js)
  res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600' });
  // A visitor who leaves halfway is no error
  await pipeline(content, res).catch(() => res.destroy());
}

module.exports = { photo };
