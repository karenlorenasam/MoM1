const jwt = require('jsonwebtoken');
const db = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'zoom_mom_jwt_secret_key';

// Protect routes - JWT Verification
const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized to access this route. No token provided.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    
    // Fetch user from database
    const results = await db.query('SELECT id, name, email, role, subscription_tier FROM users WHERE id = $1', [decoded.id]);
    
    if (results.rows.length === 0) {
      return res.status(401).json({ message: 'User belonging to this token no longer exists.' });
    }

    req.user = results.rows[0];
    next();
  } catch (error) {
    console.error('JWT Authorization failed:', error);
    return res.status(401).json({ message: 'Not authorized. Session token is invalid or expired.' });
  }
};

// Restrict routes to specific roles
const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ 
        message: `Role '${req.user ? req.user.role : 'Guest'}' is not authorized to perform this action.` 
      });
    }
    next();
  };
};

module.exports = {
  protect,
  restrictTo,
  JWT_SECRET
};
