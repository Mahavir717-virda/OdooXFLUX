# Dharti Agri Rentals — Complete Backend Learning Guide

> **Beginner-Friendly Reference Document**  
> This guide explains the **actual** backend code of Dharti Agri Rentals section by section, folder by folder, file by file, and function by function.

---

## Chapter 1: Backend Overview

Dharti Agri Rentals uses a **layered REST API architecture** built with **Node.js, Express.js, and PostgreSQL**.

Every feature follows the same clean 4-layer separation:
1. **Routes** (`src/routes/`) — Define the URL path, HTTP method (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), and which roles are allowed.
2. **Middleware** (`src/middleware/`) — Run *before* the controller (check JWT login token, check user role, handle errors).
3. **Controllers** (`src/controllers/`) — Read `req.body` / `req.params` / `req.query`, validate input, call the service, trigger optional SMS, and send the JSON response.
4. **Services** (`src/services/`) — Contain the actual business logic and **PostgreSQL SQL queries**.

*(Note: A few simpler modules like `field.controller.js` and `group.controller.js` run SQL directly inside the controller without a separate service file.)*

---

## Chapter 2: Technology Stack

| Technology | Package | Why It Is Used |
|---|---|---|
| **Node.js** | Runtime (v25.x, ES Modules `"type": "module"`) | Runs JavaScript on the server using `import`/`export`. |
| **Express.js** | `express` | Web framework for routes, middleware, and JSON APIs. |
| **PostgreSQL** | Database (`agri`) | Relational database storing all 25 tables. |
| **node-postgres** | `pg` | Connects to PostgreSQL using a connection `Pool` (plain SQL, no ORM). |
| **bcrypt** | `bcrypt` | Hashes user passwords securely so plain-text passwords are never stored. |
| **JWT** | `jsonwebtoken` | Creates and verifies signed login tokens (`Authorization: Bearer <token>`). |
| **CORS** | `cors` | Allows the React frontend (port `5173`) to call the backend (port `5000`). |
| **dotenv** | `dotenv` | Loads secret values from `backend/.env` into `process.env`. |
| **Twilio** | `twilio` | Sends SMS notifications (gracefully disabled if `.env` keys are missing). |
| **Nodemon** | `nodemon` (dev) | Auto-restarts the server whenever you save a file. |

---

## Chapter 3: Folder and File Structure

```text
backend/
├── .env                        # Local secrets (DB password, JWT secret, Twilio keys) — NEVER commit!
├── .env.example                # Safe template showing required env variable names
├── .gitignore                  # Ignores node_modules/ and .env
├── package.json                # Dependencies & scripts ("start", "dev")
├── db/
│   ├── schema.sql              # Base 20 PostgreSQL tables and indexes
│   ├── seed.sql                # Demo users, villages, equipment, bookings, rainfall, maintenance
│   ├── SETUP.md                # Migration order and demo account list
│   └── migrations/
│       ├── 002_booking_scheduling.sql
│       ├── 003_work_tools_maintenance.sql
│       ├── 004_finance_reporting.sql
│       ├── 005_stage4_features.sql
│       └── 006_stabilization_fields.sql
└── src/
    ├── server.js               # Entry point: loads dotenv and starts listening on PORT
    ├── app.js                  # Express setup, CORS, JSON parser, /uploads static, mounts all routes
    ├── config/
    │   └── db.js               # Creates and exports the PostgreSQL connection Pool
    ├── middleware/
    │   ├── auth.middleware.js  # Verifies JWT token and sets req.user
    │   ├── role.middleware.js  # allowRoles(...roles) checks req.user.role
    │   └── error.middleware.js # 404 notFoundHandler & centralized errorHandler
    ├── utils/
    │   └── response.js         # sendSuccess() and sendError() standard JSON helpers
    ├── routes/                 # 16 route files (+ ai.routes.js placeholder)
    ├── controllers/            # 16 controller files (+ ai.controller.js placeholder)
    └── services/               # 13 service files (+ ai.service.js placeholder)
```

---

## Chapter 4: Module Explanations

