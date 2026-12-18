import mongoose from 'mongoose';
import Book from '../models/book.model.js';
import { randomUUID } from 'node:crypto';
import Category from '../models/category.model.js';
import { deleteStoredPdf } from '../services/pdf-storage.js';
import { deleteStoredBookCover } from '../services/book-cover-storage.js';
import { logAdminActivity } from '../services/admin-activity.js';
import { HttpError } from '../utils/http.js';

const BOOK_FIELDS = new Set([
  'bookNumber', 'isPublished', 'title', 'author', 'description', 'isbn', 'category', 'coverImage',
  'publicationDate', 'publicationYear', 'language', 'publisher', 'totalPages', 'distributionAuthorized',
  'totalQuantity', 'availableQuantity',
]);
const CATEGORY_FIELDS = new Set(['name', 'description']);

function requireObjectBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'A JSON object is required');
  }
}

function rejectUnknownFields(body, allowedFields) {
  const unknownFields = Object.keys(body).filter((field) => !allowedFields.has(field));
  if (unknownFields.length) throw new HttpError(400, 'Request contains unsupported fields');
}

function requiredText(value, field, maximum) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) {
    throw new HttpError(400, `${field} is required and must be at most ${maximum} characters`);
  }
  return value.trim();
}

function optionalText(value, field, maximum, { allowEmpty = true } = {}) {
  if (typeof value !== 'string' || value.trim().length > maximum || (!allowEmpty && !value.trim())) {
    throw new HttpError(400, `${field} must be a string of at most ${maximum} characters`);
  }
  return value.trim();
}

function validIsbn(input) {
  const isbn = input.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(isbn)) {
    return [...isbn].reduce((sum, char, index) => sum + (char === 'X' ? 10 : Number(char)) * (10 - index), 0) % 11 === 0;
  }
  if (/^(978|979)\d{10}$/.test(isbn)) {
    const sum = [...isbn.slice(0, 12)].reduce((total, char, index) => total + Number(char) * (index % 2 ? 3 : 1), 0);
    return (10 - sum % 10) % 10 === Number(isbn[12]);
  }
  return false;
}

function validHttpsUrl(value, field) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > 2048) throw new HttpError(400, `${field} must be a valid HTTPS URL`);
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:') throw new Error('Unsupported protocol');
    return parsed.toString();
  } catch {
    throw new HttpError(400, `${field} must be a valid HTTPS URL`);
  }
}

function validateBook(body, { partial = false } = {}) {
  requireObjectBody(body);
  rejectUnknownFields(body, BOOK_FIELDS);
  const result = {};
  const requiredFields = ['title', 'author', 'description', 'category'];
  if (!partial) {
    const missing = requiredFields.filter((field) => body[field] == null || body[field] === '');
    if (body.publicationDate == null && body.publicationYear == null) missing.push('publicationDate or publicationYear');
    if (missing.length) throw new HttpError(400, `Missing required fields: ${missing.join(', ')}`);
  }

  for (const [field, maximum] of [['title', 200], ['author', 160], ['description', 10000]]) {
    if (body[field] !== undefined) result[field] = requiredText(body[field], field, maximum);
  }
  if (body.bookNumber !== undefined) result.bookNumber = requiredText(body.bookNumber, 'Book number', 40).toUpperCase();
  if (body.distributionAuthorized !== undefined) {
    if (typeof body.distributionAuthorized !== 'boolean') throw new HttpError(400, 'distributionAuthorized must be a boolean');
    if (!body.distributionAuthorized && body.isPublished === true) throw new HttpError(400, 'Confirm distribution permission before publishing');
    result.distributionAuthorized = body.distributionAuthorized;
    if (!body.distributionAuthorized) result.isPublished = false;
  }
  if (body.isPublished !== undefined) {
    if (typeof body.isPublished !== 'boolean') throw new HttpError(400, 'isPublished must be a boolean');
    result.isPublished = body.isPublished;
  }
  if (body.isbn !== undefined) {
    if (body.isbn == null || body.isbn === '') result.isbn = undefined;
    else {
      const isbn = requiredText(body.isbn, 'ISBN', 20).replace(/[\s-]/g, '').toUpperCase();
      if (!validIsbn(isbn)) throw new HttpError(400, 'Enter a valid ISBN-10 or ISBN-13');
      result.isbn = isbn;
    }
  }
  if (body.category !== undefined) {
    if (typeof body.category !== 'string' || !mongoose.isObjectIdOrHexString(body.category)) {
      throw new HttpError(400, 'Category must be a valid category ID');
    }
    result.category = body.category;
  }
  if (body.coverImage !== undefined) result.coverImage = validHttpsUrl(body.coverImage, 'Cover image');
  if (body.publicationYear !== undefined) {
    const year = body.publicationYear;
    if (!Number.isSafeInteger(year) || year < 1000 || year > 9999) throw new HttpError(400, 'Publication year must be a four-digit year');
    if (body.publicationDate !== undefined) throw new HttpError(400, 'Provide either a publication year or an exact date');
    result.publicationYear = year;
    result.publicationDate = new Date(Date.UTC(year, 0, 1));
  } else if (body.publicationDate !== undefined) {
    const date = new Date(body.publicationDate);
    if (body.publicationDate == null || !Number.isFinite(date.getTime())) throw new HttpError(400, 'Publication date must be a valid date');
    result.publicationDate = date;
    if (partial) result.publicationYear = null;
  }
  if (body.language !== undefined) result.language = optionalText(body.language, 'Language', 60, { allowEmpty: false });
  if (body.publisher !== undefined) result.publisher = optionalText(body.publisher, 'Publisher', 160);
  if (body.totalPages !== undefined) {
    if (body.totalPages !== null && (!Number.isSafeInteger(body.totalPages) || body.totalPages < 1 || body.totalPages > 100000)) {
      throw new HttpError(400, 'Total pages must be a positive integer no greater than 100000');
    }
    result.totalPages = body.totalPages;
  }
  if (body.totalQuantity !== undefined) {
    if (!Number.isSafeInteger(body.totalQuantity) || body.totalQuantity < 0) throw new HttpError(400, 'Total quantity must be a non-negative integer');
    result.totalQuantity = body.totalQuantity;
  }
  if (body.availableQuantity !== undefined) {
    if (!Number.isSafeInteger(body.availableQuantity) || body.availableQuantity < 0) throw new HttpError(400, 'Available quantity must be a non-negative integer');
    result.availableQuantity = body.availableQuantity;
  }
  const total = result.totalQuantity ?? body.totalQuantity;
  if (total !== undefined && result.availableQuantity !== undefined && result.availableQuantity > total) throw new HttpError(400, 'Available quantity cannot exceed total quantity');
  return result;
}

