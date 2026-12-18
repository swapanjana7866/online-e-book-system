import { Router } from 'express';
import {
  addFavourite, removeFavourite, listFavourites,
} from '../controllers/user-library.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
router.use(authenticate);
router.get('/', asyncHandler(listFavourites));
router.post('/', asyncHandler(addFavourite));
router.delete('/', asyncHandler(removeFavourite));
router.delete('/:bookId', asyncHandler(removeFavourite));
export default router;
