import { Router } from 'express';
import {
  getBookProgress, listReadingProgress, saveReadingProgress,
} from '../controllers/user-library.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
router.use(authenticate);
router.get('/', asyncHandler(listReadingProgress));
router.get('/:bookId', asyncHandler(getBookProgress));
router.put('/', asyncHandler(saveReadingProgress));
export default router;
