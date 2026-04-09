import gql from 'graphql-tag';

const provisioningTypeDefs = gql`
  input TenantRegistrationInput {
    name: String!
    code: String!
    ownerEmail: String!
    ownerPassword: String!
    adminEmail: String!
    adminPassword: String!
    logoUrl: String
  }

  type RegistrationResponse {
    success: Boolean!
    message: String!
    tenant: Tenant
    owner: User
    admin: User
  }

  extend type Query {
    listTenants: [Tenant!]!
  }

  extend type Mutation {
    registerTenant(input: TenantRegistrationInput!): RegistrationResponse!
    toggleTenantStatus(id: ID!): Tenant!
  }
`;

export default provisioningTypeDefs;
