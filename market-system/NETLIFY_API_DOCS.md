# Netlify Serverless Functions - Market Management System API

## Overview

This document describes the Netlify serverless functions for the market management system. All functions are located in `/netlify/functions/` and use ESM imports with Neon database connections.

## Architecture

### Shared Libraries

#### `/netlify/functions/lib/db.mjs`
- Exports `sql` function using Neon serverless driver
- Uses `process.env.DATABASE_URL` for connection
- Usage: `const result = await sql('SELECT * FROM table', [params])`

#### `/netlify/functions/lib/auth.mjs`
- `verifyToken(event)` - Extracts and verifies JWT from Authorization header
  - Returns decoded token payload with id, role, email, name, tenant_id
  - Throws error if invalid or expired
- `hashPassword(password)` - Bcrypt hash with salt=10
- `comparePassword(password, hash)` - Bcrypt compare
- `generateToken(user)` - Creates 24-hour JWT with user data

#### `/netlify/functions/lib/cors.mjs`
- `corsHeaders` - CORS response headers
- `handleCors(event)` - Returns 200 response for OPTIONS requests

## API Functions

### 1. Auth (`/auth`)
**Authentication and user management**

```
POST /auth
  - action: "login"
    - body: { email, password }
    - returns: { token, user }

  - action: "signup"
    - body: { name, email, phone, password, shop_name }
    - creates: tenant + user with status=pending
    - returns: { success, message, user }

  - action: "me"
    - headers: Authorization: Bearer {token}
    - returns: current user data
```

**Key Features:**
- Password hashing with bcryptjs
- JWT token generation (24h expiry)
- User status validation (only approved users can login)
- Automatic tenant creation on signup
- Audit logging for all auth actions

---

### 2. Users (`/users`)
**User management and approval workflow**

```
GET /users
  - headers: Authorization: Bearer {token}
  - query: ?status=pending
  - requires: manager or admin role
  - returns: array of users

PUT /users/:id/approve
  - headers: Authorization: Bearer {token}
  - requires: manager or admin role
  - sets: status=approved
  - creates: audit log

PUT /users/:id/reject
  - headers: Authorization: Bearer {token}
  - requires: manager or admin role
  - sets: status=rejected
  - creates: audit log
```

**Key Features:**
- Role-based access control
- Bulk user listing with status filtering
- Approval/rejection workflow with audit trails

---

### 3. Stalls (`/stalls`)
**Market stall inventory**

```
GET /stalls
  - query: ?zone_id=123 (optional)
  - returns: array of stalls with zone info
  - ordered by zone.sort_order, stall.number

GET /stalls?zone_id=xyz
  - filters by zone_id
```

**Key Features:**
- Zone relationship with sort order
- Public endpoint (no auth required)

---

### 4. Zones (`/zones`)
**Market zone management**

```
GET /zones
  - returns: array of zones ordered by sort_order
  - includes: id, name, description, sort_order
```

**Key Features:**
- Public endpoint
- Sorted for consistent display order

---

### 5. Entitlements (`/entitlements`)
**User stall entitlements**

```
GET /entitlements
  - query: ?user_id=123
  - returns: array of entitlements

POST /entitlements
  - headers: Authorization: Bearer {token}
  - body: { user_id, stall_id }
  - requires: manager or admin role
  - prevents: duplicate entitlements
  - creates: audit log

DELETE /entitlements/:id
  - headers: Authorization: Bearer {token}
  - requires: manager or admin role
  - creates: audit log with details
```

**Key Features:**
- User-to-stall mapping
- Duplicate prevention
- Full audit trail

---

### 6. Market Days (`/market-days`)
**Market session scheduling**

```
GET /market-days
  - returns: array of market days ordered by date DESC

POST /market-days
  - headers: Authorization: Bearer {token}
  - body: { date, name }
  - requires: manager or admin role
  - sets: status=open
  - creates: audit log

PUT /market-days/:id
  - headers: Authorization: Bearer {token}
  - body: { status } (values: open|closed)
  - requires: manager or admin role
  - creates: audit log
```

**Key Features:**
- Create and manage market session dates
- Status tracking (open/closed)

---

### 7. Bookings (`/bookings`)
**Market stall bookings and payment verification**

```
GET /bookings
  - headers: Authorization: Bearer {token}
  - tenants: filtered by tenant_id
  - managers/admins: see all
  - returns: bookings with stall and market day details

POST /bookings
  - headers: Authorization: Bearer {token}
  - body: { stall_id, market_day_id }
  - requires: tenant role
  - checks: user has entitlement for stall
  - prevents: duplicate bookings per day
  - sets: status=pending

PUT /bookings/:id/upload-slip
  - headers: Authorization: Bearer {token}
  - body: { slip_url }
  - requires: tenant role
  - sets: status=slip_uploaded

PUT /bookings/:id/verify
  - headers: Authorization: Bearer {token}
  - body: { approved: boolean }
  - requires: manager or admin role
  - if approved:
    - creates ticket with QR code: TKT-{YYYYMMDD}-{stallNumber}-{seq}
    - creates invoice with VAT 7%
    - sets: status=approved
  - if rejected:
    - sets: status=rejected
  - creates: audit log
```

**Key Features:**
- Entitlement validation
- Duplicate booking prevention
- Invoice generation with VAT calculation
- QR code ticket generation
- Full approval workflow

---

### 8. Walk-In (`/walk-in`)
**Spontaneous vendor bookings**