| Module | Base API Path | Controller / Service | Main DB Tables | Status |
|---|---|---|---|---|
| **Auth** | `/api/v1/auth` | `auth.controller.js`, `auth.service.js` | `users`, `farmers` | Implemented |
| **Villages** | `/api/v1/villages` | `village.controller.js`, `village.service.js` | `villages`, `farmers` | Implemented |
| **Farmers** | `/api/v1/farmers` | `farmer.controller.js`, `farmer.service.js` | `farmers`, `users`, `villages`, `bookings` | Implemented |
| **Saved Fields** | `/api/v1/fields` | `field.controller.js` | `farmer_fields`, `farmers`, `villages` | Implemented |
| **Farmer Groups** | `/api/v1/groups` | `group.controller.js` | `farmer_groups`, `farmer_group_members`, `rate_overrides` | Implemented |
| **Operators** | `/api/v1/operators` | `operator.controller.js`, `operator.service.js` | `operators`, `users` | Implemented |
| **Equipment** | `/api/v1/equipment` | `equipment.controller.js`, `equipment.service.js` | `equipment` | Implemented |
| **Bookings** | `/api/v1/bookings` | `booking.controller.js`, `booking.service.js` | `bookings`, `booking_assignments`, `rate_overrides` | Implemented |
| **Scheduling & Rainfall** | `/api/v1/scheduling` | `scheduling.controller.js`, `scheduling.service.js` | `booking_assignments`, `village_travel_times`, `rainfall_records` | Implemented |
| **Field Work** | `/api/v1/work` | `work.controller.js`, `work.service.js` | `work_logs`, `booking_assignments`, `bookings`, `equipment` | Implemented |
| **Tool Rentals** | `/api/v1/tool-rentals` | `tool-rental.controller.js`, `tool-rental.service.js` | `tool_rentals`, `equipment` | Implemented |
| **Fuel Logs** | `/api/v1/fuel` | `fuel.controller.js`, `fuel.service.js` | `fuel_logs`, `equipment`, `bookings` | Implemented |
| **Maintenance & Spare Parts** | `/api/v1/maintenance` | `maintenance.controller.js`, `maintenance.service.js` | `maintenance`, `spare_parts`, `maintenance_parts`, `equipment` | Implemented |
| **Billing & Invoices** | `/api/v1/billing` | `billing.controller.js`, `billing.service.js` | `invoices`, `invoice_line_items`, `bookings`, `tool_rentals` | Implemented |
| **Payments, Wages, Subsidy, EMIs** | `/api/v1/payments` | `payment.controller.js`, `payment.service.js` | `payments`, `invoices`, `operator_payments`, `subsidy_claims`, `tractor_emis` | Implemented |
| **Reports / Dashboard** | `/api/v1/reports` | `report.controller.js`, `report.service.js` | Aggregates invoices, fuel, maintenance, utilization, dues, subsidies | Implemented |
| **SMS Notifications** | Internal helper (no public API) | `sms.service.js` | Reads `users.phone` via `bookings`/`invoices` | Implemented (Twilio trial restricts custom templates) |
| **AI Assistant** | Not mounted in `app.js` | `ai.routes.js` (empty) | — | Placeholder / Not implemented |

---

## Chapter 5: Key Function Explanations

### Auth (`src/services/auth.service.js`)
- **`registerUser({ name, email, phone, password, role })`**: Hashes the password with `bcrypt`, inserts into `users`, returns safe user (never returns password). Public `POST /auth/register` always forces `role: 'farmer'`.
- **`loginUser({ email, phone, password })`**: Finds user by email or phone, checks password with `bcrypt.compare()`, signs a JWT token with `{ id, role, name }`, and returns `{ token, user }`.

### Bookings (`src/services/booking.service.js`)
- **`createBooking(data)`**: Inserts a new booking with `farmer_id`, `village_id`, `area_acres`, `equipment_type`, `crop`, `requested_date`, `request_source`, `notes`, `voice_note_url`.
- **`listBookings(filters)`**: Builds dynamic SQL filters (`date`, `village_id`, `farmer_id`, `farmer_user_id`, `operator_user_id`). Orders chronologically (`booking_date ASC, requested_date ASC, id ASC`) for a fair queue.
- **`getBookingById(id)`**: Returns booking details plus `assignments` array and any `applicable_rate_override` from the farmer's group.
- **`cancelBooking(id)`**: Uses a **DB transaction** (`BEGIN`/`COMMIT`) to mark the booking and its active assignments as `'cancelled'`. Blocks cancelling `'completed'` bookings (`409`).

