import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import Book from '../models/book.model.js';
import Favourite from '../models/favourite.model.js';
import ReadingHistory from '../models/reading-history.model.js';
import ReadingProgress from '../models/reading-progress.model.js';
import User from '../models/user.model.js';
import { HttpError } from '../utils/http.js';

const SALT_ROUNDS = 12;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function objectId(value, label) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) throw new HttpError(400, `Invalid ${label} ID`);
  return value;
}

function objectBody(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'A JSON object is required');
  if (Object.keys(body).some((field) => !allowed.includes(field))) throw new HttpError(400, 'Request contains unsupported fields');
}

function publicUser(user) {
  return { id: user.id, fullName: user.fullName, email: user.email, role: user.role, profileImage: user.profileImage ?? null, isActive: user.isActive !== false, createdAt: user.createdAt };
}

async function assertBookExists(bookId) {
  const book = await Book.exists({ _id: bookId, isPublished: { $ne: false } });
  if (!book) throw new HttpError(404, 'Book not found');
}

async function populatedBook(query) {
  return query.populate({ path: 'book', match: { isPublished: { $ne: false } }, select: 'bookNumber isPublished title author description isbn category coverImage coverImageFile publicationDate language publisher totalPages averageRating numberOfRatings createdAt pdfFile', populate: { path: 'category', select: 'name' } });
}

