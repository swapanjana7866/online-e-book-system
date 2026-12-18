import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase } from '../src/config/database.js';
import User from '../src/models/user.model.js';

const [emailInput, confirmationFlag, confirmationEmail] = process.argv.slice(2);
const email = typeof emailInput === 'string' ? emailInput.trim().toLowerCase() : '';
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || confirmationFlag !== '--confirm-email' || confirmationEmail?.trim().toLowerCase() !== email) {
  console.error('Usage: npm run assign:librarian -- person@example.com --confirm-email person@example.com');
  process.exitCode = 1;
} else {
  try {
    await connectDatabase();
    const user = await User.findOne({ email });
    if (!user) throw new Error('No account exists for that email. The account must be registered first.');
    if (user.isActive === false) throw new Error('Activate the account before assigning the librarian role.');
    if (user.role === 'admin') throw new Error('This account is already a legacy administrator and retains its existing privileges.');
    if (user.role === 'librarian') {
      console.info(`Account ${user.email} already has the librarian role.`);
    } else {
      user.role = 'librarian';
      await user.save();
      console.info(`Assigned the librarian role to ${user.email}. Ask them to sign out and sign in again.`);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState) await mongoose.disconnect();
  }
}
