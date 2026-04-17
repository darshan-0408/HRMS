import gql from 'graphql-tag';

const authTypeDefs = gql`
  type User {
    _id: ID!

    email: String!
    role: String!
    tenant_id: ID
    tenant: Tenant
    requiresPasswordChange: Boolean
    employeeId: ID
    departmentId: ID
    title: String
    firstName: String
    lastName: String
    departmentName: String
  }

  type Tenant {
    _id: ID!
    code: String!
    email: String
    logoUrl: String
    primaryColor: String
    orgName: String
    institutionName: String
    address: String
    website: String
    isActive: Boolean
    createdAt: String
  }

  type AuthResponse {
    token: String!
    user: User!
  }

  extend type Mutation {
    login(email: String!, password: String!): AuthResponse!
    setupPassword(password: String!): Boolean!
    verifyAdminPassword(password: String!): Boolean!
    changePassword(currentPassword: String!, newPassword: String!): Boolean!
  }

  extend type Query {
    me: User
  }
`;

export default authTypeDefs;
