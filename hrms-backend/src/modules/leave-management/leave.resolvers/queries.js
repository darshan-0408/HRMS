import LeaveApplication from '../LeaveApplication.model.js';
import LeaveBalance from '../LeaveBalance.model.js';
import Employee from '../../employee/Employee.model.js';
import LeaveType from '../../settings/leave-type/LeaveType.model.js';
import Department from '../../settings/department/Department.model.js';

export default {
  getLeaveApplication: async (_, { id }) => {
    return await LeaveApplication.findById(id);
  },
  listLeaveApplications: async (_, { filter = {}, page = 1, limit = 10 }, { currentUser }) => {
    let query = { isDeleted: { $ne: true } };

    // RBAC: member sees only their own leaves
    if (currentUser?.role === 'member' && currentUser?.employee_id) {
      query.employeeId = currentUser.employee_id.toString();
    }

    // RBAC: HOD sees only their department's leaves
    if (currentUser?.role === 'hod' && currentUser?.departmentId) {
      const deptEmpIds = await Employee.find({
        departmentId: currentUser.departmentId,
        isDeleted: false
      }).distinct('_id');
      const deptEmpStrIds = deptEmpIds.map(id => id.toString());
      query.employeeId = { $in: deptEmpStrIds };
    }

    // Status filter
    if (filter.status) query.status = filter.status;

    // Employee ID filter (only if not already overridden by RBAC)
    if (filter.employeeId && !currentUser?.role?.match(/^(member)$/)) {
      if (query.employeeId?.$in) {
        // HOD: intersect with existing dept filter
        if (query.employeeId.$in.includes(filter.employeeId)) {
          query.employeeId = filter.employeeId;
        } else {
          return { employees: [], total: 0, page, totalPages: 0 };
        }
      } else if (typeof query.employeeId !== 'string') {
        query.employeeId = filter.employeeId;
      }
    }

    // Fix month regex filter for Date fields
    if (filter.fromDate && typeof filter.fromDate === 'object' && filter.fromDate.$regex) {
      const monthStr = filter.fromDate.$regex.replace('^', ''); // "2026-03"
      const start = new Date(`${monthStr}-01`);
      const end = new Date(start);
      end.setMonth(start.getMonth() + 1);
      query.fromDate = { $gte: start, $lt: end };
    }

    // Search filter - find employees matching search term
    if (filter.search) {
      const searchRegex = new RegExp(filter.search, 'i');
      const matchingEmps = await Employee.find({
        $or: [
          { firstName: searchRegex },
          { lastName: searchRegex },
          { empId: searchRegex }
        ]
      }).distinct('_id');

      const matchingEmpStrs = matchingEmps.map(id => id.toString());

      if (query.employeeId?.$in) {
        // Intersect with HOD dept filter
        const existingSet = new Set(query.employeeId.$in.map(id => id.toString()));
        query.employeeId = { $in: matchingEmpStrs.filter(id => existingSet.has(id)) };
      } else if (typeof query.employeeId === 'string') {
        // Member: already scoped, check if match
        if (!matchingEmpStrs.includes(query.employeeId)) {
          return { employees: [], total: 0, page, totalPages: 0 };
        }
      } else {
        query.employeeId = { $in: matchingEmpStrs };
      }
    }

    // Department filter
    if (filter.department) {
      const dept = await Department.findOne({ deptName: filter.department });
      if (dept) {
        const deptEmpIds = await Employee.find({ departmentId: dept._id }).distinct('_id');
        const deptEmpStrIds = deptEmpIds.map(id => id.toString());

        if (query.employeeId?.$in) {
          // Intersect with existing employee filter (from search or HOD)
          const existingSet = new Set(query.employeeId.$in.map(id => id.toString()));
          query.employeeId = { $in: deptEmpStrIds.filter(id => existingSet.has(id)) };
        } else if (query.employeeId && typeof query.employeeId === 'string') {
          // Single employee filter - check if in department
          if (!deptEmpStrIds.includes(query.employeeId)) {
            return { employees: [], total: 0, page, totalPages: 0 };
          }
        } else {
          query.employeeId = { $in: deptEmpStrIds };
        }
      } else {
        return { employees: [], total: 0, page, totalPages: 0 };
      }
    }

    const total = await LeaveApplication.countDocuments(query);
    const items = await LeaveApplication.find(query)
      .sort({ fromDate: -1 })
      .skip((page - 1) * limit)
      .limit(limit);

    return {
      employees: items,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    };
  },
  getLeaveBalances: async (_, { employeeId }) => {
    // First, ensure all existing leave types have a balance record for this employee
    const leaveTypes = await LeaveType.find({ isDeleted: { $ne: true } });
    const balances = await LeaveBalance.find({ employeeId });

    const existingTypeIds = balances.map(b => b.leaveTypeId);
    const missingTypes = leaveTypes.filter(t => !existingTypeIds.includes(t._id.toString()));

    if (missingTypes.length > 0) {
      const newBalances = missingTypes.map(t => ({
        employeeId,
        leaveTypeId: t._id.toString(),
        allotted: t.maxConsecutiveDays * 2,
        consumed: 0,
        remaining: t.maxConsecutiveDays * 2
      }));
      await LeaveBalance.insertMany(newBalances);
      return await LeaveBalance.find({ employeeId });
    }

    return balances;
  },
};
