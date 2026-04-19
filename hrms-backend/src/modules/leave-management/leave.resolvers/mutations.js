import LeaveApplication from '../LeaveApplication.model.js';
import LeaveBalance from '../LeaveBalance.model.js';
import LeaveType from '../../settings/leave-type/LeaveType.model.js';
import Holiday from '../../holiday-management/Holiday.model.js';
import { emitEvent } from '../../event-register/emitEvent.js';
import { getLocalYYYYMMDD, getActorName, getEmployeeName, formatLeaveDays } from './helpers.js';

export default {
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
    let status, deptAdminApproval, adminApproval, deptAdminDecision, adminDecision;

    if (callerRole === 'admin' || callerRole === 'owner') {
      // Admin/Owner applying = fully auto-approved
      status = 'approved';
      deptAdminApproval = 'approved';
      adminApproval = 'approved';
      deptAdminDecision = 'approved';
      adminDecision = 'approved';
    } else if (callerRole === 'hod') {
      // HOD applying for their dept employee = HOD-approved, needs admin final approval
      status = 'pending';
      deptAdminApproval = 'approved';
      adminApproval = 'pending';
      deptAdminDecision = 'approved';
      adminDecision = 'pending';
    } else {
      // Member applying = all pending
      status = 'pending';
      deptAdminApproval = 'pending';
      adminApproval = 'pending';
      deptAdminDecision = 'pending';
      adminDecision = 'pending';
    }

    // 4. Create application
    const app = new LeaveApplication({
      ...input,
      days: adjustedDays,
      totalDays: computedTotal,
      status,
      deptAdminApproval,
      adminApproval,
      deptAdminDecision,
      adminDecision,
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
    const actorName = await getActorName(currentUser);
    const empName = await getEmployeeName(employeeId);
    const isSelf = currentUser && currentUser.employee_id && currentUser.employee_id.toString() === employeeId.toString();

    emitEvent({
      employeeId,
      eventType: 'leave',
      eventAction: 'leave.applied',
      tags: ['leave', 'applied', leaveTypeName.toLowerCase().replace(/\s+/g, '-')],
      title: `${leaveTypeName} Applied`,
      description: isSelf
        ? `${actorName} applied for ${leaveTypeName}: ${formatLeaveDays(adjustedDays)}`
        : `${actorName} applied for ${leaveTypeName} on behalf of ${empName}: ${formatLeaveDays(adjustedDays)}`,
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
        title: `${leaveTypeName} Auto-Approved by ${actorName}`,
        description: `Leave was automatically approved. Balance deducted by ${computedTotal} days.`,
        metadata: { leaveTypeId, totalDays: computedTotal, balanceAfter: balance.remaining - computedTotal },
        sourceCollection: 'LeaveApplication',
        sourceDocumentId: app._id,
        effectiveDate: new Date(fromDate),
      });
    }

    return app;
  },

  updateLeave: async (_, { input }, { currentUser }) => {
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
    const actorName = await getActorName(currentUser);
    emitEvent({
      employeeId: app.employeeId,
      eventType: 'leave',
      eventAction: 'leave.updated',
      tags: ['leave', 'updated', 'balance-change'],
      title: `Leave Updated`,
      description: `${actorName} updated the leave dates: ${formatLeaveDays(adjustedDays)}. Balance adjusted by ${computedTotal - oldDays} days.`,
      metadata: { oldDays, newDays: computedTotal, fromDate, toDate, balanceAdjustment: computedTotal - oldDays },
      sourceCollection: 'LeaveApplication',
      sourceDocumentId: app._id,
      effectiveDate: new Date(fromDate),
    });

    return app;
  },

  cancelLeave: async (_, { id }, { currentUser }) => {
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
    const actorName = await getActorName(currentUser);
    emitEvent({
      employeeId: app.employeeId,
      eventType: 'leave',
      eventAction: 'leave.cancelled',
      tags: ['leave', 'cancelled', ...(oldStatus === 'approved' ? ['balance-change'] : [])],
      title: `Leave Cancelled by ${actorName}`,
      description: `${actorName} cancelled the leave application. ` + (oldStatus === 'approved' ? `Balance restored: ${app.totalDays} days.` : 'Cancelled before approval.'),
      metadata: { totalDays: app.totalDays, previousStatus: oldStatus, balanceRestored: oldStatus === 'approved' },
      sourceCollection: 'LeaveApplication',
      sourceDocumentId: app._id,
      effectiveDate: app.fromDate,
    });

    return app;
  },

  updateLeaveStatus: async (_, { id, status, role, remarks }, { currentUser }) => {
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
      app.deptAdminDecision = status; // Store original HOD vote
      if (remarks) app.deptAdminRemarks = remarks;
      // HOD making decision does NOT change the overall status. Wait for Admin.
      app.status = 'pending';
    } else if (approvalField === 'admin') {
      app.adminDecision = status; // Store original Admin vote
      if (remarks) app.adminRemarks = remarks;

      // Admin decision is final for the overall status
      const hodVote = app.deptAdminDecision || app.deptAdminApproval || 'pending'; // fallback for old documents

      if (status === 'approved') {
        if (app.status !== 'approved') {
          // Deduct balance on first approval
          await LeaveBalance.findOneAndUpdate(
            { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId },
            { $inc: { consumed: app.totalDays, remaining: -app.totalDays } }
          );
        }
        app.status = 'approved';
      } else if (status === 'rejected') {
        if (app.status === 'approved') {
          // Restore balance if was previously approved
          await LeaveBalance.findOneAndUpdate(
            { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId },
            { $inc: { consumed: -app.totalDays, remaining: app.totalDays } }
          );
        }
        app.status = 'rejected';
      }

      // Check if HOD and Admin agree or disagree (or if early admin action)
      if (hodVote === status) {
        // Agreement: both show their actual decision
        app.deptAdminApproval = status;
        app.adminApproval = status;
      } else {
        // Disagreement OR Early Admin Approval (hodVote is pending)
        // Both show 'closed' as per user request
        app.deptAdminApproval = 'closed';
        app.adminApproval = 'closed';
      }
    }

    await app.save();

    // Emit status change event
    const action = app.status === 'approved' ? 'leave.approved' : app.status === 'rejected' ? 'leave.rejected' : `leave.status_${app.status}`;
    const tags = ['leave', app.status];
    if (app.status === 'approved') tags.push('balance-change');
    const actorName = await getActorName(currentUser);
    let verb = status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'updated';
    emitEvent({
      employeeId: app.employeeId,
      eventType: 'leave',
      eventAction: action,
      tags,
      title: `Leave ${app.status.charAt(0).toUpperCase() + app.status.slice(1)} by ${actorName}`,
      description: `${actorName} ${verb} the leave. Overall status is now ${app.status}.`,
      metadata: { role: approvalField, roleDecision: status, overallStatus: app.status, totalDays: app.totalDays },
      sourceCollection: 'LeaveApplication',
      sourceDocumentId: app._id,
      effectiveDate: app.fromDate,
    });

    return app;
  },

  setLeaveBalance: async (_, { employeeId, leaveTypeId, allotted }, { currentUser }) => {
    const oldBalance = await LeaveBalance.findOne({ employeeId, leaveTypeId });
    const oldAllotted = oldBalance?.allotted || 0;

    const result = await LeaveBalance.findOneAndUpdate(
      { employeeId, leaveTypeId },
      { allotted, remaining: allotted, consumed: 0 },
      { upsert: true, new: true }
    );

    const actorName = await getActorName(currentUser);
    emitEvent({
      employeeId,
      eventType: 'balance',
      eventAction: 'balance.manual_adjustment',
      tags: ['balance', 'manual-adjustment'],
      title: `Leave Balance Adjusted by ${actorName}`,
      description: `${actorName} manually adjusted allocated leave days (${oldAllotted} → ${allotted}) and reset consumed to 0.`,
      metadata: { leaveTypeId, oldAllotted, newAllotted: allotted },
      sourceCollection: 'LeaveBalance',
      sourceDocumentId: result._id,
    });

    return result;
  }
};
