# Finance Dashboard API

Backend service for a finance dashboard: user accounts with roles, JWT access + refresh tokens, financial **records** (income/expense), filtering, pagination, dashboard analytics, and rate-limited authentication endpoints.

---

## Table of contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Prerequisites](#prerequisites)
4. [Project structure](#project-structure)
5. [Installation & run](#installation--run)
6. [Environment variables](#environment-variables)
7. [API overview](#api-overview)
8. [Authentication](#authentication)
9. [Roles & permissions](#roles--permissions)
10. [API reference](#api-reference)
11. [Data models](#data-models)
12. [Pagination & filtering](#pagination--filtering)
13. [Error handling](#error-handling)
14. [Security notes](#security-notes)
15. [Assumptions & limitations](#assumptions--limitations)
16. [Troubleshooting](#troubleshooting)

---

## Features

- **Auth:** Register, login, refresh (rotating refresh tokens), logout (server-side refresh revocation)
- **Authorization:** Role-based access (`admin`, `analyst`, `viewer`)
- **Records:** CRUD with ownership rules; admins see all users’ data; others see only their own
- **Filtering:** By `type`, `category`, and date range on list and dashboard endpoints
- **Pagination:** List endpoints and dashboard category/trend endpoints
- **Analytics:** Totals, net balance, category breakdowns, monthly trends (MongoDB aggregations)
- **Hardening:** Rate limiting on auth routes, password hashing, distinct JWT secrets for access vs refresh, optional `trust proxy` for reverse proxies

---

## Tech stack

| Layer        | Technology |
|-------------|------------|
| Runtime     | Node.js (CommonJS) |
| Framework   | Express 5.x |
| Database    | MongoDB |
| ODM         | Mongoose 9.x |
| Auth        | JWT (`jsonwebtoken`), bcrypt password hashing (`bcryptjs`) |
| Config      | `dotenv` |
| Rate limit  | `express-rate-limit` |

Exact versions are pinned in `package.json` / `package-lock.json`.

---

## Prerequisites

- **Node.js** (LTS recommended, e.g. 18+ or 20+)
- **MongoDB** reachable from the app (local install, Atlas, or Docker)

---

## Project structure

```
├── config/
│   └── db.js                 # MongoDB connection
├── controllers/
│   ├── authController.js     # register, login, refresh, logout
│   ├── dashboardController.js
│   └── recordController.js
├── middleware/
│   ├── authMiddleware.js     # JWT protect + role authorize
│   ├── authRateLimiter.js    # rate limit for /auth/*
│   └── errorHandler.js       # centralized errors
├── models/
│   ├── Record.js
│   ├── RefreshToken.js       # refresh session + TTL cleanup
│   └── User.js
├── routes/
│   ├── index.js              # mounts /dashboard, /auth, /records
│   ├── authRoutes.js
│   ├── dashboardRoutes.js
│   └── recordRoutes.js
├── utils/
│   ├── appError.js
│   ├── asyncHandler.js
│   ├── pagination.js
│   ├── recordFilters.js
│   └── tokens.js             # access/refresh JWT helpers
├── server.js                 # Express app entry
├── .env.example
└── package.json
```

---

## Installation & run

1. **Clone or copy** this project and open the project root in a terminal.

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Configure environment**

   ```bash
   copy .env.example .env
   ```

   On Linux/macOS: `cp .env.example .env`

   Edit `.env` — see [Environment variables](#environment-variables). **You must set `JWT_SECRET` and `JWT_REFRESH_SECRET` to two different values.**

4. **Start MongoDB** (if you run it locally) so `MONGO_URI` is reachable.

5. **Run the server**

   | Command        | Description |
   |----------------|-------------|
   | `npm run dev`  | `node --watch server.js` — restarts on file changes |
   | `npm start`    | `node server.js` — production-style run |

6. **Default base URL:** `http://localhost:<PORT>` (port from `PORT` or `5000`).

7. **Health / root:** `GET /` returns a short JSON message (no auth).

---

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | HTTP port. Default: `5000` |
| `MONGO_URI` | **Yes** | MongoDB connection string (e.g. `mongodb://127.0.0.1:27017/finance_dashboard`) |
| `JWT_SECRET` | **Yes** | Secret for **access** tokens (HS256) |
| `JWT_REFRESH_SECRET` | **Yes** | Secret for **refresh** tokens — **must differ** from `JWT_SECRET` |
| `JWT_ACCESS_EXPIRES` | No | Access token lifetime (JWT `expiresIn` format). Default: `15m` |
| `JWT_REFRESH_EXPIRES_DAYS` | No | Refresh token lifetime in days, clamped **1–365**. Default: `7` |
| `TRUST_PROXY` | No | Set to `true` or `1` when the app sits **behind** a reverse proxy (nginx, load balancer) so rate limiting and IP-based logic use the real client IP |

If `JWT_SECRET === JWT_REFRESH_SECRET`, token issuance fails by design.

---

## API overview

All JSON APIs are under **`/api`**.

| Area | Base path |
|------|-----------|
| Auth | `/api/auth` |
| Records | `/api/records` |
| Dashboard | `/api/dashboard` |

**Request headers (protected routes):**

```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

Use the **access** token only. Refresh tokens are **not** accepted as Bearer tokens on protected routes.

---

## Authentication

### Register — `POST /api/auth/register`

**Body (JSON):**

| Field | Type | Rules |
|-------|------|--------|
| `name` | string | Required |
| `email` | string | Required; normalized (trim, lowercase) |
| `password` | string | Required; minimum **6** characters |

New accounts are always created with role **`viewer`**. No `role` field is accepted for privilege escalation.

**Success (201):** `message`, `accessToken`, `refreshToken`, `token` (same as `accessToken`), `user: { id, name, email, role }`

---

### Login — `POST /api/auth/login`

**Body:**

| Field | Type |
|-------|------|
| `email` | string (required) |
| `password` | string (required) |

**Success (200):** Same token shape as register.

---

### Refresh — `POST /api/auth/refresh`

Exchanges a valid refresh token for a **new** access token and a **new** refresh token (rotation). The old refresh row is removed server-side when a new pair is issued.

**Body:**

| Field | Type |
|-------|------|
| `refreshToken` | string (required) |

**Success (200):** Same shape as login/register.

---

### Logout — `POST /api/auth/logout`

Revokes the given refresh token (removes the stored session).

**Body:**

| Field | Type |
|-------|------|
| `refreshToken` | string (required) |

**Success (200):** `{ "message": "Logged out" }`

---

## Roles & permissions

| Role | Records: read list/detail | Records: create | Records: update | Records: delete | Dashboard |
|------|---------------------------|-----------------|-----------------|-----------------|-----------|
| **admin** | All users | Yes | Yes | Yes | All data |
| **analyst** | Own (admin: all) | Yes | Yes | No | Scoped like records |
| **viewer** | Own (admin: all) | No | No | No | Scoped like records |

- **Non-admin** users: filters and queries apply only to **their** `createdBy` records.
- **Admin** sees aggregated and listed data for **all** users.

---

## API reference

### Records (`/api/records`)

All routes require **`Authorization: Bearer <accessToken>`**.

| Method | Path | Roles | Description |
|--------|------|-------|-------------|
| `GET` | `/api/records` | admin, analyst, viewer | Paginated list + filters |
| `GET` | `/api/records/:id` | admin, analyst, viewer | Single record |
| `POST` | `/api/records` | admin, analyst | Create |
| `PUT` | `/api/records/:id` | admin, analyst | Update |
| `DELETE` | `/api/records/:id` | **admin only** | Delete |

**Create / update body (fields):**

| Field | Type | Create | Update |
|-------|------|--------|--------|
| `amount` | number | Required | Optional |
| `type` | `"income"` \| `"expense"` | Required | Optional |
| `category` | string | Required | Optional |
| `date` | ISO date string | Optional | Optional |
| `note` | string | Optional | Optional |

`createdBy` is set automatically from the authenticated user on create.

---

### Dashboard (`/api/dashboard`)

All routes require **`Authorization: Bearer <accessToken>`** and allow **admin, analyst, viewer**.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/dashboard/summary` | `totalIncome`, `totalExpense`, `netBalance`, `groupedByType` |
| `GET` | `/api/dashboard/categories` | Category totals, **paginated** |
| `GET` | `/api/dashboard/monthly-trends` | Per year/month/type totals, **paginated** |

Optional **query** filters (same semantics everywhere they apply):

- `type` — `income` or `expense`
- `category` — exact match string (trimmed)
- `startDate`, `endDate` — inclusive range on `date` (invalid dates → 400; `startDate` must not be after `endDate`)

---

## Data models

### User

| Field | Description |
|-------|-------------|
| `name` | Display name |
| `email` | Unique, lowercased |
| `password` | Hashed; never returned in API responses |
| `role` | `admin` \| `analyst` \| `viewer` |
| `createdAt`, `updatedAt` | From Mongoose timestamps |

### Record

| Field | Description |
|-------|-------------|
| `amount` | Number |
| `type` | `income` or `expense` |
| `category` | Free-text label |
| `date` | Defaults to now |
| `note` | Optional |
| `createdBy` | Reference to `User` |
| `createdAt`, `updatedAt` | Timestamps |

### RefreshToken (server-side)

| Field | Description |
|-------|-------------|
| `userId` | Owner |
| `jti` | Unique session id tied to the refresh JWT |
| `expiresAt` | TTL index for automatic cleanup |

---

## Pagination & filtering

### Pagination query parameters

| Param | Default | Max |
|-------|---------|-----|
| `page` | `1` | — |
| `limit` | `20` | `100` |

**Paginated responses** wrap items in:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 42,
    "totalPages": 3
  }
}
```

**Endpoints using this shape:**

- `GET /api/records`
- `GET /api/dashboard/categories`
- `GET /api/dashboard/monthly-trends`

**`GET /api/dashboard/summary`** is not paginated; it returns a single analytics object.

### Example

```http
GET /api/records?page=2&limit=10&type=expense&startDate=2026-01-01&endDate=2026-12-31
Authorization: Bearer <accessToken>
```

---

## Error handling

Errors are JSON: `{ "message": "<string>" }`.

| Code | Typical cause |
|------|----------------|
| `400` | Validation, bad ids, invalid dates, bad filters |
| `401` | Missing/invalid access token, wrong token type, bad credentials |
| `403` | Role not allowed or record not owned |
| `404` | Resource missing |
| `409` | Duplicate email (register) |
| `429` | Auth rate limit exceeded |
| `500` | Server/config error; response message is generic for non-operational failures |

---

## Security notes

- Passwords are hashed with **bcrypt**; the password field is excluded from default user queries.
- **Access** and **refresh** tokens use **different** secrets; they must not be identical.
- Refresh tokens are **stored** in MongoDB and can be **revoked** on logout; refresh uses **rotation** on `/refresh`.
- Auth routes (`register`, `login`, `refresh`, `logout`) are **rate-limited** (default: 30 requests / 15 minutes / IP — see `middleware/authRateLimiter.js`).
- Behind a reverse proxy, set **`TRUST_PROXY=true`** (or `1`) so rate limiting uses the correct client IP.

---

## Assumptions & limitations

- **Open registration** is enabled; all self-registered users are **`viewer`**.
- **Admin users** are not created through this README’s public register flow; assign `admin` in the database or a separate admin process if needed.
- **Pagination** is offset-based; very large offsets can be slower on huge collections (cursor-based pagination is not implemented).
- **Monthly trends** use MongoDB `$year` / `$month` in the server’s timezone context for `date` field values.
- A legacy **`models/Transaction.js`** file may exist in the repo; the implemented API uses the **`Record`** model only.

---

## Troubleshooting

| Issue | What to check |
|-------|----------------|
| `MONGO_URI is not configured` | Set `MONGO_URI` in `.env` |
| `JWT secret is not configured` / refresh secret errors | Set both `JWT_SECRET` and `JWT_REFRESH_SECRET` |
| `JWT_SECRET and JWT_REFRESH_SECRET must be different` | Use two distinct long random strings |
| `401` on all protected routes | Send `Authorization: Bearer <accessToken>`; ensure token not expired; use **access**, not refresh, token |
| Rate limit `429` | Wait or adjust limits in `middleware/authRateLimiter.js` |
| Wrong IP in rate limiting behind nginx | Set `TRUST_PROXY=true` and configure proxy forwarded headers |

---

## License

See `package.json` (`license` field).