function safeBook(book) {
  if (!book) return null;
  const result = book.toObject({ virtuals: true });
  if (result.coverImageFile?.storageKey) result.coverImage = `/api/books/${result._id}/cover`;
  delete result.coverImageFile;
  if (result.pdfFile) result.pdfFile = result.pdfFile.storageKey ? { available: true, format: 'pdf', originalName: result.pdfFile.originalName, sizeBytes: result.pdfFile.sizeBytes, downloadAllowed: result.pdfFile.downloadAllowed } : null;
  return result;
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

export async function listFavourites(request, response) {
  const records = await populatedBook(Favourite.find({ user: request.user.id }).sort({ createdAt: -1, _id: -1 }));
  response.json({ status: 'success', favourites: records.filter((record) => record.book).map((record) => ({ id: record.id, createdAt: record.createdAt, book: safeBook(record.book) })) });
}

export async function addFavourite(request, response) {
  objectBody(request.body, ['bookId']);
  const bookId = objectId(request.body.bookId, 'book');
  await assertBookExists(bookId);
  try {
    const favourite = await Favourite.create({ user: request.user.id, book: bookId });
    const record = await populatedBook(Favourite.findById(favourite.id));
    response.status(201).json({ status: 'success', favourite: { id: record.id, createdAt: record.createdAt, book: safeBook(record.book) } });
  } catch (error) {
    if (error?.code === 11000) throw new HttpError(409, 'This book is already in your favourites');
    throw error;
  }
}

export async function removeFavourite(request, response) {
  const bookId = objectId(request.params.bookId ?? request.body?.bookId, 'book');
  const favourite = await Favourite.findOneAndDelete({ user: request.user.id, book: bookId });
  if (!favourite) throw new HttpError(404, 'Favourite not found');
  response.json({ status: 'success', message: 'Book removed from favourites' });
}

export async function trackBookOpen(request, response) {
  objectBody(request.body, ['bookId']);
  const bookId = objectId(request.body.bookId, 'book');
  await assertBookExists(bookId);
  const record = await ReadingHistory.findOneAndUpdate(
    { user: request.user.id, book: bookId },
    { $set: { lastReadAt: new Date() }, $setOnInsert: { user: request.user.id, book: bookId } },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
  );
  const [history, progress] = await Promise.all([
    populatedBook(ReadingHistory.findById(record.id)),
    ReadingProgress.findOne({ user: request.user.id, book: bookId }),
  ]);
  response.status(200).json({ status: 'success', record: { id: history.id, lastReadAt: history.lastReadAt, book: safeBook(history.book), progress: progress ? { lastPage: progress.lastPage, totalPages: progress.totalPages, percentage: progress.percentage } : null } });
}

export async function listReadingHistory(request, response) {
  const records = await ReadingHistory.find({ user: request.user.id }).sort({ lastReadAt: -1, _id: -1 }).populate({
    path: 'book', match: { isPublished: { $ne: false } }, select: 'bookNumber isPublished title author isbn category coverImage coverImageFile publicationDate language publisher totalPages createdAt pdfFile', populate: { path: 'category', select: 'name' },
  });
  const ids = records.filter((record) => record.book).map((record) => record.book._id);
  const progress = await ReadingProgress.find({ user: request.user.id, book: { $in: ids } }).lean();
  const progressByBook = new Map(progress.map((item) => [String(item.book), item]));
  const history = records.filter((record) => record.book).map((record) => {
    const savedProgress = progressByBook.get(String(record.book._id));
    return { id: record.id, lastReadAt: record.lastReadAt, book: safeBook(record.book), progress: savedProgress ? { lastPage: savedProgress.lastPage, totalPages: savedProgress.totalPages, percentage: savedProgress.percentage } : null };
  });
  response.json({ status: 'success', history });
}

export async function deleteReadingHistory(request, response) {
  const bookId = request.params.bookId ?? request.body?.bookId;
  if (bookId !== undefined) {
    objectId(bookId, 'book');
    const record = await ReadingHistory.findOneAndDelete({ user: request.user.id, book: bookId });
    if (!record) throw new HttpError(404, 'Reading history entry not found');
    return response.json({ status: 'success', message: 'Reading history entry removed' });
  }
  if (request.body && Object.keys(request.body).length) throw new HttpError(400, 'Only bookId may be provided');
  const result = await ReadingHistory.deleteMany({ user: request.user.id });
  return response.json({ status: 'success', deletedCount: result.deletedCount, message: 'Reading history cleared' });
}

export async function listReadingProgress(request, response) {
  const filter = { user: request.user.id };
  if (request.query.bookId !== undefined) filter.book = objectId(request.query.bookId, 'book');
  const records = await ReadingProgress.find(filter).sort({ updatedAt: -1 }).populate({
    path: 'book', match: { isPublished: { $ne: false } }, select: 'bookNumber isPublished title author category coverImage coverImageFile totalPages pdfFile', populate: { path: 'category', select: 'name' },
  });
  response.json({ status: 'success', progress: records.filter((record) => record.book).map((record) => ({ book: safeBook(record.book), lastPage: record.lastPage, totalPages: record.totalPages, percentage: record.percentage, updatedAt: record.updatedAt })) });
}

export async function getBookProgress(request, response) {
  const bookId = objectId(request.params.bookId, 'book');
  await assertBookExists(bookId);
  const record = await ReadingProgress.findOne({ user: request.user.id, book: bookId }).populate({ path: 'book', match: { isPublished: { $ne: false } }, select: 'bookNumber title author totalPages coverImage coverImageFile' });
  if (!record) throw new HttpError(404, 'Reading progress not found');
  response.json({ status: 'success', progress: { book: safeBook(record.book), lastPage: record.lastPage, totalPages: record.totalPages, percentage: record.percentage, updatedAt: record.updatedAt } });
}

export async function saveReadingProgress(request, response) {
  objectBody(request.body, ['bookId', 'lastPage', 'totalPages']);
  const bookId = objectId(request.body.bookId, 'book');
  const { lastPage, totalPages } = request.body;
  if (!Number.isSafeInteger(totalPages) || totalPages < 1 || totalPages > 100000) throw new HttpError(400, 'totalPages must be a positive integer no greater than 100000');
  if (!Number.isSafeInteger(lastPage) || lastPage < 1 || lastPage > totalPages) throw new HttpError(400, 'lastPage must be between 1 and totalPages');
  await assertBookExists(bookId);
  const percentage = Math.round((lastPage / totalPages) * 10000) / 100;
  const record = await ReadingProgress.findOneAndUpdate(
    { user: request.user.id, book: bookId },
    { $set: { lastPage, totalPages, percentage }, $setOnInsert: { user: request.user.id, book: bookId } },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
  );
  await ReadingHistory.findOneAndUpdate(
    { user: request.user.id, book: bookId },
    { $set: { lastReadAt: new Date() }, $setOnInsert: { user: request.user.id, book: bookId } },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true },
  );
  const populated = await ReadingProgress.findById(record.id).populate({ path: 'book', match: { isPublished: { $ne: false } }, select: 'bookNumber title author category coverImage coverImageFile totalPages', populate: { path: 'category', select: 'name' } });
  response.json({ status: 'success', progress: { book: safeBook(populated.book), lastPage: populated.lastPage, totalPages: populated.totalPages, percentage: populated.percentage, updatedAt: populated.updatedAt } });
}

