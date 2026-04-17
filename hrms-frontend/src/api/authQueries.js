import { gql } from './apollo.js';

export const LOGIN_MUTATION = gql`
  mutation Login($email: String!, $password: String!) {
    login(email: $email, password: $password) {
      token
      user {
        _id
        email
        role
        requiresPasswordChange
        tenant_id
        employeeId
        departmentId
        title
        firstName
        lastName
        departmentName
        tenant {
          _id
          code
          institutionName
          logoUrl
          primaryColor
        }
      }
    }
  }
`;

export const GET_ME = gql`
  query Me {
    me {
      _id
      email
      role
      requiresPasswordChange
      tenant_id
      employeeId
      departmentId
      title
      firstName
      lastName
      departmentName
      tenant {
        _id
        code
        institutionName
        logoUrl
        primaryColor
      }
    }
  }
`;

export const VERIFY_PASSWORD = gql`
  mutation VerifyAdminPassword($password: String!) {
    verifyAdminPassword(password: $password)
  }
`;

export const SETUP_PASSWORD_MUTATION = gql`
  mutation SetupPassword($password: String!) {
    setupPassword(password: $password)
  }
`;

export const CHANGE_PASSWORD_MUTATION = gql`
  mutation ChangePassword($currentPassword: String!, $newPassword: String!) {
    changePassword(currentPassword: $currentPassword, newPassword: $newPassword)
  }
`;
