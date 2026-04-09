import gql from 'graphql-tag';

const eventRegisterTypeDefs = gql`
  type EmployeeEvent {
    _id: ID!
    employeeId: ID!
    employee: Employee
    eventType: String!
    eventAction: String!
    tags: [String!]!
    title: String!
    description: String
    metadata: JSON
    sourceCollection: String
    sourceDocumentId: String
    effectiveDate: String
    eventDate: String!
    actor: String
  }

  type EventRegisterResult {
    events: [EmployeeEvent!]!
    total: Int!
    page: Int!
    totalPages: Int!
  }

  type EventStats {
    totalEvents: Int!
    leaveEvents: Int!
    movementEvents: Int!
    lifecycleEvents: Int!
    holidayEvents: Int!
    balanceEvents: Int!
  }

  input EventFilterInput {
    eventType: String
    tags: [String]
    fromDate: String
    toDate: String
    search: String
  }

  extend type Query {
    getEmployeeEvents(
      employeeId: ID!
      filter: EventFilterInput
      page: Int
      limit: Int
    ): EventRegisterResult!

    getEmployeeEventStats(employeeId: ID!): EventStats!
  }
`;

export default eventRegisterTypeDefs;
