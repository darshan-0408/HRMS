import gql from 'graphql-tag';

const dashboardTypeDefs = gql`
  type OnLeaveItem {
    empId: String
    name: String
    department: String
    leaveType: String
  }

  type NewHireItem {
    empId: String
    name: String
    designation: String
    doj: Date
  }

  type BirthdayItem {
    empId: String
    name: String
    department: String
    dob: Date
  }

  type AnniversaryItem {
    empId: String
    name: String
    department: String
    doj: Date
    years: Int
  }

  type DashboardStats {
    totalEmployees: Int
    pendingLeaves: Int
    pendingApprovals: Int
    onLeaveToday: [OnLeaveItem]
    newHires: [NewHireItem]
    upcomingBirthdays: [BirthdayItem]
    workAnniversaries: [AnniversaryItem]
  }

  extend type Query {
    getDashboardStats(departmentId: ID): DashboardStats
  }
`;

export default dashboardTypeDefs;
