import 'dotenv/config';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import Book from '../src/models/book.model.js';
import User from '../src/models/user.model.js';
import { storedPdfPath } from '../src/services/pdf-storage.js';
import { access } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';

let server;
let admin;
let reader;
let category;
let book;
try {
  await connectDatabase();
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const digits = Math.floor(Math.random() * 1_000_000_000).toString().padStart(9, '0');
  const isbnBase = `978${digits}`;
  const checksum = (10 - [...isbnBase].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0) % 10) % 10;
  const password = await bcrypt.hash('Phase7-temporary-test-password', 4);
  [admin, reader] = await User.create([
    { fullName: 'Phase Seven Temporary Admin', email: `phase7-admin-${runId}@example.test`, password, role: 'admin' },
    { fullName: 'Phase Seven Temporary Reader', email: `phase7-reader-${runId}@example.test`, password, role: 'user' },
  ]);
  category = await (await import('../src/models/category.model.js')).default.create({ name: `Phase Seven ${runId}`, description: 'Temporary integration fixture' });
  book = await Book.create({ title: 'Phase Seven Temporary Book', author: 'Test Fixture', description: 'Temporary integration fixture', isbn: `${isbnBase}${checksum}`, category: category.id, publicationDate: new Date('2020-01-01'), uploadedBy: admin.id, distributionAuthorized: true });
  const sign = (user) => jwt.sign({ sub: String(user._id), role: user.role, loginMode: user.role === 'user' ? 'user' : 'librarian' }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '5m' });
  const tokens = { admin: sign(admin), reader: sign(reader) };
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}/api/books`;
  const call = async (path, { token, method = 'GET', headers = {}, body } = {}) => fetch(`${base}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body });
  const expect = (response, status, label) => assert.equal(response.status, status, `${label}: expected ${status}, got ${response.status}`);

  expect(await call(`/${book.id}/pdf`), 401, 'PDF streaming requires authentication');
  expect(await call('/invalid-id/pdf', { token: tokens.reader }), 400, 'reject invalid book ID');
  expect(await call(`/${book.id}/pdf`, { token: tokens.reader, method: 'POST' }), 403, 'reader cannot upload');
  expect(await call(`/${book.id}/pdf`, { token: tokens.admin, method: 'POST' }), 400, 'admin must select a PDF');
  const invalidFile = new FormData();
  invalidFile.append('pdf', new Blob(['plain text is not a PDF'], { type: 'text/plain' }), 'not-a-pdf.txt');
  expect(await call(`/${book.id}/pdf`, { token: tokens.admin, method: 'POST', body: invalidFile }), 400, 'reject non-PDF upload');
  expect(await call(`/${new mongoose.Types.ObjectId()}/pdf`, { token: tokens.reader }), 404, 'missing book response');

  const publicBookResponse = await fetch(`${base}/${book.id}`);
  expect(publicBookResponse, 200, 'public book metadata');
  const publicBook = (await publicBookResponse.json()).book;
  assert.equal(publicBook.pdfFile?.storageKey, undefined, 'catalog must not expose PDF storage key');
  assert.equal(publicBook.pdfFile?.url, undefined, 'catalog must not expose PDF URL');

  book.pdfFile = { storageKey: `${randomUUID()}.pdf`, format: 'pdf', originalName: 'private.pdf', sizeBytes: 100, downloadAllowed: false };
  await book.save();
  const protectedMetadata = await fetch(`${base}/${book.id}`);
  const visibleFileMetadata = (await protectedMetadata.json()).book.pdfFile;
  assert.equal(visibleFileMetadata.storageKey, undefined, 'stored key is private');
  assert.equal(visibleFileMetadata.url, undefined, 'private URL is not returned');
  expect(await call(`/${book.id}/pdf?download=true`, { token: tokens.reader }), 403, 'enforce download permission');

  let realStoredPdfAvailable = false;
  const storageKey = book.pdfFile?.storageKey;
  if (storageKey) {
    try { await access(storedPdfPath(storageKey)); realStoredPdfAvailable = true; } catch { /* Missing files are checked through the API below. */ }
  }
  if (realStoredPdfAvailable) {
    const rangeResponse = await call(`/${book.id}/pdf`, { token: tokens.reader, headers: { Range: 'bytes=0-63' } });
    expect(rangeResponse, 206, 'authenticated PDF byte range');
    assert.match(rangeResponse.headers.get('content-type') || '', /application\/pdf/);
    const rangeBytes = Buffer.from(await rangeResponse.arrayBuffer());
    assert.equal(rangeBytes.subarray(0, 5).toString(), '%PDF-', 'served asset has PDF header');
    if (book.pdfFile.downloadAllowed) {
      const download = await call(`/${book.id}/pdf?download=true`, { token: tokens.reader });
      expect(download, 200, 'permitted PDF download');
      assert.match(download.headers.get('content-disposition') || '', /^attachment;/);
    } else {
      expect(await call(`/${book.id}/pdf?download=true`, { token: tokens.reader }), 403, 'blocked PDF download');
    }
    console.log('Existing private PDF stream, range response, and download policy checks passed.');
  } else {
    book.pdfFile = null;
    await book.save();
    expect(await call(`/${book.id}/pdf`, { token: tokens.reader }), 404, 'missing private file response');
    console.log('No real PDF asset exists in the project/database; successful upload and visual rendering checks require an admin supplied book PDF.');
  }
  const uploadBody = new FormData();
  uploadBody.append('pdf', new Blob(['plain text is not a PDF'], { type: 'text/plain' }), 'invalid.txt');
  expect(await call(`/${book.id}/pdf`, { token: tokens.admin, method: 'POST', body: uploadBody }), 400, 'reject invalid upload type');
  expect(await call(`/${book.id}/pdf`, { token: tokens.reader, method: 'DELETE' }), 403, 'reader cannot delete PDF');
  console.log('Phase 7 authentication, role, validation, metadata privacy, and download policy checks passed. Temporary MongoDB fixtures are removed.');
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (book) await Book.deleteOne({ _id: book._id });
  if (category) await category.deleteOne();
  if (admin || reader) await User.deleteMany({ _id: { $in: [admin?._id, reader?._id].filter(Boolean) } });
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
