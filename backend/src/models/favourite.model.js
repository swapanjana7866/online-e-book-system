import mongoose from 'mongoose';

const favouriteSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  book: { type: mongoose.Schema.Types.ObjectId, ref: 'Book', required: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

favouriteSchema.index({ user: 1, book: 1 }, { unique: true });
favouriteSchema.index({ user: 1, createdAt: -1 });

export default mongoose.model('Favourite', favouriteSchema);
