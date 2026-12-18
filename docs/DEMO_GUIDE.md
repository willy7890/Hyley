# Law Suit — Showcase / Demo Guide

Quick reference for presenting the system. All data below is created by
`backend/scripts/seed_demo.py` (idempotent — safe to run again).

## Running

| Service | URL | Notes |
|---|---|---|
| User Platform (Legal + Client workspaces) | http://localhost:3003/login | `npm run dev` in `portals/user-platform` |
| Administrator Portal | http://localhost:3000/login | already running on port 3000 |
| API | http://localhost:8000/api/v1 | `uvicorn app.main:app --reload` in `backend` |
| Database | PostgreSQL `localhost:5434` / `court` | `postgres` / `postgres` |
| API docs | http://localhost:8000/api/docs | interactive Swagger UI |

## Demo accounts

All staff/client demo accounts use password **`Demo1234!`** unless noted.
Clients sign in with **CRN + OTP**, not email/password. Requesting an OTP in
development returns a `dev_code` in the response (and shows it in the UI).

| User class (SRS §2.2) | Email / CRN | Password | Where to sign in |
|---|---|---|---|
| System Administrator | `admin@example.com` | `AdminPass123!` | Admin portal, port 3000 |
| Institution Administrator | `admin@demo-legal.example` | `Demo1234!` | User platform → Legal Official |
| Managing Partner | `partner@demo-legal.example` | `Demo1234!` | User platform → Legal Official |
| Associate Advocate | `associate@demo-legal.example` | `Demo1234!` | User platform → Legal Official |
| Legal Officer | `officer@demo-legal.example` | `Demo1234!` | User platform → Legal Official |
| Receptionist | `reception@demo-legal.example` | `Demo1234!` | User platform → Legal Official |
| Accountant | `accountant@demo-legal.example` | `Demo1234!` | User platform → Legal Official |
| Client (case owner) | CRN `CLI-1001` | OTP via `POST /auth/otp/request` | User platform → Client (CRN) |
| Client (joint case) | CRN `CLI-1002`, `CLI-1003` | OTP | Client workspace |
| Client with PIN | CRN `CLI-1004`, PIN `2580` | OTP + PIN | Client workspace |
| Follower | `follower@example.com` | `Demo1234!` | follows case `CIV-2026-001` |

Institution used throughout the demo: **Demo Legal Partners** (CRN `DEMO-2026`,
status Approved, plan ULTIMATE). **Mwanzo Advocates** (CRN `MWA-2026`) is left
in *Pending Verification* with three verification documents so the admin
approval flow can be demonstrated live.

## Demo data inventory

| Module (SRS/ERD) | Seeded records |
|---|---|
| Institutions | 5, incl. one awaiting verification |
| Users / staff | 29 users, 11 staff across all 6 roles |
| Clients | 17 active clients (incl. joint case + PIN account + follower) |
| Cases | 10 (litigation, non-litigation, closed, joint/family/employment/debt/accident) |
| Case assignments & case logs | assignments + published/internal logs per case |
| Invoices / payments / ledger | 6 invoices (Paid/Pending/Expired), payments, ledger entries |
| Bank account / disbursement | 1 bank account, 1 pending disbursement |
| Meetings / calendar / chat | 3 meetings, 5 calendar events, 2 chat threads + 9 messages |
| eOffice documents & signatures | 10 documents (case/Records/Library) + 5 signature requests (Pending/Signed/Declined) |
| Notifications | 15 notifications (read/unread) + delivery records |
| Support tickets | 6 tickets with messages (Open/In Progress/Resolved) |
| Verification documents | 4 (Pending, More Information Required, Approved) |
| Audit & security events | 20 audit entries, 8 security events |

## Suggested 12-minute walkthrough

1. **Admin approval (FR-REG / FR-ADM)** — Sign in at port 3000 as
   `admin@example.com`. Open **Verification** → *Registration queue* →
   select **Mwanzo Advocates** → approve documents or set the institution
   status. Show **Users**, **Finance**, **Subscriptions**, **Support**,
   **Notifications**, **System & Security**, **Settings** — all live API.
2. **Legal workspace (FR-CAS/INV/CAL/CHT/EOF/LAW/TRK/SIG)** — Sign in at
   port 3003 as `partner@demo-legal.example`. Show Cases (`CIV-2026-001`),
   Case Tracker timeline, Invoices (Paid/Pending/Expired), Calendar & Meetings,
   Messages, Records & Documents, Law Search, E-Signatures, Team & Roles.
3. **Client workspace (FR-CLI)** — Sign in with CRN `CLI-1001`, request OTP,
   copy the `dev_code`, verify. Show that only *published* case logs appear
   (internal notes/minutes are never shown), invoices per case, meetings,
   documents and the signature request addressed to the client.
4. **Tenant isolation (FR-SYS-004/005)** — Switch to another client CRN and
   show that only authorized cases are visible.
5. **Theme / appearance** — In Legal or Client **Settings → Appearance**,
   switch Green / Brown / Gold / Gray and light/dark. The whole UI (page
   background, cards, borders, text, sidebar, buttons) changes, not just one
   bar. The admin portal has the same picker in its Settings page.

## Coverage notes

- Web portals cover the Administrator, Legal Official and Client experiences
  described in the SRS. The Flutter apps under `mobile/` target Android for
  the same backend.
- The native video meeting service and live TanzLII/NALIS/AI integration are
  external-interface items; the demo uses a meeting URL and the local law
  search endpoint with seeded records.
- SMS/email delivery is simulated: development exposes OTP `dev_code` and
  records `notification_deliveries` rows per channel.
- Financial and audit tables are append-only by design; corrections are
  reversals, never edits or deletes.

## Re-seed

```bash
cd backend
python3 scripts/seed_demo.py
```
