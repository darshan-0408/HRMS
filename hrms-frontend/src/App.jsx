import { ApolloProvider } from './api/apollo.js';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import client from './api/apolloClient';
import AppLayout from './components/AppLayout';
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
import Holidays from './pages/Holidays';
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
import './styles/global.css';

// Auth guard — check for token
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

  return children;
}

export default function App() {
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
            <Route index element={<Dashboard />} />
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
