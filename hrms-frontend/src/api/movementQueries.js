import { gql } from './apollo.js';

export const GET_MOVEMENTS = gql`
  query GetMovements($filters: MovementFilters, $page: Int, $limit: Int) {
    movements(filters: $filters, page: $page, limit: $limit) {
      data {
        _id
        empId
        empName
        department
        movementDate
        movementTime
        startTime
        endTime
        reason
        status
        hodApproval
        adminApproval
        hodDecision
        adminDecision
        hodRemarks
        adminRemarks
        reqDate
      }
      total
      page
      totalPages
    }
  }
`;

export const GET_EMPLOYEE_MOVEMENTS = gql`
  query GetEmployeeMovements($empId: ID!, $page: Int, $limit: Int) {
    employeeMovements(empId: $empId, page: $page, limit: $limit) {
      data {
        _id
        empId
        empName
        department
        movementDate
        movementTime
        startTime
        endTime
        reason
        status
        hodApproval
        adminApproval
        hodDecision
        adminDecision
        hodRemarks
        adminRemarks
        reqDate
      }
      total
      page
      totalPages
    }
  }
`;

export const CREATE_MOVEMENT = gql`
  mutation CreateMovement($input: CreateMovementInput!) {
    createMovement(input: $input) { _id status hodApproval reqDate }
  }
`;

export const UPDATE_MOVEMENT = gql`
  mutation UpdateMovement($id: ID!, $input: UpdateMovementInput!) {
    updateMovement(id: $id, input: $input) { _id status hodApproval }
  }
`;

export const CANCEL_MOVEMENT = gql`
  mutation CancelMovement($id: ID!) { cancelMovement(id: $id) { _id status } }
`;

export const UPDATE_MOVEMENT_STATUS = gql`
  mutation UpdateMovementStatus($id: ID!, $status: String!, $role: String, $remarks: String) {
    updateMovementStatus(id: $id, status: $status, role: $role, remarks: $remarks) {
      _id
      status
      hodApproval
      adminApproval
      hodDecision
      adminDecision
      hodRemarks
      adminRemarks
    }
  }
`;
