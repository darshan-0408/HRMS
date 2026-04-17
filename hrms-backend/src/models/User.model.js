import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const UserSchema = new mongoose.Schema(
  {

    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    password: { type: String, required: true },
    role: { type: String, enum: ['super-admin', 'owner', 'admin', 'hod', 'member'], default: 'member' },
    requiresPasswordChange: { type: Boolean, default: false },
    tenant_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Tenant',
      required: false // Optional for Super Admins
    },
    // Reference to the employee profile if applicable
    employee_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
    // Department that this HOD manages (used for role-based data scoping)
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true
  }
);



// Hash password before saving
UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

// Method to verify password
UserSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model('User', UserSchema);
export default User;