```
POST /walk-in
  - headers: Authorization: Bearer {token}
  - body: { stall_id, market_day_id, vendor_name?, vendor_phone? }
  - requires: manager, admin, or inspector role
  - creates: temporary tenant if vendor_name provided
  - creates: booking with status=approved
  - auto-creates: ticket (QR code format: TKT-{YYYYMMDD}-{stallNumber}-{seq})
  - auto-creates: invoice with:
    - base amount (100)
    - +50 walk-in surcharge
    - VAT 7%
    - payment_method=cash
  - returns: { booking, ticket, invoice }
```

**Key Features:**
- One-step vendor onboarding
- Automatic ticket generation
- Auto-approved status
- 50 surcharge for walk-in vendors
- Cash payment method

---

### 9. Tickets (`/tickets`)
**Market day entry verification**

```
GET /tickets
  - headers: Authorization: Bearer {token}
  - tenants: see own tickets
  - inspectors: see market_day_id tickets (or today's if not specified)
  - query: ?market_day_id=123
  - returns: tickets with booking and stall details

POST /tickets/scan
  - headers: Authorization: Bearer {token}
  - body: { qr_code }
  - requires: inspector role
  - validates: ticket exists and not already scanned
  - updates: status=scanned, sets scanned_at
  - returns: { success, ticket }
```

**Key Features:**
- Role-based visibility
- QR code format: TKT-{YYYYMMDD}-{stallNumber}-{seq}
- Scan validation (prevents double-scanning)
- Inspector workflow support

---

### 10. Invoices (`/invoices`)
**Payment tracking and VAT reporting**

```
GET /invoices
  - headers: Authorization: Bearer {token}
  - tenants: see own invoices
  - accountors: see all invoices
  - managers/admins: see all
  - returns: invoices with booking, tenant, and stall details
  - includes: base_amount, vat_rate, vat_amount, total_amount, payment_method, status
```

**Key Features:**
- Role-based access control
- VAT tracking (7% default)
- Payment method recording
- Invoice status management

---

### 11. Referrals (`/referrals`)
**P2P vendor referral system**

```
GET /referrals
  - headers: Authorization: Bearer {token}
  - p2p users: see own referrals
  - managers/admins: see all
  - returns: array of referrals

POST /referrals
  - headers: Authorization: Bearer {token}
  - body: { ref_name, ref_phone, note? }
  - requires: p2p role
  - sets: status=pending
  - creates: audit log
```

**Key Features:**
- P2P user referral tracking
- Pending status workflow
- Optional notes field

---

### 12. Audit Log (`/audit-log`)
**System activity logging**

```
GET /audit-log
  - headers: Authorization: Bearer {token}
  - requires: admin role only
  - returns: last 1000 audit logs
  - includes: user_id, action, details, timestamp
```

**Key Features:**
- Admin-only access
- Complete system audit trail
- JSON details storage

---

### 13. Company (`/company`)
**Company profile management**

```
GET /company
  - returns: company profile (id, name, email, phone, address, city, country, logo_url)
  - public endpoint

PUT /company
  - headers: Authorization: Bearer {token}
  - body: { name?, email?, phone?, address?, city?, country?, logo_url? }
  - requires: admin role
  - creates: audit log with all changes
```

**Key Features:**
- Single company profile
- Logo URL support
- Admin-only updates
- Dynamic field updates

---

## Environment Variables

```
DATABASE_URL=postgresql://user:pass@host:port/dbname
JWT_SECRET=your-secret-key-change-in-production
```

## Error Handling

All functions include:
- Try/catch blocks for database operations
- Proper HTTP status codes:
  - 200: Success
  - 201: Created
  - 400: Bad request (validation error)
  - 401: Unauthorized (invalid token)
  - 403: Forbidden (insufficient permissions)
  - 404: Not found
  - 500: Server error
- JSON error responses with descriptive messages

## CORS

All functions include CORS headers:
```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type, Authorization
```

## Authentication Flow

1. User calls POST /auth with action=signup
2. System creates tenant and user with status=pending
3. Manager/admin approves via PUT /users/:id/approve
4. User calls POST /auth with action=login (requires status=approved)
5. System returns JWT token valid for 24 hours
6. User includes token in Authorization: Bearer {token} header

## Booking & Payment Flow

1. Tenant creates booking (status=pending, needs entitlement)
2. Tenant uploads slip (status=slip_uploaded)
3. Manager/admin verifies slip (approved/rejected)
4. If approved:
   - Ticket created with QR code
   - Invoice created with VAT calculation
   - Status set to approved
5. Inspector scans QR code on market day

## Database Schema Notes

Expected tables:
- users (id, name, email, phone, password_hash, role, status, tenant_id, created_at, updated_at)
- tenants (id, name, phone, is_walk_in, created_at, updated_at)
- stalls (id, number, zone_id, status, created_at)
- zones (id, name, description, sort_order, created_at)
- entitlements (id, user_id, stall_id, created_at)
- market_days (id, date, name, status, created_at, updated_at)
- bookings (id, tenant_id, stall_id, market_day_id, status, slip_url, booking_date, created_at, updated_at)
- tickets (id, booking_id, qr_code, status, scanned_at, created_at, updated_at)
- invoices (id, booking_id, base_amount, vat_rate, vat_amount, total_amount, payment_method, status, created_at, updated_at)
- referrals (id, ref_name, ref_phone, note, status, submitted_by, created_at, updated_at)
- audit_logs (id, user_id, action, details, created_at)
- company (id, name, email, phone, address, city, country, logo_url, created_at, updated_at)

## Deployment

1. Ensure environment variables are set in Netlify
2. Deploy via git push (automatic) or Netlify CLI
3. Functions automatically route via /.netlify/functions/{filename}.mjs
4. Test endpoints using curl or Postman
