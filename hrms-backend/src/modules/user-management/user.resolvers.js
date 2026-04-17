import User from '../../models/User.model.js';
import Employee from '../employee/Employee.model.js'; // to ensure it's registered
import { emitEvent } from '../event-register/emitEvent.js';

const userResolvers = {
  Query: {
    getUsers: async (_, { role, isActive, search }, { currentUser }) => {
      if (!currentUser) throw new Error('Not authenticated');

      const filter = {
        tenant_id: currentUser.tenant_id
      };

      // Hide super-admins and owners from standard management
      filter.role = { $nin: ['super-admin', 'owner'] };

      if (role) filter.role = role;
      if (isActive !== undefined) filter.isActive = isActive;

      if (search) {
        const regex = new RegExp(search, 'i');
        filter.$or = [
          { email: regex }
        ];
      }

      const users = await User.find(filter).populate('employee_id');

      // The schema defines 'employee' natively mapping to user.employee_id
      return {
        users: users,
        total: users.length
      };
    }
  },

  Mutation: {
    updateUserRole: async (_, { id, role }, { currentUser }) => {
      if (!currentUser) throw new Error('Not authenticated');
      if (currentUser.role !== 'owner') {
        throw new Error('Unauthorized: Only a tenant OWNER can modify roles.');
      }

      if (!['admin', 'member'].includes(role)) {
        throw new Error('Invalid role specified.');
      }

      const updatedUser = await User.findOneAndUpdate(
        { _id: id, tenant_id: currentUser.tenant_id },
        { role },
        { new: true }
      ).populate('employee_id');

      if (!updatedUser) throw new Error('User not found.');
      return updatedUser;
    },

    toggleUserStatus: async (_, { id, isActive }, { currentUser }) => {
      if (!currentUser) throw new Error('Not authenticated');
      if (currentUser.role !== 'owner') {
        throw new Error('Unauthorized: Only a tenant OWNER can toggle user limits/status.');
      }

      // If re-activating, force role to member
      const updatePayload = { isActive };
      if (isActive === true) {
         updatePayload.role = 'member';
      }

      const updatedUser = await User.findOneAndUpdate(
        { _id: id, tenant_id: currentUser.tenant_id },
        updatePayload,
        { new: true }
      ).populate('employee_id');

      if (!updatedUser) throw new Error('User not found.');

      // Also sync Employee status if they have one
      if (updatedUser.employee_id) {
        const emp = updatedUser.employee_id;
        await Employee.findByIdAndUpdate(
          emp._id,
          { status: isActive ? 'active' : 'inactive' }
        );

        // Emit lifecycle event for the employee register
        emitEvent({
          employeeId: emp._id,
          eventType: 'lifecycle',
          eventAction: isActive ? 'lifecycle.reactivated' : 'lifecycle.relieved',
          tags: ['lifecycle', isActive ? 'reactivated' : 'relieved', 'status-change'],
          title: `Employee ${isActive ? 'Reactivated' : 'Relieved'} — ${emp.firstName} ${emp.lastName}`,
          description: `Status changed to ${isActive ? 'active' : 'inactive'} via User Management`,
          metadata: {
            empId: emp.empId,
            source: 'User Management',
            [isActive ? 'reactivationDate' : 'relieveDate']: new Date().toISOString()
          },
          sourceCollection: 'User',
          sourceDocumentId: updatedUser._id.toString(),
          effectiveDate: new Date(),
          actor: currentUser.userId || 'system',
        });
      }

      return updatedUser;
    }
  },

  ExtendedUser: {
    employee: (parent) => parent.employee_id, // since populated
    createdAt: (parent) => parent.createdAt?.toISOString()
  },

  EmployeeInfo: {
    department: (parent) => {
      const dept = parent.department || parent.departmentId;
      if (!dept) return null;
      // Depending on if it's populated or an ObjectId, handle cleanly:
      return { _id: dept._id ? dept._id.toString() : dept.toString() };
    }
  }
};

export default userResolvers;
