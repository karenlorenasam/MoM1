const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../middleware/authMiddleware');

// POST /api/auth/register
const register = async (req, res) => {
  try {
    const { name, email, password, role, department_id } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }

    const validRoles = ['Admin', 'Meeting Organizer', 'Participant'];
    const selectedRole = role && validRoles.includes(role) ? role : 'Participant';
    const deptId = department_id ? parseInt(department_id) : null;

    // Check if user exists
    const checkUser = await db.query('SELECT id FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (checkUser.rows.length > 0) {
      return res.status(400).json({ message: 'A user with this email already exists.' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert user
    const insertResult = await db.query(
      'INSERT INTO users (name, email, password, role, department_id) VALUES (?, ?, ?, ?, ?) RETURNING id, name, email, role, department_id',
      [name.trim(), email.trim().toLowerCase(), hashedPassword, selectedRole, deptId]
    );

    // SQL query returns insertId for SQLite, RETURNING values for PG/MySQL. Let's make it robust
    let newUser;
    if (insertResult.insertId) {
      const fetchNew = await db.query('SELECT id, name, email, role, department_id FROM users WHERE id = ?', [insertResult.insertId]);
      newUser = fetchNew.rows[0];
    } else {
      newUser = insertResult.rows[0];
    }

    // Generate token
    const token = jwt.sign(
      { id: newUser.id, role: newUser.role, email: newUser.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.status(201).json({
      message: 'Registration successful.',
      token,
      user: newUser
    });
  } catch (error) {
    console.error('Error in register:', error);
    res.status(500).json({ message: 'Internal server error during registration.', error: error.message });
  }
};

// POST /api/auth/login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide both email and password.' });
    }

    // Find user
    const result = await db.query('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const user = result.rows[0];

    // Check password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    // Generate token
    const token = jwt.sign(
      { id: user.id, role: user.role, email: user.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Fetch department details if associated
    let deptName = null;
    if (user.department_id) {
      const deptRes = await db.query('SELECT name FROM departments WHERE id = ?', [user.department_id]);
      deptName = deptRes.rows[0]?.name || null;
    }

    res.json({
      message: 'Authentication successful.',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        department_id: user.department_id,
        department_name: deptName
      }
    });
  } catch (error) {
    console.error('Error in login:', error);
    res.status(500).json({ message: 'Internal server error during login.', error: error.message });
  }
};

// GET /api/auth/me
const me = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authenticated.' });
    }
    
    // Get full user detail
    const userRes = await db.query('SELECT id, name, email, role, department_id FROM users WHERE id = ?', [req.user.id]);
    const user = userRes.rows[0];

    let deptName = null;
    if (user.department_id) {
      const deptRes = await db.query('SELECT name FROM departments WHERE id = ?', [user.department_id]);
      deptName = deptRes.rows[0]?.name || null;
    }

    res.json({
      user: {
        ...user,
        department_name: deptName
      }
    });
  } catch (error) {
    console.error('Error in get profile:', error);
    res.status(500).json({ message: 'Internal server error.', error: error.message });
  }
};

// POST /api/auth/change-password
const changePassword = async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!oldPassword || !newPassword) {
      return res.status(400).json({ message: 'Both old and new passwords are required.' });
    }

    // Get user password
    const userRes = await db.query('SELECT password FROM users WHERE id = ?', [userId]);
    const user = userRes.rows[0];

    const isMatch = await bcrypt.compare(oldPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Old password is incorrect.' });
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hashedNewPassword, userId]);

    // Track Audit Log
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [userId, 'Password Change', 'User successfully changed account password.']
    );

    res.json({ message: 'Password changed successfully.' });
  } catch (error) {
    console.error('Error in changePassword:', error);
    res.status(500).json({ message: 'Error changing password.', error: error.message });
  }
};

// POST /api/auth/forgot-password
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: 'Email address is required.' });
    }

    const checkUser = await db.query('SELECT id, name FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (checkUser.rows.length === 0) {
      return res.status(404).json({ message: 'No user registered with this email address.' });
    }

    const user = checkUser.rows[0];
    
    // Simulate email dispatch and update password to 'password' for simple offline testing
    const defaultPassword = 'password';
    const hashed = await bcrypt.hash(defaultPassword, 10);
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hashed, user.id]);

    // Track Audit Log
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [user.id, 'Password Reset Request', `User requested password reset. Temporary password set to 'password'.`]
    );

    res.json({ 
      message: 'Password reset instructions sent to your email. For preview testing, we set your temporary password to "password".',
      tempPassword: 'password'
    });
  } catch (error) {
    console.error('Error in forgotPassword:', error);
    res.status(500).json({ message: 'Error triggering password reset.', error: error.message });
  }
};

module.exports = {
  register,
  login,
  me,
  changePassword,
  forgotPassword
};
