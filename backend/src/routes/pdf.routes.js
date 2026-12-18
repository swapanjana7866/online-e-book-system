import { Router } from 'express';
import { deleteBookPdf, streamBookPdf, updateBookPdfPermissions, uploadBookPdf } from '../controllers/pdf.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { requireDistributionAuthorization } from '../middleware/book-distribution.middleware.js';
import upload from '../middleware/pdf-upload.middleware.js';
import { pdfUploadRateLimiter } from '../middleware/rate-limit.middleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router({ mergeParams: true });
router.get('/', authenticate, asyncHandler(streamBookPdf));
router.post('/', authenticate, authorizeRoles('admin', 'librarian'), pdfUploadRateLimiter, requireDistributionAuthorization, upload.single('pdf'), asyncHandler(uploadBookPdf));
router.put('/', authenticate, authorizeRoles('admin', 'librarian'), asyncHandler(updateBookPdfPermissions));
router.delete('/', authenticate, authorizeRoles('admin', 'librarian'), asyncHandler(deleteBookPdf));
export default router;
