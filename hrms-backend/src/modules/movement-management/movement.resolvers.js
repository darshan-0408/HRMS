import Movement from './Movement.model.js';
import Employee from '../employee/Employee.model.js';
import MovementSetting from '../settings/movement-setting/MovementSetting.model.js';
import Department from '../settings/department/Department.model.js';
import Holiday from '../holiday-management/Holiday.model.js';
import { emitEvent } from '../event-register/emitEvent.js';

function timeToMinutes(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function formatMovementResult(obj) {
  return {
    _id: obj._id,
    empId: obj.employeeId?.empId,
    empName: obj.employeeId ? `${obj.employeeId.firstName} ${obj.employeeId.lastName}` : 'Unknown',
    department: obj.employeeId?.departmentId?.deptName || 'Unknown',
    movementDate: obj.movementDate.toISOString().split('T')[0],
    movementTime: `${obj.startTime} - ${obj.endTime}`,
    startTime: obj.startTime,
    endTime: obj.endTime,
    reason: obj.reason,
    status: obj.status,
    hodApproval: obj.hodApproval || 'pending',
    reqDate: obj.createdAt.toISOString().split('T')[0],
  };
}

const movementResolvers = {
  Query: {
    movements: async (_, { filters, page, limit }, { currentUser }) => {
      const query = {};
      if (filters?.status) query.status = filters.status;
      if (filters?.employeeId) query.employeeId = filters.employeeId;

      // RBAC: member sees only self, HOD sees only their dept
      if (currentUser?.role === 'member' && currentUser?.employee_id) {
        query.employeeId = currentUser.employee_id;
      } else if (currentUser?.role === 'hod' && currentUser?.departmentId) {
        const deptEmpIds = await Employee.find({ departmentId: currentUser.departmentId, isDeleted: false }).distinct('_id');
        query.employeeId = { ...(query.employeeId || {}), $in: deptEmpIds };
      }

      // Month filter (YYYY-MM)
      if (filters?.month) {
        const [year, month] = filters.month.split('-').map(Number);
        const start = new Date(year, month - 1, 1);
        const end = new Date(year, month, 0, 23, 59, 59);
        query.movementDate = { $gte: start, $lte: end };
      }

      // Department filter - find employees in that department first
      if (filters?.department) {
        const dept = await Department.findOne({ deptName: filters.department });
        if (dept) {
          const empIds = await Employee.find({ departmentId: dept._id }).distinct('_id');
          query.employeeId = { ...(query.employeeId || {}), $in: empIds };
        } else {
          return { data: [], total: 0, page, totalPages: 0 };
        }
      }

      // Search filter - find employees matching search term
      if (filters?.search) {
        const searchRegex = new RegExp(filters.search, 'i');
        const matchingEmps = await Employee.find({
          $or: [
            { firstName: searchRegex },
            { lastName: searchRegex },
            { empId: searchRegex }
          ]
        }).distinct('_id');

        if (query.employeeId?.$in) {
          // Intersect with department filter
          const deptSet = new Set(query.employeeId.$in.map(id => id.toString()));
          const intersected = matchingEmps.filter(id => deptSet.has(id.toString()));
          query.employeeId = { $in: intersected };
        } else {
          query.employeeId = { $in: matchingEmps };
        }
      }

      const skip = (page - 1) * limit;
      const total = await Movement.countDocuments(query);
      const dataRaw = await Movement.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate({ path: 'employeeId', populate: { path: 'departmentId' } });

      const data = dataRaw.map(m => {
        const d = m.toObject();
        return {
          _id: d._id,
          empId: d.employeeId?.empId,
          empName: d.employeeId ? `${d.employeeId.firstName} ${d.employeeId.lastName}` : 'Unknown',
          department: d.employeeId?.departmentId?.deptName || 'Unknown',
          movementDate: d.movementDate.toISOString().split('T')[0],
          movementTime: `${d.startTime} - ${d.endTime}`,
          startTime: d.startTime,
          endTime: d.endTime,
          reason: d.reason,
          status: d.status,
          hodApproval: d.hodApproval || 'pending',
          reqDate: d.createdAt.toISOString().split('T')[0],
        };
      });

      return { data, total, page, totalPages: Math.ceil(total / limit) };
    },
    employeeMovements: async (_, { empId, page, limit }) => {
      const query = { employeeId: empId };
      const skip = (page - 1) * limit;
      const total = await Movement.countDocuments(query);
      const dataRaw = await Movement.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).populate({ path: 'employeeId', populate: { path: 'departmentId' } });

      const data = dataRaw.map(m => {
        const d = m.toObject();
        return {
          _id: d._id,
          empId: d.employeeId?.empId,
          empName: d.employeeId ? `${d.employeeId.firstName} ${d.employeeId.lastName}` : 'Unknown',
          department: d.employeeId?.departmentId?.deptName || 'Unknown',
          movementDate: d.movementDate.toISOString().split('T')[0],
          movementTime: `${d.startTime} - ${d.endTime}`,
          startTime: d.startTime,
          endTime: d.endTime,
          reason: d.reason,
          status: d.status,
          hodApproval: d.hodApproval || 'pending',
          reqDate: d.createdAt.toISOString().split('T')[0],
        };
      });

      return { data, total, page, totalPages: Math.ceil(total / limit) };
    }
  },
  Mutation: {
    createMovement: async (_, { input }, { currentUser }) => {
      const setting = await MovementSetting.findOne().sort({ createdAt: -1 });
      if (!setting) throw new Error('Movement settings not configured.');

      const mDate = new Date(input.movementDate);
      const today = new Date();
      today.setHours(0,0,0,0);
      const diffDays = Math.floor((mDate - today) / (1000 * 60 * 60 * 24));

      if (diffDays < setting.daysBeforeApply) {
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

      // Determine status based on caller role and auto-approval setting
      const callerRole = currentUser?.role || 'admin';
      let status = 'pending';
      let hodApproval = 'pending';

      if (callerRole === 'admin' || callerRole === 'owner') {
        // Admin/Owner applying = auto-approved
        status = 'approved';
        hodApproval = 'approved';
      } else if (callerRole === 'hod') {
        // HOD applying for their dept employee = auto-approved
        status = 'approved';
        hodApproval = 'approved';
      } else if (setting.autoApprovalEnabled) {
        status = 'approved';
        hodApproval = 'approved';
      }
      // else member: status stays 'pending', hodApproval stays 'pending'

      const m = await Movement.create({
        employeeId: input.employeeId,
        movementDate: mDate,
        startTime: input.startTime,
        endTime: input.endTime,
        reason: input.reason,
        status,
        hodApproval,
      });

      const d = await Movement.findById(m._id).populate({ path: 'employeeId', populate: { path: 'departmentId' } });
      const obj = d.toObject();

      // Emit movement events
      emitEvent({
        employeeId: input.employeeId,
        eventType: 'movement',
        eventAction: 'movement.applied',
        tags: ['movement', 'applied'],
        title: `Movement Applied (${input.startTime} - ${input.endTime})`,
        description: `Reason: ${input.reason}`,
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
          title: `Movement Auto-Approved (${input.startTime} - ${input.endTime})`,
          description: `Auto-approved by ${callerRole}`,
          metadata: { movementDate: input.movementDate, startTime: input.startTime, endTime: input.endTime },
          sourceCollection: 'Movement',
          sourceDocumentId: m._id,
          effectiveDate: mDate,
        });
      }

      return {
          _id: obj._id,
          empId: obj.employeeId?.empId,
          empName: obj.employeeId ? `${obj.employeeId.firstName} ${obj.employeeId.lastName}` : 'Unknown',
          department: obj.employeeId?.departmentId?.deptName || 'Unknown',
          movementDate: obj.movementDate.toISOString().split('T')[0],
          movementTime: `${obj.startTime} - ${obj.endTime}`,
          startTime: obj.startTime,
          endTime: obj.endTime,
          reason: obj.reason,
          status: obj.status,
          hodApproval: obj.hodApproval || 'pending',
          reqDate: obj.createdAt.toISOString().split('T')[0],
      };
    },
    updateMovement: async (_, { id, input }) => {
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
      emitEvent({
        employeeId: m.employeeId,
        eventType: 'movement',
        eventAction: 'movement.updated',
        tags: ['movement', 'updated'],
        title: `Movement Updated (${m.startTime} - ${m.endTime})`,
        description: input.reason ? `Reason updated: ${input.reason}` : 'Time updated',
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
      };
    },
    cancelMovement: async (_, { id }) => {
      const existing = await Movement.findById(id);
      const m = await Movement.findByIdAndUpdate(id, { status: 'cancelled' }, { new: true });

      // Emit cancel event
      if (existing) {
        emitEvent({
          employeeId: existing.employeeId,
          eventType: 'movement',
          eventAction: 'movement.cancelled',
          tags: ['movement', 'cancelled'],
          title: `Movement Cancelled (${existing.startTime} - ${existing.endTime})`,
          description: `Movement on ${existing.movementDate?.toISOString().split('T')[0]} cancelled`,
          metadata: { movementDate: existing.movementDate, startTime: existing.startTime, endTime: existing.endTime },
          sourceCollection: 'Movement',
          sourceDocumentId: id,
          effectiveDate: existing.movementDate,
        });
      }

      return { _id: m._id, status: m.status, hodApproval: m.hodApproval || 'pending' };
    },

    updateMovementStatus: async (_, { id, status }, { currentUser }) => {
      if (!currentUser) throw new Error('Not authenticated');

      const m = await Movement.findById(id);
      if (!m) throw new Error('Movement not found');

      if (m.status === 'cancelled') throw new Error('Cannot update a cancelled movement');

      const role = currentUser.role;

      if (role === 'hod') {
        // HOD approval is final for movements
        m.hodApproval = status;
        m.status = status; // approved or rejected
      } else if (role === 'admin' || role === 'owner') {
        // Admin can override any decision
        m.hodApproval = status;
        m.status = status;
      } else {
        throw new Error('You do not have permission to approve/reject movements');
      }

      await m.save();

      // Emit status event
      emitEvent({
        employeeId: m.employeeId,
        eventType: 'movement',
        eventAction: `movement.${status}`,
        tags: ['movement', status],
        title: `Movement ${status.charAt(0).toUpperCase() + status.slice(1)} by ${role}`,
        description: `${role} ${status} the movement`,
        metadata: { role, status },
        sourceCollection: 'Movement',
        sourceDocumentId: id,
        effectiveDate: m.movementDate,
      });

      const d = await Movement.findById(id).populate({ path: 'employeeId', populate: { path: 'departmentId' } });
      const obj = d.toObject();
      return {
        _id: obj._id,
        empId: obj.employeeId?.empId,
        empName: obj.employeeId ? `${obj.employeeId.firstName} ${obj.employeeId.lastName}` : 'Unknown',
        department: obj.employeeId?.departmentId?.deptName || 'Unknown',
        movementDate: obj.movementDate.toISOString().split('T')[0],
        movementTime: `${obj.startTime} - ${obj.endTime}`,
        startTime: obj.startTime,
        endTime: obj.endTime,
        reason: obj.reason,
        status: obj.status,
        hodApproval: obj.hodApproval || 'pending',
        reqDate: obj.createdAt.toISOString().split('T')[0],
      };
    },
  }
};

export default movementResolvers;
