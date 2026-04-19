import Movement from '../Movement.model.js';
import Employee from '../../employee/Employee.model.js';
import Department from '../../settings/department/Department.model.js';
import { formatMovementResult } from './helpers.js';

export default {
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

    const data = dataRaw.map(m => formatMovementResult(m.toObject()));

    return { data, total, page, totalPages: Math.ceil(total / limit) };
  },
  employeeMovements: async (_, { empId, page, limit }) => {
    const query = { employeeId: empId };
    const skip = (page - 1) * limit;
    const total = await Movement.countDocuments(query);
    const dataRaw = await Movement.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).populate({ path: 'employeeId', populate: { path: 'departmentId' } });

    const data = dataRaw.map(m => formatMovementResult(m.toObject()));

    return { data, total, page, totalPages: Math.ceil(total / limit) };
  }
};
