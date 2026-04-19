# HRMS — College Administration Platform

A multi-tenant Human Resource Management System purpose-built for higher-education institutions (colleges, universities, departments). Provides employee lifecycle management, attendance tracking, leave & movement workflows, role-based approvals, holiday calendars, and tenant-scoped reporting through a single GraphQL API consumed by a React SPA.

---

## Key Features

- **Multi-tenant isolation** — every collection is scoped by `tenant_id` via a Mongoose plugin; one deployment serves many institutions.
- **Role-Based Access Control (RBAC)** — five roles (`super-admin`, `owner`, `admin`, `hod`, `member`) with route-level guards on the frontend and resolver-level checks on the backend.
- **Employee management** — full CRUD with academic, personal, contact, and bank-account sub-documents; soft delete; reporting hierarchy.
- **Leave management** — applications with two-stage HOD + Admin approvals, leave balances, configurable leave types.
- **Movement register** — short-duration on-duty / out-of-office requests with the same two-stage approval pattern.
- **Approvals inbox** — unified queue listing pending leave + movement items for approvers.
- **Holiday calendar** — tenant-scoped public holidays consumed by attendance and leave-day calculations.
- **Attendance grid** — month-view by employee/department.
- **Provisioning** — bootstrap a new tenant + initial admin user; auto-generate users from employee records.
- **Reports** — exportable to PDF (jsPDF) and Excel (xlsx).
- **Branding** — per-tenant logo and primary color; document title and favicon updated client-side.
- **Event register** — append-only employee timeline (joining, transfer, status change, etc.) for audit + history.

---

## Tech Stack

| Layer       | Technology                                                                |
| ----------- | ------------------------------------------------------------------------- |
| Frontend    | React 19, Vite 7, React Router 7, Apollo Client 4, MUI 9, Lucide icons    |
| Backend     | Node.js 18+, Express 4, Apollo Server 4, GraphQL Tools merge              |
| Database    | MongoDB via Mongoose 8                                                    |
| Auth        | JWT (`jsonwebtoken`) + bcryptjs password hashing                          |
| Exports     | jsPDF + jspdf-autotable, xlsx, file-saver, html2canvas                    |
| Infra       | Vercel (serverless) — `vercel.json` at repo root                          |

---

## Repository Layout

```
HRMS_VC_Anti/
├── hrms-backend/              # GraphQL API
│   └── src/
│       ├── index.js           # Express + Apollo bootstrap, JWT context, CORS
│       ├── schema.js          # mergeTypeDefs / mergeResolvers entrypoint
│       ├── config/            # db, contextStore (AsyncLocalStorage), tenantPlugin
│       └── modules/
│           ├── auth/          # login, setupPassword, changePassword
│           ├── user-management/
│           ├── employee/
│           ├── leave-management/
│           ├── movement-management/
│           ├── approvals/     # unified pending queue
│           ├── holiday-management/
│           ├── event-register/# audit timeline
│           ├── provisioning/  # tenant bootstrap
│           ├── dashboard/
│           ├── reports/
│           └── settings/      # department, designation, leave-type, stream, ...
├── hrms-frontend/             # React SPA
│   └── src/
│       ├── App.jsx            # Routes + RBAC route guard
│       ├── api/               # Apollo client, axios fallback
│       ├── pages/             # one folder per top-level route
│       ├── components/        # AppLayout, Header, Sidebar, modals, sliders
│       ├── utils/             # branding, date helpers
│       └── styles/            # global.css
└── docs/                      # Architecture & feature documentation
```

---

## Local Setup

### Prerequisites

- Node.js ≥ 18
- A MongoDB connection string (Atlas or local `mongod`)

### 1. Clone & install

```bash
git clone <repo-url> HRMS_VC_Anti
cd HRMS_VC_Anti
(cd hrms-backend && npm install)
(cd hrms-frontend && npm install)
```

### 2. Environment variables

`hrms-backend/.env`

```bash
MONGO_URI=mongodb+srv://<user>:<pass>@<cluster>/hrms
JWT_SECRET=replace_me_with_a_long_random_string
PORT=4000
FRONTEND_URL=http://localhost:5173
NODE_ENV=development
```

`hrms-frontend/.env`

```bash
VITE_GRAPHQL_URL=http://localhost:4000/graphql
```

### 3. Run

```bash
# terminal 1
cd hrms-backend && npm run dev          # http://localhost:4000/graphql

# terminal 2
cd hrms-frontend && npm run dev         # http://localhost:5173
```

A health check is available at `GET /health`.

---

## Usage

1. Bootstrap a tenant via the provisioning mutation (or seed script in `config/bootstrapData.js`).
2. Log in as the seeded `admin` — you are forced to `setupPassword` on first login (`requiresPasswordChange = true`).
3. Create departments, designations, leave types, and employees.
4. Generate logins for employees (auto-creates `User` records linked to `Employee`).
5. Members submit leave / movement → HOD approves → Admin approves → status flips to `approved`.

---

## API Overview

The API is a single GraphQL endpoint at `POST /graphql`. Auth uses `Authorization: Bearer <jwt>`. The token carries `userId`, `tenant_id`, `role`, `employee_id`, and `departmentId`; resolvers read this from `context.currentUser`. Tenant scoping is enforced automatically by `tenantPlugin` (`hrms-backend/src/config/tenantPlugin.js`).

Representative operations:

- `mutation login(email, password)` → `{ token, user }`
- `query me` → current user with populated tenant + employee
- `query approvals(filters, page, limit)` → unified leave + movement pending queue
- `mutation createEmployee / updateEmployee / deleteEmployee`
- `mutation createLeaveApplication / approveLeaveByHod / approveLeaveByAdmin`
- `mutation createMovement / approveMovementByHod / approveMovementByAdmin`

Browse the live schema at `http://localhost:4000/graphql` (introspection enabled).

---

## Contribution Guidelines

- Branch from `main` using `feature/<scope>` or `fix/<scope>`.
- Backend modules are organized by domain (`src/modules/<domain>/{Model,typeDefs,resolvers}`). New domains follow the same trio + are registered in `src/schema.js`.
- All Mongoose models that are tenant-scoped MUST `.plugin(tenantPlugin)`.
- Frontend pages live under `src/pages/<Page>/<Page>.jsx`; shared UI under `src/components/`.
- Run `npm run lint` in `hrms-frontend/` before opening a PR.
- PR description should mention which roles are affected and any new GraphQL operations.

---

## Deployment

- The repo is configured for **Vercel** (`vercel.json` routes `/api/*` to the backend serverless function and serves the Vite build statically).
- `hrms-backend/src/index.js` skips `app.listen` when `VERCEL_ENV === 'production'` and exports the Express app as the default handler.
- Set the same env vars (`MONGO_URI`, `JWT_SECRET`, `FRONTEND_URL`) in the Vercel project.

---

## Known Limitations & Roadmap

- **No automated tests** — backend and frontend lack unit/integration suites.
- **Authorization is partly enforced in the route guard** rather than in every resolver; should be hardened.
- **JWT secret defaults** to a hard-coded fallback if `JWT_SECRET` is unset — production deployments must set it.
- **No file storage abstraction** — leave document uploads currently store a string reference only.
- **Reports** are client-rendered (jsPDF/xlsx); a server-side export would scale better.
- Planned: notification system, audit log UI on top of `EmployeeEvent`, and per-resolver permission decorators.
