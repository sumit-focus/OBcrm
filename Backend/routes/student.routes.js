const express = require('express');
const router = express.Router();
const studentController = require('../controllers/student.controller');
const { protect, restrict } = require('../middleware/AuthMiddleware');

router.use(protect);

router.get('/', restrict('admin', 'manager', 'counselor', 'counsellor'), studentController.getStudents);
router.post('/', restrict('admin', 'manager', 'counselor', 'counsellor'), studentController.createStudent);
router.get('/:id', restrict('admin', 'manager', 'counselor', 'counsellor'), studentController.getStudentById);
router.put(
  '/:id/assign-counselor',
  restrict('admin', 'manager'),
  studentController.assignCounselor
);
router.put('/:id', restrict('admin', 'manager'), studentController.updateStudent);
router.delete('/:id', restrict('admin', 'manager'), studentController.deleteStudent);
router.patch(
  '/:id/status',
  restrict('admin', 'manager', 'counselor', 'counsellor'),
  studentController.updateStudentStatus
);

module.exports = router;
