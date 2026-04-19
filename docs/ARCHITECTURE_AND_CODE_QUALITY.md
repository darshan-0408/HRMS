# Architecture & Code Quality Report

## 1. Architecture

### Type
A two-tier **modular monolith** deployed serverlessly on Vercel. The backend is a single GraphQL endpoint composed from per-domain modules merged with `@graphql-tools/merge`. The frontend is a Vite-built React SPA. There is no message bus and no microservice boundary.

### Component Map

```mermaid
flowchart LR
  Browser[React SPA · Apollo Client] -- HTTPS / JWT --> API[Apollo Server on Express]
  API --> Mongo[(MongoDB Atlas)]
  API --> AsyncCtx[AsyncLocalStorage tenant context]
  Browser --> CDN[Vercel static hosting]
```

### Scalability
- **Stateless API** — JWT-only sessions, `AsyncLocalStorage` per request — scales horizontally on Vercel functions.
- **MongoDB indexes**: tenant-aware compound indexes (`{tenant_id, empId}`, `{tenant_id, employeeId, eventDate}`) limit cross-tenant scans.
- **Bottleneck risk**: every query traverses `tenantPlugin`'s `pre('find')` hook — fine for hundreds of tenants, but multi-collection aggregations in `approvals` and `attendance` will need cursor-based pagination at scale.

### Maintainability
- Domain-per-folder layout (`modules/<domain>/{Model, typeDefs, resolvers}`) gives a single place to extend each feature.
- `schema.js` is the only registration point for new modules — easy to onboard a new domain.
- Negative: no shared error type; resolvers throw bare `Error` objects.

### Extensibility
- Adding a new module is a 4-step recipe (Model + typeDefs + resolvers + schema.js entry) and requires no framework changes.
- The `EmployeeEvent` "audit bus" is a built-in extension point for any side-effect listener.

### Modularity
- High at the domain level; medium inside modules. Some modules expose folder-style resolvers (`leave.resolvers/index.js`) split by concern, others are single files — convention should be unified.

---

## 2. Code Quality

### SOLID adherence
- **S** Single-responsibility is good at the file level; resolvers occasionally mix authorization, validation, and persistence.
- **O** Open/closed is honored via the merge-based registration in `schema.js`.
- **L/I** Trivial — no class hierarchies in the domain layer.
- **D** Dependency inversion is implicit — direct imports of Mongoose models. A repository layer would help testing.

### Reusability
- `tenantPlugin` is the strongest example of cross-cutting reuse.
- Frontend has shared `AppLayout`, `Header`, `Sidebar`, `MonthPicker`, slider components.
- Missed opportunity: leave + movement approval flows duplicate logic (two-stage decision pair). A `withDualApproval()` helper would dedupe ~60% of both resolvers.

### Separation of Concerns
- Backend: clear typeDefs / resolvers / model split per module — good.
- Frontend: pages own their data fetching (Apollo `useQuery`/`useMutation`) without a service layer; logic and presentation co-mingle in larger pages (`Approvals.jsx`, `EmployeeFormPage.jsx`).

### Error Handling
- Resolvers throw `new Error('Invalid credentials')`-style messages. No structured error codes, no GraphQL `extensions`.
- Frontend handles errors per-component; no global Apollo error link.
- **Recommendation:** introduce `ApolloServerErrorCode` / a custom `AppError` with `code`, `httpStatus`, `data` — and a global error link on the client to surface toasts.

### Logging & Monitoring
- Only `console.log` / `console.warn` (notably JWT-decode failures in `index.js`).
- No request IDs, no structured logs, no APM.
- **Recommendation:** add `pino` with per-request correlation IDs; ship to a hosted log sink (Datadog, Logtail, Vercel Log Drains).

---

## 3. Performance

### Bottlenecks
- `populateUserDetails` in `auth.resolvers.js` performs separate `findById` calls for Employee and Department on every `me` query — replaceable with a single `populate` chain.
- Approvals query likely scans both Leave and Movement collections without lookup pipelines — convert to `aggregate` with `$lookup` for one round-trip.
- Frontend re-renders are uncontrolled in `Approvals.jsx` (raw `ApprovalItem` carries full `leaveData` / `movementData`); paginating fetched columns would shrink payloads.

