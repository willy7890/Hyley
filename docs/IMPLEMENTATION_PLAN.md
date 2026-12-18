# Implementation Plan

## Phase 1 — Document Analysis and Foundation (Week 1)

### Objectives
- Inspect and validate all reference documents
- Map requirements to implementation tasks
- Create project structure
- Configure development environments
- Set up databases and migrations
- Establish API conventions

### Tasks
1. [x] Inspect workspace and identify reference documents
2. [x] Create requirements traceability matrix (docs/REQUIREMENTS_TRACEABILITY.md)
3. [x] Create architecture documentation (docs/ARCHITECTURE.md)
4. [x] Create database design specification (docs/DATABASE_DESIGN.md)
5. [x] Create API contract (docs/API_CONTRACT.md)
6. [x] Create security documentation (docs/SECURITY.md)
7. [x] Create implementation plan (docs/IMPLEMENTATION_PLAN.md)
8. [ ] Set up Python environment and virtual environment
9. [ ] Install and configure FastAPI dependencies
10. [ ] Set up PostgreSQL database
11. [ ] Configure Alembic migrations
12. [ ] Initialize React Vite project with Tailwind CSS
13. [ ] Install shadcn/ui dependencies
14. [ ] Configure environment variables (.env.example)
15. [ ] Create base FastAPI app structure
16. [ ] Create base React app structure
17. [ ] Write initial automated tests (conftest.py, test fixtures)
18. [ ] Verify frontend and backend can start locally

### Deliverables
- Project directory structure
- Configured backend and frontend
- Running both apps locally
- passing test suite
- Documentation repository

### Exit Criteria
- Both React and FastAPI apps start without errors
- Alembic can create database from scratch
- Test suite passes (initial foundation tests)
- Environment configuration working

---

## Phase 2 — Authentication and Security (Week 2)

### Objectives
- Administrator login and session management
- Role-based access control
- Secure password hashing (Argon2id)
- Audit foundation
- Refresh token rotation

### Tasks
1. [ ] Create administrator models (users, administrators, admin_roles, permissions, role_permissions)
2. [ ] Implement Argon2id password hashing in core/security.py
3. [ ] JWT access token and refresh token implementation
4. [ ] Login endpoint with rate limiting
5. [ ] Refresh token endpoint with rotation
6. [ ] Logout endpoint with token revocation
7. [ ] Password recovery functionality
8. [ ] Login rate limiting middleware
9. [ ] OTP rate limiting
10. [ ] Secure headers middleware
11. [ ] CORS configuration
12. [ ] Audit log foundation (append-only table, trigger setup)
13. [ ] Super admin user creation script
14. [ ] Permission check dependency for FastAPI endpoints
15. [ ] Write authentication tests (login, logout, refresh, permission denied)
16. [ ] Write tenant isolation tests (authentication should work across institutions)

### Deliverables
- Administrator login flow working
- JWT tokens issued and validated
- Roles and permissions functional
- Audit logs append-only
- Rate limiting active
- Secure headers present

### Exit Criteria
- Admin can login/logout successfully
- Access token valid for 15 minutes
- Refresh token rotation works
- Permission denied on unauthorized endpoints
- Audit log entries created for auth events
- Rate limiting blocks excessive login attempts

---

## Phase 3 — Admin Dashboard and Institutions (Week 3-4)

### Objectives
- Dashboard with statistical modules
- Institution listing and profiles
- Institution verification workflows
- Document management

### Tasks
1. [ ] Institution model and repository
2. [ ] Institution CRUD endpoints with institution_id scoping
3. [ ] Institution status management (Draft, Pending Verification, Under Review, More Information Required, Approved, Rejected, Suspended)
4. [ ] Dashboard statistics endpoints
   - Total institutions
   - Pending institution applications
   - Approved/rejected/suspended counts
   - Total users
   - Active subscriptions
   - Platform revenue
   - Payment summaries
   - Storage usage
   - System health
   - Recent audit activities
   - Security alerts
   - Charts and operational statistics
