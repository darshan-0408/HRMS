import Employee from '../employee/Employee.model.js';
import LeaveApplication from '../leave-management/LeaveApplication.model.js';
import Movement from '../movement-management/Movement.model.js';
import Department from '../settings/department/Department.model.js';
import Designation from '../settings/designation/Designation.model.js';
import LeaveType from '../settings/leave-type/LeaveType.model.js';

const dashboardResolvers = {
  Query: {
    getDashboardStats: async (_, __, { tenant_id }) => {
      if (!tenant_id) throw new Error('Unauthorized');

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayEnd = new Date(today);
      todayEnd.setHours(23, 59, 59, 999);

      const currentDay = today.getDate();
      const currentMonth = today.getMonth(); // 0-indexed
      const currentYear = today.getFullYear();

      // --- 1. Total active employees ---
      const totalEmployees = await Employee.countDocuments({
        tenant_id,
        status: 'active',
        isDeleted: { $ne: true }
      });

      // --- 2. Pending leaves ---
      const pendingLeaves = await LeaveApplication.countDocuments({
        tenant_id,
        status: 'pending',
        isDeleted: { $ne: true }
      });

      // --- 3. Pending approvals (leaves + movements) ---
      const pendingLeaveApprovals = await LeaveApplication.countDocuments({
        tenant_id,
        status: 'pending',
        isDeleted: { $ne: true }
      });
      const pendingMovementApprovals = await Movement.countDocuments({
        tenant_id,
        status: 'pending'
      });
      const pendingApprovals = pendingLeaveApprovals + pendingMovementApprovals;

      // --- 4. On Leave Today ---
      const leavesToday = await LeaveApplication.find({
        tenant_id,
        status: 'approved',
        fromDate: { $lte: todayEnd },
        toDate: { $gte: today },
        isDeleted: { $ne: true }
      }).lean();

      const onLeaveToday = [];
      for (const leave of leavesToday) {
        const emp = await Employee.findById(leave.employeeId).populate('departmentId').lean();
        if (!emp) continue;
        const leaveType = await LeaveType.findById(leave.leaveTypeId).lean();
        onLeaveToday.push({
          empId: emp.empId,
          name: `${emp.firstName} ${emp.lastName}`,
          department: emp.departmentId?.deptName || '—',
          leaveType: leaveType?.leaveName || '—'
        });
      }

      // --- 5. New Hires (Last 30 Days) ---
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const recentHires = await Employee.find({
        tenant_id,
        status: 'active',
        isDeleted: { $ne: true },
        doj: { $gte: thirtyDaysAgo }
      }).populate('designationId').lean();

      const newHires = recentHires.map(emp => ({
        empId: emp.empId,
        name: `${emp.firstName} ${emp.lastName}`,
        designation: emp.designationId?.name || '—',
        doj: emp.doj
      }));

      // --- 6. Upcoming Birthdays (next 30 days) ---
      const allActiveEmps = await Employee.find({
        tenant_id,
        status: 'active',
        isDeleted: { $ne: true },
        dob: { $ne: null }
      }).populate('departmentId').lean();

      const upcomingBirthdays = [];
      for (const emp of allActiveEmps) {
        if (!emp.dob) continue;
        const dob = new Date(emp.dob);
        // Build this year's birthday
        let bday = new Date(currentYear, dob.getMonth(), dob.getDate());
        // If already passed this year, check next year
        if (bday < today) {
          bday = new Date(currentYear + 1, dob.getMonth(), dob.getDate());
        }
        const diffDays = Math.ceil((bday - today) / (1000 * 60 * 60 * 24));
        if (diffDays >= 0 && diffDays <= 30) {
          upcomingBirthdays.push({
            empId: emp.empId,
            name: `${emp.firstName} ${emp.lastName}`,
            department: emp.departmentId?.deptName || '—',
            dob: emp.dob
          });
        }
      }
      // Sort by nearest birthday
      upcomingBirthdays.sort((a, b) => {
        const aNext = getNextOccurrence(a.dob, today, currentYear);
        const bNext = getNextOccurrence(b.dob, today, currentYear);
        return aNext - bNext;
      });

      // --- 7. Work Anniversaries (exact day+month match today) ---
      const workAnniversaries = [];
      const allEmpsForAnniv = await Employee.find({
        tenant_id,
        status: 'active',
        isDeleted: { $ne: true },
        doj: { $ne: null }
      }).populate('departmentId').lean();

      for (const emp of allEmpsForAnniv) {
        const doj = new Date(emp.doj);
        const dojDay = doj.getDate();
        const dojMonth = doj.getMonth();
        const dojYear = doj.getFullYear();

        // Match exact day + month, but not the same year (i.e. at least 1 year)
        if (dojDay === currentDay && dojMonth === currentMonth && dojYear < currentYear) {
          workAnniversaries.push({
            empId: emp.empId,
            name: `${emp.firstName} ${emp.lastName}`,
            department: emp.departmentId?.deptName || '—',
            doj: emp.doj,
            years: currentYear - dojYear
          });
        }
      }

      return {
        totalEmployees,
        pendingLeaves,
        pendingApprovals,
        onLeaveToday,
        newHires,
        upcomingBirthdays,
        workAnniversaries
      };
    }
  }
};

function getNextOccurrence(dateStr, today, currentYear) {
  const d = new Date(dateStr);
  let next = new Date(currentYear, d.getMonth(), d.getDate());
  if (next < today) next = new Date(currentYear + 1, d.getMonth(), d.getDate());
  return next;
}

export default dashboardResolvers;
