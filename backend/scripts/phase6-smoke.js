import 'dotenv/config';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { connectDatabase } from '../src/config/database.js';
import Book from '../src/models/book.model.js';
import Category from '../src/models/category.model.js';
import Favourite from '../src/models/favourite.model.js';
import ReadingHistory from '../src/models/reading-history.model.js';
import ReadingProgress from '../src/models/reading-progress.model.js';
import User from '../src/models/user.model.js';

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const emailA = `phase6-a-${runId}@example.test`;
const emailB = `phase6-b-${runId}@example.test`;
const isbnBase = `978${Date.now().toString().slice(-9)}`;
const isbnCheck = (10 - [...isbnBase].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 === 0 ? 1 : 3), 0) % 10) % 10;
const testIsbn = `${isbnBase}${isbnCheck}`;
let server;
let userA;
let userB;
let category;
let book;

function token(user) {
  return jwt.sign({ sub: user.id, role: user.role, loginMode: user.role === 'user' ? 'user' : 'librarian' }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '10m' });
}

async function request(path, { method = 'GET', accessToken, body } = {}) {
  const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    method,
    headers: { ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, data: await response.json() };
}

function expectStatus(result, status, label) {
  assert.equal(result.status, status, `${label}: expected ${status}, got ${result.status} (${result.data.message ?? 'no message'})`);
}

