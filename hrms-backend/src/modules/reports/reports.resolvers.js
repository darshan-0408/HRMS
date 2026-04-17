import mongoose from 'mongoose';
import Employee from '../employee/Employee.model.js';
import LeaveApplication from '../leave-management/LeaveApplication.model.js';
import LeaveBalance from '../leave-management/LeaveBalance.model.js';
import LeaveType from '../settings/leave-type/LeaveType.model.js';
import Movement from '../movement-management/Movement.model.js';
import Holiday from '../holiday-management/Holiday.model.js';
import Department from '../settings/department/Department.model.js';
import Designation from '../settings/designation/Designation.model.js';
import EmployeeCategory from '../settings/employee-category/EmployeeCategory.model.js';

/**
 * Build a reusable ReportEmployeeInfo object from a populated employee doc.
 */
function buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap) {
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

/**
 * Fetch lookup maps for designations and departments (cached per-request).
 */
async function getLookupMaps() {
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

/**
 * Get filtered employees based on departmentId, empStatus and optionally empCategoryId.
 */
async function getFilteredEmployees({ departmentId, empStatus, empCategoryId }) {
  const query = { isDeleted: { $ne: true } };

  // Employee status filter (default: active)
  if (empStatus && empStatus !== 'all') {
    query.status = empStatus;
  } else if (!empStatus) {
    query.status = 'active';
  }

  // Department filter
  if (departmentId) {
    query.departmentId = departmentId;
  }

  // Employee category filter
  if (empCategoryId) {
    query.empCategoryId = empCategoryId;
  }

  return await Employee.find(query);
}

const reportResolvers = {
  Query: {
    // ═══════════════════════════════════════════════════════════════
    // Report 1: Monthly Leave Report
    // ═══════════════════════════════════════════════════════════════
    monthlyLeaveReport: async (_, { fromDate, toDate, departmentId, leaveTypeIds, empStatus }) => {
      const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
      const employees = await getFilteredEmployees({ departmentId, empStatus });

      if (employees.length === 0) return [];

      const empIds = employees.map(e => e._id.toString());
      const empMap = {};
      for (const emp of employees) {
        empMap[emp._id.toString()] = emp;
      }

      // Get all leave types
      let leaveTypes = await LeaveType.find({ isDeleted: { $ne: true } });
      if (leaveTypeIds && leaveTypeIds.length > 0) {
        leaveTypes = leaveTypes.filter(lt => leaveTypeIds.includes(lt._id.toString()));
      }

      const leaveTypeMap = {};
      for (const lt of leaveTypes) {
        leaveTypeMap[lt._id.toString()] = lt;
      }

      // Get approved leave applications in the date range
      const from = new Date(fromDate);
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);

      const leaveApps = await LeaveApplication.find({
        employeeId: { $in: empIds },
        isDeleted: { $ne: true },
        status: 'approved',
        fromDate: { $lte: to },
        toDate: { $gte: from },
      });

      // Get leave balances
      const balances = await LeaveBalance.find({
        employeeId: { $in: empIds },
      });

      // Build balance lookup: empId -> leaveTypeId -> remaining
      const balanceLookup = {};
      for (const b of balances) {
        if (!balanceLookup[b.employeeId]) balanceLookup[b.employeeId] = {};
        balanceLookup[b.employeeId][b.leaveTypeId] = b.remaining;
      }

      // Aggregate applied days per employee per leave type within the date range
      const appliedMap = {}; // empId -> leaveTypeId -> totalDays
      for (const app of leaveApps) {
        // Count only the days that fall within the requested range
        let daysInRange = 0;
        if (app.days && app.days.length > 0) {
          for (const day of app.days) {
            const dayDate = new Date(day.date);
            if (dayDate >= from && dayDate <= to) {
              if (day.dayType === 'full') daysInRange += 1;
              else if (day.dayType === 'halfMorning' || day.dayType === 'halfAfternoon') daysInRange += 0.5;
            }
          }
        } else {
          // Fallback: use totalDays if days array not available
          daysInRange = app.totalDays;
        }

        const empKey = app.employeeId.toString();
        const ltKey = app.leaveTypeId.toString();
        if (!appliedMap[empKey]) appliedMap[empKey] = {};
        appliedMap[empKey][ltKey] = (appliedMap[empKey][ltKey] || 0) + daysInRange;
      }

      // Build result rows
      const rows = [];
      for (const empId of Object.keys(appliedMap)) {
        const emp = empMap[empId];
        if (!emp) continue;
        const empInfo = buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap);

        for (const ltId of Object.keys(appliedMap[empId])) {
          const lt = leaveTypeMap[ltId];
          if (!lt) continue; // skip if leave type filtered out

          rows.push({
            employee: empInfo,
            leaveType: lt.leaveName,
            appliedLeaves: appliedMap[empId][ltId],
            balanceLeaves: balanceLookup[empId]?.[ltId] ?? 0,
          });
        }
      }

      // Sort by employee name
      rows.sort((a, b) => {
        const nameA = `${a.employee.firstName} ${a.employee.lastName}`.toLowerCase();
        const nameB = `${b.employee.firstName} ${b.employee.lastName}`.toLowerCase();
        return nameA.localeCompare(nameB);
      });

      return rows;
    },

    // ═══════════════════════════════════════════════════════════════
    // Report 2: Daily Leave Report
    // ═══════════════════════════════════════════════════════════════
    dailyLeaveReport: async (_, { date, departmentId, empStatus }) => {
      const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
      const employees = await getFilteredEmployees({ departmentId, empStatus });

      if (employees.length === 0) return [];

      const empIds = employees.map(e => e._id.toString());
      const empMap = {};
      for (const emp of employees) {
        empMap[emp._id.toString()] = emp;
      }

      // Normalise the target date to start/end of day
      const targetDate = new Date(date);
      const dayStart = new Date(targetDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(targetDate);
      dayEnd.setHours(23, 59, 59, 999);

      // Find approved leave applications that overlap with the given date
      const leaveApps = await LeaveApplication.find({
        employeeId: { $in: empIds },
        isDeleted: { $ne: true },
        status: 'approved',
        fromDate: { $lte: dayEnd },
        toDate: { $gte: dayStart },
      });

      // Get leave types
      const leaveTypes = await LeaveType.find({ isDeleted: { $ne: true } });
      const leaveTypeMap = {};
      for (const lt of leaveTypes) {
        leaveTypeMap[lt._id.toString()] = lt;
      }

      const rows = [];
      for (const app of leaveApps) {
        // Verify days array contains this date, or fall back to date range check
        let matchesDay = false;
        if (app.days && app.days.length > 0) {
          for (const day of app.days) {
            const dDate = new Date(day.date);
            dDate.setHours(0, 0, 0, 0);
            if (dDate.getTime() === dayStart.getTime() &&
                day.dayType !== 'weekend' && day.dayType !== 'holiday') {
              matchesDay = true;
              break;
            }
          }
        } else {
          matchesDay = true; // fallback: date range overlap is sufficient
        }

        if (!matchesDay) continue;

        const emp = empMap[app.employeeId.toString()];
        if (!emp) continue;

        const lt = leaveTypeMap[app.leaveTypeId.toString()];

        rows.push({
          employee: buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap),
          leaveType: lt?.leaveName || 'Unknown',
          leaveDate: targetDate,
          reason: app.reason,
        });
      }

      rows.sort((a, b) => {
        const nameA = `${a.employee.firstName} ${a.employee.lastName}`.toLowerCase();
        const nameB = `${b.employee.firstName} ${b.employee.lastName}`.toLowerCase();
        return nameA.localeCompare(nameB);
      });

      return rows;
    },

    // ═══════════════════════════════════════════════════════════════
    // Report 3: Daily Movement Register
    // ═══════════════════════════════════════════════════════════════
    dailyMovementReport: async (_, { date, departmentId, movementStatus, empStatus }) => {
      const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
      const employees = await getFilteredEmployees({ departmentId, empStatus });

      if (employees.length === 0) return [];

      const empIds = employees.map(e => e._id);
      const empMap = {};
      for (const emp of employees) {
        empMap[emp._id.toString()] = emp;
      }

      // Build movement query
      const targetDate = new Date(date);
      const dayStart = new Date(targetDate);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(targetDate);
      dayEnd.setHours(23, 59, 59, 999);

      const mvQuery = {
        employeeId: { $in: empIds },
        movementDate: { $gte: dayStart, $lte: dayEnd },
      };

      if (movementStatus && movementStatus !== 'all') {
        mvQuery.status = movementStatus;
      }

      const movements = await Movement.find(mvQuery).sort({ startTime: 1 });

      const rows = [];
      for (const m of movements) {
        const emp = empMap[m.employeeId.toString()];
        if (!emp) continue;

        rows.push({
          employee: buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap),
          movementDate: m.movementDate,
          startTime: m.startTime,
          endTime: m.endTime,
          reason: m.reason,
          status: m.status,
        });
      }

      return rows;
    },

    // ═══════════════════════════════════════════════════════════════
    // Report 4: Monthly Movement Register
    // ═══════════════════════════════════════════════════════════════
    monthlyMovementReport: async (_, { fromDate, toDate, departmentId, movementStatus, empStatus }) => {
      const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
      const employees = await getFilteredEmployees({ departmentId, empStatus });

      if (employees.length === 0) return [];

      const empIds = employees.map(e => e._id);
      const empMap = {};
      for (const emp of employees) {
        empMap[emp._id.toString()] = emp;
      }

      const from = new Date(fromDate);
      from.setHours(0, 0, 0, 0);
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);

      const mvQuery = {
        employeeId: { $in: empIds },
        movementDate: { $gte: from, $lte: to },
      };

      if (movementStatus && movementStatus !== 'all') {
        mvQuery.status = movementStatus;
      }

      const movements = await Movement.find(mvQuery).sort({ movementDate: 1, startTime: 1 });

      const rows = [];
      for (const m of movements) {
        const emp = empMap[m.employeeId.toString()];
        if (!emp) continue;

        rows.push({
          employee: buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap),
          movementDate: m.movementDate,
          startTime: m.startTime,
          endTime: m.endTime,
          status: m.status,
          reason: m.reason,
        });
      }

      return rows;
    },

    // ═══════════════════════════════════════════════════════════════
    // Report 5: Leave Approval Report
    // ═══════════════════════════════════════════════════════════════
    leaveApprovalReport: async (_, { departmentId, leaveStatus, month, year, empCategoryId, search, empStatus }) => {
      const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
      const employees = await getFilteredEmployees({ departmentId, empStatus, empCategoryId });

      if (employees.length === 0) return [];

      let filteredEmps = employees;

      // Name search filter
      if (search && search.trim()) {
        const searchRegex = new RegExp(search.trim(), 'i');
        filteredEmps = filteredEmps.filter(emp =>
          searchRegex.test(emp.firstName) ||
          searchRegex.test(emp.lastName) ||
          searchRegex.test(emp.empId) ||
          searchRegex.test(`${emp.firstName} ${emp.lastName}`)
        );
      }

      if (filteredEmps.length === 0) return [];

      const empIds = filteredEmps.map(e => e._id.toString());
      const empMap = {};
      for (const emp of filteredEmps) {
        empMap[emp._id.toString()] = emp;
      }

      // Build leave query
      const leaveQuery = {
        employeeId: { $in: empIds },
        isDeleted: { $ne: true },
      };

      if (leaveStatus && leaveStatus !== 'all') {
        leaveQuery.status = leaveStatus;
      }

      // Month + year filter on fromDate
      if (month && year) {
        const monthStart = new Date(year, month - 1, 1);
        const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);
        leaveQuery.fromDate = { $gte: monthStart, $lte: monthEnd };
      } else if (year) {
        const yearStart = new Date(year, 0, 1);
        const yearEnd = new Date(year, 11, 31, 23, 59, 59, 999);
        leaveQuery.fromDate = { $gte: yearStart, $lte: yearEnd };
      }

      const leaveApps = await LeaveApplication.find(leaveQuery).sort({ created_at: -1 });

      // Get leave types
      const leaveTypes = await LeaveType.find({ isDeleted: { $ne: true } });
      const leaveTypeMap = {};
      for (const lt of leaveTypes) {
        leaveTypeMap[lt._id.toString()] = lt;
      }

      const rows = [];
      for (const app of leaveApps) {
        const emp = empMap[app.employeeId.toString()];
        if (!emp) continue;

        const lt = leaveTypeMap[app.leaveTypeId.toString()];

        rows.push({
          employee: buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap),
          leaveType: lt?.leaveName || 'Unknown',
          fromDate: app.fromDate,
          toDate: app.toDate,
          totalDays: app.totalDays,
          appliedOn: app.created_at,
          hodDecision: app.deptAdminDecision || 'pending',
          adminDecision: app.adminDecision || 'pending',
          status: app.status,
        });
      }

      return rows;
    },

    // ═══════════════════════════════════════════════════════════════
    // Report 6: Leave Balance Report
    // ═══════════════════════════════════════════════════════════════
    leaveBalanceReport: async (_, { departmentId, empCategoryId, leaveTypeIds, empStatus }) => {
      const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
      const employees = await getFilteredEmployees({ departmentId, empStatus, empCategoryId });

      if (employees.length === 0) return [];

      const empIds = employees.map(e => e._id.toString());
      const empMap = {};
      for (const emp of employees) {
        empMap[emp._id.toString()] = emp;
      }

      // Get leave types
      let leaveTypes = await LeaveType.find({ isDeleted: { $ne: true } });
      if (leaveTypeIds && leaveTypeIds.length > 0) {
        leaveTypes = leaveTypes.filter(lt => leaveTypeIds.includes(lt._id.toString()));
      }

      const leaveTypeMap = {};
      for (const lt of leaveTypes) {
        leaveTypeMap[lt._id.toString()] = lt;
      }
      const validLeaveTypeIds = leaveTypes.map(lt => lt._id.toString());

      // Get all balances for these employees
      const balances = await LeaveBalance.find({
        employeeId: { $in: empIds },
      });

      // Group balances by employee
      const balanceByEmp = {};
      for (const b of balances) {
        if (!validLeaveTypeIds.includes(b.leaveTypeId.toString())) continue;
        if (!balanceByEmp[b.employeeId]) balanceByEmp[b.employeeId] = [];

        const lt = leaveTypeMap[b.leaveTypeId.toString()];
        if (!lt) continue;

        balanceByEmp[b.employeeId].push({
          leaveTypeId: b.leaveTypeId,
          leaveCode: lt.leaveCode,
          leaveName: lt.leaveName,
          allotted: b.allotted,
          consumed: b.consumed,
          remaining: b.remaining,
        });
      }

      // Build rows — one per employee
      const rows = [];
      for (const emp of employees) {
        const empId = emp._id.toString();
        const empBalances = balanceByEmp[empId] || [];

        // Sort balances by leave type name for consistent column order
        empBalances.sort((a, b) => a.leaveName.localeCompare(b.leaveName));

        rows.push({
          employee: buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap),
          balances: empBalances,
        });
      }

      // Sort by employee name
      rows.sort((a, b) => {
        const nameA = `${a.employee.firstName} ${a.employee.lastName}`.toLowerCase();
        const nameB = `${b.employee.firstName} ${b.employee.lastName}`.toLowerCase();
        return nameA.localeCompare(nameB);
      });

      return rows;
    },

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

      const { departmentMap } = await getLookupMaps();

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

      // Department.find auto-scoped by tenantPlugin;
      // populate hodUserId (the actual field) → User
      const departments = await Department.find(deptQuery).populate('hodUserId');

      // Resolve HOD names: hodUserId → User → employee_id → Employee (firstName/lastName)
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
  },
};

export default reportResolvers;
