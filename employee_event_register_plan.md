# 🗂️ Employee Event Register — Implementation Plan

> A unified, chronological audit trail tracking **every significant event** in an employee's lifecycle — from joining to relieving — including leaves, movements, holiday collisions, balance adjustments, and status changes.

---

## 📐 Architecture Overview

```mermaid
graph TD
    subgraph "Event Producers (Existing Modules)"
        A[Employee Module] -->|join / relieve / reactivate / edit| EV
        B[Leave Module] -->|apply / approve / reject / cancel / update| EV
        C[Movement Module] -->|create / approve / reject / cancel / update| EV
        D[Holiday Module] -->|create / update / delete sweep| EV
        E[Leave Balance] -->|credit / debit / adjustment| EV
    end

    EV[EmployeeEvent Model] --> F[Event Register API]
    F --> G[Frontend: Event Register Tab]

    style EV fill:#6C63FF,color:#fff,stroke:none
    style F fill:#00C9A7,color:#fff,stroke:none
    style G fill:#FF6B6B,color:#fff,stroke:none
```

---

## Phase 1 — Database Model: `EmployeeEvent`

### New File: `hrms-backend/src/modules/event-register/EmployeeEvent.model.js`

| Field | Type | Description |
|-------|------|-------------|
| `employeeId` | `ObjectId` (ref Employee) | The employee this event belongs to |
| `eventType` | `String` (enum) | Category of event (see table below) |
| `eventAction` | `String` (enum) | What happened (see table below) |
| `title` | `String` | Human-readable summary, e.g. *"Casual Leave Approved (2 days)"* |
| `description` | `String` | Detailed description with context |
| `metadata` | `Mixed` (JSON) | Flexible payload — stores IDs, old/new values, etc. |
| `sourceCollection` | `String` | Which collection triggered this: `LeaveApplication`, `Movement`, `Holiday`, `Employee`, `LeaveBalance` |
| `sourceDocumentId` | `String` | `_id` of the source document |
| `effectiveDate` | `Date` | When the event takes effect (e.g. leave start date, movement date) |
| `eventDate` | `Date` | When the event was recorded (timestamp) |
| `actor` | `String` | Who triggered it — `system`, `admin`, or userId |
| `tenant_id` | (from plugin) | Multi-tenant isolation |

### Event Type & Action Enums

| `eventType` | Possible `eventAction` Values |
|-------------|-------------------------------|
| `LIFECYCLE` | `JOINED`, `RELIEVED`, `REACTIVATED`, `PROFILE_UPDATED` |
| `LEAVE` | `APPLIED`, `APPROVED`, `REJECTED`, `CANCELLED`, `UPDATED`, `BALANCE_CREDITED`, `BALANCE_DEBITED`, `BALANCE_ADJUSTED` |
| `MOVEMENT` | `APPLIED`, `APPROVED`, `REJECTED`, `CANCELLED`, `UPDATED`, `LEAVE_CREDIT_GRANTED` |
| `HOLIDAY` | `LEAVE_COLLISION_DETECTED`, `LEAVE_BALANCE_RESTORED`, `MOVEMENT_AUTO_CANCELLED`, `HOLIDAY_DELETED_LEAVE_RECHECKED` |
| `BALANCE` | `INITIAL_ALLOTMENT`, `MOVEMENT_CREDIT`, `MANUAL_ADJUSTMENT`, `HOLIDAY_RESTORATION` |

### Indexes

```javascript
EmployeeEventSchema.index({ tenant_id: 1, employeeId: 1, eventDate: -1 });     // Timeline queries
EmployeeEventSchema.index({ tenant_id: 1, employeeId: 1, eventType: 1 });       // Filtered queries
EmployeeEventSchema.index({ tenant_id: 1, sourceCollection: 1, sourceDocumentId: 1 }); // Source lookups
```

---

## Phase 2 — Event Emission Utility

### New File: `hrms-backend/src/modules/event-register/emitEvent.js`

A centralized helper function that all modules call to log events:

