import Department from './Department.model.js';
import User from '../../user-management/User.model.js';

const departmentResolvers = {
  Query: {
    listDepartments: async () => {
      return Department.find({ isDeleted: false }).sort({ deptName: 1 });
    },
    getDepartment: async (_, { id }) => {
      return Department.findById(id);
    },
  },
  Mutation: {
    createDepartment: async (_, { input }) => {
      const dept = new Department(input);
      return dept.save();
    },
    updateDepartment: async (_, { id, input }) => {
      return Department.findByIdAndUpdate(id, input, { new: true, runValidators: true });
    },
    deleteDepartment: async (_, { id }) => {
      return Department.findByIdAndUpdate(id, { isDeleted: true }, { new: true });
    },
    restoreDepartment: async (_, { id }) => {
      return Department.findByIdAndUpdate(id, { isDeleted: false }, { new: true });
    },
    setDepartmentHOD: async (_, { departmentId, userId }, { currentUser }) => {
      if (!currentUser || !['admin', 'owner'].includes(currentUser.role)) {
        throw new Error('Only admin or owner can assign HOD');
      }

      const dept = await Department.findById(departmentId);
      if (!dept) throw new Error('Department not found');

      // If removing HOD (userId is null), clear the old HOD
      if (!userId) {
        if (dept.hodUserId) {
          // Reset old HOD back to member role
          await User.findByIdAndUpdate(dept.hodUserId, {
            role: 'member',
            departmentId: null,
          });
        }
        dept.hodUserId = null;
        await dept.save();
        return dept;
      }

      const user = await User.findById(userId);
      if (!user) throw new Error('User not found');

      // If there was a previous HOD for this dept, demote them
      if (dept.hodUserId && dept.hodUserId.toString() !== userId) {
        await User.findByIdAndUpdate(dept.hodUserId, {
          role: 'member',
          departmentId: null,
        });
      }

      // If this user was HOD of another department, clear that
      if (user.departmentId && user.departmentId.toString() !== departmentId) {
        await Department.findByIdAndUpdate(user.departmentId, { hodUserId: null });
      }

      // Promote user to HOD and link department
      await User.findByIdAndUpdate(userId, {
        role: 'hod',
        departmentId: departmentId,
      });

      // Set HOD on department
      dept.hodUserId = userId;
      await dept.save();

      return dept;
    },
  },
  Department: {
    hodUser: async (parent) => {
      if (!parent.hodUserId) return null;
      const user = await User.findById(parent.hodUserId);
      if (!user) return null;
      return {
        ...user.toObject(),
        employeeId: user.employee_id || null,
        departmentId: user.departmentId || null,
      };
    },
  },
};

export default departmentResolvers;
