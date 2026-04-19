# Feature Functionality & Role-Based Access Report

## 1. Roles & Permissions

The platform defines five roles, declared in `User.model.js` (`enum: ['super-admin','owner','admin','hod','member']`). Route-level enforcement lives in `App.jsx` (`PrivateRoute`); JWT carries `role`, `tenant_id`, `employee_id`, `departmentId` for downstream resolver scoping.

| Role          | Scope                | Read              | Create / Update              | Delete            | Approves                    | Authority                                                 |
| ------------- | -------------------- | ----------------- | ---------------------------- | ----------------- | --------------------------- | --------------------------------------------------------- |
| `super-admin` | Cross-tenant         | All tenants       | Tenants                      | Tenants           | —                           | Provisions tenants. Locked to `/` (Tenants Dashboard).    |
| `owner`       | Single tenant        | Everything        | Everything (incl. settings)  | Everything        | Final (admin)               | Tenant owner; identical to `admin` plus owner portal.     |
| `admin`       | Single tenant        | Everything        | Employees, settings, users   | Most entities     | Final approver              | Day-to-day administration.                                |
| `hod`         | Own department       | Dept employees    | — (no employee CUD)          | —                 | First-stage approver        | Cannot enter `/settings`, `/owner`, `/tenants`.           |
| `member`      | Own profile only     | Own employee page | Own leave / movement applies | Own pending items | —                           | Restricted to leave, movement, own profile, setup-password. |

### Restrictions enforced in `App.jsx`

- `super-admin` → only `/` and `/setup-password`.
- `member` → only `/leave-applications`, `/movement-register`, `/employees/<own>` (no `/add` or `/edit`), and root.
- `hod` → blocked from `/settings/*`, `/owner`, `/tenants`, and from `/employees/add` or `/employees/<id>/edit`.

---

## 2. Feature-Wise Breakdown

### 2.1 Authentication & Password Setup

- **Purpose**: issue a JWT, force first-login password setup.
- **Roles**: all.
- **Workflow**: `login(email, password)` → bcrypt compare → JWT signed with role + scoping IDs. If `requiresPasswordChange` is true, `PrivateRoute` redirects to `/setup-password` which calls `setupPassword(password)`.
- **I → P → O**: credentials → User lookup + bcrypt → `{ token, user }`.

### 2.2 Employee Management

- **Purpose**: maintain the employee master.
- **Roles**: `admin`, `owner` full; `hod` read-only on own department; `member` read-only on own record.
- **Workflow**: form → `createEmployee` / `updateEmployee` resolver → `Employee` collection (tenant-scoped) → `event-register/emitEvent` writes a timeline entry.
- **I → P → O**: form payload → validation + Mongoose save → Employee document + EmployeeEvent.

### 2.3 Leave Application

- **Purpose**: request, approve, and track leave.
- **Roles**: `member` creates; `hod` approves stage 1; `admin`/`owner` approves stage 2.
- **Workflow**:
  1. Member submits → `LeaveApplication` created with `status='pending'`, `deptAdminApproval='pending'`, `adminApproval='pending'`.
  2. HOD opens Approvals → approves/rejects → `deptAdminApproval` & `deptAdminDecision` set.
  3. Admin approves/rejects → `adminApproval` & `adminDecision` set; `status` becomes `approved` or `rejected`. `LeaveBalance` decrements on approval.
- **I → P → O**: dates + reason → day expansion (weekend/holiday) → totalDays + status transitions.

### 2.4 Movement Register

- **Purpose**: short-duration on-duty / out-of-office entries.
- **Roles**: `member` creates; `hod` and `admin`/`owner` approve in two stages.
- **Workflow**: same dual-approval pattern as leave (`hodApproval` + `adminApproval`); independent of `LeaveBalance`.

### 2.5 Approvals Inbox

