const express = require('express');

const Settings = require('../models/settings');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

function publicView(settings) {
  return { meetupLocations: settings.meetupLocations, payment: settings.payment };
}

// GET /api/settings: what checkout and the payment step need (meet-up places, shop QR and account)
router.get('/settings', async (req, res) => {
  try {
    return res.json(publicView(await Settings.current()));
  } catch (err) {
    console.error('Settings error:', err.message);
    return res.status(500).json({ message: 'Something went wrong. Try again.' });
  }
});

// PUT /api/admin/settings  with { meetupLocations: [...], payment: { channel, accountName, accountNumber, qrImage, instructions } }
router.put('/admin/settings', requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const settings = await Settings.current();

    if (body.meetupLocations !== undefined) {
      if (!Array.isArray(body.meetupLocations) || !body.meetupLocations.every((l) => typeof l === 'string')) {
        return res.status(400).json({ message: 'Please fix the following.', errors: ['Meet-up locations must be a list of text.'] });
      }
      // Trim, drop empty lines and repeats.
      settings.meetupLocations = [...new Set(body.meetupLocations.map((l) => l.trim()).filter(Boolean))];
    }

    if (body.payment !== undefined) {
      const p = body.payment || {};
      for (const field of ['channel', 'accountName', 'accountNumber', 'qrImage', 'instructions']) {
        if (p[field] !== undefined) settings.payment[field] = typeof p[field] === 'string' ? p[field] : '';
      }
    }

    await settings.save();
    return res.json(publicView(settings));
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res
        .status(400)
        .json({ message: 'Please fix the following.', errors: Object.values(err.errors).map((e) => e.message) });
    }
    console.error('Settings error:', err.message);
    return res.status(500).json({ message: 'Something went wrong. Try again.' });
  }
});

module.exports = router;
