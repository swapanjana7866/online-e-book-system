import 'dotenv/config';
import mongoose from 'mongoose';
import connectDatabase from '../src/config/database.js';
import User from '../src/models/user.model.js';

async function migrate() {
  await connectDatabase();
  const duplicates = await User.aggregate([
    { $group: { _id: { email: '$email', role: '$role' }, count: { $sum: 1 } } },
    { $match: { count: { $gt: 1 } } },
    { $limit: 1 },
  ]);
  if (duplicates.length) throw new Error('Duplicate email + role accounts exist; resolve them before migrating indexes.');

  const indexes = await User.collection.indexes();
  const legacy = indexes.find((index) => index.unique && Object.keys(index.key).length === 1 && index.key.email === 1);
  if (legacy) await User.collection.dropIndex(legacy.name);
  await User.collection.createIndex({ email: 1, role: 1 }, { unique: true, name: 'email_1_role_1' });
  console.log('User account index now permits the same email across different roles.');
}

migrate().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
