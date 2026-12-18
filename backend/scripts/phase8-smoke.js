import 'dotenv/config';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import AdminActivity from '../src/models/admin-activity.model.js';
import Book from '../src/models/book.model.js';
import Category from '../src/models/category.model.js';
import Favourite from '../src/models/favourite.model.js';
import ReadingHistory from '../src/models/reading-history.model.js';
import ReadingProgress from '../src/models/reading-progress.model.js';
import User from '../src/models/user.model.js';

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
const emailFor = (role) => `phase8-${role}-${runId}@example.test`;
const isbnDigits = String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, '0');
const isbnBase = `978${isbnDigits}`;
const isbnCheck = (10 - [...isbnBase].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0) % 10) % 10;
let admin; let backupAdmin; let reader; let category; let testBook; let addedCategoryId;
let server;

function expectStatus(result, status, label) { assert.equal(result.status, status, `${label}: expected ${status}, got ${result.status} (${result.data.message ?? 'no message'})`); }
function makeToken(user) { return jwt.sign({ sub: String(user.id), role: user.role, loginMode: user.role === 'user' ? 'user' : 'librarian' }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' }); }

try {
  await connectDatabase();
  const hash = await bcrypt.hash('Phase8-temporary-password', 4);
  [admin, backupAdmin, reader] = await User.create([
    { fullName: `Phase Eight Admin ${runId}`, email: emailFor('admin'), password: hash, role: 'admin' },
    { fullName: `Phase Eight Backup ${runId}`, email: emailFor('backup'), password: hash, role: 'admin' },
    { fullName: `Phase Eight Reader ${runId}`, email: emailFor('reader'), password: hash, role: 'user' },
  ]);
  category = await Category.create({ name: `Phase Eight ${runId}`, description: 'Temporary API test category' });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const authAdmin = makeToken(admin); const authBackup = makeToken(backupAdmin); const authReader = makeToken(reader);
  async function call(path, { method = 'GET', token, body } = {}) {
    const response = await fetch(`${base}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, data: await response.json() };
  }

  expectStatus(await call('/admin/overview'), 401, 'admin overview requires authentication');
  expectStatus(await call('/admin/overview', { token: authReader }), 403, 'admin overview requires admin role');
  const createdBook = await call('/books', { method: 'POST', token: authAdmin, body: { bookNumber: `PH8-${runId}`, title: `Phase Eight Book ${runId}`, author: 'Integration Author', description: 'Temporary integration book', isbn: `${isbnBase}${isbnCheck}`, category: category.id, publicationDate: '2020-01-01', totalPages: 12 } });
  expectStatus(createdBook, 201, 'admin creates book');
  testBook = createdBook.data.book;
  expectStatus(await call('/books', { method: 'POST', token: authReader, body: {} }), 403, 'reader cannot create books');
  const bookSearch = await call(`/books?search=${encodeURIComponent(testBook.title)}&page=1&limit=1`);
  expectStatus(bookSearch, 200, 'catalog search and pagination remain available');
  assert.equal(bookSearch.data.books[0]._id, testBook._id);
  await Favourite.create({ user: reader.id, book: testBook._id });
  await ReadingHistory.create({ user: reader.id, book: testBook._id, lastReadAt: new Date() });
  await ReadingProgress.create({ user: reader.id, book: testBook._id, lastPage: 3, totalPages: 12, percentage: 25 });

  const overview = await call('/admin/overview', { token: authAdmin });
  expectStatus(overview, 200, 'admin overview stats');
  assert.ok(overview.data.stats.totalUsers >= 3);
  assert.ok(overview.data.stats.totalBooks >= 1);
  assert.ok(overview.data.stats.totalCategories >= 1);
  assert.ok(overview.data.stats.totalFavourites >= 1);
  assert.ok(overview.data.stats.totalReadingActivities >= 1);
  assert.ok(overview.data.stats.totalPdfBooks >= 0);
  assert.ok(overview.data.stats.downloadablePdfBooks >= 0);
  assert.equal(overview.data.recentBooks[0].pdfFile?.storageKey, undefined);

  const analytics = await call('/admin/analytics?months=12', { token: authAdmin });
  expectStatus(analytics, 200, 'admin analytics');
  assert.equal(analytics.data.analytics.registrations.length, 12);
  assert.equal(analytics.data.analytics.booksAdded.length, 12);
  assert.equal(analytics.data.analytics.readingActivity.length, 12);
  const currentMonth = new Date().toISOString().slice(0, 7);
  assert.ok(analytics.data.analytics.registrations.find((item) => item.key === currentMonth).count >= 3);
  assert.ok(analytics.data.analytics.booksAdded.find((item) => item.key === currentMonth).count >= 1);
  assert.ok(analytics.data.analytics.readingActivity.find((item) => item.key === currentMonth).count >= 1);
  assert.ok(analytics.data.analytics.popularBooks.some((item) => String(item.book._id) === String(testBook._id)));
  assert.ok(analytics.data.analytics.mostReadBooks.some((item) => String(item.book._id) === String(testBook._id)));
  assert.ok(analytics.data.analytics.categoryDistribution.some((item) => String(item.categoryId) === String(category.id)));
  expectStatus(await call('/admin/analytics?months=99', { token: authAdmin }), 400, 'analytics query validation');

  const users = await call(`/admin/users?search=${encodeURIComponent(runId)}&role=user&page=1&limit=1`, { token: authAdmin });
  expectStatus(users, 200, 'admin user search and pagination');
  assert.equal(users.data.users.length, 1);
  assert.equal(Object.hasOwn(users.data.users[0], 'password'), false);
  assert.equal(users.data.pagination.total, 1);
  const detail = await call(`/admin/users/${reader.id}`, { token: authAdmin });
  expectStatus(detail, 200, 'admin user details');
  assert.equal(detail.data.stats.totalFavourites, 1);
  expectStatus(await call('/admin/users/invalid/status', { method: 'PATCH', token: authAdmin, body: { isActive: false } }), 400, 'invalid user id');
  expectStatus(await call(`/admin/users/${admin.id}/status`, { method: 'PATCH', token: authAdmin, body: { isActive: false } }), 400, 'cannot deactivate self');
  expectStatus(await call(`/admin/users/${backupAdmin.id}/status`, { method: 'PATCH', token: authAdmin, body: { isActive: false } }), 200, 'deactivate a different admin while one remains');
  expectStatus(await call(`/admin/users/${reader.id}/status`, { method: 'PATCH', token: authAdmin, body: { role: 'admin' } }), 400, 'cannot promote through status API');
  expectStatus(await call(`/admin/users/${reader.id}/status`, { method: 'PATCH', token: authAdmin, body: { isActive: false } }), 200, 'deactivate reader');
  expectStatus(await call('/admin/overview', { token: authReader }), 401, 'deactivated account token revoked');
  expectStatus(await call('/auth/login', { method: 'POST', body: { email: reader.email, password: 'Phase8-temporary-password' } }), 403, 'deactivated account cannot log in');
  expectStatus(await call(`/admin/users/${reader.id}/status`, { method: 'PATCH', token: authAdmin, body: { isActive: true } }), 200, 'reactivate reader');

  const categoryStats = await call('/admin/categories', { token: authAdmin });
  expectStatus(categoryStats, 200, 'category book counts');
  assert.ok(categoryStats.data.categories.find((item) => String(item._id) === String(category.id)).bookCount >= 1);
  const updatedBook = await call(`/books/${testBook._id}`, { method: 'PUT', token: authAdmin, body: { author: 'Updated Integration Author' } });
  expectStatus(updatedBook, 200, 'admin updates book');
  expectStatus(await call(`/categories/${category.id}`, { method: 'DELETE', token: authAdmin }), 409, 'assigned category cannot be deleted');

  const newCategory = await call('/categories', { method: 'POST', token: authAdmin, body: { name: `Phase Eight Empty ${runId}`, description: 'Temporary delete test category' } });
  expectStatus(newCategory, 201, 'admin creates category');
  addedCategoryId = newCategory.data.category._id;
  expectStatus(await call(`/categories/${addedCategoryId}`, { method: 'DELETE', token: authAdmin }), 200, 'admin deletes unused category');
  expectStatus(await call(`/books/${testBook._id}`, { method: 'DELETE', token: authAdmin }), 200, 'admin deletes book');
  const activities = await call('/admin/activities?limit=100', { token: authAdmin });
  expectStatus(activities, 200, 'admin activity feed');
  for (const action of ['book.added', 'book.updated', 'category.created', 'category.deleted', 'user.deactivated', 'user.activated']) {
    assert.ok(activities.data.activities.some((item) => item.action === action), `activity log contains ${action}`);
  }
  assert.ok(activities.data.activities.some((item) => item.action === 'book.deleted'));
  console.log('Phase 8 stats, analytics, user controls, category counts, book CRUD, access rules, and activity logging passed.');
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (testBook) {
    await Promise.all([Favourite.deleteMany({ book: testBook._id }), ReadingHistory.deleteMany({ book: testBook._id }), ReadingProgress.deleteMany({ book: testBook._id }), Book.deleteOne({ _id: testBook._id })]);
  }
  if (category) await Category.deleteOne({ _id: category._id });
  if (addedCategoryId) await Category.deleteOne({ _id: addedCategoryId });
  const users = [admin?._id, backupAdmin?._id, reader?._id].filter(Boolean);
  const relatedIds = [...users, testBook?._id, category?._id, addedCategoryId].filter(Boolean);
  if (users.length) await Promise.all([AdminActivity.deleteMany({ admin: { $in: users } }), AdminActivity.deleteMany({ relatedRecordId: { $in: relatedIds } }), Favourite.deleteMany({ user: { $in: users } }), ReadingHistory.deleteMany({ user: { $in: users } }), ReadingProgress.deleteMany({ user: { $in: users } }), User.deleteMany({ _id: { $in: users } })]);
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