```javascript
// emitEvent({ employeeId, eventType, eventAction, title, description, metadata, sourceCollection, sourceDocumentId, effectiveDate, actor })
```

This ensures:
- Consistent event structure across all modules
- No module directly imports the `EmployeeEvent` model (loose coupling)
- Easy to add future event types without touching existing modules

---

## Phase 3 — Instrument Existing Modules (Backend)

### 3A. Employee Module (`employee.resolvers.js`)

| Mutation | Events Emitted |
|----------|---------------|
| `createEmployee` | `LIFECYCLE → JOINED` — records DOJ, department, designation, empId |
| `updateEmployee` | `LIFECYCLE → PROFILE_UPDATED` — records changed fields (old → new diff) |
| `deleteEmployee` (relieve) | `LIFECYCLE → RELIEVED` — records relieving date, last status |
| `restoreEmployee` | `LIFECYCLE → REACTIVATED` — records reactivation date |

### 3B. Leave Module (`leave.resolvers.js`)

| Mutation | Events Emitted |
|----------|---------------|
| `applyLeave` | `LEAVE → APPLIED` + `LEAVE → APPROVED` (since auto-approved) + `LEAVE → BALANCE_DEBITED` |
| `updateLeave` | `LEAVE → UPDATED` (stores old vs new dates/days) + `LEAVE → BALANCE_ADJUSTED` (if days changed) |
| `cancelLeave` | `LEAVE → CANCELLED` + `LEAVE → BALANCE_CREDITED` (if was approved, balance restored) |
| `updateLeaveStatus` | `LEAVE → APPROVED` or `LEAVE → REJECTED` + `LEAVE → BALANCE_DEBITED` (on approval) |
| `setLeaveBalance` | `BALANCE → MANUAL_ADJUSTMENT` (records old allotted → new allotted) |

### 3C. Movement Module (`movement.resolvers.js`)

| Mutation | Events Emitted |
|----------|---------------|
| `createMovement` | `MOVEMENT → APPLIED` + (if auto-approved) `MOVEMENT → APPROVED` |
| `updateMovement` | `MOVEMENT → UPDATED` (stores old vs new times/reason) |
| `cancelMovement` | `MOVEMENT → CANCELLED` |

### 3D. Holiday Module (`holiday.resolvers.js`)

When holidays are created/updated/deleted and the retroactive sweep runs:

| Scenario | Events Emitted (per affected employee) |
|----------|---------------------------------------|
| Holiday created → overlaps with approved leave | `HOLIDAY → LEAVE_COLLISION_DETECTED` + `HOLIDAY → LEAVE_BALANCE_RESTORED` |
| Holiday created → overlaps with approved movement | `HOLIDAY → MOVEMENT_AUTO_CANCELLED` |
| Holiday deleted → previously cancelled leave days need rechecking | `HOLIDAY → HOLIDAY_DELETED_LEAVE_RECHECKED` |

---

## Phase 4 — Movement → Leave Credit System

> **Business Rule**: When an employee's movement is approved, they earn fractional leave credit based on movement duration.

### 4A. New Setting: `MovementCreditConfig`

Add to `MovementSetting.model.js` or create a new model:

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `creditEnabled` | `Boolean` | `false` | Toggle the feature on/off |
| `creditLeaveTypeId` | `ObjectId` | — | Which leave type receives the credit (e.g. Compensatory Off) |
| `minutesPerCredit` | `Number` | `240` | How many movement-minutes = 1 leave day credit |
| `maxCreditsPerMonth` | `Number` | `2` | Cap on credits earned per month |

### 4B. Credit Calculation Logic

On **movement approval**:

```
1. Sum all approved movement durations for this employee in the current month
2. Calculate total_credits = floor(total_minutes / minutesPerCredit)
3. Compare with already_credited (from events with MOVEMENT → LEAVE_CREDIT_GRANTED)
4. If total_credits > already_credited → award the difference
5. Cap at maxCreditsPerMonth
```

### 4C. Events Emitted

