import mongoose from 'mongoose';

const programSchema = new mongoose.Schema({
  code: { type: String, required: true },
  name: { type: String, required: true }
});

const streamSchema = new mongoose.Schema({
  tenantId: { type: String, required: true, index: true },
  streamName: { type: String, required: true },
  streamCode: { type: String, required: true },
  streamLevel: { type: String, required: true },
  durationYears: { type: Number, required: true },
  noOfTerms: { type: Number, required: true },
  termDurationMonths: { type: Number, required: true },
  programs: [programSchema]
}, { timestamps: true });

export default mongoose.models.Stream || mongoose.model('Stream', streamSchema);
