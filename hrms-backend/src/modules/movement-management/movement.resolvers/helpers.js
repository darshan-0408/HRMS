import Employee from '../../employee/Employee.model.js';

export function timeToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

export async function getActorName(currentUser) {
  if (!currentUser) return 'System';

  let roleDisplay = '';
  if (currentUser.role) {
    const r = currentUser.role;
    if (r === 'super-admin') roleDisplay = ' (Super Admin)';
    else if (r === 'hod') roleDisplay = ' (HOD)';
    else if (r === 'admin') roleDisplay = ' (Admin)';
    else if (r === 'owner') roleDisplay = ' (Owner)';
    else if (r !== 'member') roleDisplay = ` (${r.charAt(0).toUpperCase() + r.slice(1)})`;
  }

  if (currentUser.employee_id) {
    const emp = await Employee.findById(currentUser.employee_id);
    if (emp) {
      const title = emp.title ? `${emp.title}. ` : '';
      return `${title}${emp.firstName} ${emp.lastName}${roleDisplay}`.trim();
    }
  }
  return `Administrator${roleDisplay}`;
}

export async function getEmployeeName(employeeId) {
  if (!employeeId) return 'Employee';
  const emp = await Employee.findById(employeeId);
  if (emp) {
    const title = emp.title ? `${emp.title}. ` : '';
    return `${title}${emp.firstName} ${emp.lastName}`.trim();
  }
  return 'Employee';
}

export function formatMovementResult(obj) {
  return {
    _id: obj._id,
    empId: obj.employeeId?.empId,
    empName: obj.employeeId ? `${obj.employeeId.firstName} ${obj.employeeId.lastName}` : 'Unknown',
    department: obj.employeeId?.departmentId?.deptName || 'Unknown',
    movementDate: obj.movementDate.toISOString().split('T')[0],
    movementTime: `${obj.startTime} - ${obj.endTime}`,
    startTime: obj.startTime,
    endTime: obj.endTime,
    reason: obj.reason,
    status: obj.status,
    hodApproval: obj.hodApproval || 'pending',
    adminApproval: obj.adminApproval || 'pending',
    hodDecision: obj.hodDecision || 'pending',
    adminDecision: obj.adminDecision || 'pending',
    hodRemarks: obj.hodRemarks,
    adminRemarks: obj.adminRemarks,
    reqDate: obj.createdAt.toISOString().split('T')[0],
  };
}
