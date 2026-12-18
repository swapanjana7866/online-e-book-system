import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: [true, 'Full name is required'],
    trim: true,
    minlength: [2, 'Full name must be at least 2 characters'],
    maxlength: [100, 'Full name must be at most 100 characters'],
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    lowercase: true,
    trim: true,
    maxlength: 254,
    match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'],
  },
  password: {
    type: String,
    required: true,
    minlength: 1,
    select: false,
  },
  profileImage: { type: String, trim: true, maxlength: 2048, default: null },
  role: {
    type: String,
    enum: ['admin', 'librarian', 'user'],
    default: 'user',
    required: true,
  },
  isActive: { type: Boolean, default: true, required: true, index: true },
}, {
  timestamps: true,
  toJSON: {
    transform(_document, returnedObject) {
      delete returnedObject.password;
      delete returnedObject.__v;
      return returnedObject;
    },
  },
});

// An email identifies an account only within a role. This permits separate
// student, librarian, and admin credentials for the same address.
userSchema.index({ email: 1, role: 1 }, { unique: true });

export default mongoose.model('User', userSchema);


