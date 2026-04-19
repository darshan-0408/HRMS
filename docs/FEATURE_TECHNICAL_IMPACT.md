# Feature-Level Technical Impact & Data Flow Report

All collections inherit `tenant_id: ObjectId(ref Tenant)` via `tenantPlugin` (`hrms-backend/src/config/tenantPlugin.js`). The plugin (a) injects `tenant_id` into find/update/delete queries from `AsyncLocalStorage` context, and (b) auto-stamps it on save. `Tenant` and `User` are intentionally **not** plugged in (they are cross-tenant or own their tenant reference).

---

## 1. Authentication

### Data Layer
- **Collection:** `users` (`User.model.js`).
- **Important fields:** `email` (unique), `password` (bcrypt), `role`, `tenant_id`, `employee_id`, `departmentId`, `requiresPasswordChange`, `isActive`.
- **Relationships:** `tenant_id → tenants`, `employee_id → employees`, `departmentId → departments`.

### Operation Impact
- **Create:** `provisioning` writes a new `User` (with `requiresPasswordChange=true`).
- **Update:** `setupPassword`, `changePassword` re-hash via `pre('save')`.
- **Side effects:** JWT issued; client stores in `localStorage` and emits `tenant_updated` for branding refresh.

### Modification Impact
- Schema: changing `role` enum cascades to every `PrivateRoute` check + every resolver guard. **Risk: HIGH.** Required: codemod + migration + UI test pass.
- Code: adding fields to JWT payload requires re-issuing all sessions.

### Coupling
- Read by every authenticated resolver via `context.currentUser`.

---

## 2. Employee Management

### Data Layer
- **Collection:** `employees` (`Employee.model.js`) with embedded `address` and `bankAccounts[]`.
- **Important fields:** `empId` (unique per tenant), `firstName`, `lastName`, `email`, `departmentId`, `designationId`, `empTypeId`, `empCategoryId`, `reportingTo`, `status`, `isDeleted`.
- **Relationships:** Department, Designation, EmployeeType, EmployeeCategory, self (`reportingTo`). `User.employee_id` back-references it.

### Operation Impact
- **Create / Update / Delete:** mutates `employees`; soft delete via `isDeleted=true`.
- **Triggers:** `event-register/emitEvent.js` writes `EmployeeEvent` (joining, transfer, status change, etc.).
- **Side effects:** Provisioning may auto-create a `User` so the employee can log in.

### Modification Impact
- Schema: adding required fields breaks existing forms — **Medium**. Migration script needed.
- Code: changes ripple into `EmployeeForm`, `EmployeeDetail`, `EmployeeList`, attendance grid, leave balance bootstrap.
- Risk: **Medium-High** because Employee is referenced by Leave, Movement, Approvals, EmployeeEvent.

### Coupling
- Cascades into Leave, Movement, Approvals, Attendance, Reports, Dashboard.

---

## 3. Leave Application

### Data Layer
- **Collection:** `leaveapplications` (`LeaveApplication.model.js`).
- **Fields:** `employeeId`, `leaveTypeId`, `fromDate`, `toDate`, `reason`, `document`, `days[{date,dayType}]`, `totalDays`, `status`, `deptAdminApproval` + `deptAdminDecision`, `adminApproval` + `adminDecision`, remarks, `isDeleted`.
- **Companion:** `leavebalances` (`LeaveBalance.model.js`) tracks remaining days per employee + leaveType.

### Operation Impact
- **Create:** day expansion classifies each date as `full`, `halfMorning`, `halfAfternoon`, `weekend`, `holiday`.
- **Update:** approval mutations transition status; on final `approved`, `LeaveBalance` is decremented.
- **Triggers:** writes an `EmployeeEvent` for audit on submission and final decision.

### Modification Impact
- Schema: changing approval enums affects approval queue + UI badges. **Risk: High** because two pairs of fields (`*Approval` + `*Decision`) must stay consistent.
- Adding a third approval stage requires touching: leave resolvers, approvals query, frontend slider, badges.

### Coupling
- Approvals query unions Leave + Movement; Holiday calendar feeds day classification; LeaveBalance is mutated transactionally with status.

---

## 4. Movement Register

### Data Layer
- **Collection:** `movements` (`Movement.model.js`).
- **Fields:** `employeeId`, `movementDate`, `startTime`, `endTime`, `reason`, `status`, `hodApproval`/`hodDecision`, `adminApproval`/`adminDecision`, remarks.

### Operation Impact
- Mirrors Leave dual-approval, but no balance ledger and no day expansion (single date + time window).
- **Trigger:** EmployeeEvent on submit / decision.

