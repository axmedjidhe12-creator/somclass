const fs = require('fs');
const { randomUUID } = require('crypto');
const UserUpload = require('../models/UserUpload');
const { fail } = require('./errors');
const { FOLDERS, uploadFile, deleteObject } = require('./r2Storage');

const MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = [
  { extension: 'jpg', mimetype: 'image/jpeg', matches: (b) => b.toString('hex', 0, 3) === 'ffd8ff' },
  { extension: 'png', mimetype: 'image/png', matches: (b) => b.toString('hex', 0, 8) === '89504e470d0a1a0a' },
  {
    extension: 'webp',
    mimetype: 'image/webp',
    matches: (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
  },
];

/** The uploaded photo or null, judged by its content: names and types can lie. */
async function readPhoto(req) {
  const file = req.files?.file;
  if (!file) return null;
  if (Array.isArray(file) || file.size > MAX_BYTES) throw fail('INVALID_IMAGE');
  const content = await fs.promises.readFile(file.tempFilePath);
  const type = IMAGE_TYPES.find(({ matches }) => matches(content));
  if (!type) throw fail('INVALID_IMAGE');
  file.name = `${randomUUID()}.${type.extension}`;
  file.mimetype = type.mimetype;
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
