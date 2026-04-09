import Holiday from './Holiday.model.js';
import LeaveApplication from '../leave-management/LeaveApplication.model.js';
import LeaveBalance from '../leave-management/LeaveBalance.model.js';
import Movement from '../movement-management/Movement.model.js';
import { emitEvent } from '../event-register/emitEvent.js';

function getLocalYYYYMMDD(dateVal) {
  const d = new Date(dateVal);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function performHolidaySweep(dateObj, isAddingHoliday) {
  // Normalize date to YYYY-MM-DD local format
  const dateStr = getLocalYYYYMMDD(dateObj);
  const dStart = new Date(dateObj);
  dStart.setHours(0, 0, 0, 0);
  const dEnd = new Date(dateObj);
  dEnd.setHours(23, 59, 59, 999);

  // --- 1. Adjust Leave Applications ---
  const overlappingLeaves = await LeaveApplication.find({
    status: 'approved',
    isDeleted: { $ne: true },
    fromDate: { $lte: dEnd },
    toDate: { $gte: dStart }
  });

  for (const app of overlappingLeaves) {
    let daysDiff = 0;
    
    app.days = app.days.map(d => {
      const dStr = getLocalYYYYMMDD(d.date);
      if (dStr === dateStr) {
        if (isAddingHoliday && d.dayType !== 'holiday' && d.dayType !== 'weekend') {
          // Refund day
          if (d.dayType === 'full') daysDiff -= 1;
          else if (d.dayType === 'halfMorning' || d.dayType === 'halfAfternoon') daysDiff -= 0.5;
          return { ...d.toObject(), dayType: 'holiday' };
        } else if (!isAddingHoliday && d.dayType === 'holiday') {
          // Deduct day (assume full day restores)
          daysDiff += 1;
          return { ...d.toObject(), dayType: 'full' };
        }
      }
      return d;
    });

    if (daysDiff !== 0) {
      app.totalDays += daysDiff;
      await app.save();

      // Update LeaveBalance (refund or deduct)
      await LeaveBalance.findOneAndUpdate(
        { employeeId: app.employeeId, leaveTypeId: app.leaveTypeId },
        { $inc: { consumed: daysDiff, remaining: -daysDiff } }
      );

      // Emit holiday collision event
      if (isAddingHoliday) {
        emitEvent({
          employeeId: app.employeeId,
          eventType: 'holiday',
          eventAction: 'holiday.leave_collision',
          tags: ['holiday', 'collision', 'leave', 'balance-change'],
          title: `Holiday Collision — ${Math.abs(daysDiff)} day${Math.abs(daysDiff) !== 1 ? 's' : ''} restored`,
          description: `Holiday on ${dateStr} overlaps with approved leave. Balance credited.`,
          metadata: { holidayDate: dateStr, daysDiff, leaveId: app._id.toString(), leaveTypeId: app.leaveTypeId },
          sourceCollection: 'LeaveApplication',
          sourceDocumentId: app._id,
          effectiveDate: dateObj,
        });
      } else {
        emitEvent({
          employeeId: app.employeeId,
          eventType: 'holiday',
          eventAction: 'holiday.deleted_leave_rechecked',
          tags: ['holiday', 'deleted', 'leave', 'balance-change'],
          title: `Holiday Removed — ${daysDiff} day${daysDiff !== 1 ? 's' : ''} deducted`,
          description: `Holiday on ${dateStr} was removed. Leave day restored to working day.`,
          metadata: { holidayDate: dateStr, daysDiff, leaveId: app._id.toString() },
          sourceCollection: 'LeaveApplication',
          sourceDocumentId: app._id,
          effectiveDate: dateObj,
        });
      }
    }
  }

  // --- 2. Cancel Movements if adding a Holiday ---
  if (isAddingHoliday) {
    // Find affected movements for event logging before bulk update
    const affectedMovements = await Movement.find({
      movementDate: { $gte: dStart, $lte: dEnd },
      status: { $in: ['pending', 'approved'] },
    });

    await Movement.updateMany(
      { movementDate: { $gte: dStart, $lte: dEnd }, status: { $in: ['pending', 'approved'] } },
      { $set: { status: 'cancelled', reason: 'System Cancelled: Institutional Holiday Declared.' } }
    );

    // Emit event per affected movement
    for (const mov of affectedMovements) {
      emitEvent({
        employeeId: mov.employeeId,
        eventType: 'holiday',
        eventAction: 'holiday.movement_auto_cancelled',
        tags: ['holiday', 'collision', 'movement', 'auto-cancelled'],
        title: `Movement Auto-Cancelled — Holiday on ${dateStr}`,
        description: `Movement (${mov.startTime} - ${mov.endTime}) cancelled due to holiday declaration`,
        metadata: { holidayDate: dateStr, movementId: mov._id.toString(), startTime: mov.startTime, endTime: mov.endTime },
        sourceCollection: 'Movement',
        sourceDocumentId: mov._id,
        effectiveDate: dateObj,
      });
    }
  }
}


const holidayResolvers = {
  Query: {
    listHolidays: async (_, { year, type, page = 1, limit = 50 }) => {
      const query = { isDeleted: { $ne: true } };
      if (year) query.year = year;
      if (type) query.type = type;

      const total = await Holiday.countDocuments(query);
      const items = await Holiday.find(query)
        .sort({ date: 1 })
        .skip((page - 1) * limit)
        .limit(limit);

      return {
        items,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      };
    },

    getHoliday: async (_, { id }) => {
      return await Holiday.findById(id);
    },

    getHolidaysByDateRange: async (_, { startDate, endDate }) => {
      return await Holiday.find({
        date: { $gte: new Date(startDate), $lte: new Date(endDate) },
        isDeleted: { $ne: true },
      }).sort({ date: 1 });
    },

    isHoliday: async (_, { date }) => {
      // Normalize to start/end of day
      const d = new Date(date);
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);

      return await Holiday.findOne({
        date: { $gte: start, $lte: end },
        isDeleted: { $ne: true },
      });
    },
  },

  Mutation: {
    createHoliday: async (_, { input }) => {
      // Check for duplicate date
      const existing = await Holiday.findOne({
        date: new Date(input.date),
        isDeleted: { $ne: true },
      });
      if (existing) {
        throw new Error(`A holiday already exists on this date: ${existing.name}`);
      }

      // Hard delete any soft-deleted holiday on this date to satisfy unique index
      await Holiday.deleteOne({ date: new Date(input.date), isDeleted: true });

      const holiday = new Holiday({
        ...input,
        date: new Date(input.date),
      });
      await holiday.save();

      // Trigger sweeping logic to sync overlapping leaves and movements globally
      await performHolidaySweep(holiday.date, true);

      return holiday;
    },

    updateHoliday: async (_, { id, input }) => {
      const holiday = await Holiday.findById(id);
      if (!holiday) throw new Error('Holiday not found');
      if (holiday.isDeleted) throw new Error('Holiday has been deleted');

      // If date is changing, check for duplicates
      if (input.date) {
        const existing = await Holiday.findOne({
          _id: { $ne: id },
          date: new Date(input.date),
          isDeleted: { $ne: true },
        });
        if (existing) {
          throw new Error(`Another holiday already exists on this date: ${existing.name}`);
        }
        
        // Hard delete any soft-deleted holiday on to satisfy unique index
        await Holiday.deleteOne({ date: new Date(input.date), isDeleted: true });
        
        input.date = new Date(input.date);
      }

      const oldDate = holiday.date;
      Object.assign(holiday, input);
      await holiday.save();

      // If date changed, perform sweeps on both old and new dates
      if (input.date && new Date(input.date).getTime() !== oldDate.getTime()) {
        await performHolidaySweep(oldDate, false); // Remove holiday logic from old date
        await performHolidaySweep(holiday.date, true); // Add holiday logic to new date
      }

      return holiday;
    },

    deleteHoliday: async (_, { id }) => {
      const holiday = await Holiday.findById(id);
      if (!holiday) throw new Error('Holiday not found');

      holiday.isDeleted = true;
      holiday.deletedAt = new Date();
      await holiday.save();

      // Trigger sweep to deduct overlapping leaves because holiday is now gone
      await performHolidaySweep(holiday.date, false);

      return holiday;
    },

    bulkCreateHolidays: async (_, { holidays }) => {
      const results = [];

      for (const h of holidays) {
        // Skip duplicates silently
        const existing = await Holiday.findOne({
          date: new Date(h.date),
          isDeleted: { $ne: true },
        });
        if (existing) continue;

        // Hard delete any soft-deleted holiday on this date to satisfy unique index
        await Holiday.deleteOne({ date: new Date(h.date), isDeleted: true });

        const holiday = new Holiday({
          ...h,
          date: new Date(h.date),
        });
        await holiday.save();
        results.push(holiday);
      }

      return results;
    },
  },
};

export default holidayResolvers;
