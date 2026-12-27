const sharp = require('sharp');
const { randomUUID } = require('crypto');
const UserUpload = require('../models/UserUpload');
const { MAX_FILE_BYTES } = require('../middlewares/acceptFile');
const { fail } = require('./errors');
const { uploadFile, deleteObject } = require('./r2Storage');

const MAX_SIDE = 800;
const MAX_PIXELS = 50_000_000;
const FORMATS = ['jpeg', 'png', 'webp'];

/**
 * The uploaded photo or null. It is judged by its content and drawn again: that
 * drops hidden data, such as the place where a child was photographed.
 */
async function readPhoto(req) {
  const file = req.files?.file;
  if (!file) return null;
  if (file.size > MAX_FILE_BYTES) throw fail('INVALID_IMAGE');
  const image = sharp(file.data, { limitInputPixels: MAX_PIXELS });
  try {
    if (!FORMATS.includes((await image.metadata()).format)) throw new Error('format');
    const data = await image
      .rotate() // as the phone was held
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return { name: `${randomUUID()}.webp`, mimetype: 'image/webp', data };
  } catch {
    throw fail('INVALID_IMAGE');
  }
}

/** Gives a person a new photo, or a school a new logo; without a file it is removed. */
async function replacePhoto(owner, file, column = 'upload_id') {
  const previous = owner[column] && (await UserUpload.findByPk(owner[column]));
  const upload = file && (await UserUpload.create(await uploadFile(file)));
  await owner.update({ [column]: upload?.id ?? null });
  if (previous) {
    await deleteObject(previous.filepath);
    await previous.destroy();
  }
}

module.exports = { readPhoto, replacePhoto };
