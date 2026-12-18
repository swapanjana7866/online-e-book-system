import { Router } from 'express';
import { currentUser, login, loginLibrarian, register } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authRateLimiter } from '../middleware/rate-limit.middleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();

router.post('/register', authRateLimiter, asyncHandler(register));
router.post('/login', authRateLimiter, asyncHandler(login));
router.post('/librarian/login', authRateLimiter, asyncHandler(loginLibrarian));
router.get('/me', authenticate, asyncHandler(currentUser));

export default router;
