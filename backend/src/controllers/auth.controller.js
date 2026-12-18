import bcrypt from 'bcryptjs';
import { issueAuthToken } from '../config/auth-tokens.js';
import { librarianAccount, librarianSessionKey, verifyLibrarianCredentials } from '../config/librarian-auth.js';
import User from '../models/user.model.js';
import { HttpError } from '../utils/http.js';

const SALT_ROUNDS = 12;

function publicUser(user, loginMode = 'user') {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    profileImage: user.profileImage ?? null,
    isActive: user.isActive !== false,
    loginMode,
    createdAt: user.createdAt,
  };
}

function validateRegistration(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'A JSON object is required');
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';

  if (fullName.length < 2 || fullName.length > 100) {
    throw new HttpError(400, 'Full name must be between 2 and 100 characters');
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'Enter a valid email address');
  }
  if (Buffer.byteLength(password, 'utf8') < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new HttpError(400, 'Password must be between 8 and 72 bytes');
  }
  if (!confirmPassword || password !== confirmPassword) {
    throw new HttpError(400, 'Password and confirmation do not match');
  }

  return { fullName, email, password };
}

export async function register(request, response) {
  const { fullName, email, password } = validateRegistration(request.body);
  const existingUser = await User.exists({ email, role: 'user' });
  if (existingUser) {
    throw new HttpError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = new User({ fullName, email, password: passwordHash, role: 'user' });
  // Check that a session can be issued before writing the account.
  const token = issueAuthToken(user);
  try {
    await user.save();
  } catch (error) {
    // The unique database index also protects against concurrent registrations.
    if (error?.code === 11000) {
      throw new HttpError(409, 'A student account with this email already exists');
    }
    throw error;
  }

  response.status(201).json({
    status: 'success',
    message: 'Account created successfully',
    user: publicUser(user),
    token,
  });
}

export async function login(request, response) {
  if (request.body?.loginRole !== undefined && request.body.loginRole !== 'user') {
    throw new HttpError(400, 'Use the dedicated Librarian Login page for staff access');
  }
  const loginMode = 'user';
  const email = typeof request.body?.email === 'string'
    ? request.body.email.trim().toLowerCase()
    : '';
  const password = typeof request.body?.password === 'string' ? request.body.password : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address');
  if (!password || Buffer.byteLength(password, 'utf8') > 72) throw new HttpError(400, 'Enter a password up to 72 bytes');

  // Role is part of account identity and is verified before a token is issued.
  const user = await User.findOne({ email, role: loginMode }).select('+password');
  const passwordMatches = user ? await bcrypt.compare(password, user.password) : false;
  if (!passwordMatches) throw new HttpError(401, 'Email or password is incorrect. If you are new to the library, create a user account first.');
  if (user.isActive === false) throw new HttpError(403, 'This account is deactivated');

  response.json({
    status: 'success',
    message: 'Signed in successfully',
    user: publicUser(user, loginMode),
    token: issueAuthToken(user, loginMode),
  });
}

export function loginLibrarian(request, response) {
  const account = librarianAccount();
  if (!account) throw new HttpError(503, 'Librarian login is not configured');
  const id = typeof request.body?.id === 'string' ? request.body.id.trim().toLowerCase() : '';
  const password = typeof request.body?.password === 'string' ? request.body.password : '';
  if (!id || !password || !verifyLibrarianCredentials(account, id, password)) {
    throw new HttpError(401, 'Librarian ID or password is incorrect');
  }
  response.json({
    status: 'success',
    user: publicUser(account, 'librarian'),
    token: issueAuthToken(account, 'librarian', librarianSessionKey(account)),
  });
}

export function currentUser(request, response) {
  response.json({ status: 'success', user: publicUser(request.user, request.loginMode) });
}
