import { Router } from 'express';
import {
  getAdminAnalytics, getAdminOverview, getAdminUser, listAdminActivities,
  listAdminCategories, listAdminUsers, updateUserStatus,
} from '../controllers/admin.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { requireDistributionAuthorization } from '../middleware/book-distribution.middleware.js';
import { asyncHandler } from '../utils/http.js';
import { getAdminBook, listAdminBooks } from '../controllers/catalog.controller.js';
import { deleteBookCover, getAdminBookCover, uploadBookCover } from '../controllers/book-cover.controller.js';
import bookCoverUpload from '../middleware/book-cover-upload.middleware.js';

const router = Router();
router.use(authenticate, authorizeRoles('admin', 'librarian'));
router.get('/overview', asyncHandler(getAdminOverview));
router.get('/analytics', asyncHandler(getAdminAnalytics));
router.get('/activities', asyncHandler(listAdminActivities));
router.get('/books', asyncHandler(listAdminBooks));
router.get('/books/:id', asyncHandler(getAdminBook));
router.get('/books/:id/cover', asyncHandler(getAdminBookCover));
router.post('/books/:id/cover', requireDistributionAuthorization, bookCoverUpload.single('cover'), asyncHandler(uploadBookCover));
router.delete('/books/:id/cover', asyncHandler(deleteBookCover));
router.get('/categories', asyncHandler(listAdminCategories));
router.get('/users', asyncHandler(listAdminUsers));
router.get('/users/:id', asyncHandler(getAdminUser));
router.patch('/users/:id/status', authorizeRoles('librarian'), asyncHandler(updateUserStatus));
export default router;
