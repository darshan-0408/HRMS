/**
 * Central hook for accessing the current user's role & identity.
 * Reads from localStorage (set at login).
 */
export const ROLES = {
  SUPER_ADMIN: 'super-admin',
  OWNER: 'owner',
  ADMIN: 'admin',
  HOD: 'hod',
  MEMBER: 'member',
};

export const ROLE_LABELS = {
  'super-admin': 'Platform Owner',
  'owner': 'Tenant Owner',
  'admin': 'College Admin',
  'hod': 'Head of Department',
  'member': 'Employee',
};

export function useCurrentUser() {
  const userData = JSON.parse(localStorage.getItem('user_data') || '{}');
  const role = userData.role || 'admin';

  return {
    userId: userData._id,
    displayName: userData.email?.split('@')[0] || 'User',
    email: userData.email,
    role,
    employeeId: userData.employeeId || null,
    departmentId: userData.departmentId || null,
    requiresPasswordChange: userData.requiresPasswordChange || false,
    tenantId: userData.tenant_id,
    tenant: userData.tenant,
    displayRole: ROLE_LABELS[role] || 'Employee',

    // Role check helpers
    isSuperAdmin: role === ROLES.SUPER_ADMIN,
    isOwner: role === ROLES.OWNER,
    isAdmin: role === ROLES.ADMIN,
    isHOD: role === ROLES.HOD,
    isMember: role === ROLES.MEMBER,

    // Permission helpers
    canAccessDashboard: ['super-admin', 'owner', 'admin', 'hod'].includes(role),
    canAccessEmployeeList: ['owner', 'admin', 'hod'].includes(role),
    canAccessApprovals: ['owner', 'admin', 'hod'].includes(role),
    canAccessSettings: ['owner', 'admin'].includes(role),
    canManageEmployees: ['owner', 'admin'].includes(role),  // add/edit/relieve
    canApproveAsHOD: role === 'hod',
    canApproveAsAdmin: ['admin', 'owner'].includes(role),
  };
}