function validateCategory(body, { partial = false } = {}) {
  requireObjectBody(body);
  rejectUnknownFields(body, CATEGORY_FIELDS);
  if (!partial && (body.name == null || body.name === '')) throw new HttpError(400, 'Category name is required');
  const result = {};
  if (body.name !== undefined) result.name = requiredText(body.name, 'Category name', 80);
  if (body.description !== undefined) result.description = optionalText(body.description, 'Category description', 1000);
  return result;
}

function objectIdFromParam(id, label) {
  if (!mongoose.isObjectIdOrHexString(id)) throw new HttpError(400, `Invalid ${label} ID`);
  return id;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function populatedBookQuery(query) {
  return query.populate('category', 'name').populate('uploadedBy', 'fullName');
}

function serializeBook(book, isAdmin = false) {
  if (!book) return book;
  const result = book.toObject({ virtuals: true });
  if (!isAdmin) delete result.distributionAuthorized;
  if (result.coverImageFile?.storageKey) result.coverImage = `${isAdmin && result.isPublished === false ? '/api/admin/books' : '/api/books'}/${result._id}/cover`;
  delete result.coverImageFile;
  if (result.pdfFile) {
    result.pdfFile = result.pdfFile.storageKey ? {
      available: true,
      format: result.pdfFile.format,
      originalName: result.pdfFile.originalName,
      sizeBytes: result.pdfFile.sizeBytes,
      downloadAllowed: result.pdfFile.downloadAllowed,
    } : null;
  }
  return result;
}

async function listBooksQuery(request, response, includeUnpublished) {
  const search = request.query.search ?? '';
  if (typeof search !== 'string' || search.length > 100) throw new HttpError(400, 'Search must be at most 100 characters');
  const page = request.query.page === undefined ? 1 : Number(request.query.page);
  const limit = request.query.limit === undefined ? 12 : Number(request.query.limit);
  if (!Number.isInteger(page) || page < 1) throw new HttpError(400, 'Page must be a positive integer');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new HttpError(400, 'Limit must be an integer from 1 to 100');
  const sort = request.query.sort ?? 'newest';
  if (!['newest', 'oldest'].includes(sort)) throw new HttpError(400, 'Sort must be newest or oldest');

  const filter = {};
  if (!includeUnpublished) filter.isPublished = { $ne: false };
  if (search.trim()) {
    const term = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ bookNumber: term }, { title: term }, { author: term }, { isbn: term }];
  }
  const category = request.query.category;
  if (category !== undefined && category !== '') {
    if (!mongoose.isObjectIdOrHexString(category)) throw new HttpError(400, 'Category must be a valid category ID');
    filter.category = category;
  }

  const sortOrder = sort === 'oldest' ? 1 : -1;
  const [books, total, publishedTotal] = await Promise.all([
    populatedBookQuery(Book.find(filter).sort({ createdAt: sortOrder, _id: sortOrder }).skip((page - 1) * limit).limit(limit)),
    Book.countDocuments(filter),
    includeUnpublished ? Book.countDocuments({ isPublished: { $ne: false } }) : undefined,
  ]);
  response.json({
    status: 'success',
    books: books.map((book) => serializeBook(book, includeUnpublished)),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    ...(includeUnpublished ? { publishedTotal } : {}),
  });
}

export function listBooks(request, response) { return listBooksQuery(request, response, false); }

