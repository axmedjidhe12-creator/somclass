// SOMclass school features. Each phase adds its models, associations and routes
// here: academics, students, fees, attendance, grading, messaging.
const AcademicYear = require('../models/AcademicYear');
const Class = require('../models/Class');
const ClassSubject = require('../models/ClassSubject');
const Enrollment = require('../models/Enrollment');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Student = require('../models/Student');
const Subject = require('../models/Subject');
const Term = require('../models/Term');
const User = require('../models/User');
const UserUpload = require('../models/UserUpload');
const { years, terms } = require('../controllers/AcademicYearController');
const { classes, classSubjects } = require('../controllers/ClassController');
const { imports, promotions } = require('../controllers/StudentBatchController');

const associate = () => {
  AcademicYear.hasMany(Term, { foreignKey: 'academic_year_id', as: 'terms' });

  Class.belongsTo(AcademicYear, { foreignKey: 'academic_year_id', as: 'year' });
  Class.belongsTo(User, { foreignKey: 'class_teacher_id', as: 'class_teacher' });
  Class.hasMany(ClassSubject, { foreignKey: 'class_id', as: 'class_subjects' });
  ClassSubject.belongsTo(Subject, { foreignKey: 'subject_id', as: 'subject' });
  ClassSubject.belongsTo(User, { foreignKey: 'teacher_id', as: 'teacher' });

  Student.belongsTo(UserUpload, { foreignKey: 'upload_id', as: 'photo' });
  Student.hasMany(ParentStudent, { foreignKey: 'student_id', as: 'parent_links' });
  Enrollment.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  Enrollment.belongsTo(Class, { foreignKey: 'class_id', as: 'class' });
  Enrollment.belongsTo(AcademicYear, { foreignKey: 'academic_year_id', as: 'year' });
  ParentStudent.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  ParentStudent.belongsTo(Parent, { foreignKey: 'parent_id', as: 'parent' });
};

const assignRoutes = (app) => {
  app.use('/api/dashboard', require('../controllers/DashboardController'));
  app.use('/api/academic-years', years);
  app.use('/api/terms', terms);
  app.use('/api/classes', classes);
  app.use('/api/class-subjects', classSubjects);
  app.use('/api/subjects', require('../controllers/SubjectController'));
  app.use('/api/students', require('../controllers/StudentController'));
  app.use('/api/parents', require('../controllers/ParentController'));
  app.use('/api/imports', imports);
  app.use('/api/promotions', promotions);
};

module.exports = { associate, assignRoutes };
