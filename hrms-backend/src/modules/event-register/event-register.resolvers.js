import EmployeeEvent from './EmployeeEvent.model.js';
import Employee from '../employee/Employee.model.js';

const eventRegisterResolvers = {
  Query: {
    getEmployeeEvents: async (_, { employeeId, filter = {}, page = 1, limit = 20 }) => {
      const query = { employeeId };

      // Event type filter
      if (filter.eventType) {
        query.eventType = filter.eventType;
      }

      // Tags filter (AND match — all specified tags must be present)
      if (filter.tags && filter.tags.length > 0) {
        query.tags = { $all: filter.tags };
      }

      // Date range filter on eventDate
      if (filter.fromDate || filter.toDate) {
        query.eventDate = {};
        if (filter.fromDate) {
          query.eventDate.$gte = new Date(filter.fromDate);
        }
        if (filter.toDate) {
          const end = new Date(filter.toDate);
          end.setHours(23, 59, 59, 999);
          query.eventDate.$lte = end;
        }
      }

      // Free text search on title/description
      if (filter.search) {
        const searchRegex = new RegExp(filter.search, 'i');
        query.$or = [
          { title: searchRegex },
          { description: searchRegex },
        ];
      }

      const total = await EmployeeEvent.countDocuments(query);
      const events = await EmployeeEvent.find(query)
        .sort({ eventDate: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean();

      return {
        events,
        total,
        page,
        totalPages: Math.ceil(total / limit) || 1,
      };
    },

    getEmployeeEventStats: async (_, { employeeId }) => {
      const base = { employeeId };

      const [totalEvents, leaveEvents, movementEvents, lifecycleEvents, holidayEvents, balanceEvents] =
        await Promise.all([
          EmployeeEvent.countDocuments(base),
          EmployeeEvent.countDocuments({ ...base, eventType: 'leave' }),
          EmployeeEvent.countDocuments({ ...base, eventType: 'movement' }),
          EmployeeEvent.countDocuments({ ...base, eventType: 'lifecycle' }),
          EmployeeEvent.countDocuments({ ...base, eventType: 'holiday' }),
          EmployeeEvent.countDocuments({ ...base, eventType: 'balance' }),
        ]);

      return {
        totalEvents,
        leaveEvents,
        movementEvents,
        lifecycleEvents,
        holidayEvents,
        balanceEvents,
      };
    },
  },

  EmployeeEvent: {
    employee: async (event) => {
      if (!event.employeeId) return null;
      return Employee.findById(event.employeeId);
    },
    eventDate: (event) => {
      return event.eventDate ? new Date(event.eventDate).toISOString() : null;
    },
    effectiveDate: (event) => {
      return event.effectiveDate ? new Date(event.effectiveDate).toISOString().split('T')[0] : null;
    },
  },
};

export default eventRegisterResolvers;