export function listAdminBooks(request, response) { return listBooksQuery(request, response, true); }

export async function getBook(request, response) {
  const id = objectIdFromParam(request.params.id, 'book');
  const book = await populatedBookQuery(Book.findById(id));
  if (!book || book.isPublished === false) throw new HttpError(404, 'Book not found');
  response.json({ status: 'success', book: serializeBook(book) });
}

export async function getAdminBook(request, response) {
  const id = objectIdFromParam(request.params.id, 'book');
  const book = await populatedBookQuery(Book.findById(id));
  if (!book) throw new HttpError(404, 'Book not found');
  response.json({ status: 'success', book: serializeBook(book, true) });
}

export async function createBook(request, response) {
  const input = validateBook(request.body);
  input.totalQuantity ??= 1;
  input.availableQuantity ??= input.totalQuantity;
  if (input.availableQuantity > input.totalQuantity) throw new HttpError(400, 'Available quantity cannot exceed total quantity');
  const category = await Category.findById(input.category);
  if (!category) throw new HttpError(400, 'Selected category does not exist');
  const book = await Book.create({
    ...input,
    bookNumber: input.bookNumber ?? `LL-${randomUUID().toUpperCase()}`,
    uploadedBy: request.user.id,
    isPublished: input.isPublished ?? true,
  });
  await logAdminActivity(request.user.id, 'book.added', `Added book “${book.title}”`, book._id);
  response.status(201).json({ status: 'success', book: serializeBook(await populatedBookQuery(Book.findById(book.id)), true) });
}

export async function updateBook(request, response) {
  const id = objectIdFromParam(request.params.id, 'book');
  const input = validateBook(request.body, { partial: true });
  if (!Object.keys(input).length) throw new HttpError(400, 'Provide at least one book field to update');
  if (input.category && !(await Category.exists({ _id: input.category }))) {
    throw new HttpError(400, 'Selected category does not exist');
  }
  const filter = { _id: id };
  if (input.totalQuantity !== undefined || input.availableQuantity !== undefined) {
    filter.$expr = { $lte: [
      input.availableQuantity ?? { $ifNull: ['$availableQuantity', 1] },
      input.totalQuantity ?? { $ifNull: ['$totalQuantity', 1] },
    ] };
  }
  const book = await Book.findOneAndUpdate(filter, input, { returnDocument: 'after', runValidators: true });
  if (!book) {
    if (filter.$expr && await Book.exists({ _id: id })) throw new HttpError(400, 'Available quantity cannot exceed total quantity');
    throw new HttpError(404, 'Book not found');
  }
  await logAdminActivity(request.user.id, 'book.updated', `Updated book “${book.title}”`, book._id);
  response.json({ status: 'success', book: serializeBook(await populatedBookQuery(Book.findById(book.id)), true) });
}

export async function deleteBook(request, response) {
  const id = objectIdFromParam(request.params.id, 'book');
  const book = await Book.findByIdAndDelete(id);
  if (!book) throw new HttpError(404, 'Book not found');
  if (book.pdfFile?.storageKey) await deleteStoredPdf(book.pdfFile.storageKey).catch(() => {});
  if (book.coverImageFile?.storageKey) await deleteStoredBookCover(book.coverImageFile.storageKey).catch(() => {});
  await logAdminActivity(request.user.id, 'book.deleted', `Deleted book “${book.title}”`, book._id);
  response.json({ status: 'success', message: 'Book deleted successfully' });
}

export async function listCategories(_request, response) {
  const categories = await Category.find().sort({ name: 1, _id: 1 });
  response.json({ status: 'success', categories });
}

export async function getCategory(request, response) {
  const id = objectIdFromParam(request.params.id, 'category');
  const category = await Category.findById(id);
  if (!category) throw new HttpError(404, 'Category not found');
  response.json({ status: 'success', category });
}

export async function createCategory(request, response) {
  const input = validateCategory(request.body);
  const category = await Category.create(input);
  await logAdminActivity(request.user.id, 'category.created', `Created category “${category.name}”`, category._id);
  response.status(201).json({ status: 'success', category });
}

export async function updateCategory(request, response) {
  const id = objectIdFromParam(request.params.id, 'category');
  const input = validateCategory(request.body, { partial: true });
  if (!Object.keys(input).length) throw new HttpError(400, 'Provide at least one category field to update');
  const category = await Category.findByIdAndUpdate(id, input, { returnDocument: 'after', runValidators: true });
  if (!category) throw new HttpError(404, 'Category not found');
  response.json({ status: 'success', category });
}

export async function deleteCategory(request, response) {
  const id = objectIdFromParam(request.params.id, 'category');
  const category = await Category.findById(id);
  if (!category) throw new HttpError(404, 'Category not found');
  if (await Book.exists({ category: id })) {
    throw new HttpError(409, 'Category cannot be deleted while books are assigned to it');
  }
  await category.deleteOne();
  await logAdminActivity(request.user.id, 'category.deleted', `Deleted category “${category.name}”`, category._id);
  response.json({ status: 'success', message: 'Category deleted successfully' });
}



