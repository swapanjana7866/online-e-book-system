import 'dotenv/config';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/database.js';
import Book from '../src/models/book.model.js';
import Category from '../src/models/category.model.js';
import User from '../src/models/user.model.js';
import AdminActivity from '../src/models/admin-activity.model.js';
import { storedBookCoverPath, deleteStoredBookCover } from '../src/services/book-cover-storage.js';
import { storedPdfPath, deleteStoredPdf } from '../src/services/pdf-storage.js';
import { access } from 'node:fs/promises';

function onePagePdf() {
  const content = 'BT /F1 18 Tf 30 90 Td (Leaf and Letter test page) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(document));
    document += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(document);
  document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) document += `${String(offset).padStart(10, '0')} 00000 n \n`;
  document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(document, 'ascii');
}

const { default: app } = await import('../src/app.js');
let server;
let admin;
let reader;
let promotedUserId;
let category;
let bookId;
let secondBookId;
let coverKey;
let pdfKey;
try {
  await connectDatabase();
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const rawPassword = randomBytes(24).toString('base64url');
  const password = await bcrypt.hash(rawPassword, 4);
  process.env.LIBRARIAN_ID = `workflow-${runId}@example.test`;
  process.env.LIBRARIAN_PASSWORD = randomBytes(24).toString('base64url');
  reader = await User.create({ fullName: 'Temporary Workflow Reader', email: `reader-${runId}@example.test`, password, role: 'user' });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (path, { token, method = 'GET', body, headers = {} } = {}) => fetch(`${base}${path}`, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  const expect = async (response, status, label) => assert.equal(response.status, status, `${label}: expected ${status}, got ${response.status}`);
  const login = async (email) => {
    const response = await request('/api/auth/login', { method: 'POST', body: { email, password: rawPassword } });
    await expect(response, 200, 'user login');
    return (await response.json()).token;
  };
  const staff = await request('/api/auth/librarian/login', { method: 'POST', body: { id: process.env.LIBRARIAN_ID, password: process.env.LIBRARIAN_PASSWORD } });
  await expect(staff, 200, 'environment-backed librarian login');
  const staffSession = await staff.json();
  admin = staffSession.user;
  const adminToken = staffSession.token;
  const readerToken = await login(reader.email);
  await expect(await request('/api/auth/librarian/login', { method: 'POST', body: { id: reader.email, password: rawPassword } }), 401, 'reader cannot authenticate as librarian');
  await expect(await request('/api/auth/me', { token: readerToken }), 200, 'reader session restores after refresh');
  await expect(await request('/api/auth/me', { token: adminToken }), 200, 'librarian session restores after refresh');
  const newEmail = `book-workflow-promoted-${runId}@example.test`;
  const registration = await request('/api/auth/register', { method: 'POST', body: { fullName: 'Temporary Registered Reader', email: ` ${newEmail.toUpperCase()} `, password: rawPassword, confirmPassword: rawPassword, role: 'admin' } });
  await expect(registration, 201, 'public registration creates an account');
  const registered = await registration.json();
  promotedUserId = registered.user.id;
  assert.equal(registered.user.role, 'user');
  const storedReader = await User.findById(promotedUserId).select('+password');
  assert.equal(storedReader.email, newEmail);
  assert.notEqual(storedReader.password, rawPassword);
  assert.ok(await bcrypt.compare(rawPassword, storedReader.password), 'registered account has a valid bcrypt hash in MongoDB');
  await login(` ${newEmail.toUpperCase()} `, 'user');
  const badPassword = await request('/api/auth/login', { method: 'POST', body: { email: newEmail, password: randomBytes(24).toString('base64url'), loginRole: 'user' } });
  const unknownEmail = await request('/api/auth/login', { method: 'POST', body: { email: `unknown-${runId}@example.test`, password: rawPassword, loginRole: 'user' } });
  await expect(badPassword, 401, 'incorrect password rejected');
  await expect(unknownEmail, 401, 'unregistered email rejected');
  assert.deepEqual(await badPassword.json(), await unknownEmail.json(), 'unauthenticated errors do not reveal registered email addresses');
  await expect(await request('/api/auth/me', { token: registered.token }), 200, 'registered reader session restores');
  await expect(await request('/api/admin/overview', { token: adminToken }), 200, 'librarian dashboard APIs available');
  const usersResponse = await request(`/api/admin/users?search=${encodeURIComponent(reader.email)}&page=1&limit=20`, { token: adminToken });
  await expect(usersResponse, 200, 'librarian can view registered users');
  const usersData = await usersResponse.json();
  const readerRow = usersData.users.find((item) => item.email === reader.email);
  assert.ok(readerRow, 'librarian user search finds matching email');
  assert.ok(!Object.keys(readerRow).some((key) => /password|token|secret/i.test(key)), 'user list excludes secrets and credentials');
  const userDetailResponse = await request(`/api/admin/users/${reader.id}`, { token: adminToken });
  await expect(userDetailResponse, 200, 'librarian can view safe user details');
  const userDetails = await userDetailResponse.json();
  assert.ok(!Object.keys(userDetails.user).some((key) => /password|token|secret/i.test(key)), 'user detail excludes secrets and credentials');
  await expect(await request(`/api/admin/users/${reader.id}/status`, { token: readerToken, method: 'PATCH', body: { isActive: false } }), 403, 'normal user cannot deactivate another user');
  await expect(await request('/api/admin/users', { token: readerToken }), 403, 'normal user cannot list registered accounts');
  const createdCategoryResponse = await request('/api/categories', { token: adminToken, method: 'POST', body: { name: `Workflow Category ${runId}`, description: 'Temporary test category' } });
  await expect(createdCategoryResponse, 201, 'librarian creates a category');
  category = (await createdCategoryResponse.json()).category;
  const categoryListResponse = await request('/api/categories');
  await expect(categoryListResponse, 200, 'public category API lists categories');
  assert.ok((await categoryListResponse.json()).categories.some((item) => item._id === category._id), 'new category appears in the category API used by Add Book');
  const librarianCategoryList = await request('/api/admin/categories', { token: adminToken });
  await expect(librarianCategoryList, 200, 'librarian can view dashboard categories');
  assert.ok((await librarianCategoryList.json()).categories.some((item) => item._id === category._id), 'dashboard category list includes the created category');
  await expect(await request(`/api/categories/${category._id}`, { token: adminToken, method: 'PUT', body: { name: `Updated Workflow Category ${runId}` } }), 200, 'librarian edits a category');
  await expect(await request('/api/admin/books', { token: readerToken }), 403, 'normal user cannot access librarian book list');
  const bookNumber = `WF-${runId}`;
  const isbnPrefix = `978${String(Math.floor(Math.random() * 1_000_000_000)).padStart(9, '0')}`;
  const isbnCheck = (10 - [...isbnPrefix].reduce((sum, digit, index) => sum + Number(digit) * (index % 2 ? 3 : 1), 0) % 10) % 10;
  const isbn = `${isbnPrefix}${isbnCheck}`;
  const payload = {
    bookNumber, title: `Workflow Book ${runId}`, author: 'Workflow Author', description: 'Temporary workflow test record',
    isbn, category: String(category._id), publicationYear: 2024, isPublished: false,
  };

  await expect(await request('/api/books', { method: 'POST', body: payload }), 401, 'guest cannot add books');
  await expect(await request('/api/books', { token: readerToken, method: 'POST', body: payload }), 403, 'reader cannot add books');
  await expect(await request('/api/books', { token: staffReader.token, method: 'POST', body: payload }), 403, 'User Login cannot add books with a librarian account');
  const created = await request('/api/books', { token: adminToken, method: 'POST', body: payload });
  await expect(created, 201, 'admin adds a book');
  const createdData = await created.json();
  bookId = createdData.book._id;
  await expect(await request(`/api/books/${bookId}`, { token: staffReader.token, method: 'PUT', body: { title: 'Unauthorized title' } }), 403, 'User Login cannot edit books with a librarian account');
  await expect(await request(`/api/books/${bookId}`, { token: staffReader.token, method: 'DELETE' }), 403, 'User Login cannot delete books with a librarian account');
  assert.equal(createdData.book.bookNumber, bookNumber.toUpperCase());
  assert.equal(createdData.book.isPublished, false);
  assert.equal(createdData.book.publicationYear, 2024);
  assert.equal(createdData.book.isbn, isbn);
  const catalogFilter = `/api/books?category=${category._id}&search=${encodeURIComponent(bookNumber)}`;
  const draftCatalog = await request(catalogFilter, { token: readerToken });
  await expect(draftCatalog, 200, 'reader can browse the catalog while uploads are pending');
  assert.equal((await draftCatalog.json()).pagination.total, 0, 'draft stays out of the reader catalog');

  await expect(await request('/api/books', { token: adminToken, method: 'POST', body: { ...payload, title: 'Duplicate number' } }), 409, 'duplicate book number rejected');
  const { isbn: _isbn, publicationYear: _year, bookNumber: _number, ...legacyPayload } = payload;
  const secondBookResponse = await request('/api/books', { token: adminToken, method: 'POST', body: { ...legacyPayload, title: `Second Workflow Book ${runId}`, publicationDate: '2024-05-12' } });
  await expect(secondBookResponse, 201, 'a second book may omit ISBN');
  const secondBook = (await secondBookResponse.json()).book;
  secondBookId = secondBook._id;
  assert.equal(secondBook.isbn, undefined, 'ISBN may be omitted');
  assert.match(secondBook.bookNumber, /^LL-/i, 'book number is generated when omitted');
  assert.equal(secondBook.publicationDate, '2024-05-12T00:00:00.000Z', 'exact publication dates remain supported');
  await expect(await request(`/api/books/${bookId}`, { token: readerToken, method: 'PUT', body: { title: 'Unauthorized edit' } }), 403, 'reader cannot edit book');
  await expect(await request(`/api/books/${bookId}`, { token: readerToken, method: 'DELETE' }), 403, 'reader cannot delete book');

  const imageBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j4WQAAAAASUVORK5CYII=', 'base64');
  const coverUpload = new FormData();
  coverUpload.append('cover', new Blob([imageBytes], { type: 'image/png' }), 'cover.png');
  await expect(await request(`/api/admin/books/${bookId}/cover`, { token: adminToken, method: 'POST', body: coverUpload }), 403, 'cover upload requires confirmation of distribution permission');
  await expect(await request(`/api/books/${bookId}/pdf`, { token: adminToken, method: 'POST' }), 403, 'PDF upload requires confirmation of distribution permission');
  await expect(await request(`/api/books/${bookId}`, { token: adminToken, method: 'PUT', body: { distributionAuthorized: true } }), 200, 'librarian confirms distribution permission');
  const uploaded = await request(`/api/admin/books/${bookId}/cover`, { token: adminToken, method: 'POST', body: coverUpload });
  await expect(uploaded, 200, 'admin cover upload');
  const imageUrl = (await uploaded.json()).coverImage;
  const bookRecord = await Book.findById(bookId).select('+coverImageFile');
  coverKey = bookRecord.coverImageFile.storageKey;
  assert.ok(coverKey && !imageUrl.includes(coverKey), 'API does not expose cover storage key');
  await expect(await request(`/private-book-covers/${coverKey}`), 404, 'private cover directory is not directly served');
  const previousCoverKey = coverKey;
  const replacement = new FormData();
  replacement.append('cover', new Blob([imageBytes], { type: 'image/png' }), 'replacement.png');
  await expect(await request(`/api/admin/books/${bookId}/cover`, { token: adminToken, method: 'POST', body: replacement }), 200, 'admin replaces cover image');
  coverKey = (await Book.findById(bookId).select('+coverImageFile')).coverImageFile.storageKey;
  assert.notEqual(coverKey, previousCoverKey, 'replacement rotates the private storage key');
  await assert.rejects(access(storedBookCoverPath(previousCoverKey)), 'replacement removes prior image');
  const pdfBytes = onePagePdf();
  const pdfUpload = new FormData();
  pdfUpload.append('pdf', new Blob([pdfBytes], { type: 'application/pdf' }), 'workflow-test.pdf');
  pdfUpload.append('downloadAllowed', 'true');
  await expect(await request(`/api/books/${bookId}/pdf`, { token: readerToken, method: 'POST', body: pdfUpload }), 403, 'reader cannot upload a PDF');
  await expect(await request(`/api/books/${bookId}/pdf`, { method: 'GET' }), 401, 'guest cannot read a PDF');
  await expect(await request(`/api/books/${bookId}/pdf`, { token: adminToken, method: 'POST', body: pdfUpload }), 200, 'admin uploads a PDF');
  pdfKey = (await Book.findById(bookId).select('+pdfFile')).pdfFile.storageKey;
  await expect(await request(`/api/books/${bookId}/pdf`, { token: readerToken }), 404, 'reader cannot access an uploaded draft PDF');
  await expect(await request(`/api/books/${bookId}/pdf`, { token: staffReader.token }), 404, 'User Login cannot read a draft PDF with a librarian account');
  await expect(await request(`/api/books/${bookId}`, { token: adminToken, method: 'PUT', body: { isPublished: true } }), 200, 'librarian publishes the uploaded book');
  const publishedCatalog = await request(catalogFilter, { token: readerToken });
  await expect(publishedCatalog, 200, 'reader refetches filtered catalog after publication');
  const [catalogBook] = (await publishedCatalog.json()).books;
  assert.equal(catalogBook._id, bookId);
  assert.equal(catalogBook.category._id, category._id);
  assert.equal(catalogBook.pdfFile.downloadAllowed, true);
  const imageResponse = await request(imageUrl);
  await expect(imageResponse, 200, 'published cover is public');
  assert.equal(imageResponse.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await imageResponse.arrayBuffer()), imageBytes);
  await expect(await request(`/api/books/${bookId}/pdf`, { token: readerToken }), 200, 'reader opens the published PDF');
  const rangeResponse = await request(`/api/books/${bookId}/pdf`, { token: readerToken, headers: { Range: 'bytes=0-127' } });
  await expect(rangeResponse, 206, 'reader receives a PDF byte range');
  assert.match(rangeResponse.headers.get('content-range'), /^bytes 0-127\//);
  assert.equal(Buffer.from(await rangeResponse.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  const streamedPdf = await request(`/api/books/${bookId}/pdf`, { token: readerToken });
  const streamedPdfBytes = new Uint8Array(await streamedPdf.arrayBuffer());
  const { getDocument } = await import('../../frontend/node_modules/pdfjs-dist/legacy/build/pdf.mjs');
  const pdfTask = getDocument({ data: streamedPdfBytes, isEvalSupported: false });
  const parsedPdf = await pdfTask.promise;
  assert.equal(parsedPdf.numPages, 1, 'PDF.js parses the uploaded reading file');
  await parsedPdf.getPage(1);
  await pdfTask.destroy();
  const download = await request(`/api/books/${bookId}/pdf?download=true`, { token: readerToken });
  await expect(download, 200, 'permitted PDF download');
  assert.match(download.headers.get('content-disposition'), /^attachment;/);
  await expect(await request(`/api/books/${bookId}/pdf`, { token: adminToken, method: 'PUT', body: { downloadAllowed: false } }), 200, 'admin revokes download permission');
  await expect(await request(`/api/books/${bookId}/pdf?download=true`, { token: readerToken }), 403, 'reader download permission enforced');

  const invalidCover = new FormData();
  invalidCover.append('cover', new Blob(['not an image'], { type: 'image/png' }), 'invalid.png');
  await expect(await request(`/api/admin/books/${bookId}/cover`, { token: adminToken, method: 'POST', body: invalidCover }), 400, 'image signature validated');
  const invalidType = new FormData();
  invalidType.append('cover', new Blob(['bytes'], { type: 'image/svg+xml' }), 'cover.svg');
  await expect(await request(`/api/admin/books/${bookId}/cover`, { token: adminToken, method: 'POST', body: invalidType }), 400, 'unsafe image type rejected');
  const oversizedCover = new FormData();
  oversizedCover.append('cover', new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }), 'large.png');
  await expect(await request(`/api/admin/books/${bookId}/cover`, { token: adminToken, method: 'POST', body: oversizedCover }), 413, 'oversized cover rejected');

  const foundByNumber = await request(`/api/books?search=${encodeURIComponent(bookNumber)}`);
  await expect(foundByNumber, 200, 'search by book number');
  assert.ok((await foundByNumber.json()).books.some((book) => book._id === bookId));
  for (const [term, label] of [[`Workflow Book ${runId}`, 'title'], ['Workflow Author', 'author'], [isbn, 'ISBN']]) {
    const searchResponse = await request(`/api/books?search=${encodeURIComponent(term)}`);
    await expect(searchResponse, 200, `search by ${label}`);
    assert.ok((await searchResponse.json()).books.some((book) => book._id === bookId), `${label} search returns created book`);
  }
  const homeFeed = await request('/api/books?limit=8&sort=newest');
  await expect(homeFeed, 200, 'public Home Page feed');
  assert.ok((await homeFeed.json()).books.some((book) => book._id === bookId), 'newly published book appears in Home Page feed');
  const publicRecord = await request(`/api/books/${bookId}`);
  await expect(publicRecord, 200, 'reader can view published book');
  const publicBook = (await publicRecord.json()).book;
  assert.equal(publicBook.coverImage, `/api/books/${bookId}/cover`);
  assert.equal(publicBook.coverImageFile, undefined, 'cover storage metadata is private');

  await expect(await request(`/api/books/${bookId}`, { token: readerToken, method: 'PUT', body: { isPublished: false } }), 403, 'reader cannot unpublish');
  await expect(await request(`/api/books/${bookId}`, { token: adminToken, method: 'PUT', body: { isPublished: false } }), 200, 'admin can unpublish');
  await expect(await request(`/api/books/${bookId}`), 404, 'unpublished detail hidden');
  await expect(await request(`/api/books/${bookId}/cover`), 404, 'unpublished cover hidden');
  await expect(await request(`/api/books/${bookId}/pdf`, { token: readerToken }), 404, 'unpublished PDF hidden from reader');
  await expect(await request(`/api/books/${bookId}/pdf`, { token: adminToken }), 200, 'admin can read unpublished PDF');
  await expect(await request('/api/favourites', { token: readerToken, method: 'POST', body: { bookId } }), 404, 'reader cannot favourite unpublished book');
  await expect(await request('/api/reading-history', { token: readerToken, method: 'POST', body: { bookId } }), 404, 'reader cannot track unpublished book');
  const adminList = await request(`/api/admin/books?search=${encodeURIComponent(bookNumber)}`, { token: adminToken });
  await expect(adminList, 200, 'admin can list unpublished book');
  const adminCatalog = await adminList.json();
  assert.ok(adminCatalog.books.some((book) => book._id === bookId && book.isPublished === false));
  assert.ok(Number.isSafeInteger(adminCatalog.publishedTotal), 'staff catalog returns the total published count');
  await expect(await request(`/api/admin/books/${bookId}`, { token: adminToken }), 200, 'admin can retrieve unpublished book details');
  await expect(await request(`/api/admin/books/${bookId}/cover`, { token: adminToken }), 200, 'admin can preview unpublished cover');

  await expect(await request(`/api/books/${bookId}`, { token: adminToken, method: 'PUT', body: { isPublished: true, title: 'Updated Workflow Title' } }), 200, 'admin can edit and republish');
  const updatedRecord = await request(`/api/books/${bookId}`);
  assert.equal((await updatedRecord.json()).book.title, 'Updated Workflow Title');
  assert.equal((await (await request(catalogFilter)).json()).books[0].title, 'Updated Workflow Title', 'refetched catalog shows updates');
  await expect(await request(`/api/books/${bookId}`, { token: adminToken, method: 'DELETE' }), 200, 'admin can delete book');
  bookId = undefined;
  assert.equal((await (await request(catalogFilter)).json()).pagination.total, 0, 'refetched catalog omits deleted book');
  await assert.rejects(access(storedPdfPath(pdfKey)), 'book deletion removes its stored PDF');
  pdfKey = undefined;
  await expect(await request(`/api/books/${secondBookId}`, { token: adminToken, method: 'DELETE' }), 200, 'admin can delete second book');
  secondBookId = undefined;
  await assert.rejects(access(storedBookCoverPath(coverKey)), 'book deletion removes stored cover');
  coverKey = undefined;
  console.log('Librarian-to-reader workflow checks passed: separate login, category creation/listing and role protection, unique book number, cover and PDF uploads, image validation, search, publish visibility, details, PDF.js parsing, byte-range reading, download permissions, edit, and delete.');
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (bookId) await Book.deleteOne({ _id: bookId });
  if (secondBookId) await Book.deleteOne({ _id: secondBookId });
  if (coverKey) await deleteStoredBookCover(coverKey).catch(() => {});
  if (pdfKey) await deleteStoredPdf(pdfKey).catch(() => {});
  if (category) await Category.deleteOne({ _id: category._id });
  if (admin) await AdminActivity.deleteMany({ admin: admin.id });
  const testUserIds = [reader?._id, promotedUserId].filter(Boolean);
  if (testUserIds.length) await User.deleteMany({ _id: { $in: testUserIds } });
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
