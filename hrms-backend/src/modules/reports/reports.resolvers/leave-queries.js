import LeaveApplication from '../../leave-management/LeaveApplication.model.js';
import LeaveBalance from '../../leave-management/LeaveBalance.model.js';
import LeaveType from '../../settings/leave-type/LeaveType.model.js';
import { buildEmployeeInfo, getLookupMaps, getFilteredEmployees } from './helpers.js';

export default {
  monthlyLeaveReport: async (_, { fromDate, toDate, departmentId, leaveTypeIds, empStatus }) => {
    const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
    const employees = await getFilteredEmployees({ departmentId, empStatus });

    if (employees.length === 0) return [];

    const empIds = employees.map(e => e._id.toString());
    const empMap = {};
    for (const emp of employees) {
      empMap[emp._id.toString()] = emp;
    }

    let leaveTypes = await LeaveType.find({ isDeleted: { $ne: true } });
    if (leaveTypeIds && leaveTypeIds.length > 0) {
      leaveTypes = leaveTypes.filter(lt => leaveTypeIds.includes(lt._id.toString()));
    }

    const leaveTypeMap = {};
    for (const lt of leaveTypes) {
      leaveTypeMap[lt._id.toString()] = lt;
    }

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

    const balances = await LeaveBalance.find({
      employeeId: { $in: empIds },
    });

    const balanceLookup = {};
    for (const b of balances) {
      if (!balanceLookup[b.employeeId]) balanceLookup[b.employeeId] = {};
      balanceLookup[b.employeeId][b.leaveTypeId] = b.remaining;
    }

    const appliedMap = {};
    for (const app of leaveApps) {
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
        daysInRange = app.totalDays;
      }

      const empKey = app.employeeId.toString();
      const ltKey = app.leaveTypeId.toString();
      if (!appliedMap[empKey]) appliedMap[empKey] = {};
      appliedMap[empKey][ltKey] = (appliedMap[empKey][ltKey] || 0) + daysInRange;
    }

    const rows = [];
    for (const empId of Object.keys(appliedMap)) {
      const emp = empMap[empId];
      if (!emp) continue;
      const empInfo = buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap);

      for (const ltId of Object.keys(appliedMap[empId])) {
        const lt = leaveTypeMap[ltId];
        if (!lt) continue;

        rows.push({
          employee: empInfo,
          leaveType: lt.leaveName,
          appliedLeaves: appliedMap[empId][ltId],
          balanceLeaves: balanceLookup[empId]?.[ltId] ?? 0,
        });
      }
    }

    rows.sort((a, b) => {
      const nameA = `${a.employee.firstName} ${a.employee.lastName}`.toLowerCase();
      const nameB = `${b.employee.firstName} ${b.employee.lastName}`.toLowerCase();
      return nameA.localeCompare(nameB);
    });

    return rows;
  },

  dailyLeaveReport: async (_, { date, departmentId, empStatus }) => {
    const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
    const employees = await getFilteredEmployees({ departmentId, empStatus });

    if (employees.length === 0) return [];

    const empIds = employees.map(e => e._id.toString());
    const empMap = {};
    for (const emp of employees) {
      empMap[emp._id.toString()] = emp;
    }

    const targetDate = new Date(date);
    const dayStart = new Date(targetDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(targetDate);
    dayEnd.setHours(23, 59, 59, 999);

    const leaveApps = await LeaveApplication.find({
      employeeId: { $in: empIds },
      isDeleted: { $ne: true },
      status: 'approved',
      fromDate: { $lte: dayEnd },
      toDate: { $gte: dayStart },
    });

    const leaveTypes = await LeaveType.find({ isDeleted: { $ne: true } });
    const leaveTypeMap = {};
    for (const lt of leaveTypes) {
      leaveTypeMap[lt._id.toString()] = lt;
    }

    const rows = [];
    for (const app of leaveApps) {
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
        matchesDay = true;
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

  leaveApprovalReport: async (_, { departmentId, leaveStatus, month, year, empCategoryId, search, empStatus }) => {
    const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
    const employees = await getFilteredEmployees({ departmentId, empStatus, empCategoryId });

    if (employees.length === 0) return [];

    let filteredEmps = employees;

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

    const leaveQuery = {
      employeeId: { $in: empIds },
      isDeleted: { $ne: true },
    };

    if (leaveStatus && leaveStatus !== 'all') {
      leaveQuery.status = leaveStatus;
    }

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

  leaveBalanceReport: async (_, { departmentId, empCategoryId, leaveTypeIds, empStatus }) => {
    const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
    const employees = await getFilteredEmployees({ departmentId, empStatus, empCategoryId });

    if (employees.length === 0) return [];

    const empIds = employees.map(e => e._id.toString());
    const empMap = {};
    for (const emp of employees) {
      empMap[emp._id.toString()] = emp;
    }

    let leaveTypes = await LeaveType.find({ isDeleted: { $ne: true } });
    if (leaveTypeIds && leaveTypeIds.length > 0) {
      leaveTypes = leaveTypes.filter(lt => leaveTypeIds.includes(lt._id.toString()));
    }

    const leaveTypeMap = {};
    for (const lt of leaveTypes) {
      leaveTypeMap[lt._id.toString()] = lt;
    }
    const validLeaveTypeIds = leaveTypes.map(lt => lt._id.toString());

    const balances = await LeaveBalance.find({
      employeeId: { $in: empIds },
    });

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

    const rows = [];
    for (const emp of employees) {
      const empId = emp._id.toString();
      const empBalances = balanceByEmp[empId] || [];

      empBalances.sort((a, b) => a.leaveName.localeCompare(b.leaveName));

      rows.push({
        employee: buildEmployeeInfo(emp, designationMap, departmentMap, deptShortNameMap),
        balances: empBalances,
      });
    }

    rows.sort((a, b) => {
      const nameA = `${a.employee.firstName} ${a.employee.lastName}`.toLowerCase();
      const nameB = `${b.employee.firstName} ${b.employee.lastName}`.toLowerCase();
      return nameA.localeCompare(nameB);
    });

    return rows;
  },
};
