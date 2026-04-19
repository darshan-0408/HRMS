import { useEffect } from 'react';
import { ApolloProvider } from './api/apollo.js';
import { updateDocumentBranding } from './utils/branding';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import client from './api/apolloClient';
import AppLayout from './components/AppLayout/AppLayout';
import Login from './pages/Login/Login';
import SetupPassword from './pages/SetupPassword/SetupPassword';
import Dashboard from './pages/Dashboard/Dashboard';
import EmployeeList from './pages/Employees/EmployeeList/EmployeeList';
import EmployeeDetail from './pages/Employees/EmployeeDetail/EmployeeDetail';
import EmployeeFormPage from './pages/Employees/EmployeeFormPage/EmployeeFormPage';
import Attendance from './pages/Attendance/Attendance';
import LeaveApplications from './pages/LeaveApplications/LeaveApplications';
import MovementRegister from './pages/MovementRegister/MovementRegister';
import Approvals from './pages/Approvals/Approvals';
import Holidays from './pages/Holidays/Holidays';
import SettingsLayout from './pages/Settings/SettingsLayout/SettingsLayout';
import LeaveTypes from './pages/Settings/LeaveTypes/LeaveTypes';
import Departments from './pages/Settings/Departments/Departments';
import Designations from './pages/Settings/Designations/Designations';
import EmpCategories from './pages/Settings/EmpCategories/EmpCategories';
import EmpTypes from './pages/Settings/EmpTypes/EmpTypes';
import MovementSettings from './pages/Settings/MovementSettings/MovementSettings';
import UserManagement from './pages/Settings/Users/UserManagement';
import Personal from './pages/Settings/Personal/Personal';
import Institution from './pages/Settings/Institution/Institution';
import Stream from './pages/Settings/Stream/Stream';
import OwnerPortal from './pages/OwnerPortal/OwnerPortal';
import TenantsDashboard from './pages/SuperAdmin/TenantsDashboard/TenantsDashboard';
import Reports from './pages/Reports/Reports';
import './styles/global.css';

// Auth guard — check for token + role-based access
function PrivateRoute({ children }) {
  const token = localStorage.getItem('hrms_token');
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const location = useLocation();

  if (!token) return <Navigate to="/login" replace />;

  // Enforce password setup
  if (userData.requiresPasswordChange && location.pathname !== '/setup-password') {
    return <Navigate to="/setup-password" replace />;
  }

  // Restrict Super Admin routing to just Platform Overview
  if (userData.role === 'super-admin' && location.pathname !== '/' && location.pathname !== '/setup-password') {
    return <Navigate to="/" replace />;
  }

  const role = userData.role || 'admin';
  const path = location.pathname;

  // Member restrictions: can only access their own employee page, leave-applications, movement-register
  if (role === 'member') {
    const allowedPaths = ['/leave-applications', '/movement-register', '/setup-password'];
    const isEmployeeSelfPath = path.startsWith('/employees/') && !path.includes('/add') && !path.includes('/edit');
    const isRoot = path === '/';
    if (!allowedPaths.some(p => path.startsWith(p)) && !isEmployeeSelfPath && !isRoot) {
      return <Navigate to="/" replace />;
    }
  }

  // HOD restrictions: no settings access
  if (role === 'hod') {
    if (path.startsWith('/settings') || path === '/owner' || path === '/tenants') {
      return <Navigate to="/" replace />;
    }
    // HOD cannot add/edit employees
    if (path.includes('/employees/add') || path.includes('/edit')) {
      return <Navigate to="/employees" replace />;
    }
  }

  return children;
}

// Role-based landing page
function RoleBasedLanding() {
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const role = userData.role || 'admin';

  if (role === 'member') {
    const employeeId = userData.employeeId;
    if (employeeId) {
      return <Navigate to={`/employees/${employeeId}`} replace />;
    }
    // Fallback: show a message if no employee profile linked
    return (
      <div className="page-wrapper" style={{ padding: 24, textAlign: 'center' }}>
        <h2>Welcome!</h2>
        <p style={{ color: 'var(--text-muted)', marginTop: '12px' }}>
          Your employee profile is not yet linked. Please contact the administrator.
        </p>
      </div>
    );
  }

  // HOD, admin, owner — show Dashboard
  return <Dashboard />;
}

export default function App() {
  useEffect(() => {
    // Apply branding globally on app load
    const applyBranding = () => {
      const user = JSON.parse(localStorage.getItem('user_data') || '{}');
      const localLogo = localStorage.getItem('tenant_logo');

      const code = user?.tenant?.code;
      const logoUrl = localLogo || user?.tenant?.logoUrl;

      updateDocumentBranding(code, logoUrl);
    };

    applyBranding();

    // Re-apply if settings change
    window.addEventListener('tenant_updated', applyBranding);
    return () => window.removeEventListener('tenant_updated', applyBranding);
  }, []);

  return (
    <ApolloProvider client={client}>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />
          <Route path="/setup-password" element={
            <PrivateRoute>
              <SetupPassword />
            </PrivateRoute>
          } />

          {/* Protected */}
          <Route
            path="/"
            element={
              <PrivateRoute>
                <AppLayout />
              </PrivateRoute>
            }
          >
            <Route index element={<RoleBasedLanding />} />
            <Route path="employees" element={<EmployeeList />} />
            <Route path="employees/add" element={<EmployeeFormPage />} />
            <Route path="employees/:id/edit" element={<EmployeeFormPage />} />
            <Route path="employees/:id" element={<EmployeeDetail />} />
            <Route path="attendance" element={<Attendance />} />
            <Route path="leave-applications" element={<LeaveApplications />} />
            <Route path="movement-register" element={<MovementRegister />} />
            <Route path="approvals" element={<Approvals />} />
            <Route path="holidays" element={<Holidays />} />
            <Route path="owner" element={<OwnerPortal />} />
            <Route path="tenants" element={<TenantsDashboard />} />
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<SettingsLayout />}>
              <Route index element={<Navigate to="personal" replace />} />
              <Route path="personal" element={<Personal />} />
              <Route path="institution" element={<Institution />} />
              <Route path="stream" element={<Stream />} />
              <Route path="leave-types" element={<LeaveTypes />} />
              <Route path="departments" element={<Departments />} />
              <Route path="designations" element={<Designations />} />
              <Route path="emp-categories" element={<EmpCategories />} />
              <Route path="emp-types" element={<EmpTypes />} />
              <Route path="movement" element={<MovementSettings />} />
              <Route path="users" element={<UserManagement />} />
            </Route>
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ApolloProvider>
  );
}
