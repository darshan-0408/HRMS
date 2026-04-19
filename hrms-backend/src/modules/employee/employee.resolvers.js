import Employee from './Employee.model.js';
import Department from '../settings/department/Department.model.js';
import Designation from '../settings/designation/Designation.model.js';
import EmployeeType from '../settings/employee-type/EmployeeType.model.js';
import EmployeeCategory from '../settings/employee-category/EmployeeCategory.model.js';
import { generateEmpId } from '../../utils/empIdGenerator.js';
import User from '../user-management/User.model.js';
import { emitEvent } from '../event-register/emitEvent.js';

async function getActorName(currentUser) {
  if (!currentUser) return 'System';

  let roleDisplay = '';
  if (currentUser.role) {
    const r = currentUser.role;
    if (r === 'super-admin') roleDisplay = ' (Super Admin)';
    else if (r === 'hod') roleDisplay = ' (HOD)';
    else if (r === 'admin') roleDisplay = ' (Admin)';
    else if (r === 'owner') roleDisplay = ' (Owner)';
    else if (r !== 'member') roleDisplay = ` (${r.charAt(0).toUpperCase() + r.slice(1)})`;
  }

  if (currentUser.employee_id) {
    const emp = await Employee.findById(currentUser.employee_id);
    if (emp) {
      const title = emp.title ? `${emp.title}. ` : '';
      return `${title}${emp.firstName} ${emp.lastName}${roleDisplay}`.trim();
    }
  }
  return `Administrator${roleDisplay}`;
}

async function getEmployeeName(employeeId) {
  if (!employeeId) return 'Employee';
  const emp = await Employee.findById(employeeId);
  if (emp) {
    const title = emp.title ? `${emp.title}. ` : '';
    return `${title}${emp.firstName} ${emp.lastName}`.trim();
  }
  return 'Employee';
}

const buildFilter = (filter = {}) => {
  const query = { isDeleted: false };
  if (filter.status) query.status = filter.status;
  if (filter.departmentId) query.departmentId = filter.departmentId;
  if (filter.designationId) query.designationId = filter.designationId;
  if (filter.empTypeId) query.empTypeId = filter.empTypeId;
  if (filter.empCategoryId) query.empCategoryId = filter.empCategoryId;
  if (filter.search) {
    const regex = new RegExp(filter.search, 'i');
    query.$or = [
      { firstName: regex },
      { lastName: regex },
      { email: regex },
      { empId: regex },
      { mobile: regex },
    ];
  }
  return query;
};

