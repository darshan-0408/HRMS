import { gql } from '@apollo/client';

export const GET_TENANTS = gql`
  query ListTenants {
    listTenants {
      _id
      institutionName
      code
      email
      logoUrl
      primaryColor
      isActive
      createdAt
    }
  }
`;

export const REGISTER_TENANT = gql`
  mutation RegisterTenant($input: TenantRegistrationInput!) {
    registerTenant(input: $input) {
      success
      message
      tenant {
        _id
        institutionName
        code
      }
      owner {
        email
      }
    }
  }
`;

export const TOGGLE_TENANT_STATUS = gql`
  mutation ToggleTenantStatus($id: ID!) {
    toggleTenantStatus(id: $id) {
      _id
      institutionName
      isActive
    }
  }
`;
