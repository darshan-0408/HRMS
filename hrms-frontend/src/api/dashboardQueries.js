import { gql } from './apollo.js';

export const GET_DASHBOARD_STATS = gql`
  query GetDashboardStats($departmentId: ID) {
    getDashboardStats(departmentId: $departmentId) {
      totalEmployees
      pendingLeaves
      pendingApprovals
      onLeaveToday {
        empId
        name
        department
        leaveType
      }
      newHires {
        empId
        name
        designation
        doj
      }
      upcomingBirthdays {
        empId
        name
        department
        dob
      }
      workAnniversaries {
        empId
        name
        department
        doj
        years
      }
    }
  }
`;
