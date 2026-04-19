import Tenant from '../settings/institution/Tenant.model.js';
import User from '../user-management/User.model.js';
import MovementSetting from '../settings/movement-setting/MovementSetting.model.js';
import { contextStore } from '../../config/contextStore.js';

const provisioningResolvers = {
  Query: {
    listTenants: async (_, __, { currentUser }) => {
      if (!currentUser || currentUser.role !== 'super-admin') {
        throw new Error('Unauthorized: Only Super Admin can list tenants');
      }
      const tenants = await Tenant.find({});
      return tenants.map(t => ({
        ...t.toObject(),
        createdAt: t.createdAt ? t.createdAt.getTime().toString() : Date.now().toString()
      }));
    }
  },
  Mutation: {
    registerTenant: async (_, { input }, { currentUser }) => {
      // 0. Authorization
      if (!currentUser || currentUser.role !== 'super-admin') {
        throw new Error('Unauthorized: Only Super Admin can register tenants');
      }

      // 1. Transactionally creation? (For now sequential)
      // Check for code unique
      const exists = await Tenant.findOne({ code: input.code.toUpperCase() });
      if (exists) throw new Error('Tenant code already exists');

      // Create Tenant
      const tenant = await Tenant.create({
        institutionName: input.institutionName,
        code: input.code.toUpperCase(),
        logoUrl: input.logoUrl || '',
        email: input.ownerEmail
      });

      // Switch context to new tenant for bootstrapping
      await contextStore.run({ tenant_id: tenant._id.toString() }, async () => {
        // Create Initial Owner
        await User.create({
          email: input.ownerEmail,
          password: input.ownerPassword,
          tenant_id: tenant._id,
          role: 'owner',
          requiresPasswordChange: false
        });

        // Bootstrap only operational defaults (no org-specific seed data)
        await MovementSetting.create({
          limitCount: 4,
          limitFrequency: 'monthly',
          maxDurationMinutes: 120,
          daysBeforeApply: 1,
          autoApprovalEnabled: true
        });

        console.log(`✅ Bootstrapped new tenant: ${tenant.institutionName} (${tenant.code})`);
      });

      // Find the owner user created to return
      const owner = await User.findOne({ email: input.ownerEmail });

      return {
        success: true,
        message: `Tenant ${tenant.institutionName} registered and bootstrapped successfully.`,
        tenant,
        owner
      };
    },
    toggleTenantStatus: async (_, { id }, { currentUser }) => {
      if (!currentUser || currentUser.role !== 'super-admin') {
        throw new Error('Unauthorized');
      }
      const tenant = await Tenant.findById(id);
      if (!tenant) throw new Error('Tenant not found');

      tenant.isActive = !tenant.isActive;
      await tenant.save();

      return {
        ...tenant.toObject(),
        createdAt: tenant.createdAt ? tenant.createdAt.getTime().toString() : Date.now().toString()
      };
    }
  }
};

export default provisioningResolvers;
