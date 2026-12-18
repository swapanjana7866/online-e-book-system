import mongoose from 'mongoose';

const readingProgressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  lastPage: { type: Number, required: true, min: 1 },
  totalPages: { type: Number, required: true, min: 1 },
  percentage: { type: Number, required: true, min: 0, max: 100 },
}, { timestamps: true });

readingProgressSchema.index({ user: 1, book: 1 }, { unique: true });
readingProgressSchema.index({ user: 1, updatedAt: -1 });

export default mongoose.model('ReadingProgress', readingProgressSchema);