### Modification Impact
- Schema is small; **Risk: Low-Medium**. Time format is `HH:mm` string — switching to Date would require parsing changes everywhere.

### Coupling
- Surfaced in Approvals inbox and Attendance grid.

---

## 5. Approvals Inbox

### Data Layer
- Read-only aggregation across `leaveapplications` and `movements`.
- Returns `ApprovalItem { type, empId, empName, department, approvalType, status, leaveData, movementData }` (see `approvals.typeDefs.js`).

### Operation Impact
- No writes. For HOD scope, resolver narrows by `currentUser.departmentId`.

### Modification Impact
- Adding a new approval-bearing entity requires extending the resolver's union and the frontend slider switch. **Risk: Medium.**

### Coupling
- Coupled to schema shape of Leave + Movement; breaks if their fields are renamed.

---

## 6. Holiday Management, Attendance, Dashboard, Reports, Settings, Provisioning, Event Register

| Feature              | Collection(s)                              | Mutates                          | Side Effects                                | Risk if changed |
| -------------------- | ------------------------------------------ | -------------------------------- | ------------------------------------------- | --------------- |
| Holiday              | `holidays`                                 | CRUD                             | Affects leave-day classification            | Medium          |
| Attendance grid      | reads Leave + Movement + Holiday + Employee | none                             | none                                        | Low             |
| Dashboard            | reads multiple                             | none                             | none                                        | Low             |
| Reports              | reads multiple                             | none                             | client export (PDF/Excel)                   | Low             |
| Settings (lookups)   | departments, designations, leave-types, …  | CRUD                             | Foreign-key targets across the system       | High            |
| Provisioning         | tenants, users, employees                  | seeds initial data               | Branding cache, JWT issuance                | High            |
| Event Register       | `employeeevents`                           | append-only via `emitEvent`      | Drives audit history UI                     | Low             |

---

## 7. New Feature Addition Checklist

- **Backend module** under `src/modules/<domain>/{Model,typeDefs,resolvers}` registered in `schema.js`.
- Tenant-scoped models MUST `.plugin(tenantPlugin)`.
- Resolvers should consult `context.currentUser.role` for write paths and rely on `tenantPlugin` for read scoping.
- **Frontend route** added in `App.jsx`, with appropriate `PrivateRoute` restrictions.
- **Coupling check:** if the feature mutates Employee, Leave, or Movement state, also write an `EmployeeEvent` for traceability.
- **Backwards compatibility:** never rename existing GraphQL fields without a deprecation pass; Apollo cache keys depend on `_id` per type.

---

## 8. System Coupling & Trigger Chains

```mermaid
flowchart LR
  Login --> JWT --> ContextStore
  ContextStore --> AnyResolver
  AnyResolver --> TenantPlugin --> Mongo[(MongoDB)]
  EmployeeMutation --> EmitEvent --> EmployeeEvent[(employeeevents)]
  LeaveMutation --> EmitEvent
  MovementMutation --> EmitEvent
  LeaveFinalApproval --> LeaveBalance[(leavebalances)]
  Holiday --> LeaveDayClassification --> LeaveApplication
  LeaveApplication --> ApprovalsQuery
  Movement --> ApprovalsQuery
  Employee --> Attendance
  Leave --> Attendance
  Movement --> Attendance
```

### Architecture / Data-Flow Summary

```mermaid
flowchart TB
  subgraph Client[React SPA]
    Pages --> ApolloClient
  end
  subgraph Server[Express + Apollo]
    JWTMW[Auth + tenant context middleware] --> Apollo
    Apollo --> Resolvers
    Resolvers --> TenantPlugin
  end
  subgraph DB[(MongoDB Atlas)]
    Tenants
    Users
    Employees
    LeaveApplications
    LeaveBalances
    Movements
    Holidays
    EmployeeEvents
    SettingsLookups
  end
  ApolloClient -- HTTPS+JWT --> JWTMW
  TenantPlugin --> Tenants
  TenantPlugin --> Users
  TenantPlugin --> Employees
  TenantPlugin --> LeaveApplications
  TenantPlugin --> LeaveBalances
  TenantPlugin --> Movements
  TenantPlugin --> Holidays
  TenantPlugin --> EmployeeEvents
  TenantPlugin --> SettingsLookups
```

### Dependency Graph (high level)

```
Auth ──► every other module (context.currentUser)
Tenant ──► all tenant-scoped collections (tenant_id FK)
Department ──► User(HOD), Employee, Approvals scope
Employee ──► User, LeaveApplication, Movement, EmployeeEvent
LeaveType ──► LeaveApplication, LeaveBalance
Holiday ──► LeaveApplication day expansion, Attendance
EmployeeEvent ◄── emitted by Employee/Leave/Movement mutations
```