### Scheduling (`src/services/scheduling.service.js`)
- **`createAssignment({...})`**: Uses a **DB transaction** with `FOR UPDATE` row locks on `bookings`, `equipment`, and `operators` to prevent double-booking even when two managers click Assign at the exact same moment! Checks equipment type, maintenance dates, overlapping assignments, and village travel time.
- **`checkAdjacentTravel(...)`**: Computes `EXTRACT(EPOCH FROM (...)) / 60` directly in PostgreSQL so timezone differences (UTC vs IST) never corrupt the travel-gap calculation.
- **`rainfallSummary({ village_id, from_date, to_date })`**: Sums `rainfall_mm` and returns `meets_soybean_sowing_threshold: true` when `>= 100 mm`.

### Field Work (`src/services/work.service.js`)
- **`startWork(bookingId, userId, start_meter)`**: Verifies operator assignment, creates `work_logs` row, sets booking/assignment to `'in_progress'` and equipment to `'in_use'`.
- **`updateWork(bookingId, userId, fields)`**: Updates `end_meter`, `actual_hours`, `actual_area_acres`, `photo_url`. Rejects `end_meter < start_meter`.
- **`completeWork(bookingId, userId)`**: Marks work completed, frees the equipment, updates `equipment.meter_reading` to `GREATEST(...)`, and **automatically creates a `straw_reaper` follow-up booking** after a `combine_harvester` job completes.
- **`confirmWork(bookingId)`**: Sets `farmer_confirmed = true` on a completed work log.

### Tool Rentals (`src/services/tool-rental.service.js`)
- **`checkout(data)`**: Only allows `'sprayer'` or `'water_pump'`, creates a `checked_out` rental with default `₹1000` deposit, and sets equipment status to `'booked'`.
- **`returnTool(id, data)`**: Prevents double-returns (`409`), calculates `late_fee`, records `damage_deduction`, calculates `refund_amount = GREATEST(0, deposit - late_fee - damage_deduction)`, and restores equipment status to `'available'`.
- **`overdue()`**: Marks past-due `'checked_out'` rentals as `'overdue'` and returns them.

### Maintenance & Spare Parts (`src/services/maintenance.service.js`)
- **`createMaintenance(data)`**: Inserts maintenance/breakdown record, updates `equipment.meter_reading`, and sets equipment to `'maintenance'` if status is not `'completed'`.
- **`upcomingServices()`**: Returns completed maintenance rows with `next_service_hours` and flags `is_due = (meter_reading >= next_service_hours)`.
- **`usePart(maintenanceId, { spare_part_id, quantity_used })`**: Atomically inserts into `maintenance_parts` and subtracts stock from `spare_parts` inside a transaction.

### Billing & Payments (`src/services/billing.service.js`, `src/services/payment.service.js`)
- **`generateBookingInvoice(bookingId)`**: Checks that booking & work log are completed and no invoice exists yet, applies farmer-group `rate_overrides` if present, sets **`tax_amount = 0`** (no GST on agri machine hire), and inserts an `invoice_line_items` row.
- **`recordPayment({ invoice_id, amount, payment_method, transaction_id })`**: Prevents duplicate `transaction_id`, rejects payments exceeding `balance_amount`, inserts into `payments`, and updates `invoices.paid_amount`, `balance_amount`, and `status` (`'partial'` or `'paid'`).
- **`createSubsidy(...)`**: Computes `claimed_amount = purchase_amount * (subsidy_percentage / 100)` (default `40%`).

### SMS Service (`src/services/sms.service.js`)
- **`normalizeIndianPhone(phone)`**: Converts 10-digit Indian numbers (e.g. `9876543210`) to `+919876543210`.
- **`sendSMS(phoneNumber, message)`**: Checks Twilio env vars; if missing, logs a warning and returns `{ sent: false }`. Wraps `client.messages.create()` in `try/catch` so SMS failures never roll back bookings or payments.

---

## Chapter 6: Request Flow

