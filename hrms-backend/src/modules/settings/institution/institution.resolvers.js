import Tenant from '../../../models/Tenant.model.js';

const institutionResolvers = {
  Query: {
    getInstitutionSettings: async (_, __, { tenant_id }) => {
      if (!tenant_id) throw new Error('Unauthorized');
      return await Tenant.findById(tenant_id);
    },
  },
  Mutation: {
    updateInstitutionSettings: async (_, { input }, { tenant_id, currentUser }) => {
      if (!tenant_id) throw new Error('Unauthorized');
      if (!['admin', 'owner'].includes(currentUser?.role)) {
        throw new Error('Unauthorized: Only Admin/Owner can update institution settings');
      }
      const updated = await Tenant.findByIdAndUpdate(
        tenant_id,
        { $set: input },
        { new: true }
      );
      if (!updated) throw new Error('Tenant not found');
      return updated;
    },
  },
};

export default institutionResolvers;
