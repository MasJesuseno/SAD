import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BrandingProvider } from './context/BrandingContext';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { DonorsPage } from './pages/DonorsPage';
import { ProspectsPage } from './pages/ProspectsPage';
import { DonationsPage } from './pages/DonationsPage';
import { BankMutationsPage } from './pages/BankMutationsPage';
import { CashDepositsPage } from './pages/CashDepositsPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { CountersPage } from './pages/CountersPage';
import { BranchesPage } from './pages/BranchesPage';
import { DirectoratesPage } from './pages/DirectoratesPage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { PositionsPage } from './pages/PositionsPage';
import { LevelsPage } from './pages/LevelsPage';
import { UsersRolesPage } from './pages/UsersRolesPage';
import { RolesPage } from './pages/RolesPage';
import { OrganizationSettingsPage } from './pages/OrganizationSettingsPage';
import { EmailSettingsPage } from './pages/EmailSettingsPage';
import { EmailReportsPage } from './pages/EmailReportsPage';
import { RfmAnalysisPage } from './pages/RfmAnalysisPage';
import { FundTypesPage } from './pages/FundTypesPage';
import { CampaignsPage } from './pages/CampaignsPage';
import { BankAccountsPage } from './pages/BankAccountsPage';
import { PaymentChannelsPage } from './pages/PaymentChannelsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { MyProfilePage } from './pages/MyProfilePage';
import { FamilyPage } from './pages/FamilyPage';
import { WelcomePage } from './pages/WelcomePage';
import { AttendancePage } from './pages/AttendancePage';
import { AttendanceRecordsPage } from './pages/AttendanceRecordsPage';
import { AttendanceApprovalPage } from './pages/AttendanceApprovalPage';
import { AttendanceRecapPage } from './pages/AttendanceRecapPage';
import { LeavePage } from './pages/LeavePage';
import { LeaveApprovalPage } from './pages/LeaveApprovalPage';

function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Memuat sesi...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function RequirePermission({ perm, children }: { perm: string; children: React.ReactNode }) {
  const { hasPermission } = useAuth();
  if (!hasPermission(perm)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function HomeRoute() {
  const { hasPermission } = useAuth();
  if (!hasPermission('dashboard.view')) {
    if (hasPermission('attendance.self')) return <Navigate to="/attendance" replace />;
    return <Navigate to="/my-profile" replace />;
  }
  return <DashboardPage />;
}

export default function App() {
  return (
    <BrandingProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/"
              element={
                <Protected>
                  <Layout />
                </Protected>
              }
            >
              <Route index element={<HomeRoute />} />
              <Route path="welcome" element={<WelcomePage />} />
              <Route path="my-profile" element={<MyProfilePage />} />
              <Route path="family" element={<FamilyPage />} />
              <Route path="donors" element={<DonorsPage />} />
              <Route path="prospects" element={<ProspectsPage />} />
              <Route path="donations" element={<DonationsPage />} />
              <Route
                path="email-reports"
                element={
                  <RequirePermission perm="email_reports.view">
                    <EmailReportsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="rfm"
                element={
                  <RequirePermission perm="rfm.view">
                    <RfmAnalysisPage />
                  </RequirePermission>
                }
              />
              <Route path="mutations" element={<BankMutationsPage />} />
              <Route path="deposits" element={<CashDepositsPage />} />
              <Route path="employees" element={<EmployeesPage />} />
              <Route path="attendance" element={<AttendancePage />} />
              <Route path="leave" element={<LeavePage />} />
              <Route
                path="leave/approvals"
                element={
                  <RequirePermission perm="attendance.approve">
                    <LeaveApprovalPage />
                  </RequirePermission>
                }
              />
              <Route
                path="attendance/records"
                element={
                  <RequirePermission perm="attendance.view">
                    <AttendanceRecordsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="attendance/recap"
                element={
                  <RequirePermission perm="attendance.report">
                    <AttendanceRecapPage />
                  </RequirePermission>
                }
              />
              <Route
                path="attendance/approvals"
                element={
                  <RequirePermission perm="attendance.approve">
                    <AttendanceApprovalPage />
                  </RequirePermission>
                }
              />
              <Route path="sdm/branches" element={<BranchesPage />} />
              <Route path="sdm/directorates" element={<DirectoratesPage />} />
              <Route path="sdm/departments" element={<DepartmentsPage />} />
              <Route path="sdm/positions" element={<PositionsPage />} />
              <Route path="sdm/levels" element={<LevelsPage />} />
              <Route path="organization" element={<Navigate to="/masters/counters" replace />} />
              <Route
                path="users"
                element={
                  <RequirePermission perm="users.view">
                    <UsersRolesPage />
                  </RequirePermission>
                }
              />
              <Route
                path="roles"
                element={
                  <RequirePermission perm="users.manage">
                    <RolesPage />
                  </RequirePermission>
                }
              />
              <Route
                path="settings/organization"
                element={
                  <RequirePermission perm="system.settings">
                    <OrganizationSettingsPage />
                  </RequirePermission>
                }
              />
              <Route
                path="settings/email"
                element={
                  <RequirePermission perm="system.settings">
                    <EmailSettingsPage />
                  </RequirePermission>
                }
              />
              <Route path="masters" element={<Navigate to="/masters/fund-types" replace />} />
              <Route path="masters/fund-types" element={<FundTypesPage />} />
              <Route path="masters/campaigns" element={<CampaignsPage />} />
              <Route path="masters/bank-accounts" element={<BankAccountsPage />} />
              <Route path="masters/payment-channels" element={<PaymentChannelsPage />} />
              <Route path="masters/counters" element={<CountersPage />} />
              <Route
                path="audit-logs"
                element={
                  <RequirePermission perm="audit.view">
                    <AuditLogsPage />
                  </RequirePermission>
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </BrandingProvider>
  );
}
