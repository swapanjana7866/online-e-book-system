import jwt from 'jsonwebtoken';
import User from '../models/user.model.js';
import { verifyAuthToken } from '../config/auth-tokens.js';
import { librarianAccount, librarianSessionKey } from '../config/librarian-auth.js';
import mongoose from 'mongoose';
import { HttpError, asyncHandler } from '../utils/http.js';

export const authenticate = asyncHandler(async (request, _response, next) => {
  const authorization = request.get('authorization');
  const [scheme, token, ...extraParts] = authorization?.trim().split(/\s+/) ?? [];
  if (scheme?.toLowerCase() !== 'bearer' || !token || extraParts.length > 0) {
    throw new HttpError(401, 'Authentication required');
  }

  let payload;
  try {
    payload = verifyAuthToken(token);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      throw new HttpError(401, 'Invalid or expired authentication token');
    }
    throw error;
  }

  if (!payload || typeof payload !== 'object' || typeof payload.sub !== 'string' || !mongoose.isObjectIdOrHexString(payload.sub)) {
    throw new HttpError(401, 'Invalid authentication token');
  }

  if (payload.role === 'librarian' && payload.loginMode === 'librarian') {
    const account = librarianAccount();
    if (!account || payload.sub !== account.id || payload.staffKey !== librarianSessionKey(account)) {
      throw new HttpError(401, 'Invalid librarian session. Sign in again.');
    }
    request.user = account;
    request.loginMode = 'librarian';
    return next();
  }
  if (payload.role !== 'user' || (payload.loginMode ?? 'user') !== 'user') {
    throw new HttpError(401, 'Invalid session mode. Sign in again.');
  }
  const user = await User.findById(payload.sub);
  if (!user) {
    throw new HttpError(401, 'Invalid authentication token');
  }
  if (user.isActive === false) throw new HttpError(401, 'This account is deactivated');
  if (payload.role !== user.role) throw new HttpError(401, 'Account permissions changed. Sign in again.');
  const loginMode = payload.loginMode ?? 'user';
  if (!['user', 'librarian', 'admin'].includes(loginMode) || loginMode !== user.role) {
    throw new HttpError(401, 'Invalid session mode. Sign in again.');
  }

  request.user = user;
  request.loginMode = loginMode;
  next();
});

export function authorizeRoles(...allowedRoles) {
  return (request, _response, next) => {
    if (!request.user) {
      return next(new HttpError(401, 'Authentication required'));
    }
    const effectiveRole = request.user.role;
    if (!allowedRoles.includes(effectiveRole)) {
      return next(new HttpError(403, 'You do not have permission to access this resource'));
    }
    return next();
  };
}
