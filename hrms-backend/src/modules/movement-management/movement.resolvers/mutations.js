import Movement from '../Movement.model.js';
import MovementSetting from '../../settings/movement-setting/MovementSetting.model.js';
import Holiday from '../../holiday-management/Holiday.model.js';
import { emitEvent } from '../../event-register/emitEvent.js';
import { timeToMinutes, getActorName, getEmployeeName, formatMovementResult } from './helpers.js';

export default {
  createMovement: async (_, { input }, { currentUser }) => {
    const setting = await MovementSetting.findOne().sort({ createdAt: -1 });
    if (!setting) throw new Error('Movement settings not configured.');

    const mDate = new Date(input.movementDate);
    const today = new Date();
    today.setHours(0,0,0,0);
    const diffDays = Math.floor((mDate - today) / (1000 * 60 * 60 * 24));

    const isAdminOrOwner = currentUser && ['admin', 'owner', 'super-admin'].includes(currentUser.role);

    if (!isAdminOrOwner && diffDays < setting.daysBeforeApply) {
      throw new Error(`Movements must be applied at least ${setting.daysBeforeApply} days in advance.`);
    }

    // Check if movement date is a holiday
    const holiday = await Holiday.findOne({
      date: mDate,
      isDeleted: { $ne: true }
    });

    if (holiday) {
       throw new Error(`Cannot apply movement on ${holiday.name} — it is a holiday.`);
    }

    // Also block weekends (Sunday)
    if (mDate.getDay() === 0) {
       throw new Error('Cannot apply movement on Sunday.');
    }

    const durMins = timeToMinutes(input.endTime) - timeToMinutes(input.startTime);
    if (durMins <= 0) throw new Error('End time must be after start time.');
    if (durMins > setting.maxDurationMinutes) {
      throw new Error(`Movement duration cannot exceed ${setting.maxDurationMinutes} minutes.`);
    }

    // Check frequency limits
    let startDate = new Date(mDate);
    let endDate = new Date(mDate);
    if (setting.limitFrequency === 'monthly') {
      startDate.setDate(1);
      endDate = new Date(startDate.getFullYear(), startDate.getMonth() + 1, 0, 23, 59, 59);
    } else {
      const day = startDate.getDay();
      startDate.setDate(startDate.getDate() - day);
      endDate.setDate(startDate.getDate() + 6);
      endDate.setHours(23, 59, 59);
    }

    const count = await Movement.countDocuments({
      employeeId: input.employeeId,
      movementDate: { $gte: startDate, $lte: endDate },
      status: { $ne: 'cancelled' }
    });

    if (count >= setting.limitCount) {
      throw new Error(`Maximum movement limit reached for this ${setting.limitFrequency} period.`);
    }

    // Determine initial status based on caller role and auto-approval setting
    const callerRole = currentUser?.role || 'admin';
    let status = 'pending';
    let hodApproval = 'pending';
    let adminApproval = 'pending';
    let hodDecision = 'pending';
    let adminDecision = 'pending';

    if (callerRole === 'admin' || callerRole === 'owner') {
      // Admin/Owner applying = fully approved (they are the final authority)
      status = 'approved';
      hodApproval = 'approved';
      adminApproval = 'approved';
      hodDecision = 'approved';
      adminDecision = 'approved';
    } else if (callerRole === 'hod') {
      // HOD applying = HOD auto-approved, admin depends on setting
      hodApproval = 'approved';
      hodDecision = 'approved';
      if (setting.autoApprovalEnabled) {
        // Auto-approval ON: admin auto-approved too
        adminApproval = 'approved';
        adminDecision = 'approved';
        status = 'approved';
      } else {
        // Auto-approval OFF: waiting for admin manual approval
        status = 'pending';
      }
    }
    // else member: all stay 'pending' — needs HOD first, then admin (or auto-approve after HOD)

    const m = await Movement.create({
      employeeId: input.employeeId,
      movementDate: mDate,
      startTime: input.startTime,
      endTime: input.endTime,
      reason: input.reason,
      status,
      hodApproval,
      adminApproval,
      hodDecision,
      adminDecision,
    });

    const d = await Movement.findById(m._id).populate({ path: 'employeeId', populate: { path: 'departmentId' } });
    const obj = d.toObject();

    // Emit movement events
    const actorName = await getActorName(currentUser);
    const empName = await getEmployeeName(input.employeeId);
    const isSelf = currentUser && currentUser.employee_id && currentUser.employee_id.toString() === input.employeeId.toString();

    emitEvent({
      employeeId: input.employeeId,
      eventType: 'movement',
      eventAction: 'movement.applied',
      tags: ['movement', 'applied'],
      title: `Movement Applied by ${actorName}`,
      description: isSelf
        ? `${actorName} applied for movement. Reason: ${input.reason}`
        : `${actorName} applied for movement on behalf of ${empName}. Reason: ${input.reason}`,
      metadata: { movementDate: input.movementDate, startTime: input.startTime, endTime: input.endTime, reason: input.reason },
      sourceCollection: 'Movement',
      sourceDocumentId: m._id,
      effectiveDate: mDate,
    });
    if (status === 'approved') {
      emitEvent({
        employeeId: input.employeeId,
        eventType: 'movement',
        eventAction: 'movement.approved',
        tags: ['movement', 'approved'],
        title: `Movement Auto-Approved by ${actorName}`,
        description: `Movement was automatically approved upon application.`,
        metadata: { movementDate: input.movementDate, startTime: input.startTime, endTime: input.endTime },
        sourceCollection: 'Movement',
        sourceDocumentId: m._id,
        effectiveDate: mDate,
      });
    }

    return formatMovementResult(obj);
  },
  updateMovement: async (_, { id, input }, { currentUser }) => {
    const setting = await MovementSetting.findOne().sort({ createdAt: -1 });
    const m = await Movement.findById(id);
    if (!m) throw new Error('Movement not found');

    if (input.startTime && input.endTime) {
      const durMins = timeToMinutes(input.endTime) - timeToMinutes(input.startTime);
      if (durMins <= 0) throw new Error('End time must be after start time.');
      if (setting && durMins > setting.maxDurationMinutes) {
        throw new Error(`Movement duration cannot exceed ${setting.maxDurationMinutes} minutes.`);
      }
      m.startTime = input.startTime;
      m.endTime = input.endTime;
    }
    if (input.reason) m.reason = input.reason;

    await m.save();

    // Emit update event
    const actorName = await getActorName(currentUser);
    emitEvent({
      employeeId: m.employeeId,
      eventType: 'movement',
      eventAction: 'movement.updated',
      tags: ['movement', 'updated'],
      title: `Movement Updated by ${actorName}`,
      description: `${actorName} updated the movement.` + (input.reason ? ` Reason: ${input.reason}` : ''),
      metadata: { startTime: m.startTime, endTime: m.endTime, reason: m.reason },
      sourceCollection: 'Movement',
      sourceDocumentId: id,
      effectiveDate: m.movementDate,
    });

    const d = await Movement.findById(id).populate({ path: 'employeeId', populate: { path: 'departmentId' } });
    const obj = d.toObject();
    return {
        _id: obj._id,
        status: obj.status,
        startTime: obj.startTime,
        endTime: obj.endTime,
        movementTime: `${obj.startTime} - ${obj.endTime}`,
        hodApproval: obj.hodApproval || 'pending',
        adminApproval: obj.adminApproval || 'pending',
        hodDecision: obj.hodDecision || 'pending',
        adminDecision: obj.adminDecision || 'pending',
        hodRemarks: obj.hodRemarks,
        adminRemarks: obj.adminRemarks,
    };
  },
  cancelMovement: async (_, { id }, { currentUser }) => {
    const existing = await Movement.findById(id);
    const m = await Movement.findByIdAndUpdate(id, { status: 'cancelled' }, { new: true });

    // Emit cancel event
    if (existing) {
      const actorName = await getActorName(currentUser);
      const movDate = existing.movementDate?.toISOString().split('T')[0];
      emitEvent({
        employeeId: existing.employeeId,
        eventType: 'movement',
        eventAction: 'movement.cancelled',
        tags: ['movement', 'cancelled'],
        title: `Movement Cancelled by ${actorName}`,
        description: `${actorName} cancelled the movement originally scheduled for ${movDate}.`,
        metadata: { movementDate: existing.movementDate, startTime: existing.startTime, endTime: existing.endTime },
        sourceCollection: 'Movement',
        sourceDocumentId: id,
        effectiveDate: existing.movementDate,
      });
    }

    return { _id: m._id, status: m.status, hodApproval: m.hodApproval || 'pending' };
  },

  updateMovementStatus: async (_, { id, status, role, remarks }, { currentUser }) => {
    if (!currentUser) throw new Error('Not authenticated');

    const m = await Movement.findById(id);
    if (!m) throw new Error('Movement not found');

    if (m.status === 'cancelled') throw new Error('Cannot update a cancelled movement');

    const userRole = currentUser.role;
    let approvalField;

    if (userRole === 'hod') {
      approvalField = 'hodApproval';
    } else if (userRole === 'admin' || userRole === 'owner') {
      approvalField = role || 'admin';
    } else {
      throw new Error('You do not have permission to approve/reject movements');
    }

    if (approvalField === 'hodApproval' || approvalField === 'deptAdmin') {
      // ═══ HOD is making a decision ═══
      m.hodApproval = status;       // display status (may become 'closed' later if admin disagrees)
      m.hodDecision = status;       // permanent record of what HOD decided
      if (remarks) m.hodRemarks = remarks;

      // Check auto-approval setting
      const movementSetting = await MovementSetting.findOne().sort({ createdAt: -1 });
      const autoApproval = movementSetting?.autoApprovalEnabled ?? false;

      if (autoApproval && status === 'approved') {
        // ── CASE: Auto-approval ON + HOD approved ──
        // Admin auto-approves → both approved, final = approved
        m.adminApproval = 'approved';
        m.adminDecision = 'approved';
        m.status = 'approved';
      } else if (status === 'rejected') {
        // ── CASE: HOD rejected ──
        // Admin approval is still pending → overall stays 'pending'
        // until admin makes their final decision (they can override HOD)
        m.status = 'pending';
      } else {
        // ── CASE: Auto-approval OFF + HOD approved ──
        // Waiting for admin to manually decide
        m.status = 'pending';
      }

    } else if (approvalField === 'admin') {
      // ═══ Admin is making a manual decision — this is FINAL ═══
      m.adminDecision = status;     // permanent record of what Admin decided
      if (remarks) m.adminRemarks = remarks;

      const hodVote = m.hodDecision || m.hodApproval || 'pending';  // fallback for old documents
      m.status = status;              // final status = admin's decision

      if (hodVote === status) {
        // ── HOD and Admin AGREE ──
        // Both show their actual decision
        // Scenarios:
        //   HOD approved + Admin approved → both "approved", final "approved"
        //   HOD rejected + Admin rejected → both "rejected", final "rejected"
        m.hodApproval = status;
        m.adminApproval = status;
      } else {
        // ── HOD and Admin DISAGREE ──
        // Both show "closed"
        // Scenarios:
        //   HOD approved + Admin rejected → both "closed", final "rejected"
        //   HOD rejected + Admin approved → both "closed", final "approved"
        m.hodApproval = 'closed';
        m.adminApproval = 'closed';
      }
    }

    await m.save();

    // Emit status event
    const actorName = await getActorName(currentUser);
    let verb = status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'updated';
    emitEvent({
      employeeId: m.employeeId,
      eventType: 'movement',
      eventAction: `movement.${status}`,
      tags: ['movement', status],
      title: `Movement ${status.charAt(0).toUpperCase() + status.slice(1)} by ${actorName}`,
      description: `${actorName} ${verb} the movement.`,
      metadata: { role: userRole, status },
      sourceCollection: 'Movement',
      sourceDocumentId: id,
      effectiveDate: m.movementDate,
    });

    const d = await Movement.findById(id).populate({ path: 'employeeId', populate: { path: 'departmentId' } });
    return formatMovementResult(d.toObject());
  },
};
