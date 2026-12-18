import { Router } from 'express';
import {
  trackBookOpen, listReadingHistory, deleteReadingHistory,
} from '../controllers/user-library.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
router.use(authenticate);
router.get('/', asyncHandler(listReadingHistory));
router.post('/', asyncHandler(trackBookOpen));
router.delete('/', asyncHandler(deleteReadingHistory));
router.delete('/:bookId', asyncHandler(deleteReadingHistory));
export default router;