try {
  await connectDatabase();
  const password = await bcrypt.hash('Phase6-test-password', 4);
  [userA, userB] = await User.create([
    { fullName: 'Phase Six User A', email: emailA, password, role: 'user' },
    { fullName: 'Phase Six User B', email: emailB, password, role: 'user' },
  ]);
  category = await Category.create({ name: `Phase Six ${runId}`, description: 'Temporary integration test category' });
  book = await Book.create({
    title: 'Phase Six Integration Book', author: 'Test Author', description: 'Temporary test record',
    isbn: testIsbn, category: category.id, publicationDate: new Date('2020-01-01'),
    uploadedBy: userA.id, totalPages: 20,
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });

  const authA = token(userA);
  const authB = token(userB);
  const anonymous = await request('/api/favourites');
  expectStatus(anonymous, 401, 'private route requires auth');

  const favourite = await request('/api/favourites/', { method: 'POST', accessToken: authA, body: { bookId: book.id } });
  expectStatus(favourite, 201, 'add favourite');
  expectStatus(await request('/api/favourites/', { method: 'POST', accessToken: authA, body: { bookId: book.id } }), 409, 'duplicate favourite');
  const userBFavourites = await request('/api/favourites', { accessToken: authB });
  expectStatus(userBFavourites, 200, 'other account favourites endpoint');
  assert.equal(userBFavourites.data.favourites.length, 0, 'user B must not see user A favourites');
  expectStatus(await request('/api/favourites/', { method: 'DELETE', accessToken: authB, body: { bookId: book.id } }), 404, 'cannot remove another user favourite');
  expectStatus(await request('/api/favourites/', { method: 'DELETE', accessToken: authA, body: { bookId: book.id } }), 200, 'remove favourite');

  expectStatus(await request('/api/reading-history/', { method: 'POST', accessToken: authA, body: { bookId: book.id } }), 200, 'track read');
  const firstHistory = await ReadingHistory.findOne({ user: userA.id, book: book.id });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expectStatus(await request('/api/reading-history/', { method: 'POST', accessToken: authA, body: { bookId: book.id } }), 200, 'track repeat read');
  const secondHistory = await ReadingHistory.findOne({ user: userA.id, book: book.id });
  assert.equal(await ReadingHistory.countDocuments({ user: userA.id, book: book.id }), 1, 'history must have one record per book');
  assert.ok(secondHistory.lastReadAt >= firstHistory.lastReadAt, 'last-read date must be updated');
  assert.equal((await request('/api/reading-history', { accessToken: authB })).data.history.length, 0, 'history is private');

  expectStatus(await request('/api/reading-progress/', { method: 'PUT', accessToken: authA, body: { bookId: book.id, lastPage: 5, totalPages: 20 } }), 200, 'save progress');
  const progress = await request(`/api/reading-progress/${book.id}`, { accessToken: authA });
  expectStatus(progress, 200, 'get progress');
  assert.equal(progress.data.progress.percentage, 25, 'progress percentage should be calculated');
  expectStatus(await request(`/api/reading-progress/${book.id}`, { accessToken: authB }), 404, 'progress is private');
  expectStatus(await request('/api/reading-progress/', { method: 'PUT', accessToken: authA, body: { bookId: 'invalid', lastPage: 1, totalPages: 2 } }), 400, 'invalid book ID');
  expectStatus(await request('/api/reading-progress/', { method: 'PUT', accessToken: authA, body: { bookId: book.id, lastPage: 0, totalPages: 20 } }), 400, 'invalid progress body');

  const profile = await request('/api/users/profile', { accessToken: authA });
  expectStatus(profile, 200, 'read profile');
  assert.equal(Object.hasOwn(profile.data.user, 'password'), false, 'profile must not expose password');
  expectStatus(await request('/api/users/profile', { method: 'PUT', accessToken: authA, body: { fullName: 'Updated Phase Six User' } }), 200, 'update profile');
  expectStatus(await request('/api/users/profile', { method: 'PUT', accessToken: authA, body: { email: emailB } }), 409, 'duplicate profile email');
  expectStatus(await request('/api/users/change-password', { method: 'PUT', accessToken: authA, body: { currentPassword: 'wrong-current', newPassword: 'Changed-password-123', confirmPassword: 'Changed-password-123' } }), 400, 'reject wrong current password');
  expectStatus(await request('/api/users/change-password', { method: 'PUT', accessToken: authA, body: { currentPassword: 'Phase6-test-password', newPassword: 'Changed-password-123', confirmPassword: 'Changed-password-123' } }), 200, 'change password');
  const updatedUser = await User.findById(userA.id).select('+password');
  assert.ok(await bcrypt.compare('Changed-password-123', updatedUser.password), 'new password must be hashed and saved');
  assert.equal(await bcrypt.compare('Phase6-test-password', updatedUser.password), false, 'old password must no longer work');

  const stats = await request('/api/users/dashboard-stats', { accessToken: authA });
  expectStatus(stats, 200, 'dashboard stats');
  assert.equal(stats.data.stats.totalFavourites, 0);
  assert.equal(stats.data.stats.currentlyReading, 1);
  assert.equal(stats.data.stats.recentlyRead.length, 1);
  assert.equal(stats.data.stats.readingActivity.length, 7);

  expectStatus(await request('/api/reading-history', { method: 'DELETE', accessToken: authA }), 200, 'clear history');
  assert.equal(await ReadingHistory.countDocuments({ user: userA.id }), 0, 'clear operation removes current user history');
  expectStatus(await request('/api/reading-history', { method: 'DELETE', accessToken: authA }), 200, 'clear history is repeatable');
  expectStatus(await request('/api/favourites/', { method: 'POST', accessToken: authA, body: { bookId: 'invalid' } }), 400, 'invalid favourite ID');
  console.log('Phase 6 database-backed smoke checks passed.');
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (userA || userB) {
    const userIds = [userA?.id, userB?.id].filter(Boolean);
    await Promise.all([
      Favourite.deleteMany({ user: { $in: userIds } }),
      ReadingHistory.deleteMany({ user: { $in: userIds } }),
      ReadingProgress.deleteMany({ user: { $in: userIds } }),
      Book.deleteMany({ uploadedBy: { $in: userIds } }),
      User.deleteMany({ _id: { $in: userIds } }),
    ]);
  }
  if (category) await Category.deleteOne({ _id: category.id });
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
