import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/database.js';

try {
  await connectDatabase();
  const books = mongoose.connection.db.collection('books');
  const indexes = await books.indexes();
  const isbnIndex = indexes.find((index) => index.name === 'isbn_1');
  if (isbnIndex?.unique && !isbnIndex.sparse) await books.dropIndex('isbn_1');
  if (!isbnIndex || !isbnIndex.sparse) await books.createIndex({ isbn: 1 }, { unique: true, sparse: true, name: 'isbn_1' });

  const cursor = books.find({ $or: [{ bookNumber: { $exists: false } }, { bookNumber: null }, { bookNumber: '' }] }, { projection: { _id: 1 } });
  let updated = 0;
  for await (const book of cursor) {
    const bookNumber = `LL-${String(book._id).slice(-12).toUpperCase()}`;
    const result = await books.updateOne({ _id: book._id, $or: [{ bookNumber: { $exists: false } }, { bookNumber: null }, { bookNumber: '' }] }, { $set: { bookNumber } });
    updated += result.modifiedCount;
  }
  console.log(`Book identifiers migrated. Backfilled ${updated} legacy book numbers; ISBN remains optional and unique when present.`);
} finally {
  if (mongoose.connection.readyState) await mongoose.disconnect();
}
