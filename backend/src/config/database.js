import mongoose from 'mongoose';

/** Connect to MongoDB using the MONGODB_URI environment variable. */
export async function connectDatabase() {
  const { MONGODB_URI } = process.env;
  if (!MONGODB_URI) {
    throw new Error('Missing required environment variable: MONGODB_URI');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(MONGODB_URI, {
    serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS ?? 5000),
  });
  return mongoose.connection;
}

export default connectDatabase;
