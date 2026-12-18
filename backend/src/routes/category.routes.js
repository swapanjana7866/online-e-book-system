import { Router } from 'express';
import {
  createCategory, deleteCategory, getCategory, listCategories, updateCategory,
} from '../controllers/catalog.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
const staffAccess = [authenticate, authorizeRoles('admin', 'librarian')];
const adminOnly = staffAccess;

router.get('/', asyncHandler(listCategories));
router.get('/:id', asyncHandler(getCategory));
router.post('/', ...staffAccess, asyncHandler(createCategory));
router.put('/:id', ...adminOnly, asyncHandler(updateCategory));
router.delete('/:id', ...adminOnly, asyncHandler(deleteCategory));

export default router;