- `MOVEMENT → LEAVE_CREDIT_GRANTED` — metadata: `{ creditDays, leaveTypeId, movementIds, totalMinutes }`
- `BALANCE → MOVEMENT_CREDIT` — metadata: `{ oldRemaining, newRemaining, creditDays }`

---

## Phase 5 — Holiday Collision Detection Engine

### 5A. On Leave Application (`applyLeave` / `updateLeave`)

**Already handled** — the existing code marks holiday days as `dayType: 'holiday'` and doesn't deduct balance for them.

### 5B. On Holiday Creation/Update (Retroactive Sweep)

When a new holiday is added for a date that has existing approved leaves:

```
1. Find all LeaveApplications where:
   - status = 'approved'
   - fromDate <= holidayDate <= toDate
   - days[] contains an entry for holidayDate with dayType ≠ 'holiday'

2. For each affected leave:
   a. Update the day's dayType to 'holiday'
   b. Recalculate totalDays
   c. Credit back the difference to LeaveBalance
   d. Emit HOLIDAY → LEAVE_COLLISION_DETECTED
   e. Emit HOLIDAY → LEAVE_BALANCE_RESTORED

3. Find all Movements where:
   - status = 'approved'
   - movementDate = holidayDate
   
4. For each affected movement:
   a. Set status = 'cancelled'
   b. Emit HOLIDAY → MOVEMENT_AUTO_CANCELLED
```

### 5C. On Holiday Deletion (Reverse Sweep)

```
1. Find all LeaveApplications where:
   - status = 'approved'
   - fromDate <= deletedHolidayDate <= toDate
   - days[] contains an entry for that date with dayType = 'holiday'

2. For each affected leave:
   a. Revert dayType to 'full' (or half based on original)
   b. Recalculate totalDays
   c. Deduct the difference from LeaveBalance
   d. Emit HOLIDAY → HOLIDAY_DELETED_LEAVE_RECHECKED
```

---

## Phase 6 — Backend GraphQL API

### New File: `hrms-backend/src/modules/event-register/event-register.typeDefs.js`

```graphql
type EmployeeEvent {
  _id: ID!
  employeeId: ID!
  employee: Employee
  eventType: String!
  eventAction: String!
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
  eventType: String          # LIFECYCLE, LEAVE, MOVEMENT, HOLIDAY, BALANCE
  eventAction: String        # APPLIED, APPROVED, etc.
  fromDate: String           # ISO date
  toDate: String             # ISO date
  search: String             # Free text search on title/description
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
```

### New File: `hrms-backend/src/modules/event-register/event-register.resolvers.js`

Key features:
- **Paginated** timeline query with filters
- **Stats** aggregation for the summary cards
- **Field resolver** for `employee` population
- All queries are **tenant-scoped**

---

## Phase 7 — Frontend UI

### 7A. New Tab in Employee Detail

