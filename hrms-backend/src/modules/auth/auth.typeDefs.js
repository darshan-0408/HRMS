import gql from 'graphql-tag';

const authTypeDefs = gql`
  type User {
    _id: ID!
    username: String!
    email: String!
    role: String!
    tenant_id: ID
    tenant: Tenant
    requiresPasswordChange: Boolean
    employeeId: ID
    departmentId: ID
  }

  type Tenant {
    _id: ID!
    name: String!
    code: String!
    email: String
    logoUrl: String
    primaryColor: String
    isActive: Boolean
    createdAt: String
  }

  type AuthResponse {
    token: String!
    user: User!
  }

  extend type Mutation {
    login(username: String!, password: String!): AuthResponse!
    setupPassword(password: String!): Boolean!
    verifyAdminPassword(password: String!): Boolean!
  }

  extend type Query {
    me: User
  }
`;

export default authTypeDefs;
