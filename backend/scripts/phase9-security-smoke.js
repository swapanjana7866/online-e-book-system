import 'dotenv/config';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/database.js';
import User from '../src/models/user.model.js';
import Book from '../src/models/book.model.js';
import Category from '../src/models/category.model.js';
import { storedPdfPath } from '../src/services/pdf-storage.js';

// Keep the oversize-upload check quick and bounded regardless of local defaults.
process.env.PDF_MAX_SIZE_MB = '1';
const { default: app } = await import('../src/app.js');

let server;
let reader;
let admin;
let inactive;
let registrationEmail;
let uploadBook;
let uploadCategory;
try {
  await connectDatabase();
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const password = await bcrypt.hash('Phase9-test-password', 4);
  [reader, admin, inactive] = await User.create([
    { fullName: 'Phase Nine Reader', email: `phase9-reader-${runId}@example.test`, password, role: 'user' },
    { fullName: 'Phase Nine Admin', email: `phase9-admin-${runId}@example.test`, password, role: 'admin' },
    { fullName: 'Phase Nine Inactive', email: `phase9-inactive-${runId}@example.test`, password, role: 'user', isActive: false },
  ]);
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && Buffer.byteLength(secret, 'utf8') >= 32, 'JWT_SECRET is configured');
  const token = (user, expiresIn = '5m') => jwt.sign({ sub: String(user._id), role: user.role, loginMode: user.role === 'user' ? 'user' : 'librarian' }, secret, { algorithm: 'HS256', expiresIn });
  const readerToken = token(reader);
  const adminToken = token(admin);
  const expiredToken = token(reader, '-1s');

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const getProfile = (auth) => fetch(`${base}/api/users/profile`, { headers: auth ? { Authorization: auth } : {} });
  const expectStatus = async (response, status, label) => assert.equal(response.status, status, `${label}: expected ${status}, got ${response.status}`);

  const health = await fetch(`${base}/api/health`);
  await expectStatus(health, 200, 'health endpoint');
  assert.ok(health.headers.has('ratelimit-policy'), 'API rate-limit headers present');
  await expectStatus(await getProfile(), 401, 'missing token rejected');
  await expectStatus(await getProfile('Bearer invalid.token.value'), 401, 'invalid token rejected');
  await expectStatus(await getProfile(`Bearer ${expiredToken}`), 401, 'expired token rejected');
  await expectStatus(await getProfile(`Bearer ${token(inactive)}`), 401, 'inactive user rejected');
  await expectStatus(await getProfile(`Bearer ${readerToken}`), 200, 'valid user token accepted');
  await expectStatus(await fetch(`${base}/api/admin/overview`, { headers: { Authorization: `Bearer ${readerToken}` } }), 403, 'reader cannot access admin API');
  await expectStatus(await fetch(`${base}/api/admin/overview`), 401, 'guest cannot access admin API');

  const loginBad = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: reader.email, password: 'incorrect-password' }),
  });
  await expectStatus(loginBad, 401, 'invalid password rejected');
  const inactiveLogin = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: inactive.email, password: 'Phase9-test-password' }),
  });
  await expectStatus(inactiveLogin, 403, 'inactive login rejected');

  const registerBody = {
    fullName: 'Phase Nine Registration', email: `phase9-register-${runId}@example.test`,
    password: 'Phase9-test-password', confirmPassword: 'Phase9-test-password', role: 'librarian',
  };
  registrationEmail = registerBody.email;
  const registration = await fetch(`${base}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(registerBody),
  });
  await expectStatus(registration, 201, 'valid registration');
  const registrationResult = await registration.json();
  assert.equal(registrationResult.user.role, 'user', 'client cannot self-assign librarian');
  assert.equal('password' in registrationResult.user, false, 'registration response omits password');
  const duplicate = await fetch(`${base}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(registerBody),
  });
  await expectStatus(duplicate, 409, 'duplicate registration rejected');
  await User.deleteOne({ email: registerBody.email });

  await expectStatus(await fetch(`${base}/api/books/not-an-id`), 400, 'invalid book ID handled');
  const missingRoute = await fetch(`${base}/api/nonexistent?token=do-not-echo`);
  await expectStatus(missingRoute, 404, 'unknown route status');
  assert.equal((await missingRoute.json()).message, 'Route not found', '404 response does not reflect URL or query');
  await expectStatus(await fetch(`${base}/private-pdfs/${encodeURIComponent('..\\.env')}`), 404, 'private PDF storage is not statically exposed');
  assert.equal(storedPdfPath('../.env'), null, 'storage path rejects traversal');

  uploadCategory = await Category.create({ name: `Phase Nine ${runId}` });
  uploadBook = await Book.create({
    title: 'Temporary PDF validation book', author: 'Test Fixture', description: 'Temporary integration fixture',
    category: uploadCategory.id, uploadedBy: admin.id, publicationDate: new Date('2024-01-01'), distributionAuthorized: true, isPublished: false,
  });
  const uploadUrl = `${base}/api/books/${uploadBook.id}/pdf`;
  const fakePdf = new FormData();
  fakePdf.append('pdf', new Blob(['not a PDF'], { type: 'application/pdf' }), 'spoofed.pdf');
  await expectStatus(await fetch(uploadUrl, { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: fakePdf }), 400, 'PDF signature validated');
  const invalidType = new FormData();
  invalidType.append('pdf', new Blob(['payload'], { type: 'text/plain' }), 'payload.txt');
  await expectStatus(await fetch(uploadUrl, { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: invalidType }), 400, 'PDF MIME and extension validated');
  const oversized = new FormData();
  oversized.append('pdf', new Blob([new Uint8Array(1024 * 1024 + 1)], { type: 'application/pdf' }), 'large.pdf');
  await expectStatus(await fetch(uploadUrl, { method: 'POST', headers: { Authorization: `Bearer ${adminToken}` }, body: oversized }), 413, 'oversized PDF rejected');
  await expectStatus(await fetch(uploadUrl, { method: 'POST', headers: { Authorization: `Bearer ${readerToken}` } }), 403, 'reader cannot upload PDF');

  const secureHeaders = await fetch(`${base}/api/health`);
  assert.ok(secureHeaders.headers.has('x-content-type-options'), 'Helmet content type header present');
  assert.ok(secureHeaders.headers.has('x-frame-options'), 'Helmet frame header present');
  const allowedOrigin = await fetch(`${base}/api/health`, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(allowedOrigin.headers.get('access-control-allow-origin'), 'http://localhost:5173', 'configured origin allowed');
  const deniedOrigin = await fetch(`${base}/api/health`, { headers: { Origin: 'https://attacker.invalid' } });
  assert.equal(deniedOrigin.headers.get('access-control-allow-origin'), null, 'unconfigured origin receives no CORS permission');

  console.log('Phase 9 security regression checks passed: tokens, inactive accounts, role boundaries, registration, validation, upload guards, CORS, Helmet, and private storage routing.');
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (uploadBook) await Book.deleteOne({ _id: uploadBook._id });
  if (uploadCategory) await Category.deleteOne({ _id: uploadCategory._id });
  if (registrationEmail) await User.deleteOne({ email: registrationEmail });
  if (reader || admin || inactive) await User.deleteMany({ _id: { $in: [reader?._id, admin?._id, inactive?._id].filter(Boolean) } });
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