- **Purpose**: unified queue of pending leave + movement.
- **Roles**: `hod`, `admin`, `owner`.
- **Workflow**: `query approvals(filters, page, limit)` joins both collections, applies `tenant_id` automatically and (for HOD) `departmentId` scoping, returns `ApprovalItem[]` with raw `leaveData` / `movementData` for the side-drawer UI.

### 2.6 Holiday Management

- **Purpose**: maintain the institutional public-holiday calendar.
- **Roles**: `admin`, `owner` CUD; everyone reads.
- **Workflow**: holiday CRUD → consumed by leave-day classification (`weekend`/`holiday`/`full`/`half`) and attendance grid.

### 2.7 Attendance Grid

- **Purpose**: monthly view of presence/leave/movement.
- **Roles**: `admin`, `owner`, `hod` (own dept).
- **Workflow**: month + dept filters → backend aggregates LeaveApplication, Movement, Holiday into a per-employee/day matrix.

### 2.8 Dashboard

- **Purpose**: KPI tiles (headcount, pending approvals, on-leave today).
- **Roles**: `admin`, `owner`, `hod`.

### 2.9 Reports

- **Purpose**: tenant-scoped exports.
- **Roles**: `admin`, `owner`.
- **Workflow**: GraphQL query → frontend renders to PDF (jsPDF/autotable) or Excel (xlsx) and triggers `file-saver`.

### 2.10 Settings

- **Purpose**: configure departments, designations, leave types, employee types/categories, streams, movement settings, users, institution branding.
- **Roles**: `admin`, `owner`. Personal subsection accessible to all authenticated users.

### 2.11 Provisioning & Owner Portal

- **Purpose**: create new tenant + initial owner; auto-generate users from employees.
- **Roles**: `super-admin` (tenants), `owner` (per-tenant user generation).

### 2.12 Event Register

- **Purpose**: append-only audit timeline (`EmployeeEvent`).
- **Roles**: written by the system (`emitEvent.js`); read by `admin`/`owner`/`hod` via employee detail page.

---

## 3. Visual Representation

### 3.1 User Interaction Flow (member submits leave)

```mermaid
flowchart LR
  M[Member: LeaveApplications page] --> F[Form: from/to/reason/document]
  F --> GQL[mutation createLeaveApplication]
  GQL --> DB[(LeaveApplication: pending)]
  DB --> H[HOD: Approvals inbox]
  H --> HD[approveLeaveByHod]
  HD --> A[Admin: Approvals inbox]
  A --> AD[approveLeaveByAdmin]
  AD --> S{decision}
  S -- approved --> LB[LeaveBalance--]
  S -- rejected --> X[status=rejected]
```

### 3.2 Backend Processing Flow

```mermaid
flowchart TD
  R[HTTP /graphql] --> CTX[contextStore: tenant_id + currentUser from JWT]
  CTX --> AS[Apollo executes resolver]
  AS --> RBAC{role check?}
  RBAC -- ok --> M[Mongoose query]
  M --> TP[tenantPlugin pre-hook injects tenant_id]
  TP --> MDB[(MongoDB)]
  MDB --> AS
  AS --> RES[GraphQL response]
```

### 3.3 Authorization Flow

```mermaid
flowchart LR
  L[Login] --> JWT[Sign JWT with role + tenant_id + departmentId + employee_id]
  JWT --> LS[localStorage: hrms_token + user_data]
  LS --> RG[PrivateRoute: route-level RBAC]
  LS --> AC[Apollo Link adds Authorization header]
  AC --> MW[Express middleware verifies JWT, fills contextStore]
  MW --> RES[Resolver reads context.currentUser.role for fine-grained checks]
```

### 3.4 Approval State Machine (Leave & Movement share the shape)

```
pending ──HOD approve──▶ deptApproved ──Admin approve──▶ approved
   │                          │
   │                          └─Admin reject──▶ rejected
   └─HOD reject──▶ rejected
   └─Member cancel──▶ cancelled
```
