import gql from 'graphql-tag';

const provisioningTypeDefs = gql`
  input TenantRegistrationInput {
    institutionName: String!
    code: String!
    ownerEmail: String!
    ownerPassword: String!
    logoUrl: String
  }

  type RegistrationResponse {
    success: Boolean!
    message: String!
    tenant: Tenant
    owner: User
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
