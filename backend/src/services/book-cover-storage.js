import { mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultDirectory = path.resolve(moduleDirectory, '../../private-book-covers');
export function getBookCoverDirectory() {
  return process.env.BOOK_COVER_STORAGE_DIR ? path.resolve(process.env.BOOK_COVER_STORAGE_DIR) : defaultDirectory;
}
export function storedBookCoverPath(storageKey) {
  if (typeof storageKey !== 'string' || !/^[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(storageKey)) return null;
  const directory = getBookCoverDirectory();
  const filePath = path.resolve(directory, storageKey);
  return path.dirname(filePath) === directory ? filePath : null;
}
export async function ensureBookCoverDirectory() {
  await mkdir(getBookCoverDirectory(), { recursive: true, mode: 0o700 });
}
export async function deleteStoredBookCover(storageKey) {
  const filePath = storedBookCoverPath(storageKey);
  if (filePath) await unlink(filePath).catch((error) => { if (error.code !== 'ENOENT') throw error; });
}
