const jwt = require('jsonwebtoken');

// Put this in front of any route that only the admin may use:
//   app.get('/api/something', requireAdmin, handler)
module.exports = function requireAdmin(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ message: 'Login required.' });
  }

  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET);
    return next();
  } catch (err) {
    return res.status(401).json({ message: 'Session expired or invalid. Log in again.' });
  }
};
