import jwt from 'jsonwebtoken';
import User from '../../models/User.model.js';
import Tenant from '../../models/Tenant.model.js';

const authResolvers = {
  Mutation: {
    login: async (_, { username, password }) => {
      // Find user by username OR email
      const user = await User.findOne({
        $or: [{ username }, { email: username.toLowerCase() }]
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
        process.env.JWT_SECRET || 'secret',
        { expiresIn: '1d' }
      );

      return {
        token,
        user: {
          ...user.toObject(),
          tenant_id: user.tenant_id?._id || null,
          tenant: user.tenant_id || null,
          employeeId: user.employee_id || null,
          departmentId: user.departmentId || null,
        }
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
  },
  Query: {
    me: async (_, __, { currentUser }) => {
      if (!currentUser) return null;
      const user = await User.findById(currentUser.userId).populate('tenant_id');
      if (!user) return null;
      return {
        ...user.toObject(),
        tenant_id: user.tenant_id?._id || null,
        tenant: user.tenant_id || null,
        employeeId: user.employee_id || null,
        departmentId: user.departmentId || null,
      };
    },
  },
};

export default authResolvers;
