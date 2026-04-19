import leaveQueries from './leave-queries.js';
import movementQueries from './movement-queries.js';
import employeeQueries from './employee-queries.js';

export default {
  Query: {
    ...leaveQueries,
    ...movementQueries,
    ...employeeQueries,
  },
};
