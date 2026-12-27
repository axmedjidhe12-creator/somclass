import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "@/components/layout/AppLayout";
import AuthStatus from "@/features/auth/components/AuthStatus";
import PermissionGuard from "@/features/auth/components/PermissionGuard";
import RequireAuth from "@/features/auth/components/RequireAuth";
import RequireGuest from "@/features/auth/components/RequireGuest";
import ErrorPage from "@/features/common/pages/ErrorPage";

// Each page is its own file, so a phone downloads only the pages it opens.
const page = (load, name = "default") => lazy(async () => ({ default: (await load())[name] }));

const LandingPage = page(() => import("@/features/landing/pages/LandingPage"));
const AboutPage = page(() => import("@/features/landing/pages/AboutPage"));
const ContactPage = page(() => import("@/features/landing/pages/ContactPage"));
const PrivacyPage = page(() => import("@/features/landing/pages/PrivacyPage"));
const TermsPage = page(() => import("@/features/landing/pages/TermsPage"));
const GuidePage = page(() => import("@/features/guide/pages/GuidePage"));
const LoginPage = page(() => import("@/features/auth/pages/LoginPage"));
const ChangePasswordPage = page(() => import("@/features/auth/pages/ChangePasswordPage"));
const TwoFactorPage = page(() => import("@/features/auth/pages/TwoFactorPage"));
const DashboardPage = page(() => import("@/features/dashboard/pages/DashboardPage"));
const SchoolsPage = page(() => import("@/features/schools/pages/SchoolsPage"));
const SchoolDetailPage = page(() => import("@/features/schools/pages/SchoolDetailPage"));
const schoolForm = () => import("@/features/schools/pages/SchoolFormPage");
const NewSchoolPage = page(schoolForm, "NewSchoolPage");
const EditSchoolPage = page(schoolForm, "EditSchoolPage");
const OwnSchoolPage = page(schoolForm, "OwnSchoolPage");
const UsersPage = page(() => import("@/features/users/pages/UsersPage"));
const UserDetailPage = page(() => import("@/features/users/pages/UserDetailPage"));
const userForm = () => import("@/features/users/pages/UserFormPage");
const NewUserPage = page(userForm, "NewUserPage");
const EditUserPage = page(userForm, "EditUserPage");
const RolesPage = page(() => import("@/features/roles/pages/RolesPage"));
const RoleDetailPage = page(() => import("@/features/roles/pages/RoleDetailPage"));
const roleForm = () => import("@/features/roles/pages/RoleFormPage");
const NewRolePage = page(roleForm, "NewRolePage");
const EditRolePage = page(roleForm, "EditRolePage");
const YearsPage = page(() => import("@/features/academics/pages/YearsPage"));
const ClassesPage = page(() => import("@/features/academics/pages/ClassesPage"));
const ClassDetailPage = page(() => import("@/features/academics/pages/ClassDetailPage"));
const SubjectsPage = page(() => import("@/features/academics/pages/SubjectsPage"));
const PromotionPage = page(() => import("@/features/students/pages/PromotionPage"));
const StudentsPage = page(() => import("@/features/students/pages/StudentsPage"));
const StudentDetailPage = page(() => import("@/features/students/pages/StudentDetailPage"));
const studentForm = () => import("@/features/students/pages/StudentFormPage");
const NewStudentPage = page(studentForm, "NewStudentPage");
const EditStudentPage = page(studentForm, "EditStudentPage");
const ImportStudentsPage = page(() => import("@/features/students/pages/ImportStudentsPage"));
const ParentsPage = page(() => import("@/features/students/pages/ParentsPage"));
const ParentDetailPage = page(() => import("@/features/students/pages/ParentDetailPage"));
const FeeSetupPage = page(() => import("@/features/fees/pages/FeeSetupPage"));
const InvoicesPage = page(() => import("@/features/fees/pages/InvoicesPage"));
const PaymentsPage = page(() => import("@/features/fees/pages/PaymentsPage"));
const NewPaymentPage = page(() => import("@/features/fees/pages/NewPaymentPage"));
const ReceiptPage = page(() => import("@/features/fees/pages/ReceiptPage"));
const StatementPage = page(() => import("@/features/fees/pages/StatementPage"));
const OutstandingPage = page(() => import("@/features/fees/pages/OutstandingPage"));
const FeeReportsPage = page(() => import("@/features/fees/pages/FeeReportsPage"));
const AttendancePage = page(() => import("@/features/attendance/pages/AttendancePage"));
const AttendanceSheetPage = page(() => import("@/features/attendance/pages/AttendanceSheetPage"));
const AttendanceReportsPage = page(() => import("@/features/attendance/pages/AttendanceReportsPage"));
const StudentAttendancePage = page(() => import("@/features/attendance/pages/StudentAttendancePage"));
const GradesPage = page(() => import("@/features/grading/pages/GradesPage"));
const GradeSheetPage = page(() => import("@/features/grading/pages/GradeSheetPage"));
const GradingSetupPage = page(() => import("@/features/grading/pages/GradingSetupPage"));
const StudentGradesPage = page(() => import("@/features/grading/pages/StudentGradesPage"));
const ReportCardsPage = page(() => import("@/features/reports/pages/ReportCardsPage"));
const PrintCardsPage = page(() => import("@/features/reports/pages/PrintCardsPage"));
const MessagesPage = page(() => import("@/features/messages/pages/MessagesPage"));
const AnnouncementsPage = page(() => import("@/features/announcements/pages/AnnouncementsPage"));
const DataExportPage = page(() => import("@/features/schools/pages/DataExportPage"));
const AuditPage = page(() => import("@/features/audit/pages/AuditPage"));
const AppearancePage = page(() => import("@/features/settings/pages/AppearancePage"));
const ProfilePage = page(() => import("@/features/profile/pages/ProfilePage"));