### Optimizations
- Batch with `dataloader` for N+1 patterns (Employee → Department, Employee → Designation).
- Cache short-lived lookups (departments, designations, leave types) in Apollo client with long TTLs.
- Move PDF/Excel generation server-side for >10k-row exports.

---

## 4. Security

### Authentication & Authorization
- ✔ Bcrypt with cost factor 10 (`User.model.js`).
- ✔ JWT with payload claims for RBAC.
- ✖ **`JWT_SECRET` falls back to a hard-coded default** in both `index.js` and `auth.resolvers.js` — production must reject startup if unset.
- ✖ Authorization is enforced at the React route guard layer; resolvers mostly trust the gateway. A determined client speaking GraphQL directly could bypass UI restrictions for any role-gated mutation that does not check `currentUser.role`.

### Data Protection
- ✔ Multi-tenant isolation via `tenantPlugin`.
- ✖ The `x-tenant-id` header in `index.js` overrides the JWT's tenant — labeled "for dev/testing" but unconditional. This is a **tenant-spoofing risk** in production. Gate it behind `NODE_ENV !== 'production'`.
- ✖ No field-level encryption for PII (Aadhaar, PAN, bank account numbers) on `Employee`.
- ✖ CORS allows any origin when `NODE_ENV !== 'production'` — fine in dev, but the check should be inverted to a strict allow-list when promoted.

### Vulnerabilities to address
- **Mongo NoSQL injection**: resolvers pass user input directly into queries; sanitize objects (e.g., reject `$`-prefixed keys).
- **Rate limiting**: no protection on `login` — vulnerable to credential stuffing.
- **Password policy**: `setupPassword` accepts any string; enforce length + complexity.

---

## 5. Reliability

### Fault Tolerance
- Single MongoDB driver connection, no retry strategy beyond Mongoose defaults.
- Vercel serverless functions auto-restart on cold start; long-running operations risk the 10s execution cap.

### Retry Mechanisms
- None today. Add Apollo Client `RetryLink` for idempotent reads.

### Data Consistency
- Multi-document operations (e.g., approve leave + decrement balance + emit event) are not transactional. A failure between steps leaves partial state.
- **Recommendation:** wrap multi-collection mutations in `mongoose.startSession()` + `withTransaction()`.

---

## 6. Recommendations

### Architecture
- Introduce a thin **service / use-case layer** between resolvers and models so the same business logic is callable from a future REST shim, scheduled job, or test harness.
- Adopt **directive-based authorization** (`@hasRole(roles: [admin, owner])`) so the policy lives next to the schema rather than scattered in resolvers and route guards.

### Refactoring
- Extract a `dualApproval(decision, decidedBy)` helper used by both Leave and Movement.
- Replace `console.*` with `pino` and emit one log per mutation (action, actor, tenant, target id).
- Wrap the approval cascade in a Mongo transaction.

### Best Practices to Adopt
- **Tests**: Vitest + Supertest for resolvers, Playwright for the SPA's RBAC matrix.
- **Schema validation**: `zod` on resolver inputs, mirrored on the React form layer.
- **CI**: lint + typecheck + Playwright RBAC suite on each PR.
- **Secrets**: fail fast if `JWT_SECRET`/`MONGO_URI` are missing.
- **Observability**: structured logging, request IDs, basic uptime + DB-latency dashboards.
- **Docs**: keep `docs/AGENT.md` and `docs/RBAC_INTEGRATION.md` aligned with this report and update on every role/permission change.

### Risk Heatmap

| Area                      | Severity | Effort |
| ------------------------- | -------- | ------ |
| `x-tenant-id` override    | High     | Low    |
| `JWT_SECRET` fallback     | High     | Low    |
| Resolver-level RBAC gaps  | High     | Medium |
| Login rate limiting       | High     | Low    |
| Multi-doc transactions    | Medium   | Medium |
| Structured logging        | Medium   | Low    |
| Test coverage             | Medium   | High   |
| Server-side report export | Low      | Medium |
