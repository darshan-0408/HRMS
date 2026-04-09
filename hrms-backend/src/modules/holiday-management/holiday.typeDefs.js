import gql from 'graphql-tag';

const holidayTypeDefs = gql`
  type Holiday {
    _id: ID!
    name: String!
    date: Date!
    type: String!
    description: String
    year: Int!
    isDeleted: Boolean
    created_at: Date
    updated_at: Date
  }

  type PaginatedHolidays {
    items: [Holiday!]!
    total: Int!
    page: Int!
    totalPages: Int!
  }

  input CreateHolidayInput {
    name: String!
    date: Date!
    type: String
    description: String
    year: Int!
  }

  input UpdateHolidayInput {
    name: String
    date: Date
    type: String
    description: String
    year: Int
  }

  input BulkHolidayInput {
    name: String!
    date: Date!
    type: String
    description: String
    year: Int!
  }

  extend type Query {
    listHolidays(year: Int, type: String, page: Int, limit: Int): PaginatedHolidays!
    getHoliday(id: ID!): Holiday
    getHolidaysByDateRange(startDate: Date!, endDate: Date!): [Holiday!]!
    isHoliday(date: Date!): Holiday
  }

  extend type Mutation {
    createHoliday(input: CreateHolidayInput!): Holiday!
    updateHoliday(id: ID!, input: UpdateHolidayInput!): Holiday!
    deleteHoliday(id: ID!): Holiday!
    bulkCreateHolidays(holidays: [BulkHolidayInput!]!): [Holiday!]!
  }
`;

export default holidayTypeDefs;
