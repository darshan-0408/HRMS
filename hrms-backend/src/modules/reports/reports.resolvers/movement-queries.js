import Movement from '../../movement-management/Movement.model.js';
import { buildEmployeeInfo, getLookupMaps, getFilteredEmployees } from './helpers.js';

export default {
  dailyMovementReport: async (_, { date, departmentId, movementStatus, empStatus }) => {
    const { designationMap, departmentMap, deptShortNameMap } = await getLookupMaps();
    const employees = await getFilteredEmployees({ departmentId, empStatus });

    if (employees.length === 0) return [];

    const empIds = employees.map(e => e._id);
    const empMap = {};
    for (const emp of employees) {
      empMap[emp._id.toString()] = emp;
    }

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
};
