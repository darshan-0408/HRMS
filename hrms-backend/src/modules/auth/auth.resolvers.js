import jwt from 'jsonwebtoken';
import User from '../user-management/User.model.js';
import Tenant from '../settings/institution/Tenant.model.js';
import Employee from '../employee/Employee.model.js';
import Department from '../settings/department/Department.model.js';

async function populateUserDetails(userObj) {
  const result = {
    ...userObj,
    tenant_id: userObj.tenant_id?._id || userObj.tenant_id || null,
    tenant: userObj.tenant_id || null,
    employeeId: userObj.employee_id || null,
    departmentId: userObj.departmentId || null,
    title: '',
    firstName: '',
    lastName: '',
    departmentName: '',
  };

  if (userObj.employee_id) {
    const emp = await Employee.findById(userObj.employee_id);
    if (emp) {
      result.title = emp.title || '';
      result.firstName = emp.firstName || '';
      result.lastName = emp.lastName || '';
    }
  }

  if (userObj.departmentId) {
    const dept = await Department.findById(userObj.departmentId);
    if (dept) {
      result.departmentName = dept.deptName || '';
    }
  }

  return result;
}

const authResolvers = {
  Mutation: {
    login: async (_, { email, password }) => {
      // Find user by email
      const user = await User.findOne({
        email: email.toLowerCase()
      }).populate('tenant_id');
      if (!user) {
        throw new Error('Invalid credentials');
      }

      // Block inactive users
      if (!user.isActive) {
        throw new Error('Your account has been deactivated. Please contact the administrator.');
      }

      // Check password
      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        throw new Error('Invalid credentials');
      }

      // Generate JWT with employee_id and departmentId for RBAC
      const token = jwt.sign(
        {
          userId: user._id,
          tenant_id: user.tenant_id?._id || null, // Handle Super Admin
          role: user.role,
          employee_id: user.employee_id || null,
          departmentId: user.departmentId || null,
        },
        process.env.JWT_SECRET || 'super_secret_hrms_key_123',
        { expiresIn: '1d' }
      );

      const populatedUser = await populateUserDetails(user.toObject());
      return {
        token,
        user: populatedUser
      };
    },
    verifyAdminPassword: async (_, { password }, { currentUser }) => {
      if (!currentUser) throw new Error('Not authenticated');
      const user = await User.findById(currentUser.userId);
      if (!user) throw new Error('User not found');
      const isMatch = await user.comparePassword(password);
      return isMatch;
    },
    setupPassword: async (_, { password }, { currentUser }) => {
      if (!currentUser) throw new Error('Not authenticated');
      const user = await User.findById(currentUser.userId);
      if (!user) throw new Error('User not found');

      user.password = password;
      user.requiresPasswordChange = false;
      await user.save();

      return true;
    },
    changePassword: async (_, { currentPassword, newPassword }, { currentUser }) => {
      if (!currentUser) throw new Error('Not authenticated');

      const user = await User.findById(currentUser.userId);
      if (!user) throw new Error('User not found');

      const isMatch = await user.comparePassword(currentPassword);
      if (!isMatch) throw new Error('Current password is incorrect');

      user.password = newPassword;
      await user.save();

      return true;
    },
  },
  Query: {
    me: async (_, __, { currentUser }) => {
      if (!currentUser) return null;
      const user = await User.findById(currentUser.userId).populate('tenant_id');
      if (!user) return null;
      return await populateUserDetails(user.toObject());
    },
  },
};

export default authResolvers;
