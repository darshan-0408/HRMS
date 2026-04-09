import Stream from './Stream.model.js';

const streamResolvers = {
  Query: {
    getStreams: async (_, __, { tenant_id }) => {
      if (!tenant_id) throw new Error("Unauthorized");
      return await Stream.find({ tenantId: tenant_id });
    },
    getStream: async (_, { id }, { tenant_id }) => {
      if (!tenant_id) throw new Error("Unauthorized");
      return await Stream.findOne({ _id: id, tenantId: tenant_id });
    }
  },
  Mutation: {
    createStream: async (_, { input }, { tenant_id, currentUser }) => {
      if (!tenant_id) throw new Error("Unauthorized");
      if (currentUser.role !== 'owner' && currentUser.role !== 'admin') {
        throw new Error("Insufficient permissions");
      }
      return await Stream.create({ ...input, tenantId: tenant_id });
    },
    updateStream: async (_, { id, input }, { tenant_id, currentUser }) => {
      if (!tenant_id) throw new Error("Unauthorized");
      if (currentUser.role !== 'owner' && currentUser.role !== 'admin') {
        throw new Error("Insufficient permissions");
      }
      const updated = await Stream.findOneAndUpdate(
        { _id: id, tenantId: tenant_id },
        { ...input },
        { new: true }
      );
      if (!updated) throw new Error("Stream not found");
      return updated;
    },
    deleteStream: async (_, { id }, { tenant_id, currentUser }) => {
      if (!tenant_id) throw new Error("Unauthorized");
      if (currentUser.role !== 'owner' && currentUser.role !== 'admin') {
        throw new Error("Insufficient permissions");
      }
      const deleted = await Stream.findOneAndDelete({ _id: id, tenantId: tenant_id });
      return !!deleted;
    }
  }
};

export default streamResolvers;
