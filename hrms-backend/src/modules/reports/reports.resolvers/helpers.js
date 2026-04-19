import Employee from '../../employee/Employee.model.js';
import Department from '../../settings/department/Department.model.js';
import Designation from '../../settings/designation/Designation.model.js';

export function buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap) {
  return {
    empId: emp.empId,
    title: emp.title || '',
    firstName: emp.firstName,
    lastName: emp.lastName,
    designation: designationMap?.[emp.designationId?.toString()] || '',
    department: departmentMap?.[emp.departmentId?.toString()] || '',
    departmentShortName: deptShortNameMap?.[emp.departmentId?.toString()] || '',
    departmentId: emp.departmentId?.toString() || null,
  };
}

export async function getLookupMaps() {
  const [designations, departments] = await Promise.all([
    Designation.find({ isDeleted: { $ne: true } }),
    Department.find({ isDeleted: { $ne: true } }),
  ]);

  const designationMap = {};
  for (const d of designations) {
    designationMap[d._id.toString()] = d.name;
  }

  const departmentMap = {};
  const deptShortNameMap = {};
  for (const d of departments) {
    departmentMap[d._id.toString()] = d.deptName;
    deptShortNameMap[d._id.toString()] = d.shortName || d.deptName;
  }

  return { designationMap, departmentMap, deptShortNameMap };
}

export async function getFilteredEmployees({ departmentId, empStatus, empCategoryId }) {
  const query = { isDeleted: { $ne: true } };

  if (empStatus && empStatus !== 'all') {
    query.status = empStatus;
  } else if (!empStatus) {
    query.status = 'active';
  }

  if (departmentId) {
    query.departmentId = departmentId;
  }

  if (empCategoryId) {
    query.empCategoryId = empCategoryId;
  }

  return await Employee.find(query);
}
