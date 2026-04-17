import { gql } from './apollo.js';

export const GET_USERS = gql`
  query GetUsers($role: String, $isActive: Boolean, $search: String) {
    getUsers(role: $role, isActive: $isActive, search: $search) {
      users {
        _id
        email
        role
        isActive
        requiresPasswordChange
        departmentId
        employee {
          _id
          empId
          name
          mobile
          department {
            _id
          }
        }
      }
      total
    }
  }
`;

export const UPDATE_USER_ROLE = gql`
  mutation UpdateUserRole($id: ID!, $role: String!) {
    updateUserRole(id: $id, role: $role) {
      _id
      role
    }
  }
`;

export const TOGGLE_USER_STATUS = gql`
  mutation ToggleUserStatus($id: ID!, $isActive: Boolean!) {
    toggleUserStatus(id: $id, isActive: $isActive) {
      _id
      isActive
      role
    }
  }
`;
