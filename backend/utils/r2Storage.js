// Photos and logos: in Cloudflare R2 when it is set up, otherwise in ./files.
// Either way the browser gets them only through MediaController, with a link
// that expires. The bucket needs no public address and must not have one.
const fs = require('fs');
const path = require('path');
const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { signLink } = require('./mediaLinks');

const FILES = path.join(__dirname, '..', 'files');
const PHOTO_FOLDER = 'uploads/users/profile';

const isR2Enabled = () =>
  Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME
  );

let client;
const send = (Command, input) => {
  client ??= new S3Client({
    region: 'auto',
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
    // Required for Cloudflare R2 — newer AWS SDK checksum defaults are not supported
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
  return client.send(new Command({ Bucket: process.env.R2_BUCKET_NAME, ...input }));
};

/** "/uploads/..." as the database keeps it → "uploads/..." */
const toObjectKey = (filepath) => String(filepath).replace(/^\/+/, '');

/** Address of a stored photo that works for the next 30 to 60 minutes, or null. */
const resolveMediaUrl = (filepath, req) => {
  if (!filepath) return null;
  const key = toObjectKey(filepath);
  return `${req.protocol}://${req.get('host')}/${key}?${signLink(key)}`;
};

/** Stores { name, mimetype, data } and returns what UserUploads keeps about it. */
async function uploadFile({ name, mimetype, data }) {
  const key = `${PHOTO_FOLDER}/${Date.now()}--${name}`;
  if (isR2Enabled()) {
    await send(PutObjectCommand, { Key: key, Body: data, ContentType: mimetype, ContentLength: data.length });
  } else {
    const target = path.join(FILES, key);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, data);
  }
  return {
    filename: name,
    filepath: `/${key}`,
    mimetype,
    size: data.length,
    type: isR2Enabled() ? 'r2' : 'localStorage',
  };
}

/** The stored photo as a stream, or null when it is gone. */
async function openObject(key) {
  try {
    if (isR2Enabled()) return (await send(GetObjectCommand, { Key: key })).Body;
    const file = await fs.promises.open(path.join(FILES, key));
    return file.createReadStream();
  } catch (err) {
    if (err.code === 'ENOENT' || err.name === 'NoSuchKey') return null;
    throw err;
  }
}

async function deleteObject(filepath) {
  if (!filepath) return;
  const key = toObjectKey(filepath);
  try {
    if (isR2Enabled()) await send(DeleteObjectCommand, { Key: key });
    else await fs.promises.rm(path.join(FILES, key), { force: true });
  } catch (err) {
    console.error('Deleting a photo failed:', err.message);
  }
}

module.exports = { PHOTO_FOLDER, resolveMediaUrl, uploadFile, openObject, deleteObject };
