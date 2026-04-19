import mongoose from 'mongoose';
import Employee from '../../employee/Employee.model.js';
import Holiday from '../../holiday-management/Holiday.model.js';
import Department from '../../settings/department/Department.model.js';
import { buildEmployeeInfo, getLookupMaps } from './helpers.js';

export default {
  employeeRegisterReport: async (_, { departmentIds, empStatus }) => {
    const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();

    const query = { isDeleted: { $ne: true } };
    if (empStatus && empStatus !== 'all') {
      query.status = empStatus;
    } else if (!empStatus) {
      query.status = 'active';
    }
    if (departmentIds && departmentIds.length > 0) {
      query.departmentId = { $in: departmentIds };
    }

    const emps = await Employee.find(query);
    const rows = emps.map(emp => ({
      employee: buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap),
      email: emp.email,
      mobile: emp.mobile,
      doj: emp.doj,
      status: emp.status
    }));

    rows.sort((a, b) => {
      const nameA = `${a.employee.firstName} ${a.employee.lastName}`.toLowerCase();
      const nameB = `${b.employee.firstName} ${b.employee.lastName}`.toLowerCase();
      return nameA.localeCompare(nameB);
    });
    return rows;
  },

  holidayCalendarReport: async (_, { year }) => {
    const startDate = new Date(`${year}-01-01T00:00:00.000Z`);
    const endDate = new Date(`${year}-12-31T23:59:59.999Z`);
    const holidays = await Holiday.find({
      date: { $gte: startDate, $lte: endDate },
      isDeleted: { $ne: true }
    }).sort({ date: 1 });

    return holidays.map(h => ({
      id: h._id.toString(),
      name: h.name,
      date: h.date,
      type: h.type,
      status: h.status || 'Active',
      description: h.description
    }));
  },

  newJoineeReport: async (_, { fromDate, toDate, departmentIds }) => {
    const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();

    const query = {
      doj: { $gte: new Date(fromDate), $lte: new Date(toDate) },
      isDeleted: { $ne: true }
    };
    if (departmentIds && departmentIds.length > 0) {
      query.departmentId = { $in: departmentIds };
    }

    const emps = await Employee.find(query).sort({ doj: -1 });

    return emps.map(emp => ({
      employee: buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap),
      email: emp.email,
      mobile: emp.mobile,
      doj: emp.doj
    }));
  },

  departmentStrengthReport: async (_, __, { tenant_id, currentUser }) => {
    if (!tenant_id) throw new Error('Unauthorized');

    const matchStage = {
      tenant_id: new mongoose.Types.ObjectId(tenant_id),
      isDeleted: { $ne: true }
    };
    const deptQuery = { isDeleted: { $ne: true } };

    if (currentUser?.role === 'hod' && currentUser?.departmentId) {
      const deptObjId = new mongoose.Types.ObjectId(currentUser.departmentId);
      matchStage.departmentId = deptObjId;
      deptQuery._id = currentUser.departmentId;
    }

    // aggregate() bypasses the tenantPlugin middleware, so we must
    // explicitly match on tenant_id to enforce tenant isolation.
    const counts = await Employee.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: "$departmentId",
          total: { $sum: 1 },
          active: { $sum: { $cond: [{ $eq: ["$status", "active"] }, 1, 0] } },
          inactive: { $sum: { $cond: [{ $eq: ["$status", "inactive"] }, 1, 0] } }
        }
      }
    ]);

    const departments = await Department.find(deptQuery).populate('hodUserId');

    const rows = [];
    for (const d of departments) {
      const c = counts.find(x => x._id?.toString() === d._id.toString()) || { total: 0, active: 0, inactive: 0 };

      let hodName = '';
      let hodEmpId = '';
      if (d.hodUserId && d.hodUserId.employee_id) {
        const hodEmp = await Employee.findById(d.hodUserId.employee_id);
        if (hodEmp) {
          const title = hodEmp.title ? `${hodEmp.title}. ` : '';
          hodName = `${title}${hodEmp.firstName} ${hodEmp.lastName}`;
          hodEmpId = hodEmp.empId || '';
        }
      }

      rows.push({
        departmentId: d._id.toString(),
        departmentName: d.deptName,
        totalEmployees: c.total,
        activeEmployees: c.active,
        inactiveEmployees: c.inactive,
        hodName,
        hodEmpId
      });
    }

    rows.sort((a, b) => a.departmentName.localeCompare(b.departmentName));
    return rows;
  },
};
