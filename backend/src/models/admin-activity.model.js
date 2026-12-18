import mongoose from 'mongoose';

const adminActivitySchema = new mongoose.Schema({
  admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  action: {
    type: String,
    enum: ['book.added', 'book.updated', 'book.deleted', 'pdf.uploaded', 'pdf.deleted', 'category.created', 'category.deleted', 'user.activated', 'user.deactivated', 'user.librarian_assigned'],
    required: true,
    index: true,
  },
  description: { type: String, required: true, trim: true, maxlength: 240 },
  relatedRecordId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
}, { timestamps: { createdAt: true, updatedAt: false } });

adminActivitySchema.index({ createdAt: -1 });

export default mongoose.model('AdminActivity', adminActivitySchema);
