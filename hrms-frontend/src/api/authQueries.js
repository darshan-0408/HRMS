import { gql } from './apollo.js';

export const LOGIN_MUTATION = gql`
  mutation Login($username: String!, $password: String!) {
    login(username: $username, password: $password) {
      token
      user {
        _id
        username
        email
        role
        requiresPasswordChange
        tenant_id
        employeeId
        departmentId
        tenant {
          _id
          name
          code
        }
      }
    }
  }
`;

export const GET_ME = gql`
  query Me {
    me {
      _id
      username
      email
      role
      requiresPasswordChange
      tenant_id
      employeeId
      departmentId
      tenant {
        _id
        name
        code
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