// Holding any one of the permissions opens the page.
const APP_ROUTES = [
  ["/dashboard", DashboardPage],
  ["/profile", ProfilePage],
  ["/platform/schools", SchoolsPage, "platform.schools.view"],
  ["/platform/schools/new", NewSchoolPage, "platform.schools.manage"],
  ["/platform/schools/:id", SchoolDetailPage, "platform.schools.view"],
  ["/platform/schools/:id/edit", EditSchoolPage, "platform.schools.manage"],
  ["/students", StudentsPage, "students.view"],
  ["/students/new", NewStudentPage, "students.manage"],
  ["/students/import", ImportStudentsPage, "students.import"],
  ["/students/:id", StudentDetailPage, "students.view"],
  ["/students/:id/edit", EditStudentPage, "students.manage"],
  ["/students/:id/fees", StatementPage, "fees.invoices.view"],
  ["/students/:id/attendance", StudentAttendancePage, "attendance.view"],
  ["/students/:id/grades", StudentGradesPage, "grades.view"],
  ["/parents", ParentsPage, "parents.view"],
  ["/parents/:id", ParentDetailPage, "parents.view"],
  ["/academics/years", YearsPage, "academics.years.manage"],
  ["/academics/classes", ClassesPage, "academics.classes.view"],
  ["/academics/classes/:id", ClassDetailPage, "academics.classes.view"],
  ["/academics/subjects", SubjectsPage, "academics.subjects.manage"],
  ["/academics/promotion", PromotionPage, "students.promote"],
  ["/attendance", AttendancePage, "attendance.take", "attendance.view"],
  ["/attendance/reports", AttendanceReportsPage, "attendance.reports.view"],
  ["/attendance/:classId", AttendanceSheetPage, "attendance.take", "attendance.view"],
  ["/grades", GradesPage, "grades.enter", "grades.publish"],
  ["/grades/:classSubjectId", GradeSheetPage, "grades.enter", "grades.view"],
  ["/grading", GradingSetupPage, "grading.templates.manage"],
  ["/report-cards", ReportCardsPage, "reportcards.view"],
  ["/announcements", AnnouncementsPage, "announcements.view"],
  ["/messages", MessagesPage, "messages.templates.manage"],
  ["/fees/payments/new", NewPaymentPage, "fees.payments.create"],
  ["/fees/payments", PaymentsPage, "fees.payments.view"],
  ["/fees/outstanding", OutstandingPage, "fees.invoices.view"],
  ["/fees/invoices", InvoicesPage, "fees.invoices.view"],
  ["/fees/reports", FeeReportsPage, "fees.reports.view"],
  ["/fees/setup", FeeSetupPage, "fees.structure.view"],
  ["/users", UsersPage, "View Users"],
  ["/users/new", NewUserPage, "Add Users"],
  ["/users/:id", UserDetailPage, "View Users"],
  ["/users/:id/edit", EditUserPage, "Edit Users"],
  ["/roles", RolesPage, "View Role"],
  ["/roles/new", NewRolePage, "Add Role"],
  ["/roles/:id", RoleDetailPage, "View Role"],
  ["/roles/:id/edit", EditRolePage, "Edit Role"],
  ["/activity", AuditPage, "audit.view", "platform.audit.view"],
  ["/settings/school", OwnSchoolPage, "Preferences"],
  ["/settings/export", DataExportPage, "Preferences"],
  ["/settings/appearance", AppearancePage, "Preferences"],
];

export default function AppRouter() {
  return (
    <Suspense fallback={<AuthStatus />}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/guide" element={<GuidePage />} />

        <Route element={<RequireGuest />}>
          <Route path="/auth/login" element={<LoginPage key="school" />} />
          <Route path="/platform/login" element={<LoginPage key="platform" platform />} />
        </Route>
        <Route path="/login" element={<Navigate to="/auth/login" replace />} />

        <Route element={<RequireAuth />}>
          <Route path="/auth/change-password" element={<ChangePasswordPage />} />
          <Route path="/auth/two-factor" element={<TwoFactorPage />} />
          {/* Outside the layout: these pages are made to be printed */}
          <Route
            path="/report-cards/print"
            element={
              <PermissionGuard permissions={["reportcards.view"]}>
                <PrintCardsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/fees/receipts/:id"
            element={
              <PermissionGuard permissions={["fees.payments.view"]}>
                <ReceiptPage />
              </PermissionGuard>
            }
          />
          <Route element={<AppLayout />}>
            {APP_ROUTES.map(([path, Page, ...permissions]) => (
              <Route
                key={path}
                path={path}
                element={
                  <PermissionGuard permissions={permissions}>
                    <Page />
                  </PermissionGuard>
                }
              />
            ))}
          </Route>
        </Route>

        <Route path="*" element={<ErrorPage />} />
      </Routes>
    </Suspense>
  );
}