5. [ ] Institution verification document model
6. [ ] Business Licence, NIN, Company Certificate document types
7. [ ] Document preview and verification status
8. [ ] Approve/reject with reason functionality
9. [ ] Request more information flow
10. [ ] Verification history and resubmission history
11. [ ] Institution staff management (add, list, remove)
12. [ ] Institution activity history
13. [ ] React dashboard components
14. [ ] Dashboard responsive layout (desktop/tablet)
15. [ ] Table components with pagination, sorting, filtering
16. [ ] Search functionality
17. [ ] Confirmation dialogs for sensitive operations
18. [ ] Toast notifications
19. [ ] Write institution tests
20. [ ] Write dashboard tests

### Deliverables
- Institution directory and profiles
- Verification workflow with all statuses
- Dashboard with all statistical modules
- Staff management interface
- Document preview and approval flow

### Exit Criteria
- Institution can be created, viewed, edited, suspended
- Verification workflow follows: Draft → Pending Verification → Under Review → More Information Required → Approved/Rejected/Suspended
- Dashboard renders all 12 statistical modules
- One institution cannot access another's records
- All sensitive operations have confirmation dialogs

---

## Phase 4 — Users and Subscriptions (Week 5-6)

### Objectives
- Administrator management
- User overview
- Subscription plans (FREE, COMPACT, ULTIMATE, ENTERPRISE)
- Feature gates and plan limits enforcement

### Tasks
1. [ ] Subscription plan models (FREE, COMPACT, ULTIMATE, ENTERPRISE)
2. [ ] Plan features and limits (JSONB fields)
3. [ ] Institution subscription management
4. [ ] Plan enrollment and upgrade/downgrade
5. [ ] Subscription status tracking (Active, Cancelled, Past Due, Suspended)
6. [ ] Current period start/end dates
7. [ ] Plan limit enforcement (storage, legal official limits, client limits, electronic signature limits)
8. [ ] Backend enforcement of plan limits (NOT frontend-only)
9. [ ] Subscription payment processing
10. [ ] Subscription history
11. [ ] Enterprise custom limits management
12. [ ] Administrator user management (create, edit, suspend, activate)
13. [ ] Role assignment and permission revocation
14. [ ] Session management
15. [ ] React components for subscription management
16. [ ] Plan comparison UI
17. [ ] Write subscription tests
18. [ ] Write user management tests
19. [ ] Write plan limit enforcement tests

