import { gql } from '@apollo/client';

export const GET_EMPLOYEE_EVENTS = gql`
  query GetEmployeeEvents($employeeId: ID!, $filter: EventFilterInput, $page: Int, $limit: Int) {
    getEmployeeEvents(employeeId: $employeeId, filter: $filter, page: $page, limit: $limit) {
      events {
        _id
        eventType
        eventAction
        tags
        title
        description
        metadata
        sourceCollection
        sourceDocumentId
        effectiveDate
        eventDate
        actor
      }
      total
      page
      totalPages
    }
  }
`;

export const GET_EMPLOYEE_EVENT_STATS = gql`
  query GetEmployeeEventStats($employeeId: ID!) {
    getEmployeeEventStats(employeeId: $employeeId) {
      totalEvents
      leaveEvents
      movementEvents
      lifecycleEvents
      holidayEvents
      balanceEvents
    }
  }
`;
