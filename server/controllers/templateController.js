const db = require('../config/db');

// GET /api/templates
const getTemplates = async (req, res) => {
  try {
    const result = await db.query(
      'SELECT * FROM templates ORDER BY name ASC'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error in getTemplates:', error);
    res.status(500).json({ message: 'Error retrieving templates.', error: error.message });
  }
};

// GET /api/templates/:id
const getTemplateById = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.query(
      'SELECT * FROM templates WHERE id = $1',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Template not found.' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error in getTemplateById:', error);
    res.status(500).json({ message: 'Error retrieving template.', error: error.message });
  }
};

// POST /api/templates
const createTemplate = async (req, res) => {
  try {
    const { name, description, department, committee, sections } = req.body;
    const userId = req.user.id;

    if (!name || !sections) {
      return res.status(400).json({ message: 'Template name and sections layout are required.' });
    }

    const result = await db.query(
      `INSERT INTO templates (name, description, department, committee, sections, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [name, description || '', department || '', committee || '', sections, userId]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error in createTemplate:', error);
    res.status(500).json({ message: 'Error creating template.', error: error.message });
  }
};

// PUT /api/templates/:id
const updateTemplate = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, department, committee, sections } = req.body;

    // Check if exists
    const check = await db.query('SELECT id FROM templates WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ message: 'Template not found.' });
    }

    const result = await db.query(
      `UPDATE templates
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           department = COALESCE($3, department),
           committee = COALESCE($4, committee),
           sections = COALESCE($5, sections)
       WHERE id = $6 RETURNING *`,
      [name, description, department, committee, sections, id]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error in updateTemplate:', error);
    res.status(500).json({ message: 'Error updating template.', error: error.message });
  }
};

// DELETE /api/templates/:id
const deleteTemplate = async (req, res) => {
  try {
    const { id } = req.params;

    const check = await db.query('SELECT id FROM templates WHERE id = $1', [id]);
    if (check.rows.length === 0) {
      return res.status(404).json({ message: 'Template not found.' });
    }

    await db.query('DELETE FROM templates WHERE id = $1', [id]);
    res.json({ message: 'Template deleted successfully.' });
  } catch (error) {
    console.error('Error in deleteTemplate:', error);
    res.status(500).json({ message: 'Error deleting template.', error: error.message });
  }
};

module.exports = {
  getTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate
};
