import mongoose from 'mongoose';
import Employee from '../../employee/Employee.model.js';
import LeaveType from '../../settings/leave-type/LeaveType.model.js';

export const LeaveApplication = {
  employee: async (app) => {
    if (!app.employeeId) return null;
    if (mongoose.isValidObjectId(app.employeeId)) {
      return await Employee.findById(app.employeeId);
    }
    return await Employee.findOne({ empId: app.employeeId });
  },
  leaveType: async (app) => await LeaveType.findById(app.leaveTypeId),
};

export const LeaveBalance = {
  leaveType: async (bal) => await LeaveType.findById(bal.leaveTypeId),
};
