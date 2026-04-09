import mongoose from 'mongoose';
import LeaveApplication from './LeaveApplication.model.js';
import LeaveBalance from './LeaveBalance.model.js';
import Employee from '../employee/Employee.model.js';
import LeaveType from '../settings/leave-type/LeaveType.model.js';
import Department from '../settings/department/Department.model.js';
import Holiday from '../holiday-management/Holiday.model.js';
import { emitEvent } from '../event-register/emitEvent.js';

function getLocalYYYYMMDD(dateVal) {
  const d = new Date(dateVal);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const leaveResolvers = {
  Query: {
    getLeaveApplication: async (_, { id }) => {
      return await LeaveApplication.findById(id);
    },
    listLeaveApplications: async (_, { filter = {}, page = 1, limit = 10 }) => {
      let query = { isDeleted: { $ne: true } };

      // Status filter
      if (filter.status) query.status = filter.status;

      // Employee ID filter
      if (filter.employeeId) query.employeeId = filter.employeeId;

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
        
        if (query.employeeId) {
          // already has employeeId filter, intersect
          query.employeeId = { $in: matchingEmps.filter(id => id.toString() === query.employeeId) };
        } else {
          query.employeeId = { $in: matchingEmps.map(id => id.toString()) };
        }
      }

      // Department filter
      if (filter.department) {
        const dept = await Department.findOne({ deptName: filter.department });
        if (dept) {
          const deptEmpIds = await Employee.find({ departmentId: dept._id }).distinct('_id');
          const deptEmpStrIds = deptEmpIds.map(id => id.toString());

          if (query.employeeId?.$in) {
            // Intersect with existing employee filter (from search)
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
        // Find existing emp to inherited some values if needed or just use default
        const emp = await Employee.findOne({ $or: [{ _id: mongoose.isValidObjectId(employeeId) ? employeeId : null }, { empId: employeeId }] });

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
  },

  Mutation: {
    applyLeave: async (_, { input }) => {
      const { employeeId, leaveTypeId, fromDate, toDate, days, totalDays } = input;
      
      // 1. Check for overlapping leaves
      const overlap = await LeaveApplication.findOne({
        employeeId,
        status: 'approved',
        isDeleted: { $ne: true },
        $or: [
          { fromDate: { $lte: toDate }, toDate: { $gte: fromDate } }
        ]
      });
      
      if (overlap) {
        throw new Error('Leave already applied for the selected dates');
      }
      
      // 3. Validate holidays are not counted
      const holidaysInRange = await Holiday.find({
        date: { $gte: new Date(fromDate), $lte: new Date(toDate) },
        isDeleted: { $ne: true }
      });
      
      const holidayDates = new Set(holidaysInRange.map(h => getLocalYYYYMMDD(h.date)));

      // Verify that days with dayType 'holiday' actually ARE holidays
      const adjustedDays = days.map(d => {
        const dateStr = getLocalYYYYMMDD(d.date);
        if (holidayDates.has(dateStr)) {
          return { ...d, dayType: 'holiday' };
        }
        return d;
      });

      const computedTotal = adjustedDays.reduce((acc, d) => {
        if (d.dayType === 'full') return acc + 1;
        if (d.dayType === 'halfMorning' || d.dayType === 'halfAfternoon') return acc + 0.5;
        return acc; // weekend and holiday -> 0
      }, 0);

      // Check balance again with computedTotal
      const balance = await LeaveBalance.findOne({ employeeId, leaveTypeId });
      if (!balance || balance.remaining < computedTotal) {
        throw new Error('Insufficient leave balance');
      }
      
      // 4. Create application as APPROVED
      const app = new LeaveApplication({
        ...input,
        days: adjustedDays,
        totalDays: computedTotal,
        status: 'approved',
        deptAdminApproval: 'approved',
        adminApproval: 'approved'
      });
      await app.save();

      // 5. Immediate Balance Deduction
      await LeaveBalance.findOneAndUpdate(
        { employeeId, leaveTypeId },
        { $inc: { consumed: computedTotal, remaining: -computedTotal } }
      );

      // Emit leave events
      const leaveType = await LeaveType.findById(leaveTypeId);
      const leaveTypeName = leaveType?.leaveName || 'Leave';
      emitEvent({
        employeeId,
        eventType: 'leave',
        eventAction: 'leave.applied',
        tags: ['leave', 'applied', leaveTypeName.toLowerCase().replace(/\s+/g, '-')],
        title: `${leaveTypeName} Applied (${computedTotal} day${computedTotal !== 1 ? 's' : ''})`,
        description: `From ${fromDate} to ${toDate}. Auto-approved.`,
        metadata: { leaveTypeId, leaveTypeName, fromDate, toDate, totalDays: computedTotal },
        sourceCollection: 'LeaveApplication',
        sourceDocumentId: app._id,
        effectiveDate: new Date(fromDate),
      });
      emitEvent({
        employeeId,
        eventType: 'leave',
        eventAction: 'leave.approved',
        tags: ['leave', 'approved', 'balance-change', leaveTypeName.toLowerCase().replace(/\s+/g, '-')],
        title: `${leaveTypeName} Approved (${computedTotal} day${computedTotal !== 1 ? 's' : ''})`,
        description: `Balance deducted: ${computedTotal} days`,
        metadata: { leaveTypeId, totalDays: computedTotal, balanceAfter: balance.remaining - computedTotal },
        sourceCollection: 'LeaveApplication',
        sourceDocumentId: app._id,
        effectiveDate: new Date(fromDate),
      });

      return app;
    },

    updateLeave: async (_, { input }) => {
      const { id, fromDate, toDate, days, totalDays } = input;
      const app = await LeaveApplication.findById(id);
      if (!app) throw new Error('Leave application not found');
      if (app.status === 'cancelled' || app.status === 'rejected') {
        throw new Error('Only active leaves can be updated');
      }
      
      const oldDays = app.totalDays;
      const sameType = true; // For now assuming same leave type.

      // Validate holidays
      const holidaysInRange = await Holiday.find({
        date: { $gte: new Date(fromDate), $lte: new Date(toDate) },
        isDeleted: { $ne: true }
      });
      const holidayDates = new Set(holidaysInRange.map(h => getLocalYYYYMMDD(h.date)));
      
      const adjustedDays = days.map(d => {
        const dateStr = getLocalYYYYMMDD(d.date);
        if (holidayDates.has(dateStr)) return { ...d, dayType: 'holiday' };
        return d;
      });
      
      const computedTotal = adjustedDays.reduce((acc, d) => {
        if (d.dayType === 'full') return acc + 1;
        if (d.dayType === 'halfMorning' || d.dayType === 'halfAfternoon') return acc + 0.5;
        return acc;
      }, 0);

      // Validation logic: check if remaining + old > new
      const balance = await LeaveBalance.findOne({ employeeId: app.employeeId, leaveTypeId: app.leaveTypeId });
      if (!balance || (balance.remaining + oldDays) < computedTotal) {
        throw new Error('Insufficient leave balance for this update');
      }
      
      // Update app
      Object.assign(app, { fromDate, toDate, days: adjustedDays, totalDays: computedTotal });
      await app.save();

      // Adjust balance: restore old, deduct new
      await LeaveBalance.findOneAndUpdate(
        { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId },
        { $inc: { consumed: computedTotal - oldDays, remaining: oldDays - computedTotal } }
      );

      // Emit update event
      emitEvent({
        employeeId: app.employeeId,
        eventType: 'leave',
        eventAction: 'leave.updated',
        tags: ['leave', 'updated', 'balance-change'],
        title: `Leave Updated (${oldDays} → ${computedTotal} days)`,
        description: `Date range changed. Balance adjusted by ${computedTotal - oldDays} days.`,
        metadata: { oldDays, newDays: computedTotal, fromDate, toDate, balanceAdjustment: computedTotal - oldDays },
        sourceCollection: 'LeaveApplication',
        sourceDocumentId: app._id,
        effectiveDate: new Date(fromDate),
      });

      return app;
    },

    cancelLeave: async (_, { id }) => {
      const app = await LeaveApplication.findById(id);
      if (!app) throw new Error('Leave application not found');
      if (app.status === 'cancelled') throw new Error('Leave already cancelled');
      
      const oldStatus = app.status;
      app.status = 'cancelled';
      await app.save();

      // If it was approved, restore the balance
      if (oldStatus === 'approved') {
        await LeaveBalance.findOneAndUpdate(
          { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId },
          { $inc: { consumed: -app.totalDays, remaining: app.totalDays } }
        );
      }

      // Emit cancel event
      emitEvent({
        employeeId: app.employeeId,
        eventType: 'leave',
        eventAction: 'leave.cancelled',
        tags: ['leave', 'cancelled', ...(oldStatus === 'approved' ? ['balance-change'] : [])],
        title: `Leave Cancelled (${app.totalDays} day${app.totalDays !== 1 ? 's' : ''})`,
        description: oldStatus === 'approved' ? `Balance restored: ${app.totalDays} days` : 'Cancelled before approval',
        metadata: { totalDays: app.totalDays, previousStatus: oldStatus, balanceRestored: oldStatus === 'approved' },
        sourceCollection: 'LeaveApplication',
        sourceDocumentId: app._id,
        effectiveDate: app.fromDate,
      });

      return app;
    },

    updateLeaveStatus: async (_, { id, status, role }) => {
      const app = await LeaveApplication.findById(id);
      if (!app) throw new Error('Leave application not found');
      
      if (role === 'deptAdmin') {
        app.deptAdminApproval = status;
      } else if (role === 'admin') {
        app.adminApproval = status;
      }
      
      // If both approved, set overall status to approved and deduct balance
      if (app.deptAdminApproval === 'approved' && app.adminApproval === 'approved') {
        if (app.status !== 'approved') {
          app.status = 'approved';
          // Deduct from balance
          await LeaveBalance.findOneAndUpdate(
            { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId },
            { $inc: { consumed: app.totalDays, remaining: -app.totalDays } }
          );
        }
      } else if (app.deptAdminApproval === 'rejected' || app.adminApproval === 'rejected') {
        app.status = 'rejected';
      }
      
      await app.save();

      // Emit status change event
      const action = app.status === 'approved' ? 'leave.approved' : app.status === 'rejected' ? 'leave.rejected' : `leave.status_${app.status}`;
      const tags = ['leave', app.status];
      if (app.status === 'approved') tags.push('balance-change');
      emitEvent({
        employeeId: app.employeeId,
        eventType: 'leave',
        eventAction: action,
        tags,
        title: `Leave ${app.status.charAt(0).toUpperCase() + app.status.slice(1)} (${app.totalDays} days)`,
        description: `${role} ${status}. Overall status: ${app.status}`,
        metadata: { role, roleDecision: status, overallStatus: app.status, totalDays: app.totalDays },
        sourceCollection: 'LeaveApplication',
        sourceDocumentId: app._id,
        effectiveDate: app.fromDate,
      });

      return app;
    },

    setLeaveBalance: async (_, { employeeId, leaveTypeId, allotted }) => {
      const oldBalance = await LeaveBalance.findOne({ employeeId, leaveTypeId });
      const oldAllotted = oldBalance?.allotted || 0;

      const result = await LeaveBalance.findOneAndUpdate(
        { employeeId, leaveTypeId },
        { allotted, remaining: allotted, consumed: 0 },
        { upsert: true, new: true }
      );

      emitEvent({
        employeeId,
        eventType: 'balance',
        eventAction: 'balance.manual_adjustment',
        tags: ['balance', 'manual-adjustment'],
        title: `Leave Balance Adjusted (${oldAllotted} → ${allotted})`,
        description: `Manual balance reset. Consumed reset to 0.`,
        metadata: { leaveTypeId, oldAllotted, newAllotted: allotted },
        sourceCollection: 'LeaveBalance',
        sourceDocumentId: result._id,
      });

      return result;
    }
  },

  LeaveApplication: {
    employee: async (app) => {
      if (!app.employeeId) return null;
      if (mongoose.isValidObjectId(app.employeeId)) {
        return await Employee.findById(app.employeeId);
      }
      return await Employee.findOne({ empId: app.employeeId });
    },
    leaveType: async (app) => await LeaveType.findById(app.leaveTypeId),
  },

  LeaveBalance: {
    leaveType: async (bal) => await LeaveType.findById(bal.leaveTypeId),
  }
};

export default leaveResolvers;
