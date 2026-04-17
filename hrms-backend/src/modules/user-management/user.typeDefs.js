import gql from 'graphql-tag';

const userTypeDefs = gql`
  type EmployeeInfo {
    _id: ID!
    empId: String!
    firstName: String!
    lastName: String!
    name: String!
    mobile: String
    department: Department
  }

  type ExtendedUser {
    _id: ID!

    email: String!
    role: String!
    isActive: Boolean!
    employee_id: ID
    departmentId: ID
    employee: EmployeeInfo
    requiresPasswordChange: Boolean!
    createdAt: String!
  }

  type UserManagementResponse {
    users: [ExtendedUser!]!
    total: Int!
  }

  extend type Query {
    getUsers(role: String, isActive: Boolean, search: String): UserManagementResponse!
  }

  extend type Mutation {
    updateUserRole(id: ID!, role: String!): ExtendedUser!
    toggleUserStatus(id: ID!, isActive: Boolean!): ExtendedUser!
  }
`;

export default userTypeDefs;
