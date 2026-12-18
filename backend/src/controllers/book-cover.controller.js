import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, open, rename, stat, unlink } from 'node:fs/promises';
import mongoose from 'mongoose';
import Book from '../models/book.model.js';
import { deleteStoredBookCover, ensureBookCoverDirectory, storedBookCoverPath } from '../services/book-cover-storage.js';
import { HttpError } from '../utils/http.js';

const imageKinds = {
  'image/jpeg': { extension: 'jpg', signature: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  'image/png': { extension: 'png', signature: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { extension: 'webp', signature: (bytes) => bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' },
};

function validateId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new HttpError(400, 'Invalid book ID');
}

async function streamCover(book, response, next, isPublic) {
  const cover = book.coverImageFile;
  if (!cover?.storageKey || !cover.mimeType) throw new HttpError(404, 'Cover image is not available');
  const filePath = storedBookCoverPath(cover.storageKey);
  if (!filePath) throw new HttpError(404, 'Cover image is not available');
  try { await access(filePath); } catch { throw new HttpError(404, 'Cover image is not available'); }
  const fileInfo = await stat(filePath);
  response.set({
    'Content-Type': cover.mimeType,
    'Content-Length': String(fileInfo.size),
    'Content-Disposition': 'inline',
    'Cache-Control': isPublic ? 'public, max-age=300' : 'private, no-store',
    'Cross-Origin-Resource-Policy': isPublic ? 'cross-origin' : 'same-origin',
    'X-Content-Type-Options': 'nosniff',
  });
  const stream = createReadStream(filePath);
  stream.on('error', (error) => { if (!response.headersSent) next(error); else response.destroy(error); });
  stream.pipe(response);
}

export async function getPublicBookCover(request, response, next) {
  validateId(request.params.id);
  const book = await Book.findById(request.params.id).select('isPublished coverImageFile');
  if (!book || book.isPublished === false) throw new HttpError(404, 'Cover image is not available');
  return streamCover(book, response, next, true);
}

export async function getAdminBookCover(request, response, next) {
  validateId(request.params.id);
  const book = await Book.findById(request.params.id).select('coverImageFile');
  if (!book) throw new HttpError(404, 'Book not found');
  return streamCover(book, response, next, false);
}

export async function uploadBookCover(request, response) {
  validateId(request.params.id);
  const file = request.file;
  if (!file) throw new HttpError(400, 'Select a cover image');
  let storageKey;
  let metadataSaved = false;
  try {
    const kind = imageKinds[file.mimetype];
    const handle = await open(file.path, 'r');
    let header;
    try {
      header = Buffer.alloc(12);
      const { bytesRead } = await handle.read(header, 0, header.length, 0);
      header = header.subarray(0, bytesRead);
    } finally { await handle.close(); }
    if (!kind?.signature(header)) throw new HttpError(400, 'Image contents do not match the declared image type');
    const book = await Book.findById(request.params.id);
    if (!book) throw new HttpError(404, 'Book not found');
    if (!book.distributionAuthorized) throw new HttpError(403, 'Confirm distribution permission before uploading files for this book');
    await ensureBookCoverDirectory();
    storageKey = `${randomUUID()}.${kind.extension}`;
    await rename(file.path, storedBookCoverPath(storageKey));
    const oldKey = book.coverImageFile?.storageKey;
    book.coverImageFile = { storageKey, mimeType: file.mimetype, sizeBytes: file.size };
    book.coverImage = null;
    await book.save();
    metadataSaved = true;
    if (oldKey && oldKey !== storageKey) await deleteStoredBookCover(oldKey).catch(() => {});
    response.json({ status: 'success', coverImage: `/api/books/${book.id}/cover` });
  } catch (error) {
    if (storageKey && !metadataSaved) await deleteStoredBookCover(storageKey).catch(() => {});
    throw error;
  } finally {
    await unlink(file.path).catch((error) => { if (error.code !== 'ENOENT') console.error('Unable to remove temporary cover upload'); });
  }
}

export async function deleteBookCover(request, response) {
  validateId(request.params.id);
  const book = await Book.findById(request.params.id);
  if (!book) throw new HttpError(404, 'Book not found');
  const key = book.coverImageFile?.storageKey;
  if (!key) throw new HttpError(404, 'Cover image is not available');
  book.coverImageFile = undefined;
  await book.save();
  await deleteStoredBookCover(key).catch(() => {});
  response.json({ status: 'success', message: 'Cover image removed' });
}
