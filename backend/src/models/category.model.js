import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Category name is required'],
    trim: true,
    minlength: [2, 'Category name must be at least 2 characters'],
    maxlength: [80, 'Category name must be at most 80 characters'],
  },
  description: {
    type: String,
    trim: true,
    maxlength: [1000, 'Category description must be at most 1000 characters'],
    default: '',
  },
}, { timestamps: { createdAt: true, updatedAt: false } });

categorySchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export default mongoose.model('Category', categorySchema);
