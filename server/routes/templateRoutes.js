const express = require('express');
const router = express.Router();
const templateController = require('../controllers/templateController');
const { protect } = require('../middleware/authMiddleware');

// All template endpoints require user authentication
router.use(protect);

router.route('/')
  .get(templateController.getTemplates)
  .post(templateController.createTemplate);

router.route('/:id')
  .get(templateController.getTemplateById)
  .put(templateController.updateTemplate)
  .delete(templateController.deleteTemplate);

module.exports = router;
