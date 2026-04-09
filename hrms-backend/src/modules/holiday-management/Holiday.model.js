import mongoose from 'mongoose';
import { tenantPlugin } from '../../config/tenantPlugin.js';

const HolidaySchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    date: { type: Date, required: true },
    type: {
      type: String,
      enum: ['gazetted', 'restricted', 'institutional'],
      default: 'gazetted',
    },
    description: { type: String, default: '' },
    year: { type: Number, required: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

HolidaySchema.plugin(tenantPlugin);

// One holiday per date per tenant
HolidaySchema.index({ tenant_id: 1, date: 1 }, { unique: true });
HolidaySchema.index({ tenant_id: 1, year: 1 });

const Holiday = mongoose.model('Holiday', HolidaySchema);
export default Holiday;
