import gql from 'graphql-tag';

const streamTypeDefs = gql`
  type Program {
    _id: ID
    code: String!
    name: String!
  }

  type Stream {
    _id: ID!
    tenantId: String!
    streamName: String!
    streamCode: String!
    streamLevel: String!
    durationYears: Float!
    noOfTerms: Int!
    termDurationMonths: Float!
    programs: [Program]
    createdAt: Date
    updatedAt: Date
  }

  input ProgramInput {
    code: String!
    name: String!
  }

  input StreamInput {
    streamName: String!
    streamCode: String!
    streamLevel: String!
    durationYears: Float!
    noOfTerms: Int!
    termDurationMonths: Float!
    programs: [ProgramInput]
  }

  extend type Query {
    getStreams: [Stream]
    getStream(id: ID!): Stream
  }

  extend type Mutation {
    createStream(input: StreamInput!): Stream
    updateStream(id: ID!, input: StreamInput!): Stream
    deleteStream(id: ID!): Boolean
  }
`;

export default streamTypeDefs;
