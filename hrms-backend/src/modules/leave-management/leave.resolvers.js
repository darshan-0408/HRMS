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
  },

  Mutation: {
    applyLeave: async (_, { input }, { currentUser }) => {
      const { employeeId, leaveTypeId, fromDate, toDate, days, totalDays } = input;
      const callerRole = currentUser?.role || 'admin';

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

      // Check balance
      const balance = await LeaveBalance.findOne({ employeeId, leaveTypeId });
      if (!balance || balance.remaining < computedTotal) {
        throw new Error('Insufficient leave balance');
      }

      // Determine status based on caller role
      let status, deptAdminApproval, adminApproval;

      if (callerRole === 'admin' || callerRole === 'owner') {
        // Admin/Owner applying = fully auto-approved
        status = 'approved';
        deptAdminApproval = 'approved';
        adminApproval = 'approved';
      } else if (callerRole === 'hod') {
        // HOD applying for their dept employee = HOD-approved, needs admin final approval
        status = 'pending';
        deptAdminApproval = 'approved';
        adminApproval = 'pending';
      } else {
        // Member applying = all pending
        status = 'pending';
        deptAdminApproval = 'pending';
        adminApproval = 'pending';
      }

      // 4. Create application
      const app = new LeaveApplication({
        ...input,
        days: adjustedDays,
        totalDays: computedTotal,
        status,
        deptAdminApproval,
        adminApproval,
      });
      await app.save();

      // 5. Balance Deduction only if fully approved
      if (status === 'approved') {
        await LeaveBalance.findOneAndUpdate(
          { employeeId, leaveTypeId },
          { $inc: { consumed: computedTotal, remaining: -computedTotal } }
        );
      }

      // Emit leave events
      const leaveType = await LeaveType.findById(leaveTypeId);
      const leaveTypeName = leaveType?.leaveName || 'Leave';
      emitEvent({
        employeeId,
        eventType: 'leave',
        eventAction: 'leave.applied',
        tags: ['leave', 'applied', leaveTypeName.toLowerCase().replace(/\s+/g, '-')],
        title: `${leaveTypeName} Applied (${computedTotal} day${computedTotal !== 1 ? 's' : ''})`,
        description: `From ${fromDate} to ${toDate}. Status: ${status}.`,
        metadata: { leaveTypeId, leaveTypeName, fromDate, toDate, totalDays: computedTotal, callerRole },
        sourceCollection: 'LeaveApplication',
        sourceDocumentId: app._id,
        effectiveDate: new Date(fromDate),
      });
      if (status === 'approved') {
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
      }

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
      if (app.status === 'approved') {
        if (!balance || (balance.remaining + oldDays) < computedTotal) {
          throw new Error('Insufficient leave balance for this update');
        }
      }

      // Update app
      Object.assign(app, { fromDate, toDate, days: adjustedDays, totalDays: computedTotal });
      await app.save();

      // Adjust balance only if app is approved
      if (app.status === 'approved') {
        await LeaveBalance.findOneAndUpdate(
          { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId },
          { $inc: { consumed: computedTotal - oldDays, remaining: oldDays - computedTotal } }
        );
      }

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

    updateLeaveStatus: async (_, { id, status, role }, { currentUser }) => {
      if (!currentUser) throw new Error('Not authenticated');

      const app = await LeaveApplication.findById(id);
      if (!app) throw new Error('Leave application not found');

      // Server-side role validation: determine which approval field to update based on JWT role
      const userRole = currentUser.role;
      let approvalField;

      if (userRole === 'hod') {
        approvalField = 'deptAdmin';
      } else if (userRole === 'admin' || userRole === 'owner') {
        approvalField = role || 'admin'; // admin can act as either
      } else {
        throw new Error('You do not have permission to approve/reject leaves');
      }

      if (approvalField === 'deptAdmin') {
        app.deptAdminApproval = status;
      } else if (approvalField === 'admin') {
        app.adminApproval = status;
      }

      // Determine overall status
      if (app.adminApproval === 'rejected' || app.deptAdminApproval === 'rejected') {
        // Any rejection = final rejected
        if (app.status !== 'rejected') {
          app.status = 'rejected';
        }
      } else if (app.deptAdminApproval === 'approved' && app.adminApproval === 'approved') {
        // Both approved = final approved, deduct balance
        if (app.status !== 'approved') {
          app.status = 'approved';
          // Deduct from balance
          await LeaveBalance.findOneAndUpdate(
            { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId },
            { $inc: { consumed: app.totalDays, remaining: -app.totalDays } }
          );
        }
      }
      // else stays pending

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
        description: `${approvalField} ${status}. Overall status: ${app.status}`,
        metadata: { role: approvalField, roleDecision: status, overallStatus: app.status, totalDays: app.totalDays },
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
