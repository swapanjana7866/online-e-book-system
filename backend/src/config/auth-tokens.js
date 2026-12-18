import jwt from 'jsonwebtoken';

const algorithm = 'HS256';

function signingSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes');
  }
  return secret;
}

export function issueAuthToken(user, loginMode = 'user', staffKey) {
  const duration = process.env.JWT_EXPIRES_IN ?? '1d';
  const expiresIn = /^\d+$/.test(duration) ? Number(duration) : duration;
  return jwt.sign({ sub: user.id, role: user.role, loginMode, staffKey }, signingSecret(), { algorithm, expiresIn });
}

export function verifyAuthToken(token) {
  return jwt.verify(token, signingSecret(), { algorithms: [algorithm] });
}

export function validateAuthConfiguration() {
  try {
    verifyAuthToken(issueAuthToken({ id: 'startup-check', role: 'user' }));
  } catch {
    throw new Error('Configure JWT_SECRET with at least 32 bytes and JWT_EXPIRES_IN with a positive duration such as 1d.');
  }
}
