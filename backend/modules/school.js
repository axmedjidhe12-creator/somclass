// SOMclass school features. Each phase adds its models, associations and routes
// here: academics, students, fees, attendance, grading, messaging.
const AcademicYear = require('../models/AcademicYear');
const Announcement = require('../models/Announcement');
const AttendanceRecord = require('../models/AttendanceRecord');
const BillingPeriod = require('../models/BillingPeriod');
const Class = require('../models/Class');
const ClassSubject = require('../models/ClassSubject');
const Enrollment = require('../models/Enrollment');
const FeeItem = require('../models/FeeItem');
const FeeItemClass = require('../models/FeeItemClass');
const GradeEntry = require('../models/GradeEntry');
const GradeSubmission = require('../models/GradeSubmission');
const GradingComponent = require('../models/GradingComponent');
const GradingTemplate = require('../models/GradingTemplate');
const InvoiceLine = require('../models/InvoiceLine');
const MessageLog = require('../models/MessageLog');
const Parent = require('../models/Parent');
const ParentStudent = require('../models/ParentStudent');
const Payment = require('../models/Payment');
const PaymentAllocation = require('../models/PaymentAllocation');
const Student = require('../models/Student');
const StudentDiscount = require('../models/StudentDiscount');
const Subject = require('../models/Subject');
const Term = require('../models/Term');
const User = require('../models/User');
const UserUpload = require('../models/UserUpload');
const { years, terms } = require('../controllers/AcademicYearController');
const { attendance, holidays } = require('../controllers/AttendanceController');
const { classes, classSubjects } = require('../controllers/ClassController');
const { periods, items, discounts } = require('../controllers/FeeSetupController');
const { reports, owing } = require('../controllers/FeeReportController');
const { grades, publishTerm } = require('../controllers/GradeController');
const { cards, comments, academicReports } = require('../controllers/ReportCardController');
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

  FeeItem.belongsToMany(Class, { through: FeeItemClass, foreignKey: 'fee_item_id', otherKey: 'class_id', as: 'classes' });
  StudentDiscount.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  StudentDiscount.belongsTo(FeeItem, { foreignKey: 'fee_item_id', as: 'item' });
  StudentDiscount.belongsTo(User, { foreignKey: 'approved_by', as: 'approver' });
  StudentDiscount.belongsTo(BillingPeriod, { foreignKey: 'start_period_id', as: 'start_period' });
  StudentDiscount.belongsTo(BillingPeriod, { foreignKey: 'end_period_id', as: 'end_period' });
  InvoiceLine.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  InvoiceLine.belongsTo(FeeItem, { foreignKey: 'fee_item_id', as: 'item' });
  InvoiceLine.belongsTo(BillingPeriod, { foreignKey: 'billing_period_id', as: 'period' });
  InvoiceLine.belongsTo(Class, { foreignKey: 'class_id', as: 'class' });
  Payment.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  Payment.belongsTo(Class, { foreignKey: 'class_id', as: 'class' });
  Payment.belongsTo(User, { foreignKey: 'received_by', as: 'cashier' });
  Payment.hasMany(PaymentAllocation, { foreignKey: 'payment_id', as: 'allocations' });
  PaymentAllocation.belongsTo(InvoiceLine, { foreignKey: 'invoice_line_id', as: 'line' });

  AttendanceRecord.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  GradingTemplate.hasMany(GradingComponent, { foreignKey: 'template_id', as: 'components' });
  ClassSubject.belongsTo(Class, { foreignKey: 'class_id', as: 'class' });
  ClassSubject.hasMany(GradeSubmission, { foreignKey: 'class_subject_id', as: 'submissions' });
  GradeSubmission.belongsTo(ClassSubject, { foreignKey: 'class_subject_id', as: 'class_subject' });
  GradeSubmission.belongsTo(Term, { foreignKey: 'term_id', as: 'term' });
  GradeEntry.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });

  MessageLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
  MessageLog.belongsTo(Student, { foreignKey: 'student_id', as: 'student' });
  Announcement.belongsTo(Class, { foreignKey: 'class_id', as: 'class' });
  Announcement.belongsTo(User, { foreignKey: 'added_by', as: 'author' });
};

const assignRoutes = (app) => {
  app.use('/api/dashboard', require('../controllers/DashboardController'));
  app.use('/api/academic-years', years);
  app.use('/api/terms', publishTerm);
  app.use('/api/terms', terms);
  app.use('/api/classes', classes);
  app.use('/api/class-subjects', classSubjects);
  app.use('/api/subjects', require('../controllers/SubjectController'));
  app.use('/api/students', require('../controllers/StudentController'));
  app.use('/api/parents', require('../controllers/ParentController'));
  app.use('/api/imports', imports);
  app.use('/api/promotions', promotions);
  app.use('/api/fees/billing-periods', periods);
  app.use('/api/fees/items', items);
  app.use('/api/fees/discounts', discounts);
  app.use('/api/fees/invoices', require('../controllers/InvoiceController'));
  app.use('/api/fees/payments', require('../controllers/PaymentController'));
  app.use('/api/fees/outstanding', owing);
  app.use('/api/fees/reports', reports);
  app.use('/api/attendance', attendance);
  app.use('/api/holidays', holidays);
  app.use('/api/grading', require('../controllers/GradingController'));
  app.use('/api/grades', grades);
  app.use('/api/report-cards', cards);
  app.use('/api/report-comments', comments);
  app.use('/api/reports', academicReports);
  app.use('/api/messages', require('../controllers/MessageController'));
  app.use('/api/announcements', require('../controllers/AnnouncementController'));
};

module.exports = { associate, assignRoutes };
