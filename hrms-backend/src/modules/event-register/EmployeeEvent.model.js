import mongoose from 'mongoose';
import { tenantPlugin } from '../../config/tenantPlugin.js';

const EmployeeEventSchema = new mongoose.Schema(
  {
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    eventAction: {
      type: String,
      required: true,
      trim: true,
    },
    tags: {
      type: [String],
      default: [],
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    sourceCollection: {
      type: String,
      trim: true,
    },
    sourceDocumentId: {
      type: String,
      trim: true,
    },
    effectiveDate: {
      type: Date,
    },
    eventDate: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
    actor: {
      type: String,
      default: 'system',
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  }
);

EmployeeEventSchema.plugin(tenantPlugin);

// Timeline queries — employee event history sorted by date
EmployeeEventSchema.index({ tenant_id: 1, employeeId: 1, eventDate: -1 });

// Filtered queries by event type
EmployeeEventSchema.index({ tenant_id: 1, employeeId: 1, eventType: 1 });

// Tag-based filtering (multikey index)
EmployeeEventSchema.index({ tenant_id: 1, employeeId: 1, tags: 1 });

// Source-document lookups for traceability
EmployeeEventSchema.index({ tenant_id: 1, sourceCollection: 1, sourceDocumentId: 1 });

// Text index for free-text search on title/description
EmployeeEventSchema.index({ title: 'text', description: 'text' });

const EmployeeEvent = mongoose.model('EmployeeEvent', EmployeeEventSchema);
export default EmployeeEvent;
