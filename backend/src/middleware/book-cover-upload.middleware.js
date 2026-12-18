import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { ensureBookCoverDirectory, getBookCoverDirectory } from '../services/book-cover-storage.js';
import { HttpError } from '../utils/http.js';

const maxBytes = 5 * 1024 * 1024;
const accepted = new Map([
  ['image/jpeg', /\.(?:jpe?g)$/i],
  ['image/png', /\.png$/i],
  ['image/webp', /\.webp$/i],
]);
const upload = multer({
  storage: multer.diskStorage({
    destination(_request, _file, callback) {
      ensureBookCoverDirectory().then(() => callback(null, getBookCoverDirectory()), callback);
    },
    filename(_request, _file, callback) { callback(null, `${randomUUID()}.upload`); },
  }),
  limits: { fileSize: maxBytes, files: 1, fields: 0 },
  fileFilter(_request, file, callback) {
    const extension = accepted.get(file.mimetype);
    if (!extension || !extension.test(file.originalname)) return callback(new HttpError(400, 'Cover must be a JPEG, PNG, or WebP image'));
    callback(null, true);
  },
});
export default upload;
