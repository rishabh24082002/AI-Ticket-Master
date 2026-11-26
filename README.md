# SupportIQ — AI-Powered Customer Support Intelligence Platform

A full-stack customer support platform built with **React, Node.js, Express, MongoDB and Socket.IO**.
Customers open tickets, AI triages them (category, priority, sentiment, summary), agents work them in a
real-time chat with AI-drafted replies, and admins run the operation from a live analytics dashboard.

| | |
|---|---|
| **Live app (Vercel)** | **https://ai-ticket-master.vercel.app** |
| **API (Render)** | https://supportiq-api-2ddf.onrender.com/api (health: [/api/health](https://supportiq-api-2ddf.onrender.com/api/health)) |
| **Postman** | [`postman/SupportIQ.postman_collection.json`](postman/SupportIQ.postman_collection.json) |
| **Demo logins** | `admin@supportiq.dev / Admin@123` · `priya@supportiq.dev / Agent@123` · `john@example.com / Customer@123` |

---

## Contents

1. [Requirements coverage](#requirements-coverage)
2. [Tech stack](#tech-stack)
3. [Architecture](#architecture)
4. [Getting started](#getting-started)
5. [Environment variables](#environment-variables)
6. [Roles & permissions](#roles--permissions)
7. [API reference](#api-reference)
8. [Real-time events (Socket.IO)](#real-time-events-socketio)
9. [AI features](#ai-features)
10. [Database design & query optimisation](#database-design--query-optimisation)
11. [Security](#security)
12. [Frontend: components & state management](#frontend-components--state-management)
13. [Testing](#testing)
14. [Deployment](#deployment)
15. [Design decisions & trade-offs](#design-decisions--trade-offs)

---

## Requirements coverage

| Requirement | Implementation |
|---|---|
| **JWT authentication** | Short-lived access token (15 min, in memory) + rotating refresh token in an `httpOnly` cookie; revocation via `tokenVersion` on logout, password change, role change and deactivation. [`token.service.js`](server/src/services/token.service.js), [`auth.service.js`](server/src/services/auth.service.js) |
| **RBAC (Admin / Agent / Customer)** | Route-level `authorize(...roles)` middleware **plus** row-level policy (agents see own + unassigned tickets, customers only their own) shared by REST and Socket.IO. [`auth.js`](server/src/middleware/auth.js), [`ticket.policy.js`](server/src/services/ticket.policy.js) |
| **Advanced ticket management** | Lifecycle `open → in_progress → waiting_on_customer → resolved → closed` with automatic transitions, reopen, audit history, SLA deadlines, ratings, internal notes, optimistic concurrency. [`ticket.service.js`](server/src/services/ticket.service.js) |
| **Assignment & priority management** | Admin assign / unassign / **auto-assign to least-loaded agent**; agents claim & release; priority changes recompute SLA deadlines; AI escalates urgent issues. |
| **Search, filter, sort, pagination** | Weighted full-text search + ticket-number lookup; multi-value filters (status, priority, category, sentiment, assignee, overdue, date range); semantic priority sort; offset pagination for lists, cursor pagination for messages. State is kept in the URL. |
| **REST API (Node/Express)** | Layered: routes → validation → controllers → services → models. Consistent JSON envelope. 29 endpoints, documented below and in Postman. |
| **MongoDB design & optimisation** | Compound indexes matched to real query shapes, text index, `lean()` reads, projections, parallel `find`+`count`, index-friendly aggregations, atomic counters. [Details](#database-design--query-optimisation) |
| **Real-time messaging (Socket.IO)** | JWT-authenticated sockets, per-ticket rooms with a separate staff room for internal notes, typing indicators, live ticket/queue/dashboard updates, notifications, online-staff presence. [`socket/`](server/src/socket) |
| **Admin analytics dashboard** | Two complementary views. **Dashboard** (operations, "what needs action now"): active/unassigned/overdue/urgent/new-today counters, unassigned queue with one-click auto-assign, overdue tickets, team online status & workload, AI-flagged unhappy customers. **Analytics** (reports, "how did we do"): created/resolved/net backlog for 7/30/90 days, SLA compliance, first-response & resolution times, CSAT, AI usage, daily trend, status/priority/category/sentiment breakdowns, agent performance. Both refresh live over Socket.IO. |
| **Error handling, validation, API security** | Zod validation on every input, central error handler mapping Mongoose/JSON/duplicate-key/version errors to proper 4xx codes, Helmet + CSP, CORS whitelist, rate limits, NoSQL-injection sanitising, CSRF guard on the cookie endpoint. [Details](#security) |
| **Clean, reusable React components** | UI kit (`Button`, `Input`, `Select`, `Card`, `Badge`, `Modal`, `Pagination`, `StatCard`, …) and feature components (`TicketList`, `TicketFilters`, `TicketChat`, `AIInsightsPanel`, charts). |
| **Proper state management** | Redux Toolkit + RTK Query: server cache with tag invalidation, single-flight token refresh, socket events written straight into the cache. |
| **Responsive UI** | Mobile drawer navigation, tables that turn into cards on small screens, responsive grids throughout. |
| **Testing** | **65 API tests** (auth, RBAC, tickets, messaging, assignment, analytics, security, Socket.IO) + **29 frontend tests**, and a Postman collection with **57 assertions**. CI on GitHub Actions. |

---

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, React Router, Redux Toolkit + RTK Query, Tailwind CSS v4, Recharts, react-hook-form + Zod, Socket.IO client |
| Backend | Node.js (ESM), Express 5, Mongoose 9, Socket.IO 4, Zod, jsonwebtoken, bcryptjs, Helmet, express-rate-limit |
| AI | Anthropic Claude (`@anthropic-ai/sdk`, structured outputs) with a built-in heuristic fallback |
| Database | MongoDB (Atlas in production; in-memory MongoDB for zero-setup local runs and tests) |
| Testing | Vitest, Supertest, mongodb-memory-server, socket.io-client, React Testing Library, Newman |
| DevOps | Docker (multi-stage), docker-compose, Render blueprint, GitHub Actions CI |

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["React SPA"]
    UI[Pages & components] --> RTK[RTK Query cache]
    UI --> SP[SocketProvider]
    SP -- "message:new → append to cache<br/>ticket:* → invalidate tags" --> RTK
  end

  RTK -- "REST /api (Bearer access token)" --> MW
  SP -- "WebSocket (JWT handshake)" --> IO

  subgraph Server["Express + Socket.IO (Node)"]
    MW[helmet · cors · rate limit · sanitize] --> R[Routes + Zod validation]
    R --> C[Controllers]
    C --> S[Services<br/>ticket · message · analytics · auth · user]
    IO[Socket handlers] --> S
    S --> P[ticket.policy<br/>row-level RBAC]
    S --> E[emitter → rooms]
    E --> IO
    S --> AI[AI facade]
    AI --> CL[Claude provider]
    AI --> H[Heuristic provider]
  end

  S --> DB[(MongoDB)]
  CL --> ANT[(Anthropic API)]
```

**Request flow:** `route → authenticate → authorize(role) → validate(zod) → controller → service → model`.
Controllers are thin; all business rules live in services, so the **same service functions serve both REST
and Socket.IO** (e.g. `createMessage` backs `POST /tickets/:id/messages` *and* the `message:send` event),
guaranteeing identical validation and permissions on both transports.

### Project structure

```
├── server/
│   ├── src/
│   │   ├── config/        env (validated with Zod), db connection
│   │   ├── models/        User, Ticket, Message, Counter (+ indexes)
│   │   ├── middleware/    auth/RBAC, validate, sanitize, rate limits, error handler
│   │   ├── validators/    Zod schemas for every request
│   │   ├── controllers/   thin HTTP adapters
│   │   ├── services/      business logic, ticket policy, analytics, ai/
│   │   ├── routes/        route definitions per resource
│   │   ├── socket/        Socket.IO server + room-aware emitter
│   │   ├── seed/          deterministic demo data
│   │   ├── app.js         Express app factory
│   │   └── server.js      HTTP + Socket.IO bootstrap, graceful shutdown
│   └── tests/             Vitest + Supertest + socket tests
├── client/
│   └── src/
│       ├── app/           Redux store
│       ├── features/      auth, notifications, presence slices
│       ├── services/      RTK Query API slices (auth, tickets, users, analytics)
│       ├── socket/        SocketProvider (events → cache)
│       ├── hooks/         useTicketRoom, useTicketQueryParams, useDebounce, …
│       ├── components/    ui/, layout/, tickets/, analytics/
│       ├── pages/         route-level pages (lazy loaded)
│       └── test/          React Testing Library tests
├── postman/               collection, environments, generator script
├── Dockerfile · docker-compose.yml · render.yaml · .github/workflows/ci.yml
```

---

## Getting started

**Prerequisites:** Node.js ≥ 20.19 and npm. MongoDB is optional for local runs.

### Option A — zero setup (in-memory MongoDB, auto-seeded)

```bash
npm run install:all
cp server/.env.example server/.env      # then set the two JWT secrets (see below)
npm run dev                             # API on :5000 + React on :5173
```

`npm run dev` starts the API with `USE_IN_MEMORY_DB=true`: an ephemeral MongoDB is launched and filled with
demo data (10 users, 72 tickets, ~200 messages). Open **http://localhost:5173** and use a demo login.

Generate secrets with:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Option B — your own MongoDB (local or Atlas)

```bash
# server/.env: MONGODB_URI=mongodb://127.0.0.1:27017/supportiq  (or your Atlas URI)
npm run seed       # wipes & seeds demo data
npm run dev:db     # API + client against MONGODB_URI
```

### Option C — Docker

```bash
docker compose up --build     # → http://localhost:5000 (MongoDB + app, seeded on first start)
```

### Useful scripts (repo root)

| Script | What it does |
|---|---|
| `npm run dev` | API (in-memory DB) + client with hot reload |
| `npm run dev:db` | Same, using `MONGODB_URI` |
| `npm test` | Server + client test suites |
| `npm run build` / `npm start` | Production build (client) and start (API serving the client) |
| `npm run seed` | Reset demo data |
| `npm run postman` | Regenerate the Postman collection |
| `npm run format` / `npm run format:check` | Format the codebase with Prettier / verify formatting |

---

## Environment variables

Server (`server/.env`, see [`.env.example`](server/.env.example)) — validated at startup; the process exits with a clear message if something is wrong.

| Variable | Required | Default | Description |
|---|---|---|---|
| `MONGODB_URI` | yes* | – | MongoDB connection string (*not needed with `USE_IN_MEMORY_DB=true`) |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | yes | – | ≥ 32 chars each, different values |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | | `15m` / `7d` | Token lifetimes |
| `CLIENT_URL` | | `http://localhost:5173` | Comma-separated allowed browser origins (CORS) |
| `SERVE_CLIENT` | | `false` | Serve `client/dist` from Express (single-origin deploy) |
| `TRUST_PROXY` | | `1` | Number of proxies in front of the API (`2` behind Vercel rewrite + Render), for correct client IPs in rate limiting |
| `COOKIE_SAMESITE` / `COOKIE_SECURE` | | `lax` / prod→`true` | Use `none` + `true` if the frontend is on a different domain |
| `ANTHROPIC_API_KEY` | | – | Enables Claude; otherwise the heuristic engine is used |
| `AI_MODEL` | | `claude-opus-5-5` | Claude model id |
| `AI_ENABLED` | | `true` | Turn AI triage off entirely |
| `USE_IN_MEMORY_DB` / `SEED_ON_START` | | `false` | Ephemeral DB / seed when empty |
| `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` | | `500` / `20` | Requests per 15 min (general / login+register) |

Client (`client/.env` / Vercel env): `VITE_SOCKET_URL` = the Render URL when the frontend is on Vercel. Leave `VITE_API_URL` empty — `/api` is proxied by `client/vercel.json`.

---

## Roles & permissions

| Capability | Customer | Agent | Admin |
|---|:-:|:-:|:-:|
| Register / log in / manage own profile | ✅ | ✅ | ✅ |
| Create tickets | ✅ | – | – |
| View tickets | own only | assigned to them + unassigned queue | all |
| Edit subject/description | own, while `open` | – | – |
| Change status | close / reopen own | on tickets assigned to them | ✅ |
| Change priority / category / tags | – | on tickets assigned to them | ✅ |
| Claim / release ticket | – | ✅ | ✅ |
| Assign to any agent / auto-assign | – | – | ✅ |
| Public replies | own tickets | assigned or unassigned (replying claims it) | ✅ |
| Internal notes (staff-only) | ❌ never visible | ✅ | ✅ |
| See AI analysis, request AI reply drafts | – | ✅ | ✅ |
| Rate resolved tickets | own | – | – |
| Delete tickets | – | – | ✅ |
| User management, analytics dashboard | – | – | ✅ |

Tickets a user may not see return **404 rather than 403**, so their existence isn't leaked.

---

## API reference

Base URL: `/api`. Authenticated routes need `Authorization: Bearer <accessToken>`.
Success: `{ "success": true, "message"?: string, "data": … }` · Error: `{ "success": false, "message": string, "details"?: [{ field, message }] }`

### Auth
| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | `/auth/register` | public | Create a customer account → access token + refresh cookie |
| POST | `/auth/login` | public | Log in |
| POST | `/auth/refresh` | cookie + `X-Requested-With` | Rotate refresh token, get new access token |
| POST | `/auth/logout` | auth | Revoke all sessions |
| GET / PATCH | `/auth/me` | auth | Current user / update name |
| POST | `/auth/change-password` | auth | Change password (revokes other sessions) |

### Tickets
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/tickets` | auth (scoped) | List with search/filter/sort/pagination (query params below) |
| POST | `/tickets` | customer | Create; AI triage runs in the background |
| GET | `/tickets/stats` | auth (scoped) | Counts by status/priority, overdue, unassigned, assigned-to-me |
| GET | `/tickets/:id` | auth (scoped) | Ticket detail with history (AI fields for staff only) |
| PATCH | `/tickets/:id` | auth (role rules) | Update subject/description/status/priority/category/tags |
| DELETE | `/tickets/:id` | admin | Delete ticket and its messages |
| POST | `/tickets/:id/assign` | staff | `{ agentId }`, `{ agentId: null }`, `{ auto: true }`; agents: claim `{}` / release `{ agentId: null }` |
| POST | `/tickets/:id/rating` | customer (owner) | `{ score: 1-5, comment? }` on resolved/closed tickets |
| GET | `/tickets/:id/messages` | auth (scoped) | Cursor pagination: `?limit=50&before=<ISO date>` |
| POST | `/tickets/:id/messages` | auth (scoped) | `{ body, isInternal?, aiAssisted? }` |
| POST | `/tickets/:id/ai/analyze` | staff | Re-run AI analysis including the conversation |
| POST | `/tickets/:id/ai/suggest-reply` | staff | AI-drafted reply for the agent to review |
| GET | `/tickets/ai/status` | staff | Active AI provider/model |

**List query parameters:** `search` (full text, or `TKT-1001` / `1001`), `status`, `priority`, `category`, `sentiment` (comma-separated),
`assignedTo` (`me` \| `unassigned` \| userId), `customer`, `overdue` (`true`/`false`), `from`, `to` (ISO dates),
`sortBy` (`createdAt` \| `updatedAt` \| `lastActivityAt` \| `priority` \| `status` \| `ticketNumber` \| `slaDue`), `order` (`asc`/`desc`), `page`, `limit` (≤ 100).

### Users (admin) & analytics
| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/users` | admin | `?role&isActive&search&sortBy&order&page&limit` |
| GET | `/users/agents` | staff | Active agents/admins with current workload |
| POST | `/users` | admin | Create user with any role |
| GET / PATCH / DELETE | `/users/:id` | admin | Read / update role or active flag / delete |
| GET | `/analytics/overview?days=30` | admin | Dashboard metrics (1–365 days) |
| GET | `/` | public | API info (name, status, endpoint overview) |
| GET | `/health` | public | Liveness + DB status |

### Postman

Import `postman/SupportIQ.postman_collection.json` and an environment (`SupportIQ.local…` or `SupportIQ.production…`).
The *Login as …* requests store the token automatically and IDs are captured from responses, so each folder runs top-to-bottom.
The whole collection runs clean with Newman (55 requests, 57 assertions):

```bash
npx newman run postman/SupportIQ.postman_collection.json -e postman/SupportIQ.local.postman_environment.json
```

---

## Real-time events (Socket.IO)

The client connects with `io(url, { auth: { token: <accessToken> } })`. The handshake is verified with the same JWT as the REST API.

| Direction | Event | Payload | Notes |
|---|---|---|---|
| client → server | `ticket:join` / `ticket:leave` | `{ ticketId }` | Access checked with the ticket policy; ack `{ ok }` |
| client → server | `message:send` | `{ ticketId, body, isInternal?, aiAssisted? }` | Same service as the REST endpoint; ack returns the message |
| client → server | `typing` | `{ ticketId, isTyping }` | Relayed to others in the ticket room |
| server → client | `message:new` | `{ ticketId, message }` | Internal notes go only to the staff room |
| server → client | `ticket:created` / `ticket:updated` / `ticket:deleted` | `{ ticket }` | Staff receive full data; customers a copy without AI fields |
| server → client | `notification` | `{ type, title, message, ticketId }` | New ticket, assignment, reply, status change |
| server → client | `analytics:invalidate` | – | Admin dashboards refetch |
| server → client | `presence:update` | `{ onlineStaff }` | Online agents/admins (admins only) |

**Rooms:** `user:<id>`, `role:<role>`, `ticket:<id>`, `ticket:<id>:staff`.
On the client, `message:new` is appended directly into the RTK Query cache (deduplicated by id), and `ticket:*` events invalidate cache tags in 250 ms batches, so lists, stats and dashboards refresh without polling.

---

## AI features

| Feature | When | What it produces |
|---|---|---|
| **Auto-triage** | Every new ticket (background job; result pushed over Socket.IO) | Summary, sentiment + score, category, priority, keywords |
| **Smart application** | During triage | Sets category if the customer didn't pick one; sets priority, or — if the customer chose one — only *escalates* it for high/urgent signals. Every AI change is labelled "AI triage" in the activity log |
| **Re-analyze** | Agent clicks *Re-analyze* | Fresh analysis including the conversation; suggestions only, applied with one click |
| **Reply drafting** | Agent clicks *Suggest reply* | Draft reply in the composer for the agent to edit; sent messages are flagged `aiAssisted` and counted on the dashboard |

**Providers.** With `ANTHROPIC_API_KEY` set, the [Claude provider](server/src/services/ai/claude.provider.js) is used:
- Triage uses **structured outputs** (`betaZodOutputFormat`): the response is constrained to a JSON schema and validated with Zod — no string parsing of model output.
- Customer text is wrapped in tags and the system prompt treats it as untrusted data (**prompt-injection hardening**); the reply drafter is told never to invent refunds or policies, and a human always reviews drafts.
- **Server-side refusal fallback** is enabled, `stop_reason` is checked, and SDK errors are mapped by type.
- Low reasoning effort for classification (fast, cheap), medium for replies.

Without a key — or if Claude fails for any reason (network, rate limit, refusal, schema mismatch) — the
[heuristic provider](server/src/services/ai/heuristic.provider.js) answers instead (keyword scoring, frustration detection,
extractive summary, templated empathetic replies). Support work is never blocked by the AI.

---

## Database design & query optimisation

**Collections**

| Collection | Key fields |
|---|---|
| `users` | name, email (unique), password (bcrypt, `select:false`), role, isActive, tokenVersion, lastLoginAt |
| `tickets` | ticketNumber (unique), subject, description, category, priority, **priorityWeight**, status, customer, assignedTo, tags, `ai{}`, `sla{firstResponseDue, resolutionDue}`, firstResponseAt, resolvedAt, closedAt, lastActivityAt, messageCount, rating, history[] |
| `messages` | ticket, sender, body, isInternal, aiAssisted, timestamps |
| `counters` | atomic sequence for human-friendly ticket numbers |

**Why messages are a separate collection:** conversations grow without bound; embedding them would bloat every
ticket read (including list queries) and approach the 16 MB document limit. Separate documents allow cursor pagination
and a dedicated `{ticket, createdAt}` index. Ticket `history` *is* embedded — it's small, bounded and always read with the ticket.

**Indexes** ([`Ticket.js`](server/src/models/Ticket.js)) — each one matches a real query:

| Index | Serves |
|---|---|
| `{status, priorityWeight:-1, createdAt:-1}` | Admin queue filtered by status, sorted by priority |
| `{customer, createdAt:-1}` | Customer "my tickets" |
| `{assignedTo, status, updatedAt:-1}` | Agent workload, unassigned queue, least-loaded agent aggregation |
| `{category, createdAt:-1}`, `{createdAt:-1}` | Category filters, analytics time windows |
| `{status, sla.resolutionDue}` | Overdue filter and SLA breach counts |
| text `{subject×5, tags×3, description×1}` | Weighted full-text search |
| `{ticket, createdAt}` (messages) | Conversation pagination |

**Query techniques**
- `priorityWeight` (1–4) makes "sort by priority" semantic (urgent > high > medium > low) **and** index-backed — sorting the string field would be alphabetical.
- Lists use `lean()`, a field projection (no history/AI blobs), and run `find` and `countDocuments` **in parallel**.
- The analytics endpoint runs 14 small queries (counts and aggregations) in parallel, each starting with an index-friendly filter, instead of one `$facet` over the whole collection. Day buckets are gap-filled in JS so charts never skip quiet days.
- Message side-effects (counts, first-response time, status transitions, auto-claim) use **atomic conditional updates** (`updateOne({_id, status: X}, …)`), so they never race with concurrent edits.
- Ticket edits use Mongoose **optimistic concurrency**: if two people edit the same ticket, the second save gets **409** instead of silently overwriting.
- Ticket numbers come from an atomic `findOneAndUpdate($inc)` counter.

---

## Security

| Threat | Mitigation |
|---|---|
| Token theft via XSS | Access token lives only in memory; refresh token is `httpOnly`, `Secure` (prod), `SameSite=Lax`, scoped to `/api/auth` |
| Stolen / stale sessions | 15-min access tokens; refresh rotation; `tokenVersion` revokes all refresh tokens on logout, password change, role change, deactivation; users are re-loaded per request so deactivation applies immediately |
| CSRF on the cookie endpoint | `SameSite=Lax` + required `X-Requested-With` header (forces a CORS preflight that the whitelist rejects) |
| NoSQL injection | Strict Zod schemas on body/query/params; middleware strips `$`/`.` keys; regex input escaped |
| Brute force / abuse | Rate limits: 20 auth attempts / 15 min (successful logins not counted), 500 req / 15 min general, 15 AI calls / min |
| Account enumeration | Same error for unknown email and wrong password; inaccessible tickets return 404 |
| Privilege escalation | Self-registration always creates customers; admins can't demote/deactivate themselves; field-level rules for customers |
| Data leakage | Password hash `select:false` + stripped in `toJSON`; AI sentiment hidden from customers in REST **and** socket payloads; internal notes only reach the staff room |
| Headers / misc | Helmet (CSP, HSTS, nosniff, frameguard), CORS whitelist, 100 kb body limit, `x-powered-by` disabled, stack traces hidden in production |
| Misconfiguration | Env validated at boot (e.g. JWT secrets must be ≥ 32 chars) |
| Prompt injection | Untrusted ticket text isolated in tags, structured output schema, human review of AI drafts |

---

## Frontend: components & state management

**State strategy**
- **Server state → RTK Query.** Caching, request de-duplication, loading/error states and tag-based invalidation. Each filter combination is cached, so going back to a previous view is instant.
- **Session/client state → Redux slices** (`auth`, `notifications`, `presence`).
- **UI state → component state** (form inputs, modals).
- **URL as state** for ticket filters (`?status=open&sortBy=priority`) — shareable, bookmarkable, survives refresh/back.
- **Auth flow:** on load, `useBootstrapSession` restores the session from the refresh cookie. A `baseQueryWithReauth` wrapper catches 401s and performs a **single-flight refresh** (concurrent requests share one refresh call), then retries.
- **Realtime → cache:** `SocketProvider` turns socket events into cache updates; the socket re-authenticates automatically if its token expired while offline.

**Notable components**: `TicketChat` (socket send with ack and REST fallback, typing indicator, internal notes, AI drafts, load-older pagination),
`AIInsightsPanel` (summary, sentiment meter, one-click apply of AI suggestions), `TicketFilters`, `TicketList` (table on desktop, cards on mobile),
`StaffTicketActions` / `CustomerTicketActions`, `Pagination`, `Modal` (native `<dialog>`), `ErrorBoundary`.

**UX details**: skeleton loaders, empty and error states with retry, toast feedback, notification centre with unread count, live/offline indicator,
route-level code splitting (the chart library only loads for the analytics page), keyboard-accessible controls and visible focus rings.

**Charts** use colour-blind-friendly colours, print the number next to every bar, and include legends, hover tooltips and a
"view as table" option for the trend chart, so you never have to rely on colour alone to read a value.

---

## Testing

```bash
npm test                          # everything
npm test --prefix server          # 65 API tests (Vitest + Supertest + in-memory MongoDB + socket.io-client)
npm test --prefix client          # 29 component/state tests (Vitest + React Testing Library)
```

| Suite | Covers |
|---|---|
| `auth.test.js` | Register/login, role-escalation attempt, weak passwords, account enumeration, NoSQL injection, refresh rotation, CSRF header, logout & password-change revocation |
| `tickets.test.js` | AI triage & escalation rules, dashboard counters always match the lists their cards link to, RBAC scoping per role, search (text & number), filters, semantic sort, pagination, 404-not-403, customer field rules, claim/release/conflicts, auto-assign, SLA recompute, optimistic concurrency, internal notes, status automation, cursor pagination, ratings, AI endpoints |
| `users-analytics.test.js` | Admin CRUD, self-protection, deactivation revokes access & requeues tickets, analytics KPIs/trend/agent stats, JSON 404, malformed JSON, invalid ids, security headers |
| `socket.test.js` | JWT handshake, room access control, live delivery, internal notes hidden from customers, typing relay, sanitized ticket events |
| `ai.test.js` | Heuristic classification, sentiment, priority escalation, reply drafting |
| Client tests | Route guards, login form validation & session handling (token never in storage), badges, pagination, charts' accessible labels, ticket list RBAC display, reducers, utilities, schemas |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs API tests, client lint, tests and build on every push and pull request.

---

## Deployment

**Frontend on Vercel, backend (API + Socket.IO) on Render, database on MongoDB Atlas.**

```
Browser ──► https://<app>.vercel.app            React build (static)
   │            └── /api/*  ── Vercel rewrite ──► https://<api>.onrender.com/api/*   REST (same-origin for the browser)
   └── WebSocket ─────────────────────────────► https://<api>.onrender.com          Socket.IO (JWT in handshake)
```

Why REST goes through a Vercel rewrite: the refresh token is an `httpOnly` cookie. If the browser called `onrender.com`
directly from `vercel.app`, that cookie would be a third-party cookie, which Safari (and increasingly other browsers) block,
logging users out on every reload. Through the rewrite the browser only ever talks to the Vercel domain, so the cookie stays
first-party with `SameSite=Lax`. Vercel rewrites don't proxy WebSockets, so Socket.IO connects to Render directly — it
authenticates with the access token in the handshake, not a cookie, so cross-origin is fine (CORS allows `CLIENT_URL`).

1. **MongoDB Atlas** — create a free cluster → *Database Access*: add a user → *Network Access*: allow `0.0.0.0/0`
   (Render has no fixed IPs on the free plan) → copy the connection string and add the database name, e.g. `/supportiq`.
2. **GitHub** — push this repository.
3. **Render (backend)** — *New → Blueprint* → pick the repo ([`render.yaml`](render.yaml) deploys `server/`). Fill in:
   - `MONGODB_URI` – the Atlas string
   - `CLIENT_URL` – your Vercel URL (you can set it after step 4; e.g. `https://supportiq.vercel.app`)
   - `ANTHROPIC_API_KEY` – optional
   JWT secrets are generated automatically; `SEED_ON_START=true` loads demo data on the first boot (only when the DB is empty).
   Note the service URL, e.g. `https://supportiq-api.onrender.com`, and check `…/api/health`.
4. **Vercel (frontend)** — put the Render URL into [`client/vercel.json`](client/vercel.json) (replace `YOUR-RENDER-APP`),
   commit and push. Then *Add New → Project* → import the repo → **Root Directory: `client`** (Vite is detected automatically).
   Environment variable: `VITE_SOCKET_URL=https://<api>.onrender.com`. Deploy.
5. Back on Render, set `CLIENT_URL` to the Vercel URL (if you hadn't) → the service redeploys.
6. Open the Vercel URL and log in with a demo account. Point the Postman production environment's `baseUrl` at
   `https://<api>.onrender.com/api`.

> Free Render instances sleep after ~15 minutes of inactivity and take ~30–60 s to wake up. Open `…/api/health` once
> before a demo.

**Single-service alternative:** Express can also serve the built client itself (`SERVE_CLIENT=true`, build with
`npm run build` from the repo root, start with `npm start`) — one Render service, no Vercel needed.

**Docker:** `docker build -t supportiq . && docker run -p 5000:5000 -e MONGODB_URI=… -e JWT_ACCESS_SECRET=… -e JWT_REFRESH_SECRET=… supportiq`

---

## Design decisions & trade-offs

- **Access token in memory + refresh cookie** instead of a token in `localStorage`: a little more code (bootstrap refresh, single-flight retry), but an XSS bug can't steal a long-lived credential.
- **`tokenVersion` revocation** instead of a refresh-token table: one integer per user and no extra queries; the trade-off is that logout signs out *all* devices.
- **Agents see their tickets + the unassigned queue**, not every ticket — demonstrates row-level RBAC and keeps agents focused; admins see everything.
- **AI runs after the response** (background job, pushed over sockets): ticket creation stays fast even if the model is slow; `drain()` lets tests and graceful shutdown wait for in-flight jobs.
- **Heuristic fallback** keeps the product fully functional without an API key, which also makes tests deterministic.
- **Offset pagination for tickets** (users jump to page N and see totals) vs **cursor pagination for messages** (append-only, stable under inserts).
- **Full-text search** uses MongoDB's text index (word-based, stemmed). Partial-word matching would need Atlas Search — a natural next step at scale.
- **Single-instance Socket.IO**: for horizontal scaling, add the `@socket.io/redis-adapter` and move background jobs to a queue (BullMQ). Presence would move to Redis too.

**Possible next steps:** file attachments (S3), email notifications, canned responses, SLA escalation jobs, Atlas Search, Redis adapter, end-to-end Playwright tests.
