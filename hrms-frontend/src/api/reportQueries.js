import { gql } from './apollo.js';

// ===== Report 1: Monthly Leave =====
export const MONTHLY_LEAVE_REPORT = gql`
  query MonthlyLeaveReport($fromDate: Date!, $toDate: Date!, $departmentId: ID, $leaveTypeIds: [ID], $empStatus: String) {
    monthlyLeaveReport(fromDate: $fromDate, toDate: $toDate, departmentId: $departmentId, leaveTypeIds: $leaveTypeIds, empStatus: $empStatus) {
      employee { empId title firstName lastName designation department departmentShortName departmentId }
      leaveType
      appliedLeaves
      balanceLeaves
    }
  }
`;

// ===== Report 2: Daily Leave =====
export const DAILY_LEAVE_REPORT = gql`
  query DailyLeaveReport($date: Date!, $departmentId: ID, $empStatus: String) {
    dailyLeaveReport(date: $date, departmentId: $departmentId, empStatus: $empStatus) {
      employee { empId title firstName lastName designation department departmentShortName departmentId }
      leaveType
      leaveDate
      reason
    }
  }
`;

// ===== Report 3: Daily Movement =====
export const DAILY_MOVEMENT_REPORT = gql`
  query DailyMovementReport($date: Date!, $departmentId: ID, $movementStatus: String, $empStatus: String) {
    dailyMovementReport(date: $date, departmentId: $departmentId, movementStatus: $movementStatus, empStatus: $empStatus) {
      employee { empId title firstName lastName designation department departmentShortName departmentId }
      movementDate
      startTime
      endTime
      reason
      status
    }
  }
`;

// ===== Report 4: Monthly Movement =====
export const MONTHLY_MOVEMENT_REPORT = gql`
  query MonthlyMovementReport($fromDate: Date!, $toDate: Date!, $departmentId: ID, $movementStatus: String, $empStatus: String) {
    monthlyMovementReport(fromDate: $fromDate, toDate: $toDate, departmentId: $departmentId, movementStatus: $movementStatus, empStatus: $empStatus) {
      employee { empId title firstName lastName designation department departmentShortName departmentId }
      movementDate
      startTime
      endTime
      status
      reason
    }
  }
`;

// ===== Report 5: Leave Approval =====
export const LEAVE_APPROVAL_REPORT = gql`
  query LeaveApprovalReport($departmentId: ID, $leaveStatus: String, $month: Int, $year: Int, $empCategoryId: ID, $search: String, $empStatus: String) {
    leaveApprovalReport(departmentId: $departmentId, leaveStatus: $leaveStatus, month: $month, year: $year, empCategoryId: $empCategoryId, search: $search, empStatus: $empStatus) {
      employee { empId title firstName lastName designation department departmentShortName departmentId }
      leaveType
      fromDate
      toDate
      totalDays
      appliedOn
      hodDecision
      adminDecision
      status
    }
  }
`;

// ===== Report 6: Leave Balance =====
export const LEAVE_BALANCE_REPORT = gql`
  query LeaveBalanceReport($departmentId: ID, $empCategoryId: ID, $leaveTypeIds: [ID], $empStatus: String) {
    leaveBalanceReport(departmentId: $departmentId, empCategoryId: $empCategoryId, leaveTypeIds: $leaveTypeIds, empStatus: $empStatus) {
      employee { empId title firstName lastName designation department departmentShortName departmentId }
      balances {
        leaveTypeId
        leaveCode
        leaveName
        allotted
        consumed
        remaining
      }
    }
  }
`;

// ===== Report 7: Employee Register =====
export const EMPLOYEE_REGISTER_REPORT = gql`
  query EmployeeRegisterReport($departmentIds: [ID], $empStatus: String) {
    employeeRegisterReport(departmentIds: $departmentIds, empStatus: $empStatus) {
      employee { empId title firstName lastName designation department departmentShortName departmentId }
      email
      mobile
      doj
      status
    }
  }
`;

// ===== Report 8: Holiday Calendar =====
export const HOLIDAY_CALENDAR_REPORT = gql`
  query HolidayCalendarReport($year: Int!) {
    holidayCalendarReport(year: $year) {
      id
      name
      date
      type
      status
      description
    }
  }
`;

// ===== Report 9: New Joinee =====
export const NEW_JOINEE_REPORT = gql`
  query NewJoineeReport($fromDate: Date!, $toDate: Date!, $departmentIds: [ID]) {
    newJoineeReport(fromDate: $fromDate, toDate: $toDate, departmentIds: $departmentIds) {
      employee { empId title firstName lastName designation department departmentShortName departmentId }
      email
      mobile
      doj
    }
  }
`;

// ===== Report 10: Department Strength =====
export const DEPARTMENT_STRENGTH_REPORT = gql`
  query DepartmentStrengthReport {
    departmentStrengthReport {
      departmentId
      departmentName
      totalEmployees
      activeEmployees
      inactiveEmployees
      hodName
      hodEmpId
    }
  }
`;
