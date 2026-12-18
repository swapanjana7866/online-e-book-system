import mongoose from 'mongoose';
import Book from '../models/book.model.js';
import { asyncHandler, HttpError } from '../utils/http.js';

export const requireDistributionAuthorization = asyncHandler(async (request, _response, next) => {
  const { id } = request.params;
  if (!mongoose.isObjectIdOrHexString(id)) throw new HttpError(400, 'Invalid book ID');
  const book = await Book.findById(id).select('distributionAuthorized');
  if (!book) throw new HttpError(404, 'Book not found');
  if (!book.distributionAuthorized) throw new HttpError(403, 'Confirm distribution permission before uploading files for this book');
  next();
});
