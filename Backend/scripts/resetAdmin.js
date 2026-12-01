// Usage (from the Backend folder):
//   node scripts/resetAdmin.js <username> <password>
// Deletes ALL admins, then creates one with these credentials.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const Admin = require('../models/admin');

const [username, password] = process.argv.slice(2);

if (!username || !password) {
  console.error('Usage: node scripts/resetAdmin.js <username> <password>');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Use a password with at least 8 characters.');
  process.exit(1);
}

async function run() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });

    const removed = await Admin.deleteMany({});
    const passwordHash = await bcrypt.hash(password, 10);
    await Admin.create({ username, passwordHash });
    console.log(`Removed ${removed.deletedCount} admin(s). Admin "${username}" created.`);
  } catch (err) {
    console.error('Could not reset the admin:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

run();