export async function getProfile(request, response) {
  response.json({ status: 'success', user: publicUser(request.user) });
}

export async function updateProfile(request, response) {
  objectBody(request.body, ['fullName', 'email']);
  if (!Object.keys(request.body).length) throw new HttpError(400, 'Provide a name or email to update');
  const update = {};
  if (request.body.fullName !== undefined) {
    if (typeof request.body.fullName !== 'string' || request.body.fullName.trim().length < 2 || request.body.fullName.trim().length > 100) throw new HttpError(400, 'Full name must be between 2 and 100 characters');
    update.fullName = request.body.fullName.trim();
  }
  if (request.body.email !== undefined) {
    if (typeof request.body.email !== 'string') throw new HttpError(400, 'Enter a valid email address');
    const email = request.body.email.trim().toLowerCase();
    if (email.length > 254 || !EMAIL_PATTERN.test(email)) throw new HttpError(400, 'Enter a valid email address');
    update.email = email;
  }
  try {
    const user = await User.findByIdAndUpdate(request.user.id, { $set: update }, { returnDocument: 'after', runValidators: true });
    if (!user) throw new HttpError(404, 'User not found');
    response.json({ status: 'success', user: publicUser(user) });
  } catch (error) {
    if (error?.code === 11000) throw new HttpError(409, `A ${request.user.role} account with this email already exists`);
    throw error;
  }
}

export async function changePassword(request, response) {
  objectBody(request.body, ['currentPassword', 'newPassword', 'confirmPassword']);
  const { currentPassword, newPassword, confirmPassword } = request.body;
  if (typeof currentPassword !== 'string' || !currentPassword) throw new HttpError(400, 'Current password is required');
  if (typeof newPassword !== 'string' || Buffer.byteLength(newPassword, 'utf8') < 8 || Buffer.byteLength(newPassword, 'utf8') > 72) throw new HttpError(400, 'New password must be between 8 and 72 bytes');
  if (newPassword !== confirmPassword) throw new HttpError(400, 'New password and confirmation do not match');
  const user = await User.findById(request.user.id).select('+password');
  if (!user) throw new HttpError(404, 'User not found');
  if (!(await bcrypt.compare(currentPassword, user.password))) throw new HttpError(400, 'Current password is incorrect');
  user.password = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await user.save();
  response.json({ status: 'success', message: 'Password changed successfully' });
}

export async function getDashboardStats(request, response) {
  const userId = request.user.id;
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 6));
  const [favouriteCount, booksRead, currentlyReading, recentRecords, activityRecords] = await Promise.all([
    Favourite.countDocuments({ user: userId }),
    ReadingProgress.countDocuments({ user: userId, percentage: { $gte: 100 } }),
    ReadingProgress.countDocuments({ user: userId, percentage: { $gt: 0, $lt: 100 } }),
    ReadingHistory.find({ user: userId }).sort({ lastReadAt: -1 }).limit(6).populate({ path: 'book', match: { isPublished: { $ne: false } }, select: 'bookNumber title author category coverImage coverImageFile totalPages', populate: { path: 'category', select: 'name' } }),
    ReadingHistory.find({ user: userId, lastReadAt: { $gte: start } }).select('lastReadAt').lean(),
  ]);
  const activityMap = new Map();
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + offset);
    activityMap.set(dateKey(date), { date: dateKey(date), label: date.toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }), count: 0 });
  }
  for (const item of activityRecords) {
    const day = activityMap.get(dateKey(item.lastReadAt));
    if (day) day.count += 1;
  }
  const recent = recentRecords.filter((record) => record.book).map((record) => ({ book: safeBook(record.book), lastReadAt: record.lastReadAt }));
  response.json({ status: 'success', stats: { totalFavourites: favouriteCount, totalBooksRead: booksRead, currentlyReading, recentlyRead: recent, readingActivity: [...activityMap.values()] } });
}
