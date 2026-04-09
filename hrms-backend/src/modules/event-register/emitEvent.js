import EmployeeEvent from './EmployeeEvent.model.js';

/**
 * Emit an employee event — fire-and-forget.
 *
 * All parameters are plain strings / objects; no enums enforced.
 *
 * @param {Object} opts
 * @param {string}   opts.employeeId       - ObjectId of the employee
 * @param {string}   opts.eventType        - Convention: 'lifecycle' | 'leave' | 'movement' | 'holiday' | 'balance'
 * @param {string}   opts.eventAction      - Convention: 'leave.applied', 'movement.cancelled', etc.
 * @param {string[]} opts.tags             - Flexible labels e.g. ['leave','approved','balance-change']
 * @param {string}   opts.title            - Human-readable summary
 * @param {string}   [opts.description]    - Detailed info
 * @param {Object}   [opts.metadata]       - Arbitrary JSON payload
 * @param {string}   [opts.sourceCollection]  - 'LeaveApplication', 'Movement', etc.
 * @param {string}   [opts.sourceDocumentId]  - _id of the source document
 * @param {Date}     [opts.effectiveDate]     - When the event takes effect
 * @param {string}   [opts.actor]             - 'system', 'admin', userId
 */
export async function emitEvent({
  employeeId,
  eventType,
  eventAction,
  tags = [],
  title,
  description = '',
  metadata = {},
  sourceCollection,
  sourceDocumentId,
  effectiveDate,
  actor = 'system',
}) {
  try {
    await EmployeeEvent.create({
      employeeId,
      eventType,
      eventAction,
      tags,
      title,
      description,
      metadata,
      sourceCollection,
      sourceDocumentId: sourceDocumentId?.toString(),
      effectiveDate,
      eventDate: new Date(),
      actor,
    });
  } catch (err) {
    // Fire-and-forget: never let event logging break the main flow
    console.error('[EventRegister] Failed to emit event:', err.message);
  }
}

/**
 * Emit multiple events in one batch — fire-and-forget.
 */
export async function emitEvents(eventList) {
  try {
    const docs = eventList.map((e) => ({
      employeeId: e.employeeId,
      eventType: e.eventType,
      eventAction: e.eventAction,
      tags: e.tags || [],
      title: e.title,
      description: e.description || '',
      metadata: e.metadata || {},
      sourceCollection: e.sourceCollection,
      sourceDocumentId: e.sourceDocumentId?.toString(),
      effectiveDate: e.effectiveDate,
      eventDate: new Date(),
      actor: e.actor || 'system',
    }));
    await EmployeeEvent.insertMany(docs);
  } catch (err) {
    console.error('[EventRegister] Failed to emit batch events:', err.message);
  }
}
