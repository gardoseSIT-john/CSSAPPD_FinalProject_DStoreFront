const mongoose = require('mongoose');

// Stored in the "admins" collection. Only a bcrypt hash is kept, never the password.
const adminSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Admin', adminSchema);
