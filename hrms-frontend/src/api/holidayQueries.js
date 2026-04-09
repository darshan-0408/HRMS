import { gql } from './apollo.js';

// ── Queries ──────────────────────────────────────────────
export const GET_HOLIDAYS = gql`
  query ListHolidays($year: Int, $type: String, $page: Int, $limit: Int) {
    listHolidays(year: $year, type: $type, page: $page, limit: $limit) {
      items {
        _id
        name
        date
        type
        description
        year
        created_at
      }
      total
      page
      totalPages
    }
  }
`;

export const GET_HOLIDAYS_BY_DATE_RANGE = gql`
  query GetHolidaysByDateRange($startDate: Date!, $endDate: Date!) {
    getHolidaysByDateRange(startDate: $startDate, endDate: $endDate) {
      _id
      name
      date
      type
      description
    }
  }
`;

export const IS_HOLIDAY = gql`
  query IsHoliday($date: Date!) {
    isHoliday(date: $date) {
      _id
      name
      date
      type
    }
  }
`;

// ── Mutations ────────────────────────────────────────────
export const CREATE_HOLIDAY = gql`
  mutation CreateHoliday($input: CreateHolidayInput!) {
    createHoliday(input: $input) {
      _id
      name
      date
      type
      description
      year
    }
  }
`;

export const UPDATE_HOLIDAY = gql`
  mutation UpdateHoliday($id: ID!, $input: UpdateHolidayInput!) {
    updateHoliday(id: $id, input: $input) {
      _id
      name
      date
      type
      description
      year
    }
  }
`;

export const DELETE_HOLIDAY = gql`
  mutation DeleteHoliday($id: ID!) {
    deleteHoliday(id: $id) {
      _id
    }
  }
`;

export const BULK_CREATE_HOLIDAYS = gql`
  mutation BulkCreateHolidays($holidays: [BulkHolidayInput!]!) {
    bulkCreateHolidays(holidays: $holidays) {
      _id
      name
      date
      type
      year
    }
  }
`;
