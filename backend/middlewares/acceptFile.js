const fileUpload = require('express-fileupload');

const MAX_FILE_BYTES = 2 * 1024 * 1024;

/**
 * Reads the one file a form may carry into memory, as req.files.file. Put it on
 * the route itself, after verifyRoles: nobody can send files here without the
 * right to, and nothing is written to the disk before it is checked.
 */
const acceptFile = fileUpload({
  useTempFiles: false,
  // One byte more than is allowed: whoever reads the file sees that it is too
  // big and says so, instead of the connection being cut.
  limits: { files: 1, fileSize: MAX_FILE_BYTES + 1, fields: 100, fieldSize: 100 * 1024 },
});

module.exports = { acceptFile, MAX_FILE_BYTES };
