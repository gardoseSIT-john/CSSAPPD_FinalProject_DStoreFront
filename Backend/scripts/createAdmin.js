// Usage (from the Backend folder):
//   node scripts/createAdmin.js <username> <password>
// Use single quotes around the password in PowerShell if it contains $ or other symbols.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
const Admin = require('../models/admin');

const [username, password] = process.argv.slice(2);

if (!username || !password) {
  console.error('Usage: node scripts/createAdmin.js <username> <password>');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Use a password with at least 8 characters.');
  process.exit(1);
}

async function run() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });

    if (await Admin.findOne({ username })) {
      console.error(`An admin named "${username}" already exists. Use resetAdmin.js to replace it.`);
      process.exitCode = 1;
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await Admin.create({ username, passwordHash });
    console.log(`Admin "${username}" created.`);
  } catch (err) {
    console.error('Could not create the admin:', err.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

run();
