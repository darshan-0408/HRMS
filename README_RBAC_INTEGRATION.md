# Role-Based Access Control (RBAC) & Multi-Tenant Control Plane

This document outlines the architectural changes, cross-integrations, and the implemented logic for the new RBAC structure, solving the cold-start problem, multi-tenancy, and first-time login flows.

## 1. System Roles Hierarchy

1. **`SUPER_ADMIN` (Platform Owner / Company Control)**:
   - Not tied to any college (`tenant_id: null`).
   - Uses a separate URL / Dashboard to create new colleges (Tenants).
   - Responsible for provisioning the first `OWNER` of a newly created Tenant.
2. **`OWNER`**:
   - Represents your company's account manager / support staff for a specific college.
   - Resides *within* a tenant's environment (`tenant_id` attached).
   - Can control full tenant settings but sees only that specific college's data.
3. **`ADMIN` (College HR/Principal)**:
   - Full power within the college (leave management, configuration, adding employees).
4. **`MEMBER` (College Staff)**:
   - Normal employees. Standard access (apply leave, view holidays, etc.).

## 2. Cross-Integrations (Employee <-> User Auto-Sync)

To eliminate the need for an "Assign User" option, the following cross-integrations have been directly hooked into the GraphQL Resolvers (`employee.resolvers.js`):

### A. Automatic User Provisioning
When an `ADMIN` creates a new `Employee`:
1. The `Employee` record is validated and saved.
2. An automatic trigger kicks in, calling the `User.create()` mechanism.
3. A `User` record is generated with:
   - `username` & `email` matched to the new employee's email.
   - `password` defaulted and hashed to `Qwerty@123`.
   - `role` hardcoded to `member`.
   - `requiresPasswordChange` flagged `true`.
   - Linked natively to the exact `employee._id` and `tenant_id`.

### B. Relieving / Deactivating Sync
When an employee is Soft-Deleted ("Relieved" / Marked Inactive) from the platform:
- The system automatically seeks out the linked `User` login credentials via `employee_id`.
- Sets `isActive: false` instantly blocking login access.
- Restoring the employee similarly reactivates the account back to `member` safety status.

## 3. The "First Login" Password Intercept

We've injected a new flag onto the `User` Schema and the GraphQL `AuthResponse`: `requiresPasswordChange`.
1. When the user logs in for the first time, this field is fetched by the React Frontend.
2. If `true`, React intercepts the normal dashboard trajectory and permanently routes them to `/setup-password`.
3. A new Backend Mutation, `setupPassword(password: String!)` has been deployed in `auth.resolvers.js`, allowing the user to overwrite `Qwerty@123` with a secure password and setting the flag back to `false` automatically.

## 4. Next Steps for Frontend

The database and backend GraphQL integrations are now primed. The next steps will involve executing modifications to the React UI:
1. Creating the `/setup-password` React view.
2. Creating the Full Page **Settings > User Management** Dashboard (`/settings/users`).
3. Deploying the Super Admin Tenant creation screen (for the platform owner to create tenants).
