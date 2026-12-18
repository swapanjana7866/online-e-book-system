import { mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultDirectory = path.resolve(moduleDirectory, '../../private-pdfs');

export function getPdfStorageDirectory() {
  const configured = process.env.PDF_STORAGE_DIR;
  return configured ? path.resolve(configured) : defaultDirectory;
}

export function storedPdfPath(storageKey) {
  if (typeof storageKey !== 'string' || !/^[a-f0-9-]{36}\.pdf$/.test(storageKey)) return null;
  const directory = getPdfStorageDirectory();
  const filePath = path.resolve(directory, storageKey);
  return path.dirname(filePath) === directory ? filePath : null;
}

export async function ensurePdfStorageDirectory() {
  await mkdir(getPdfStorageDirectory(), { recursive: true, mode: 0o700 });
}

export async function deleteStoredPdf(storageKey) {
  const filePath = storedPdfPath(storageKey);
  if (filePath) await unlink(filePath).catch((error) => { if (error.code !== 'ENOENT') throw error; });
}
