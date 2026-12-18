# Architecture Documentation

## System Architecture

### Overview
A modular monolith architecture built with:
- **Frontend**: React + TypeScript + Vite + Tailwind CSS + shadcn/ui
- **Backend**: FastAPI + Python + SQLAlchemy 2.x + PostgreSQL
- **Database**: PostgreSQL with SQLAlchemy 2.x models and Alembic migrations
- **Storage**: S3-compatible cloud object storage
- **Cache**: Redis where justified
- **Documentation**: OpenAPI/Swagger auto-generated

### Directory Structure

```
court/
├── docs/                    # Project documentation
├── backend/                # FastAPI backend
│   ├── app/
│   │   ├── main.py         # Application entry point
│   │   ├── core/           # Core configuration and utilities
│   │   │   ├── config.py   # Environment configuration
│   │   │   ├── security.py # Authentication and security
│   │   │   ├── database.py # SQLAlchemy setup
│   │   │   ├── logging.py  # Structured logging
│   │   │   ├── exceptions.py # Custom exceptions
│   │   │   └── permissions.py # RBAC logic
│   │   ├── api/            # API routes
│   │   │   ├── v1/
│   │   │   │   ├── router.py # Versioned router
│   │   │   │   └── endpoints/ # Individual endpoint modules
│   │   │   └── router.py
│   │   ├── modules/        # Business domain modules
│   │   │   ├── authentication/ # Auth logic
│   │   │   ├── administrators/ # Admin CRUD
│   │   │   ├── institutions/ # Institution management
│   │   │   ├── verification/ # Document verification
│   │   │   ├── institution_staff/ # Staff management
│   │   │   ├── clients/ # Client entities
│   │   │   ├── cases/ # Case management
│   │   │   ├── invoices/ # Billing
│   │   │   ├── payments/ # Payment processing
│   │   │   ├── finance/ # Financial ledger
│   │   │   ├── subscriptions/ # Plan management
│   │   │   ├── documents/ # File storage
│   │   │   ├── notifications/ # Notification system
│   │   │   ├── support/ # Support tickets
│   │   │   ├── audit/ # Audit logging
│   │   │   ├── security_events/ # Security events
│   │   │   ├── law_search/ # Search functionality
│   │   │   ├── signatures/ # Electronic signatures
│   │   │   ├── meetings/ # Meeting scheduling
│   │   │   ├── monitoring/ # System monitoring
│   │   │   └── settings/ # System configuration
│   │   ├── models/ # SQLAlchemy models
│   │   ├── schemas/ # Pydantic validation schemas
│   │   ├── repositories/ # Database operations
│   │   ├── services/ # Business logic
│   │   ├── middleware/ # Request middleware
│   │   └── integrations/ # External service integrations
│   ├── migrations/ # Alembic migrations
│   ├── tests/ # Test suite
│   ├── requirements.txt # Pinned dependencies
│   └── Dockerfile # Container configuration
├── frontend/             # React administrator portal
│   ├── src/
│   │   ├── components/ # Reusable UI components
│   │   ├── pages/ # Page components
│   │   ├── hooks/ # Custom React hooks
│   │   ├── lib/ # Utility functions
│   │   ├── App.tsx # Root component with routing
│   │   └── main.tsx # Entry point
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.ts
├── requirements.txt # Root-level dependencies (if any)
└── .env.example # Example environment variables
```

### Component Interaction

#### Request Flow
1. **Client** (React frontend or Flutter app) sends HTTP request to `/api/v1/...`
2. **Middleware** processes: CORS, security headers, rate limiting, authentication
3. **Authentication** validates access token (JWT)
4. **Permission check** verifies RBAC for the requesting administrator
5. **Router** directs to appropriate module endpoint
6. **Service layer** contains business logic
7. **Repository layer** performs database operations
8. **SQLAlchemy** executes queries against PostgreSQL
9. **Response** flows back through middleware with serialization

#### Data Flow
```
React Frontend --> FastAPI Backend --> PostgreSQL
     ^                                  |
     |                                  v
   WebSockets (if applicable)      Redis Cache
```

### Module Architecture

Each module follows a consistent pattern:

```
module/
├── routes.py        # FastAPI route definitions
├── schemas.py       # Pydantic models for request/response
├── models.py        # SQLAlchemy ORM models
├── services.py      # Business logic
├── repositories.py  # Database CRUD operations
├── dependencies.py  # FastAPI dependency injections
├── utils.py         # Module-specific utilities
└── constants.py     # Module-specific constants
```

### Security Architecture

- **Centralized authentication** via JWT access tokens with refresh token rotation
- **Role-Based Access Control (RBAC)** with granular permissions
- **Institution-level data isolation** - all queries enforce institution scoping
- **Append-only audit logs** protected against alteration/deletion
- **Secure password hashing** using Argon2id
- **Secure CORS configuration** restricted to trusted origins
- **Secure HTTP headers** via middleware
- **Input validation** using Pydantic v2
- **File upload validation** with size and type checks
- **Secrets management** via environment variables

### Tenant Isolation Strategy

- Every institution-owned record has an `institution_id` foreign key
- All queries in the RLS (Row Level Security) policy filter by `institution_id`
- Administrator permissions determine which institutions they can access
- Cross-institution access is explicitly denied at the database level
- Authentication context carries the institution ID for the session

### API Design Principles

- **Base path**: `/api/v1/`
- **JSON:API-inspired** conventions for consistency
- **OpenAPI 3.1** documentation auto-generated from Pydantic schemas
- **Pagination** using cursor or offset-based with standardized parameters
- **Filtering** using query parameters with consistent naming
- **Sorting** using `sort` and `order` query parameters
- **Error responses** with standardized format
- **Authentication requirements** documented per endpoint
- **Permission requirements** documented per endpoint

### Error Handling

- Standardized error response format
- HTTP status codes appropriate to error type
- Error codes for programmatic consumption
- Validation errors detailed with field-level messages
- 401 for authentication failures
- 403 for authorization failures
- 422 for validation errors
- 500 for unexpected server errors (logged, not exposed to client)

### Observability

- **Structured logging** with correlation IDs
- **Health checks** at `/api/v1/health/`
- **Metrics** for response latency, error rates
- **Audit log** search and filtering
- **Monitoring endpoints** for service availability