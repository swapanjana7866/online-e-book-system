import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, open, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import Book from '../models/book.model.js';
import { deleteStoredPdf, ensurePdfStorageDirectory, storedPdfPath } from '../services/pdf-storage.js';
import { HttpError } from '../utils/http.js';
import { logAdminActivity } from '../services/admin-activity.js';

function validateBookId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new HttpError(400, 'Invalid book ID');
}

function safeDownloadName(name) {
  const stem = path.basename(name || 'book.pdf').replace(/[\r\n"\\/]/g, '_').replace(/[^\x20-\x7E]/g, '_').slice(0, 180);
  return `${stem.replace(/\.pdf$/i, '') || 'book'}.pdf`;
}

function isDownloadAllowed(value) {
  if (value === undefined) return false;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new HttpError(400, 'downloadAllowed must be true or false');
}

export async function uploadBookPdf(request, response) {
  validateBookId(request.params.id);
  const file = request.file;
  if (!file) throw new HttpError(400, 'Select a PDF file to upload');
  let storageKey;
  let metadataSaved = false;
  try {
    const handle = await open(file.path, 'r');
    let header;
    try {
      header = Buffer.alloc(1024);
      const { bytesRead } = await handle.read(header, 0, header.length, 0);
      header = header.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
    if (!header.includes(Buffer.from('%PDF-'))) throw new HttpError(400, 'File contents are not a valid PDF');
    const downloadAllowed = isDownloadAllowed(request.body?.downloadAllowed);
    const book = await Book.findById(request.params.id);
    if (!book) throw new HttpError(404, 'Book not found');
    if (!book.distributionAuthorized) throw new HttpError(403, 'Confirm distribution permission before uploading files for this book');

    await ensurePdfStorageDirectory();
    storageKey = `${randomUUID()}.pdf`;
    await rename(file.path, storedPdfPath(storageKey));
    const previousKey = book.pdfFile?.storageKey;
    book.pdfFile = { storageKey, format: 'pdf', originalName: path.basename(file.originalname).slice(0, 255), sizeBytes: file.size, downloadAllowed };
    await book.save();
    metadataSaved = true;
    if (previousKey && previousKey !== storageKey) await deleteStoredPdf(previousKey).catch(() => {});
    await logAdminActivity(request.user.id, 'pdf.uploaded', `Uploaded or replaced PDF for "${book.title}"`, book._id);
    response.status(200).json({ status: 'success', pdfFile: { available: true, originalName: book.pdfFile.originalName, sizeBytes: book.pdfFile.sizeBytes, downloadAllowed: book.pdfFile.downloadAllowed } });
  } catch (error) {
    if (storageKey && !metadataSaved) await deleteStoredPdf(storageKey).catch(() => {});
    throw error;
  } finally {
    await unlink(file.path).catch((error) => { if (error.code !== 'ENOENT') console.error('Unable to remove temporary PDF upload'); });
  }
}

export async function deleteBookPdf(request, response) {
  validateBookId(request.params.id);
  const book = await Book.findById(request.params.id);
  if (!book) throw new HttpError(404, 'Book not found');
  if (!book.pdfFile) throw new HttpError(404, 'This book has no PDF file');
  const storageKey = book.pdfFile.storageKey;
  book.pdfFile = undefined;
  await book.save();
  if (storageKey) await deleteStoredPdf(storageKey).catch(() => {});
  await logAdminActivity(request.user.id, 'pdf.deleted', `Removed PDF from "${book.title}"`, book._id);
  response.json({ status: 'success', message: 'PDF removed' });
}

export async function updateBookPdfPermissions(request, response) {
  validateBookId(request.params.id);
  if (!request.body || Object.keys(request.body).some((field) => field !== 'downloadAllowed') || typeof request.body.downloadAllowed !== 'boolean') {
    throw new HttpError(400, 'Provide downloadAllowed as a boolean');
  }
  const book = await Book.findById(request.params.id);
  if (!book) throw new HttpError(404, 'Book not found');
  if (!book.pdfFile?.storageKey) throw new HttpError(404, 'This book has no stored PDF');
  book.pdfFile.downloadAllowed = request.body.downloadAllowed;
  await book.save();
  response.json({ status: 'success', pdfFile: { available: true, originalName: book.pdfFile.originalName, sizeBytes: book.pdfFile.sizeBytes, downloadAllowed: book.pdfFile.downloadAllowed } });
}

export async function streamBookPdf(request, response, next) {
  validateBookId(request.params.id);
  const book = await Book.findById(request.params.id).select('title isPublished pdfFile');
  if (!book) throw new HttpError(404, 'Book not found');
  if (book.isPublished === false && request.loginMode !== 'librarian') throw new HttpError(404, 'Book not found');
  if (!book.pdfFile?.storageKey) throw new HttpError(404, 'PDF is not available for this book');
  const download = request.query.download === 'true' || request.query.download === '1';
  if (download && !book.pdfFile.downloadAllowed) throw new HttpError(403, 'Downloads are not permitted for this book');
  const filePath = storedPdfPath(book.pdfFile.storageKey);
  if (!filePath) throw new HttpError(404, 'PDF is not available for this book');
  try {
    await access(filePath);
  } catch {
    throw new HttpError(404, 'PDF file is missing from storage');
  }
  const fileInfo = await stat(filePath);
  const fileName = safeDownloadName(book.pdfFile.originalName || `${book.title}.pdf`);
  response.set({
    'Content-Type': 'application/pdf',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${fileName}"`,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });

  const range = request.get('range');
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) {
      response.set('Content-Range', `bytes */${fileInfo.size}`).status(416).end();
      return;
    }
    let start = match[1] ? Number(match[1]) : Math.max(0, fileInfo.size - Number(match[2]));
    let end = match[2] && match[1] ? Number(match[2]) : fileInfo.size - 1;
    if (start >= fileInfo.size || end < start) {
      response.set('Content-Range', `bytes */${fileInfo.size}`).status(416).end();
      return;
    }
    end = Math.min(end, fileInfo.size - 1);
    response.status(206).set({ 'Content-Range': `bytes ${start}-${end}/${fileInfo.size}`, 'Content-Length': String(end - start + 1) });
    const stream = createReadStream(filePath, { start, end });
    stream.on('error', (error) => { if (!response.headersSent) next(error); else response.destroy(error); });
    stream.pipe(response);
    return;
  }

  response.set('Content-Length', String(fileInfo.size));
  const stream = createReadStream(filePath);
  stream.on('error', (error) => { if (!response.headersSent) next(error); else response.destroy(error); });
  stream.pipe(response);
}