const employeeResolvers = {
  Query: {
    listEmployees: async (_, { filter, page = 1, limit = 20 }, { currentUser }) => {
      const query = buildFilter(filter);

      // RBAC: member sees only their own employee record
      if (currentUser?.role === 'member' && currentUser?.employee_id) {
        query._id = currentUser.employee_id;
      }

      // RBAC: HOD sees only their department's employees
      if (currentUser?.role === 'hod' && currentUser?.departmentId) {
        query.departmentId = currentUser.departmentId;
      }

      const skip = (page - 1) * limit;
      const [employees, total] = await Promise.all([
        Employee.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit),
        Employee.countDocuments(query),
      ]);
      return {
        employees,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      };
    },
    getEmployee: async (_, { id }) => Employee.findById(id),
    countEmployees: async (_, { filter }, { currentUser }) => {
      const query = buildFilter(filter);

      // RBAC scoping for count as well
      if (currentUser?.role === 'member' && currentUser?.employee_id) {
        query._id = currentUser.employee_id;
      }
      if (currentUser?.role === 'hod' && currentUser?.departmentId) {
        query.departmentId = currentUser.departmentId;
      }

      return Employee.countDocuments(query);
    },
  },

  Mutation: {
    createEmployee: async (_, { input }, { currentUser }) => {
      // Validate unique email
      if (input.email) {
        const existingEmailUser = await User.findOne({ email: input.email.toLowerCase() });
        const existingEmailEmployee = await Employee.findOne({ email: input.email.toLowerCase() });
        if (existingEmailUser || existingEmailEmployee) {
          throw new Error('Email ID already exists. Please use a unique email address.');
        }
      }

      // Validate cross-entity refs
      if (input.departmentId) {
        const dept = await Department.findOne({ _id: input.departmentId, isDeleted: false });
        if (!dept) throw new Error('Department not found or has been deleted');
      }
      if (input.designationId) {
        const desig = await Designation.findOne({ _id: input.designationId, isDeleted: false });
        if (!desig) throw new Error('Designation not found or has been deleted');
      }
      const empId = await generateEmpId();
      const employee = new Employee({ ...input, empId });
      await employee.save();

      // Auto-provision User Account
      try {
        await User.create({

          email: input.email,
          password: 'Qwerty@123',
          role: 'member',
          requiresPasswordChange: true,
          employee_id: employee._id,
          // Extract explicitly from currentUser scope to avoid async hook desyncs
          tenant_id: currentUser?.tenant_id || employee.tenant_id
        });
      } catch (err) {
        console.error('Failed to provision user for employee:', err.message);
      }

      // Emit lifecycle event
      const actorName = await getActorName(currentUser);
      const joinedName = `${employee.title ? employee.title + '. ' : ''}${employee.firstName} ${employee.lastName}`.trim();
      emitEvent({
        employeeId: employee._id,
        eventType: 'lifecycle',
        eventAction: 'lifecycle.joined',
        tags: ['lifecycle', 'joined'],
        title: `Employee Joined — ${joinedName}`,
        description: `${actorName} added employee ${joinedName} (Emp ID: ${empId}) to the system. DOJ: ${input.doj}`,
        metadata: { empId, departmentId: input.departmentId, designationId: input.designationId, doj: input.doj },
        sourceCollection: 'Employee',
        sourceDocumentId: employee._id,
        effectiveDate: input.doj ? new Date(input.doj) : new Date(),
      });

      return employee;
    },

    updateEmployee: async (_, { id, input }, { currentUser }) => {
      const oldEmployee = await Employee.findById(id).lean();

      // Validate unique email if changing
      if (input.email && input.email.toLowerCase() !== (oldEmployee.email || '').toLowerCase()) {
        const existingEmailUser = await User.findOne({ email: input.email.toLowerCase() });
        const existingEmailEmployee = await Employee.findOne({ email: input.email.toLowerCase() });
        if (existingEmailUser || existingEmailEmployee) {
          throw new Error('Email ID already exists. Please use a unique email address.');
        }
      }

      if (input.departmentId) {
        const dept = await Department.findOne({ _id: input.departmentId, isDeleted: false });
        if (!dept) throw new Error('Department not found or has been deleted');
      }
      if (input.designationId) {
        const desig = await Designation.findOne({ _id: input.designationId, isDeleted: false });
        if (!desig) throw new Error('Designation not found or has been deleted');
      }
      const updated = await Employee.findByIdAndUpdate(id, input, { new: true, runValidators: true });

      // Synchronize User collection email if the email was successfully changed
      if (input.email && input.email.toLowerCase() !== (oldEmployee.email || '').toLowerCase()) {
        try {
          await User.findOneAndUpdate(
            { employee_id: id },
            { email: input.email.toLowerCase() }
          );
        } catch (err) {
          console.error('Failed to sync updated email to User collection:', err.message);
        }
      }

      // Detect changed fields for event metadata
      const changedFields = [];
      if (oldEmployee) {
        for (const key of Object.keys(input)) {
          const oldVal = oldEmployee[key]?.toString?.() ?? oldEmployee[key];
          const newVal = input[key]?.toString?.() ?? input[key];
          if (oldVal !== newVal) changedFields.push(key);
        }
      }

      if (changedFields.length > 0) {
        const actorName = await getActorName(currentUser);
        const empName = await getEmployeeName(id);
        const isSelf = currentUser && currentUser.employee_id && currentUser.employee_id.toString() === id.toString();
        emitEvent({
          employeeId: id,
          eventType: 'lifecycle',
          eventAction: 'lifecycle.profile_updated',
          tags: ['lifecycle', 'profile-updated', ...changedFields],
          title: `Profile Updated by ${actorName}`,
          description: isSelf
              ? `${actorName} updated their own profile fields: ${changedFields.join(', ')}`
              : `${actorName} updated profile fields for ${empName}: ${changedFields.join(', ')}`,
          metadata: { changedFields, oldValues: oldEmployee ? Object.fromEntries(changedFields.map(f => [f, oldEmployee[f]])) : {} },
          sourceCollection: 'Employee',
          sourceDocumentId: id,
        });
      }

      return updated;
    },

    deleteEmployee: async (_, { id }, { currentUser }) => {
      const emp = await Employee.findByIdAndUpdate(id, { status: 'inactive' }, { new: true });
      if (emp) {
        // Deactivate User login natively
        try {
          await User.findOneAndUpdate({ employee_id: id }, { isActive: false });
        } catch(e) {}

        const actorName = await getActorName(currentUser);
        const relievedName = `${emp.title ? emp.title + '. ' : ''}${emp.firstName} ${emp.lastName}`.trim();
        emitEvent({
          employeeId: id,
          eventType: 'lifecycle',
          eventAction: 'lifecycle.relieved',
          tags: ['lifecycle', 'relieved', 'status-change'],
          title: `Employee Relieved by ${actorName}`,
          description: `${actorName} relieved ${relievedName}. Status changed to inactive.`,
          metadata: { empId: emp.empId, relieveDate: new Date().toISOString() },
          sourceCollection: 'Employee',
          sourceDocumentId: id,
          effectiveDate: new Date(),
        });
      }
      return emp;
    },

    restoreEmployee: async (_, { id }, { currentUser }) => {
      const emp = await Employee.findByIdAndUpdate(id, { isDeleted: false, status: 'active' }, { new: true });
      if (emp) {
        // Reactivate User login when restoring
        try {
          // Re-activate as MEMBER to be safe, requiring them to be promoted back to ADMIN if they were one
          await User.findOneAndUpdate({ employee_id: id }, { isActive: true, role: 'member' });
        } catch(e) {}

        const actorName = await getActorName(currentUser);
        const reactivatedName = `${emp.title ? emp.title + '. ' : ''}${emp.firstName} ${emp.lastName}`.trim();
        emitEvent({
          employeeId: id,
          eventType: 'lifecycle',
          eventAction: 'lifecycle.reactivated',
          tags: ['lifecycle', 'reactivated', 'status-change'],
          title: `Employee Reactivated by ${actorName}`,
          description: `${actorName} reactivated ${reactivatedName}. Status restored to active.`,
          metadata: { empId: emp.empId, reactivationDate: new Date().toISOString() },
          sourceCollection: 'Employee',
          sourceDocumentId: id,
          effectiveDate: new Date(),
        });
      }
      return emp;
    },
  },

  // Field resolvers for nested entity population
  Employee: {
    name: (parent) => `${parent.firstName} ${parent.lastName}`.trim(),
    department: async (parent) => {
      if (!parent.departmentId) return null;
      return Department.findById(parent.departmentId);
    },
    designation: async (parent) => {
      if (!parent.designationId) return null;
      return Designation.findById(parent.designationId);
    },
    empType: async (parent) => {
      if (!parent.empTypeId) return null;
      return EmployeeType.findById(parent.empTypeId);
    },
    empCategory: async (parent) => {
      if (!parent.empCategoryId) return null;
      return EmployeeCategory.findById(parent.empCategoryId);
    },
    reportingEmployee: async (parent) => {
      if (!parent.reportingTo) return null;
      return Employee.findById(parent.reportingTo);
    },
    doj: (parent) => parent.doj ? parent.doj.toISOString().split('T')[0] : null,
    dob: (parent) => parent.dob ? parent.dob.toISOString().split('T')[0] : null,
    createdAt: (parent) => parent.createdAt?.toISOString(),
    updatedAt: (parent) => parent.updatedAt?.toISOString(),
  },
};

export default employeeResolvers;