### Deliverables
- Four subscription plans defined and functional
- Institution can subscribe/upgrade/downgrade
- Plan limits enforced at backend (critical: free plan can't exceed free limits)
- Administrator can manage users and roles
- Session management functional

### Exit Criteria
- All four plans (FREE, COMPACT, ULTIMATE, ENTERPRISE) created
- Backend enforces plan limits (test: one institution on FREE plan cannot use ULTIMATE features)
- Subscription statuses tracked correctly
- Upgrade/downgrade workflow works
- User CRUD with role assignment

---

## Phase 5 — Finance (Week 7-8)

### Objectives
- Financial dashboard
- Platform revenue monitoring
- Institution funds management
- Subscription payments
- Invoice management
- Refund requests
- Disbursement requests
- Transaction ledger
- Payment reconciliation
- Financial reports

### Tasks
1. [ ] Financial dashboard endpoints and React components
2. [ ] Platform revenue aggregation
3. [ ] Institution funds tracking (separate from platform revenue)
4. [ ] Invoice model and CRUD
5. [ ] Invoice number generation (unique within institution)
6. [ ] Payment processing model
7. [ ] Transaction ledger (append-only financial_transactions)
8. [ ] Payment status tracking
9. [ ] Refund request model and workflow
10. [ ] Refund approval/rejection flow
11. [ ] Disbursement request model and workflow
12. [ ] Bank account management for institutions
13. [ ] Payment reconciliation endpoints
14. [ ] Financial reports generation
15. [ ] Revenue recognition logic
16. [ ] Write finance tests
17. [ ] Write payment/refund/disbursement tests

### Deliverables
- Financial dashboard with revenue overview
- Invoice creation and management
- Payment processing
- Refund workflow
- Disbursement requests
- Transaction ledger (append-only)

### Exit Criteria
- Financial dashboard renders with all metrics
- Invoices can be created and paid
- Refund requests can be submitted and processed
- Disbursement requests follow workflow
- Financial ledger is append-only (no UPDATE/DELETE of existing records)
- Client funds separate from platform revenue (different institution_id scoping)

---

## Phase 6 — Operations (Week 9-10)

### Objectives
- Support tickets management
- Notification templates and delivery
- Security events monitoring
- System settings configuration
- Backup and recovery procedures

### Tasks
1. [ ] Support ticket model and CRUD
2. [ ] Ticket priority (Low, Medium, High, Critical)
3. [ ] Ticket status management (Open, In Progress, Resolved, Closed)
4. [ ] Support message threading
5. [ ] Ticket assignment to administrators
6. [ ] Category filtering for tickets
7. [ ] Notification template model
8. [ ] In-app notification endpoints
9. [ ] SMS delivery status tracking
10. [ ] Email delivery status tracking
11. [ ] Push notification delivery status
12. [ ] Failed delivery monitoring
13. [ ] Platform announcements
14. [ ] Security events endpoints
15. [ ] System settings CRUD
16. [ ] Security configuration management
17. [ ] Retention policies
18. [ ] Operational settings
19. [ ] React components for support and notifications
20. [ ] Write support ticket tests
21. [ ] Write notification tests
22. [ ] Write settings tests

### Deliverables
- Support ticket creation and management
- Notification system with delivery tracking
- Security events monitoring
- System settings configuration

### Exit Criteria
- Support tickets can be created, assigned, status updated
- Notifications sent and delivery status tracked
- SMS/email never include confidential case details
- Security events viewable by authorized admins only
- System settings editable by SUPER_ADMIN

---

## Phase 7 — Integration and Release (Week 11-12)

### Objectives
- Full API verification
- Flutter API contract review (design only, no implementation)
- Security testing
- Production build
- Deployment documentation

### Tasks
1. [ ] Full OpenAPI documentation verification
2. [ ] API endpoint consistency check across all modules
3. [ ] Security penetration testing
4. [ ] Tenant isolation comprehensive testing
5. [ ] Performance testing and optimization
6. [ ] Docker configuration and multi-container setup
7. [ ] GitHub Actions CI/CD pipeline
8. [ ] Automated test suite full run
9. [ ] Production build verification (React + FastAPI)
10. [ ] Deployment documentation
11. [ ] Flutter API contract review (documentation review only)
12. [ ] Final requirements traceability matrix update
13. [ ] Bug fixing from testing phase
14. [ ] Knowledge transfer documentation

### Deliverables
- Full API verified and documented
- CI/CD pipeline operational
- Production build successful
- Security testing completed
- Deployment ready

### Exit Criteria
- All automated tests passing (>=90% coverage)
- CI/CD pipeline passes on every push
- Docker containers build and run successfully
- No critical security vulnerabilities
- All requirement IDs traced to implemented features
- API contract complete and accessible at /docs

---

## Milestone Tracking

### Milestone 1: Foundation Complete
- [ ] Project structure created
- [ ] Database configured with migrations
- [ ] Both frontend and backend start locally
- [ ] Test suite passing

### Milestone 2: Auth and Security Complete
- [ ] Administrator login flow
- [ ] RBAC functional
- [ ] Audit logging
- [ ] Rate limiting
- [ ] Secure headers

### Milestone 3: Core Operations Complete
- [ ] Institution management
- [ ] Verification workflows
- [ ] Subscription management
- [ ] Finance ledger

### Milestone 4: Full Release
- [ ] All phases complete
- [ ] CI/CD operational
- [ ] Production ready
- [ ] Documentation complete