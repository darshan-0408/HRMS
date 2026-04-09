import { gql } from '@apollo/client';

export const GET_TENANTS = gql`
  query ListTenants {
    listTenants {
      _id
      name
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
        name
        code
      }
      owner {
        username
      }
      admin {
        username
      }
    }
  }
`;

export const TOGGLE_TENANT_STATUS = gql`
  mutation ToggleTenantStatus($id: ID!) {
    toggleTenantStatus(id: $id) {
      _id
      name
      isActive
    }
  }
`;
