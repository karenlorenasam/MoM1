const db = require('../config/db');
const bcrypt = require('bcryptjs');

// --- Users CRUD ---

// GET /api/admin/users
const getUsers = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT u.id, u.name, u.email, u.role, u.department_id, u.created_at, d.name as department_name
      FROM users u
      LEFT JOIN departments d ON u.department_id = d.id
      ORDER BY u.id ASC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error in getUsers admin:', error);
    res.status(500).json({ message: 'Error retrieving user list.', error: error.message });
  }
};

// POST /api/admin/users
const createUser = async (req, res) => {
  try {
    const { name, email, password, role, department_id } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ message: 'Name, email, password, and role are required fields.' });
    }

    const check = await db.query('SELECT id FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (check.rows.length > 0) {
      return res.status(400).json({ message: 'User with this email already exists.' });
    }

    const hashed = await bcrypt.hash(password, 10);
    const result = await db.query(
      'INSERT INTO users (name, email, password, role, department_id) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), email.trim().toLowerCase(), hashed, role, department_id || null]
    );

    const newId = result.insertId;
    
    // Log Audit Entry
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Create User', `Admin created user ${email} with role ${role}`]
    );

    res.status(201).json({ message: 'User created successfully.', userId: newId });
  } catch (error) {
    console.error('Error in createUser:', error);
    res.status(500).json({ message: 'Error creating user.', error: error.message });
  }
};

// PUT /api/admin/users/:id
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, role, department_id } = req.body;

    if (!name || !email || !role) {
      return res.status(400).json({ message: 'Name, email, and role are required fields.' });
    }

    // Check if email taken by another user
    const check = await db.query('SELECT id FROM users WHERE email = ? AND id != ?', [email.trim().toLowerCase(), id]);
    if (check.rows.length > 0) {
      return res.status(400).json({ message: 'Another user is already using this email.' });
    }

    await db.query(
      'UPDATE users SET name = ?, email = ?, role = ?, department_id = ? WHERE id = ?',
      [name.trim(), email.trim().toLowerCase(), role, department_id || null, id]
    );

    // Log Audit Entry
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Update User', `Admin updated user details for ID: ${id}`]
    );

    res.json({ message: 'User details updated successfully.' });
  } catch (error) {
    console.error('Error in updateUser:', error);
    res.status(500).json({ message: 'Error updating user.', error: error.message });
  }
};

// DELETE /api/admin/users/:id
const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    
    if (parseInt(id) === req.user.id) {
      return res.status(400).json({ message: 'Administrators cannot delete their own active accounts.' });
    }

    await db.query('DELETE FROM users WHERE id = ?', [id]);

    // Log Audit Entry
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Delete User', `Admin deleted user account ID: ${id}`]
    );

    res.json({ message: 'User account deleted successfully.' });
  } catch (error) {
    console.error('Error in deleteUser:', error);
    res.status(500).json({ message: 'Error deleting user.', error: error.message });
  }
};

// --- Departments CRUD ---

// GET /api/admin/departments
const getDepartments = async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM departments ORDER BY id ASC');
    res.json(result.rows);
  } catch (error) {
    console.error('Error in getDepartments:', error);
    res.status(500).json({ message: 'Error fetching departments.', error: error.message });
  }
};

// POST /api/admin/departments
const createDepartment = async (req, res) => {
  try {
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ message: 'Department name is required.' });

    const check = await db.query('SELECT id FROM departments WHERE name = ?', [name.trim()]);
    if (check.rows.length > 0) {
      return res.status(400).json({ message: 'Department name already exists.' });
    }

    const result = await db.query(
      'INSERT INTO departments (name, description) VALUES (?, ?)',
      [name.trim(), description || null]
    );

    // Log Audit Entry
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Create Department', `Admin created department: ${name}`]
    );

    res.status(201).json({ message: 'Department created successfully.', departmentId: result.insertId });
  } catch (error) {
    console.error('Error in createDepartment:', error);
    res.status(500).json({ message: 'Error creating department.', error: error.message });
  }
};

// PUT /api/admin/departments/:id
const updateDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ message: 'Department name is required.' });

    const check = await db.query('SELECT id FROM departments WHERE name = ? AND id != ?', [name.trim(), id]);
    if (check.rows.length > 0) {
      return res.status(400).json({ message: 'Another department with this name already exists.' });
    }

    await db.query('UPDATE departments SET name = ?, description = ? WHERE id = ?', [name.trim(), description || null, id]);

    // Log Audit Entry
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Update Department', `Admin updated department ID: ${id}`]
    );

    res.json({ message: 'Department updated successfully.' });
  } catch (error) {
    console.error('Error in updateDepartment:', error);
    res.status(500).json({ message: 'Error updating department.', error: error.message });
  }
};

