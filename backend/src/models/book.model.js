import mongoose from 'mongoose';

const pdfFileSchema = new mongoose.Schema({
  storageKey: { type: String, match: /^[a-f0-9-]{36}\.pdf$/ },
  originalName: { type: String, trim: true, maxlength: 255 },
  sizeBytes: { type: Number, min: 1 },
  format: { type: String, enum: ['pdf'], default: 'pdf' },
  downloadAllowed: { type: Boolean, default: false },
}, { _id: false });

const coverImageFileSchema = new mongoose.Schema({
  storageKey: { type: String, match: /^[a-f0-9-]{36}\.(?:jpg|png|webp)$/ },
  mimeType: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'] },
  sizeBytes: { type: Number, min: 1 },
}, { _id: false });

const bookSchema = new mongoose.Schema({
  bookNumber: { type: String, trim: true, uppercase: true, maxlength: 40 },
  distributionAuthorized: { type: Boolean, default: false },
  isPublished: { type: Boolean, default: true, required: true, index: true },
  title: {
    type: String,
    required: [true, 'Book title is required'],
    trim: true,
    minlength: [1, 'Book title is required'],
    maxlength: [200, 'Book title must be at most 200 characters'],
  },
  author: {
    type: String,
    required: [true, 'Author is required'],
    trim: true,
    minlength: [1, 'Author is required'],
    maxlength: [160, 'Author must be at most 160 characters'],
  },
  description: {
    type: String,
    required: [true, 'Description is required'],
    trim: true,
    maxlength: [10000, 'Description must be at most 10000 characters'],
  },
  isbn: {
    type: String,
    set: (value) => typeof value === 'string' ? (value.replace(/[\s-]/g, '').toUpperCase() || undefined) : (value == null ? undefined : value),
    validate: {
      validator: (value) => value == null || value === '' || isValidIsbn(value),
      message: 'Enter a valid ISBN-10 or ISBN-13',
    },
  },
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: [true, 'Category is required'],
    index: true,
  },
  coverImage: {
    type: String,
    trim: true,
    maxlength: 2048,
    default: null,
  },
  coverImageFile: { type: coverImageFileSchema, default: null },
  pdfFile: { type: pdfFileSchema, default: null },
  publicationDate: { type: Date, required: [true, 'Publication date is required'] },
  publicationYear: { type: Number, min: 1000, max: 9999 },
  language: { type: String, trim: true, maxlength: 60, default: 'English' },
  publisher: { type: String, trim: true, maxlength: 160, default: '' },
  totalPages: { type: Number, min: 1, max: 100000, default: null },
  totalQuantity: { type: Number, min: 0, default: 1, required: true },
  availableQuantity: {
    type: Number, min: 0, default: 1, required: true,
    validate: {
      validator(value) {
        const total = this.totalQuantity ?? this.get?.('totalQuantity');
        return total == null || value <= total;
      },
      message: 'Available quantity cannot exceed total quantity',
    },
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    immutable: true,
  },
  averageRating: { type: Number, min: 0, max: 5, default: 0 },
  numberOfRatings: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

function isValidIsbn(value) {
  if (typeof value !== 'string') return false;
  if (/^\d{9}[\dX]$/.test(value)) {
    const sum = [...value].reduce((total, character, index) => {
      const digit = character === 'X' ? 10 : Number(character);
      return total + digit * (10 - index);
    }, 0);
    return sum % 11 === 0;
  }
  if (/^(978|979)\d{10}$/.test(value)) {
    const sum = [...value.slice(0, 12)].reduce((total, character, index) => {
      return total + Number(character) * (index % 2 === 0 ? 1 : 3);
    }, 0);
    return (10 - (sum % 10)) % 10 === Number(value[12]);
  }
  return false;
}

bookSchema.index({ isbn: 1 }, { unique: true, sparse: true });
bookSchema.index({ bookNumber: 1 }, { unique: true, sparse: true });
bookSchema.index({ createdAt: -1 });
bookSchema.index({ category: 1, createdAt: -1 });
bookSchema.index({ title: 'text', author: 'text', isbn: 'text' });

export default mongoose.model('Book', bookSchema);
