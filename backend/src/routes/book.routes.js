import { Router } from 'express';
import {
  createBook, deleteBook, getBook, listBooks, updateBook,
} from '../controllers/catalog.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/http.js';
import pdfRouter from './pdf.routes.js';
import { getPublicBookCover } from '../controllers/book-cover.controller.js';

const router = Router();
const librarianOnly = [authenticate, authorizeRoles('admin', 'librarian')];

router.use('/:id/pdf', pdfRouter);
router.get('/', asyncHandler(listBooks));
router.get('/:id/cover', asyncHandler(getPublicBookCover));
router.get('/:id', asyncHandler(getBook));
router.post('/', ...librarianOnly, asyncHandler(createBook));
router.put('/:id', ...librarianOnly, asyncHandler(updateBook));
router.delete('/:id', ...librarianOnly, asyncHandler(deleteBook));

export default router;
