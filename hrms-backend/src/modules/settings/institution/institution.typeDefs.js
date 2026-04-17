import gql from 'graphql-tag';

const institutionTypeDefs = gql`
  input InstitutionSettingsInput {
    logoUrl: String
    orgName: String
    institutionName: String
    address: String
    website: String
  }

  extend type Query {
    getInstitutionSettings: Tenant
  }

  extend type Mutation {
    updateInstitutionSettings(input: InstitutionSettingsInput!): Tenant!
  }
`;

export default institutionTypeDefs;
