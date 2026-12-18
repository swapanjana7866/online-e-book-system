import mongoose from 'mongoose';

const readingHistorySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
  lastReadAt: { type: Date, required: true, default: Date.now },
}, { timestamps: true });

readingHistorySchema.index({ user: 1, book: 1 }, { unique: true });
readingHistorySchema.index({ user: 1, lastReadAt: -1 });

export default mongoose.model('ReadingHistory', readingHistorySchema);
