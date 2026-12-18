import mongoose from 'mongoose';
import AdminActivity from '../models/admin-activity.model.js';
import Book from '../models/book.model.js';
import Category from '../models/category.model.js';
import Favourite from '../models/favourite.model.js';
import ReadingHistory from '../models/reading-history.model.js';
import ReadingProgress from '../models/reading-progress.model.js';
import User from '../models/user.model.js';
import { logAdminActivity } from '../services/admin-activity.js';
import { HttpError } from '../utils/http.js';

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function validateId(id, label) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new HttpError(400, `Invalid ${label} ID`);
  return new mongoose.Types.ObjectId(id);
}
function safeBook(book) {
  if (!book) return null;
  const result = book.toObject ? book.toObject() : book;
  if (result.pdfFile) result.pdfFile = result.pdfFile.storageKey ? {
    available: true, originalName: result.pdfFile.originalName,
    sizeBytes: result.pdfFile.sizeBytes, downloadAllowed: result.pdfFile.downloadAllowed,
  } : null;
  if (result.coverImageFile?.storageKey) result.coverImage = `${result.isPublished === false ? '/api/admin/books' : '/api/books'}/${result._id}/cover`;
  delete result.coverImageFile;
  return result;
}
function monthRange(count) {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - count + 1, 1));
  const months = Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + index, 1));
    const key = date.toISOString().slice(0, 7);
    return { key, label: date.toLocaleDateString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' }), count: 0 };
  });
  return { start, months };
}
function assertQueryCount(value, label, max) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > max) throw new HttpError(400, `${label} must be between 1 and ${max}`);
  return number;
}
function safeUser(user) {
  return { id: user.id ?? String(user._id), fullName: user.fullName, email: user.email, role: user.role, isActive: user.isActive !== false, createdAt: user.createdAt };
}

export async function getAdminOverview(_request, response) {
  const [totalUsers, totalBooks, totalCategories, totalPdfBooks, downloadablePdfBooks, totalFavourites, totalReadingActivities, recentBooks, activities] = await Promise.all([
    User.countDocuments(), Book.countDocuments(), Category.countDocuments(),
    Book.countDocuments({ 'pdfFile.storageKey': { $exists: true, $ne: null } }),
    Book.countDocuments({ 'pdfFile.storageKey': { $exists: true, $ne: null }, 'pdfFile.downloadAllowed': true }),
    Favourite.countDocuments(), ReadingHistory.countDocuments(),
    Book.find({ isPublished: { $ne: false } }).select('bookNumber isPublished title author isbn category coverImage coverImageFile pdfFile createdAt').sort({ createdAt: -1 }).limit(8).populate('category', 'name'),
    AdminActivity.find().sort({ createdAt: -1 }).limit(8).populate('admin', 'fullName email'),
  ]);
  response.json({
    status: 'success',
    stats: { totalUsers, totalBooks, totalCategories, totalPdfBooks, downloadablePdfBooks, totalFavourites, totalReadingActivities },
    recentBooks: recentBooks.map((book) => safeBook(book)),
    recentActivities: activities,
  });
}

