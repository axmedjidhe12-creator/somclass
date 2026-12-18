import { Route, Routes } from "react-router-dom";
import RequireAuth from "@/features/auth/components/RequireAuth";
import RequireGuest from "@/features/auth/components/RequireGuest";
import PermissionGuard from "@/features/auth/components/PermissionGuard";
import ChangePasswordPage from "@/features/auth/pages/ChangePasswordPage";
import LoginPage from "@/features/auth/pages/LoginPage";
import LandingPage from "@/features/landing/pages/LandingPage";
import AboutPage from "@/features/landing/pages/AboutPage";
import ContactPage from "@/features/landing/pages/ContactPage";
import PrivacyPage from "@/features/landing/pages/PrivacyPage";
import TermsPage from "@/features/landing/pages/TermsPage";
import DashboardPage from "@/features/dashboard/pages/DashboardPage";
import UsersPage from "@/features/users/pages/UsersPage";
import AddUserPage from "@/features/users/pages/AddUserPage";
import EditUserPage from "@/features/users/pages/EditUserPage";
import UserDetailPage from "@/features/users/pages/UserDetailPage";
import RolesPage from "@/features/roles/pages/RolesPage";
import AddRolePage from "@/features/roles/pages/AddRolePage";
import EditRolePage from "@/features/roles/pages/EditRolePage";
import RoleDetailPage from "@/features/roles/pages/RoleDetailPage";
import PermissionsPage from "@/features/permissions/pages/PermissionsPage";
import CompaniesPage from "@/features/companies/pages/CompaniesPage";
import AddCompanyPage from "@/features/companies/pages/AddCompanyPage";
import EditCompanyPage from "@/features/companies/pages/EditCompanyPage";
import CompanyDetailPage from "@/features/companies/pages/CompanyDetailPage";
import ClientsPage from "@/features/clients/pages/ClientsPage";
import AddClientPage from "@/features/clients/pages/AddClientPage";
import EditClientPage from "@/features/clients/pages/EditClientPage";
import ClientDetailPage from "@/features/clients/pages/ClientDetailPage";
import GeneralSettingsPage from "@/features/settings/pages/GeneralSettingsPage";
import ProfilePage from "@/features/profile/pages/ProfilePage";
import ErrorPage from "@/features/common/pages/ErrorPage";
import AppLayout from "@/components/layout/AppLayout";

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />

      <Route element={<RequireGuest />}>
        <Route path="/auth/login" element={<LoginPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route path="/auth/change-password" element={<ChangePasswordPage />} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={
            <PermissionGuard permissions={["Public Access"]} silent>
              <DashboardPage />
            </PermissionGuard>
          } />
          <Route
            path="/users"
            element={
              <PermissionGuard permissions={["View Users"]}>
                <UsersPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/users/add"
            element={
              <PermissionGuard permissions={["Add Users"]}>
                <AddUserPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/users/detail"
            element={
              <PermissionGuard permissions={["View Users"]}>
                <UserDetailPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/users/edit"
            element={
              <PermissionGuard permissions={["Edit Users"]}>
                <EditUserPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/roles"
            element={
              <PermissionGuard permissions={["View Role"]}>
                <RolesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/roles/add"
            element={
              <PermissionGuard permissions={["Add Role"]}>
                <AddRolePage />
              </PermissionGuard>
            }
          />
          <Route
            path="/roles/detail"
            element={
              <PermissionGuard permissions={["View Role"]}>
                <RoleDetailPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/roles/edit"
            element={
              <PermissionGuard permissions={["Edit Role"]}>
                <EditRolePage />
              </PermissionGuard>
            }
          />
          <Route
            path="/permissions"
            element={
              <PermissionGuard permissions={["View Role"]}>
                <PermissionsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/companies"
            element={
              <PermissionGuard
                permissions={["Preferences", "Manage Companies"]}
              >
                <CompaniesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/companies/add"
            element={
              <PermissionGuard
                permissions={["Preferences", "Manage Companies"]}
              >
                <AddCompanyPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/companies/detail"
            element={
              <PermissionGuard
                permissions={["Preferences", "Manage Companies"]}
              >
                <CompanyDetailPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/companies/edit"
            element={
              <PermissionGuard
                permissions={["Preferences", "Manage Companies"]}
              >
                <EditCompanyPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/clients"
            element={
              <PermissionGuard
                permissions={["Manage Clients"]}
              >
                <ClientsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/clients/add"
            element={
              <PermissionGuard permissions={["Manage Clients"]}>
                <AddClientPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/clients/detail"
            element={
              <PermissionGuard
                permissions={["Manage Clients"]}
              >
                <ClientDetailPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/clients/edit"
            element={
              <PermissionGuard permissions={["Manage Clients"]}>
                <EditClientPage />
              </PermissionGuard>
            }
          />
          <Route
            path="/profile"
            element={
              <PermissionGuard permissions={["View Profile"]} silent>
                <ProfilePage />
              </PermissionGuard>
            }
          />
          <Route
            path="/settings/general"
            element={
              <PermissionGuard permissions={["Preferences"]}>
                <GeneralSettingsPage />
              </PermissionGuard>
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<ErrorPage />} />
    </Routes>
  );
}
