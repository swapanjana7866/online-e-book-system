import multer from 'multer';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { ensurePdfStorageDirectory, getPdfStorageDirectory } from '../services/pdf-storage.js';
import { HttpError } from '../utils/http.js';

const configuredLimit = Number(process.env.PDF_MAX_SIZE_MB ?? 50);
const maxBytes = Number.isSafeInteger(configuredLimit) && configuredLimit > 0 && configuredLimit <= 100
  ? configuredLimit * 1024 * 1024
  : 50 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination(_request, _file, callback) {
      ensurePdfStorageDirectory().then(() => callback(null, getPdfStorageDirectory()), callback);
    },
    filename(_request, _file, callback) {
      callback(null, `${randomUUID()}.upload`);
    },
  }),
  limits: { fileSize: maxBytes, files: 1, fields: 1 },
  fileFilter(_request, file, callback) {
    if (file.mimetype !== 'application/pdf' || !/\.pdf$/i.test(file.originalname)) {
      return callback(new HttpError(400, 'Upload must be a PDF file'));
    }
    callback(null, true);
  },
});

export default upload;