Add an **"Event Register"** tab to [EmployeeDetail.jsx](file:///c:/Users/mdars/Desktop/HRMS_VC_Anti/src/pages/Employees/EmployeeDetail/EmployeeDetail.jsx):

```javascript
const tabs = [
  { id: 'summary',    label: 'Summary' },
  { id: 'attendance', label: 'Attendance' },
  { id: 'movements',  label: 'Movements' },
  { id: 'leaves',     label: 'Leave Applications' },
  { id: 'events',     label: 'Event Register' },  // ← NEW
];
```

### 7B. New Component: `EventRegisterTab`

**Location**: `src/pages/Employees/EmployeeDetail/tabs/EventRegisterTab/`

#### Layout

```
┌─────────────────────────────────────────────────────────────────┐
│  📊 Stats Cards Row                                            │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐       │
│  │Total │ │Leave │ │Move- │ │Life- │ │Holi- │ │Bal-  │       │
│  │Events│ │Events│ │ments │ │cycle │ │day   │ │ance  │       │
│  └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘       │
├─────────────────────────────────────────────────────────────────┤
│  🔍 Filters Row                                                │
│  [Event Type ▾]  [Action ▾]  [From Date]  [To Date]  [Search] │
├─────────────────────────────────────────────────────────────────┤
│  📅 Timeline View                                              │
│  ──── April 2026 ────────────────────────────────────────────  │
│  │                                                             │
│  │  🟢 08 Apr — "Casual Leave Approved (2 days)"              │
│  │     LEAVE → APPROVED                                        │
│  │     Deducted 2 days from CL balance (Rem: 10 → 8)          │
│  │                                                             │
│  │  🔵 07 Apr — "Movement Applied (10:00 - 12:30)"            │
│  │     MOVEMENT → APPLIED                                      │
│  │     Reason: Bank work                                       │
│  │                                                             │
│  ──── March 2026 ───────────────────────────────────────────── │
│  │                                                             │
│  │  🟡 28 Mar — "Holiday Collision: Holi overlaps CL"          │
│  │     HOLIDAY → LEAVE_COLLISION_DETECTED                      │
│  │     1 day restored to CL balance                            │
│  │                                                             │
│  │  🟣 01 Mar — "Employee Joined"                              │
│  │     LIFECYCLE → JOINED                                      │
│  │     Department: CSE, Designation: Assistant Professor       │
│  │                                                             │
│  ─────────────────────────────────────────────────────────────  │
│                                                                 │
│  [◄ Prev]  Page 1 of 5  [Next ►]                               │
└─────────────────────────────────────────────────────────────────┘
```

#### Visual Design

- **Event Type Color Coding**:
  - 🟢 `LEAVE` → Green accent (`#22c55e`)
  - 🔵 `MOVEMENT` → Blue accent (`#3b82f6`)
  - 🟣 `LIFECYCLE` → Purple accent (`#8b5cf6`)
  - 🟡 `HOLIDAY` → Amber accent (`#f59e0b`)
  - 🔴 `BALANCE` → Rose accent (`#f43f5e`)

- **Action Badges**: Small pill badges showing action type (Applied, Approved, Rejected, etc.) with appropriate colors
- **Timeline Connector**: Vertical line connecting events with dot indicators
- **Hover Effects**: Cards expand slightly with shadow on hover
- **Responsive**: Cards stack vertically on mobile

### 7C. GraphQL Queries

New file: `src/api/eventRegisterQueries.js`

```graphql
query GetEmployeeEvents($employeeId: ID!, $filter: EventFilterInput, $page: Int, $limit: Int) {
  getEmployeeEvents(employeeId: $employeeId, filter: $filter, page: $page, limit: $limit) {
    events { _id eventType eventAction title description metadata effectiveDate eventDate actor }
    total page totalPages
  }
}

query GetEmployeeEventStats($employeeId: ID!) {
  getEmployeeEventStats(employeeId: $employeeId) {
    totalEvents leaveEvents movementEvents lifecycleEvents holidayEvents balanceEvents
  }
}
```

---

## Phase 8 — Edge Cases & Safety Nets

### 8A. Handled Edge Cases

| # | Scenario | Handling |
|---|----------|----------|
| 1 | Employee joins **on a holiday** | Log `JOINED` event normally; no collision since no leaves exist yet |
| 2 | Leave applied spanning **multiple holidays** | Each holiday date is logged as a separate collision event |
| 3 | Leave **updated** to include/exclude a holiday | Old holiday days restored, new ones detected; net balance adjusted |
| 4 | Movement on a date that **later becomes a holiday** | Movement auto-cancelled, event logged, no leave credit if uncredited |
| 5 | Movement credit awarded, then movement **cancelled** | Recalculate month's credits; if over-credited, debit back and log `BALANCE_ADJUSTED` |
| 6 | Holiday **deleted** that had caused leave collisions | Reverse sweep: re-deduct those days from balance, log `HOLIDAY_DELETED_LEAVE_RECHECKED` |
| 7 | Employee **relieved** with pending leaves/movements | All pending items auto-cancelled with events logged before `RELIEVED` event |
| 8 | Employee **reactivated** | Log `REACTIVATED` but do NOT restore cancelled leaves/movements |
| 9 | **Weekend** + holiday overlap | Weekend takes precedence (already excluded), no duplicate event |
| 10 | **Half-day leave** on a holiday | Half-day converted to holiday type, 0.5 days restored to balance |
| 11 | **Bulk holiday import** (future feature) | Each holiday triggers collision check; events batched for performance |
| 12 | **Concurrent leave + movement** on same date | Both tracked independently; movement doesn't reduce leave days |

### 8B. Data Integrity

- Events are **append-only** — never updated or deleted
- Each event stores a **snapshot** of relevant data in `metadata` (so even if source documents change, the event record is accurate)
- Events always reference `sourceDocumentId` for traceability

### 8C. Performance Considerations

- Indexed queries on `(tenant_id, employeeId, eventDate)` for fast timeline retrieval
- Events are written asynchronously (fire-and-forget) so they don't slow down the main mutation response
- Pagination defaults to 20 events per page

---

## 📁 File Impact Summary

### New Files (7)

| File | Purpose |
|------|---------|
| `hrms-backend/src/modules/event-register/EmployeeEvent.model.js` | Mongoose model |
| `hrms-backend/src/modules/event-register/emitEvent.js` | Event emission utility |
| `hrms-backend/src/modules/event-register/event-register.typeDefs.js` | GraphQL schema |
| `hrms-backend/src/modules/event-register/event-register.resolvers.js` | GraphQL resolvers |
| `src/pages/Employees/EmployeeDetail/tabs/EventRegisterTab/EventRegisterTab.jsx` | React component |
| `src/pages/Employees/EmployeeDetail/tabs/EventRegisterTab/EventRegisterTab.module.css` | Styles |
| `src/api/eventRegisterQueries.js` | GraphQL queries |

### Modified Files (7)

| File | Changes |
|------|---------|
| `hrms-backend/src/modules/employee/employee.resolvers.js` | Add event emissions to create/update/delete/restore |
| `hrms-backend/src/modules/leave-management/leave.resolvers.js` | Add event emissions to all mutations |
| `hrms-backend/src/modules/movement-management/movement.resolvers.js` | Add event emissions + leave credit logic |
| `hrms-backend/src/modules/holiday-management/holiday.resolvers.js` | Add collision sweep events |
| `hrms-backend/src/modules/settings/movement-setting/MovementSetting.model.js` | Add credit config fields |
| `src/pages/Employees/EmployeeDetail/EmployeeDetail.jsx` | Add "Event Register" tab |
| Backend schema merge file (where typeDefs/resolvers are combined) | Register new module |

---

## 🚀 Implementation Order

```mermaid
gantt
    title Implementation Phases
    dateFormat  YYYY-MM-DD
    section Backend
    Phase 1 - EmployeeEvent Model       :p1, 2026-04-08, 1d
    Phase 2 - emitEvent Utility          :p2, after p1, 1d
    Phase 3 - Instrument All Modules     :p3, after p2, 2d
    Phase 4 - Movement Credit System     :p4, after p3, 1d
    Phase 5 - Holiday Collision Engine   :p5, after p3, 1d
    Phase 6 - GraphQL API                :p6, after p2, 1d
    section Frontend
    Phase 7 - Event Register Tab UI      :p7, after p6, 2d
    Phase 8 - Edge Cases & Testing       :p8, after p7, 1d
```

---

> [!IMPORTANT]
> **This plan adds zero breaking changes** — all modifications to existing modules are additive (appending `emitEvent()` calls after existing logic). The event register is a **read-only audit layer** on top of existing functionality.

> [!TIP]
> The Movement → Leave Credit system (Phase 4) is **opt-in via settings**. If `creditEnabled` is `false` (default), no credit logic runs.

> [!NOTE]
> Events are designed to be **immutable and append-only**. They serve as a complete audit trail and cannot be edited or deleted through the application.
