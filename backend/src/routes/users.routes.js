import { Router } from 'express';
import {
  changePassword, getDashboardStats, getProfile, updateProfile,
} from '../controllers/user-library.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.middleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
router.use(authenticate);
router.get('/profile', asyncHandler(getProfile));
router.put('/profile', authorizeRoles('user'), asyncHandler(updateProfile));
router.put('/change-password', authorizeRoles('user'), asyncHandler(changePassword));
router.get('/dashboard-stats', asyncHandler(getDashboardStats));
export default router;