// DELETE /api/admin/departments/:id
const deleteDepartment = async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM departments WHERE id = ?', [id]);

    // Log Audit Entry
    await db.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'Delete Department', `Admin deleted department ID: ${id}`]
    );

    res.json({ message: 'Department deleted successfully.' });
  } catch (error) {
    console.error('Error in deleteDepartment:', error);
    res.status(500).json({ message: 'Error deleting department.', error: error.message });
  }
};

// --- Telemetry & System Logs ---

// GET /api/admin/stats
const getSystemStats = async (req, res) => {
  try {
    const usersCount = await db.query('SELECT COUNT(id) as count FROM users');
    const meetingsCount = await db.query('SELECT COUNT(id) as count FROM meetings');
    
    // Meetings this month
    const curMonthStart = new Date();
    curMonthStart.setDate(1);
    const dateStr = curMonthStart.toISOString().split('T')[0];
    const monthCount = await db.query('SELECT COUNT(id) as count FROM meetings WHERE date >= ?', [dateStr]);
    
    // Pending action items
    const actionCount = await db.query("SELECT COUNT(id) as count FROM action_items WHERE status != 'Completed'");

    res.json({
      stats: {
        totalUsers: parseInt(usersCount.rows[0]?.count || '0'),
        totalMeetings: parseInt(meetingsCount.rows[0]?.count || '0'),
        meetingsThisMonth: parseInt(monthCount.rows[0]?.count || '0'),
        pendingActionItems: parseInt(actionCount.rows[0]?.count || '0')
      }
    });
  } catch (error) {
    console.error('Error in getSystemStats admin:', error);
    res.status(500).json({ message: 'Error retrieving system metrics.', error: error.message });
  }
};

// GET /api/admin/logs
const getAuditLogs = async (req, res) => {
  try {
    const result = await db.query(`
      SELECT a.id, a.action, a.details, a.ip_address, a.timestamp, u.name as user_name, u.email as user_email
      FROM audit_logs a
      LEFT JOIN users u ON a.user_id = u.id
      ORDER BY a.timestamp DESC
      LIMIT 100
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error in getAuditLogs admin:', error);
    res.status(500).json({ message: 'Error retrieving audit logs.', error: error.message });
  }
};

// GET /api/admin/smtp-settings
const getSmtpSettings = async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM smtp_settings ORDER BY id DESC LIMIT 1');
    if (result.rows.length === 0) {
      return res.json({
        host: 'smtp.gmail.com',
        port: 587,
        secure: 0,
        username: '',
        password: '',
        sender_name: 'MCC VEMS'
      });
    }
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error retrieving SMTP settings:', error);
    res.status(500).json({ message: 'Error retrieving SMTP settings.', error: error.message });
  }
};

// POST /api/admin/smtp-settings
const saveSmtpSettings = async (req, res) => {
  try {
    const { host, port, secure, username, password, sender_name } = req.body;
    const check = await db.query('SELECT id FROM smtp_settings ORDER BY id DESC LIMIT 1');
    const isSecureNum = secure === true || secure === 1 || secure === 'true' ? 1 : 0;
    
    if (check.rows.length > 0) {
      const id = check.rows[0].id;
      await db.query(
        'UPDATE smtp_settings SET host = ?, port = ?, secure = ?, username = ?, password = ?, sender_name = ? WHERE id = ?',
        [host || '', parseInt(port || '587'), isSecureNum, username || '', password || '', sender_name || '', id]
      );
    } else {
      await db.query(
        'INSERT INTO smtp_settings (host, port, secure, username, password, sender_name) VALUES (?, ?, ?, ?, ?, ?)',
        [host || '', parseInt(port || '587'), isSecureNum, username || '', password || '', sender_name || '']
      );
    }

    res.json({ message: 'SMTP settings saved successfully.' });
  } catch (error) {
    console.error('Error saving SMTP settings:', error);
    res.status(500).json({ message: 'Error saving SMTP settings.', error: error.message });
  }
};

module.exports = {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  getDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  getSystemStats,
  getAuditLogs,
  getSmtpSettings,
  saveSmtpSettings
};
