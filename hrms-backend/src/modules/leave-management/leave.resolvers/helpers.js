import Employee from '../../employee/Employee.model.js';

export function getLocalYYYYMMDD(dateVal) {
  const d = new Date(dateVal);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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

export function formatLeaveDays(days) {
  const dayLabels = {
    full: 'Full Day',
    halfMorning: 'Half Day Morning',
    halfAfternoon: 'Half Day Afternoon'
  };
  return days
    .filter(d => dayLabels[d.dayType])
    .map(d => `${getLocalYYYYMMDD(d.date)} (${dayLabels[d.dayType]})`)
    .join(', ');
}
