const fs = require('fs');
const sharp = require('sharp');
const { randomUUID } = require('crypto');
const UserUpload = require('../models/UserUpload');
const { fail } = require('./errors');
const { FOLDERS, uploadFile, deleteObject } = require('./r2Storage');

const MAX_BYTES = 2 * 1024 * 1024;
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
  if (Array.isArray(file) || file.size > MAX_BYTES) throw fail('INVALID_IMAGE');
  const content = await fs.promises.readFile(file.tempFilePath);
  const image = sharp(content, { limitInputPixels: MAX_PIXELS });
  let drawn;
  try {
    if (!FORMATS.includes((await image.metadata()).format)) throw new Error('format');
    drawn = await image
      .rotate() // as the phone was held
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw fail('INVALID_IMAGE');
  }
  await fs.promises.writeFile(file.tempFilePath, drawn);
  file.name = `${randomUUID()}.webp`;
  file.mimetype = 'image/webp';
  file.size = drawn.length;
  return file;
}

/** Gives a person a new photo, or a school a new logo; without a file it is removed. */
async function replacePhoto(owner, file, column = 'upload_id') {
  const previous = owner[column] && (await UserUpload.findByPk(owner[column]));
  let upload = null;
  if (file) {
    const { filename, mimetype, size, filepath, type } = await uploadFile(file, FOLDERS.USER_PROFILE);
    upload = await UserUpload.create({ filename, mimetype, size, filepath, type });
  }
  await owner.update({ [column]: upload?.id ?? null });
  if (previous) {
    await deleteObject(previous.filepath);
    await previous.destroy();
  }
}

/** Whatever happens, an uploaded file does not stay behind in the temp folder. */
const discardTempFiles = (req, res, next) => {
  const paths = Object.values(req.files ?? {})
    .flat()
    .map((file) => file.tempFilePath);
  if (paths.length) res.on('close', () => paths.forEach((path) => fs.unlink(path, () => {})));
  next();
};

module.exports = { readPhoto, replacePhoto, discardTempFiles };
