import gql from 'graphql-tag';

const reportTypeDefs = gql`
  # --- Shared employee info embedded in every report row ---
  type ReportEmployeeInfo {
    empId: String
    title: String
    firstName: String
    lastName: String
    designation: String
    department: String
    departmentShortName: String
    departmentId: ID
  }

  # --- Report 1: Monthly Leave ---
  type MonthlyLeaveRow {
    employee: ReportEmployeeInfo
    leaveType: String
    appliedLeaves: Float
    balanceLeaves: Float
  }

  # --- Report 2: Daily Leave ---
  type DailyLeaveRow {
    employee: ReportEmployeeInfo
    leaveType: String
    leaveDate: Date
    reason: String
  }

  # --- Report 3: Daily Movement ---
  type DailyMovementRow {
    employee: ReportEmployeeInfo
    movementDate: Date
    startTime: String
    endTime: String
    reason: String
    status: String
  }

  # --- Report 4: Monthly Movement ---
  type MonthlyMovementRow {
    employee: ReportEmployeeInfo
    movementDate: Date
    startTime: String
    endTime: String
    status: String
    reason: String
  }

  # --- Report 5: Leave Approval ---
  type LeaveApprovalRow {
    employee: ReportEmployeeInfo
    leaveType: String
    fromDate: Date
    toDate: Date
    totalDays: Float
    appliedOn: Date
    hodDecision: String
    adminDecision: String
    status: String
  }

  # --- Report 6: Leave Balance ---
  type LeaveBalanceEntry {
    leaveTypeId: ID
    leaveCode: String
    leaveName: String
    allotted: Float
    consumed: Float
    remaining: Float
  }

  type LeaveBalanceRow {
    employee: ReportEmployeeInfo
    balances: [LeaveBalanceEntry]
  }

  # --- Report 7: Employee Register ---
  type EmployeeRegisterRow {
    employee: ReportEmployeeInfo
    email: String
    mobile: String
    doj: Date
    status: String
  }

  # --- Report 8: Holiday Calendar ---
  type HolidayCalendarRow {
    id: ID
    name: String
    date: Date
    type: String
    status: String
    description: String
  }

  # --- Report 9: New Joinee ---
  type NewJoineeRow {
    employee: ReportEmployeeInfo
    email: String
    mobile: String
    doj: Date
  }

  # --- Report 10: Department Strength ---
  type DeptStrengthRow {
    departmentId: ID
    departmentName: String
    totalEmployees: Int
    activeEmployees: Int
    inactiveEmployees: Int
    hodName: String
    hodEmpId: String
  }

  # --- Queries ---
  extend type Query {
    monthlyLeaveReport(
      fromDate: Date!
      toDate: Date!
      departmentId: ID
      leaveTypeIds: [ID]
      empStatus: String
    ): [MonthlyLeaveRow]

    dailyLeaveReport(
      date: Date!
      departmentId: ID
      empStatus: String
    ): [DailyLeaveRow]

    dailyMovementReport(
      date: Date!
      departmentId: ID
      movementStatus: String
      empStatus: String
    ): [DailyMovementRow]

    monthlyMovementReport(
      fromDate: Date!
      toDate: Date!
      departmentId: ID
      movementStatus: String
      empStatus: String
    ): [MonthlyMovementRow]

    leaveApprovalReport(
      departmentId: ID
      leaveStatus: String
      month: Int
      year: Int
      empCategoryId: ID
      search: String
      empStatus: String
    ): [LeaveApprovalRow]

    leaveBalanceReport(
      departmentId: ID
      empCategoryId: ID
      leaveTypeIds: [ID]
      empStatus: String
    ): [LeaveBalanceRow]

    employeeRegisterReport(
      departmentIds: [ID]
      empStatus: String
    ): [EmployeeRegisterRow]

    holidayCalendarReport(
      year: Int!
    ): [HolidayCalendarRow]

    newJoineeReport(
      fromDate: Date!
      toDate: Date!
      departmentIds: [ID]
    ): [NewJoineeRow]

    departmentStrengthReport: [DeptStrengthRow]
  }
`;

export default reportTypeDefs;
