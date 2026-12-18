import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export function librarianAccount() {
  const email = process.env.LIBRARIAN_ID?.trim().toLowerCase();
  if (!email || !process.env.LIBRARIAN_PASSWORD || !process.env.JWT_SECRET) return null;
  const id = createHash('sha256').update('library-staff:' + email).digest('hex').slice(0, 24);
  return { id, email, fullName: 'Librarian', role: 'librarian', isActive: true };
}

function digest(value) {
  return createHmac('sha256', process.env.JWT_SECRET).update(value).digest();
}

export function librarianSessionKey(account) {
  return digest(JSON.stringify([account.email, process.env.LIBRARIAN_PASSWORD])).toString('hex');
}

export function verifyLibrarianCredentials(account, id, password) {
  return timingSafeEqual(digest(JSON.stringify([id, password])), Buffer.from(librarianSessionKey(account), 'hex'));
}