export async function getAdminAnalytics(request, response) {
  const monthsCount = request.query.months === undefined ? 12 : assertQueryCount(request.query.months, 'months', 24);
  const { start, months } = monthRange(monthsCount);
  const [usersByMonth, booksByMonth, readingByMonth, popularBooks, mostReadBooks, categoryDistribution] = await Promise.all([
    User.aggregate([{ $match: { createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } }]),
    Book.aggregate([{ $match: { createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } }]),
    ReadingHistory.aggregate([{ $match: { lastReadAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$lastReadAt', timezone: 'UTC' } }, count: { $sum: 1 } } }]),
    Favourite.aggregate([{ $group: { _id: '$book', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 8 }, { $lookup: { from: Book.collection.name, localField: '_id', foreignField: '_id', as: 'book' } }, { $unwind: '$book' }, { $project: { _id: 0, count: 1, book: { _id: '$book._id', title: '$book.title', author: '$book.author', coverImage: '$book.coverImage' } } }]),
    ReadingHistory.aggregate([{ $group: { _id: '$book', count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 8 }, { $lookup: { from: Book.collection.name, localField: '_id', foreignField: '_id', as: 'book' } }, { $unwind: '$book' }, { $project: { _id: 0, count: 1, book: { _id: '$book._id', title: '$book.title', author: '$book.author', coverImage: '$book.coverImage' } } }]),
    Book.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }, { $lookup: { from: Category.collection.name, localField: '_id', foreignField: '_id', as: 'category' } }, { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } }, { $project: { _id: 0, categoryId: '$_id', name: { $ifNull: ['$category.name', 'Uncategorized'] }, count: 1 } }, { $sort: { count: -1, name: 1 } }]),
  ]);
  const attach = (source) => {
    const values = new Map(source.map((item) => [item._id, item.count]));
    return months.map((month) => ({ ...month, count: values.get(month.key) ?? 0 }));
  };
  response.json({ status: 'success', analytics: {
    months: months.map(({ key, label }) => ({ key, label })),
    registrations: attach(usersByMonth), booksAdded: attach(booksByMonth), readingActivity: attach(readingByMonth),
    popularBooks, mostReadBooks, categoryDistribution,
  } });
}

export async function listAdminUsers(request, response) {
  const page = request.query.page === undefined ? 1 : assertQueryCount(request.query.page, 'page', 1000000);
  const limit = request.query.limit === undefined ? 20 : assertQueryCount(request.query.limit, 'limit', 100);
  const search = request.query.search ?? '';
  if (typeof search !== 'string' || search.length > 100) throw new HttpError(400, 'Search must be at most 100 characters');
  const filter = {};
  if (request.query.role !== undefined) {
    if (!['admin', 'librarian', 'user'].includes(request.query.role)) throw new HttpError(400, 'Role must be admin, librarian, or user');
    filter.role = request.query.role;
  }
  if (request.query.status !== undefined) {
    if (!['active', 'inactive'].includes(request.query.status)) throw new HttpError(400, 'Status must be active or inactive');
    filter.isActive = request.query.status === 'active' ? { $ne: false } : false;
  }
  if (search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ fullName: regex }, { email: regex }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).select('fullName email role isActive createdAt').sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    User.countDocuments(filter),
  ]);
  response.json({ status: 'success', users: users.map(safeUser), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}

export async function getAdminUser(request, response) {
  const id = validateId(request.params.id, 'user');
  const [user, favourites, history, progress] = await Promise.all([
    User.findById(id).select('fullName email role isActive createdAt'),
    Favourite.countDocuments({ user: id }), ReadingHistory.countDocuments({ user: id }), ReadingProgress.countDocuments({ user: id }),
  ]);
  if (!user) throw new HttpError(404, 'User not found');
  response.json({ status: 'success', user: safeUser(user), stats: { totalFavourites: favourites, totalReadingActivities: history, booksWithProgress: progress } });
}

export async function updateUserStatus(request, response) {
  const id = validateId(request.params.id, 'user');
  if (!request.body || Object.keys(request.body).some((key) => key !== 'isActive') || typeof request.body.isActive !== 'boolean') {
    throw new HttpError(400, 'Provide isActive as a boolean');
  }
  if (String(id) === String(request.user.id) && !request.body.isActive) throw new HttpError(400, 'You cannot deactivate your own account');
  const user = await User.findById(id).select('fullName email role isActive createdAt');
  if (!user) throw new HttpError(404, 'User not found');
  if (!request.body.isActive && user.role === 'admin' && user.isActive !== false) {
    const activeAdmins = await User.countDocuments({ role: 'admin', isActive: { $ne: false } });
    if (activeAdmins <= 1) throw new HttpError(409, 'The last active admin cannot be deactivated');
  }
  const nextValue = request.body.isActive;
  if ((user.isActive !== false) === nextValue) return response.json({ status: 'success', user: safeUser(user) });
  user.isActive = nextValue;
  await user.save();
  const action = nextValue ? 'user.activated' : 'user.deactivated';
  await logAdminActivity(request.user.id, action, `${nextValue ? 'Activated' : 'Deactivated'} account for ${user.fullName}`, user._id);
  response.json({ status: 'success', user: safeUser(user) });
}

export async function assignLibrarian(request, response) {
  const id = validateId(request.params.id, 'user');
  const user = await User.findOneAndUpdate(
    { _id: id, role: 'user', isActive: { $ne: false } },
    { $set: { role: 'librarian' } },
    { returnDocument: 'after', runValidators: true },
  );
  if (!user) throw new HttpError(409, 'Choose an active reader account to grant librarian access');
  await logAdminActivity(request.user.id, 'user.librarian_assigned', `Granted librarian access to ${user.fullName}`, user._id);
  response.json({ status: 'success', user: safeUser(user) });
}

export async function listAdminCategories(_request, response) {
  const categories = await Category.aggregate([
    { $lookup: {
      from: Book.collection.name,
      let: { categoryId: '$_id' },
      pipeline: [
        { $match: { $expr: { $eq: ['$category', '$$categoryId'] } } },
        { $count: 'count' },
      ],
      as: 'bookStats',
    } },
    { $project: { name: 1, description: 1, createdAt: 1, bookCount: { $ifNull: [{ $arrayElemAt: ['$bookStats.count', 0] }, 0] } } },
    { $sort: { name: 1, _id: 1 } },
  ]);
  response.json({ status: 'success', categories });
}

export async function listAdminActivities(request, response) {
  const limit = request.query.limit === undefined ? 20 : assertQueryCount(request.query.limit, 'limit', 100);
  const activities = await AdminActivity.find().sort({ createdAt: -1 }).limit(limit).populate('admin', 'fullName email');
  response.json({ status: 'success', activities });
}