```mermaid
flowchart LR
    F["React Frontend (Vite)"] --> R["Express Route (/api/v1/...)"]
    R --> A["authMiddleware (JWT)"]
    A --> RBAC["allowRoles(...)"]
    RBAC --> C["Controller (validate req.body)"]
    C --> S["Service (business logic + SQL)"]
    S --> DB[("PostgreSQL (agri)")]
    DB --> S --> C
    C -.->|"fire-and-forget after DB success"| SMS["Twilio sms.service.js"]
    C --> F
```

---

## Chapter 7: Database Relationships

```mermaid
erDiagram
    users ||--o| farmers : "user_id"
    users ||--o| operators : "user_id"
    villages ||--o{ farmers : "village_id"
    farmers ||--o{ bookings : "farmer_id"
    farmers ||--o{ farmer_fields : "farmer_id"
    farmers ||--o{ tool_rentals : "farmer_id"
    bookings ||--o{ booking_assignments : "booking_id"
    equipment ||--o{ booking_assignments : "equipment_id"
    operators ||--o{ booking_assignments : "operator_id"
    bookings ||--o| work_logs : "booking_id"
    bookings ||--o| invoices : "booking_id"
    tool_rentals ||--o| invoices : "tool_rental_id"
    invoices ||--o{ invoice_line_items : "invoice_id"
    invoices ||--o{ payments : "invoice_id"
    equipment ||--o{ maintenance : "equipment_id"
    maintenance ||--o{ maintenance_parts : "maintenance_id"
    spare_parts ||--o{ maintenance_parts : "spare_part_id"
    equipment ||--o{ fuel_logs : "equipment_id"
    equipment ||--o{ subsidy_claims : "equipment_id"
    equipment ||--o{ tractor_emis : "equipment_id"
```

*(Note: `invoices` has a `CHECK` constraint so every invoice belongs to **either** a `booking_id` **or** a `tool_rental_id`, never both.)*

---

## Chapter 8: Authentication & Security Summary

1. **Public registration** (`POST /api/v1/auth/register`) always sets `role = 'farmer'` — users cannot register themselves as `admin`.
2. **Privileged user creation** (`POST /api/v1/auth/users`) requires `authMiddleware` + `allowRoles('admin', 'manager')`.
3. **Farmer ownership checks**: Farmers can only view/edit their own farmer profile, bookings, and saved fields (`403` otherwise).
4. **Operator scoping**: Operators only see bookings and work logs assigned to them.
5. **Password safety**: `bcrypt` hashes all passwords; SQL `RETURNING` never sends `password` in API responses.

---

## Chapter 9: Common Errors & Where to Look

| Symptom | File to Check First |
|---|---|
| `401 Access denied. No token provided.` | `src/middleware/auth.middleware.js` (missing `Bearer <token>` header) |
| `403 Insufficient permissions.` | `src/middleware/role.middleware.js` or the module's `routes/*.routes.js` |
| `409 Equipment is already assigned...` | `src/services/scheduling.service.js` (`createAssignment`) |
| `409 Needs X minutes to travel...` | `src/services/scheduling.service.js` (`checkAdjacentTravel`) |
| `409 Duplicate email / phone / farmer profile` | `src/services/auth.service.js` or `src/services/farmer.service.js` |
| `DB connection error` | `backend/.env` (`DB_HOST`, `DB_NAME=agri`, `DB_USER`, `DB_PASSWORD`) and `src/config/db.js` |
| `[SMS] Twilio is disabled...` | `backend/.env` (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`) |
| `[SMS] Invalid template name...` | Twilio trial account restriction — upgrade account + India DLT registration for production |

---

## Chapter 10: Quick Revision Cheat Sheet

- **Server starts here:** `backend/src/server.js` → imports `backend/src/app.js`.
- **Database connects here:** `backend/src/config/db.js`.
- **Standard JSON response:** `backend/src/utils/response.js` (`{ success, message, data }`).
- **Central error handler:** `backend/src/middleware/error.middleware.js`.
- **Concurrency safety:** PostgreSQL `BEGIN` / `FOR UPDATE` / `COMMIT` / `ROLLBACK` transactions inside `scheduling.service.js`, `work.service.js`, `billing.service.js`, `payment.service.js`, `tool-rental.service.js`, and `maintenance.service.js`.
- **No GST on agri machine hire:** `tax_amount` is explicitly `0` in `billing.service.js`.
- **No ORM:** Everything uses plain parameterized SQL (`$1, $2, ...`) to prevent SQL injection.
