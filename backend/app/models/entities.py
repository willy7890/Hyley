"""
Centralized SQLAlchemy 2.x model definitions for the Law Suit Management System.

All tenant-owned entities carry institution_id. One database serves all five
applications (admin web, legal web, client web, legal Flutter, client Flutter).
"""

import uuid

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    JSON,
    Numeric,
    String,
    Table,
    UUID,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship

from app.core.database import Base

# --------------------------------------------------------------------------- #
# Association tables
# --------------------------------------------------------------------------- #

role_permissions = Table(
    "role_permissions",
    Base.metadata,
    Column("role_id", UUID(as_uuid=True), ForeignKey("roles.id", ondelete="CASCADE"), primary_key=True),
    Column("permission_id", UUID(as_uuid=True), ForeignKey("permissions.id", ondelete="CASCADE"), primary_key=True),
)

case_followers = Table(
    "case_followers",
    Base.metadata,
    Column("case_id", UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
)


# --------------------------------------------------------------------------- #
# Identity & access
# --------------------------------------------------------------------------- #

class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    phone = Column(String(50), unique=True, nullable=True, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    is_superadmin = Column(Boolean, default=False, nullable=False)
    system_admin_role_code = Column(String(60), nullable=True, index=True)  # SRS 8.1 system admin role
    mfa_secret = Column(String(255), nullable=True)
    pin_hash = Column(String(255), nullable=True)
    crn = Column(String(50), unique=True, nullable=True, index=True)  # client reference number
    last_login_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    staff_profile = relationship("Staff", back_populates="user")
    client_profile = relationship("Client", back_populates="user", uselist=False)
    sessions = relationship("Session", back_populates="user", cascade="all, delete-orphan")


class Role(Base):
    __tablename__ = "roles"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(80), unique=True, nullable=False)
    code = Column(String(60), unique=True, nullable=False, index=True)
    description = Column(String, nullable=True)
    is_system = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    permissions = relationship("Permission", secondary=role_permissions, back_populates="roles")
    staff = relationship("Staff", back_populates="role")


class Permission(Base):
    __tablename__ = "permissions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(80), unique=True, nullable=False, index=True)
    description = Column(String, nullable=True)

    roles = relationship("Role", secondary=role_permissions, back_populates="permissions")


class Session(Base):
    __tablename__ = "sessions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    refresh_token_hash = Column(String(64), unique=True, nullable=False, index=True)
    access_jti = Column(String(64), nullable=True, index=True)
    platform = Column(String(30), nullable=False)  # admin_web | legal_web | client_web | legal_android | client_android
    user_agent = Column(String(500), nullable=True)
    ip_address = Column(String(45), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    revoked_at = Column(DateTime(timezone=True), nullable=True)  # logout / revoke-all: kills access immediately
    rotated_at = Column(DateTime(timezone=True), nullable=True)  # refresh rotation: refresh token consumed, access valid until its own expiry
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user = relationship("User", back_populates="sessions")


class OtpCode(Base):
    __tablename__ = "otp_codes"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    destination = Column(String(255), nullable=False, index=True)  # email or phone
    code_hash = Column(String(255), nullable=False)
    purpose = Column(String(30), nullable=False)  # login | recovery | verification
    attempts = Column(Integer, default=0, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    consumed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


# --------------------------------------------------------------------------- #
# Institutions & staff
# --------------------------------------------------------------------------- #

class Institution(Base):
    __tablename__ = "institutions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_code = Column(String(50), unique=True, nullable=True, index=True)  # generated on approval (SRS 3.1.4)
    name = Column(String(255), nullable=False, index=True)
    crn = Column(String(50), unique=True, nullable=False, index=True)
    status = Column(String(30), nullable=False, default="Draft", index=True)
    subscription_tier = Column(String(20), nullable=False, default="FREE", index=True)
    email = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)
    address = Column(String, nullable=True)
    # Legal official / applicant registration (SRS 3.1). NIN stored as hash+masked only.
    applicant_full_name = Column(String(255), nullable=True)
    applicant_phone = Column(String(50), nullable=True)
    applicant_email = Column(String(255), nullable=True)
    applicant_nin_hash = Column(String(128), nullable=True)
    applicant_nin_masked = Column(String(20), nullable=True)
    business_licence_details = Column(String, nullable=True)
    company_registration_details = Column(String, nullable=True)
    professional_credentials = Column(String, nullable=True)
    logo_key = Column(String(500), nullable=True)
    storage_used_bytes = Column(Integer, default=0, nullable=False)
    approved_at = Column(DateTime(timezone=True), nullable=True)
    approved_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    staff = relationship("Staff", back_populates="institution", cascade="all, delete-orphan")
    clients = relationship("Client", back_populates="institution", cascade="all, delete-orphan")
    cases = relationship("Case", back_populates="institution", cascade="all, delete-orphan")
    documents = relationship("Document", back_populates="institution", cascade="all, delete-orphan")
    invoices = relationship("Invoice", back_populates="institution", cascade="all, delete-orphan")
    verification_documents = relationship("InstitutionDocument", back_populates="institution", cascade="all, delete-orphan")
    subscription = relationship("InstitutionSubscription", back_populates="institution", uselist=False, cascade="all, delete-orphan")


class InstitutionDocument(Base):
    __tablename__ = "institution_documents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    document_type = Column(String(50), nullable=False)  # business_licence | nin | certificate_of_incorporation
    storage_key = Column(String(500), nullable=False)
    file_name = Column(String(255), nullable=True)
    mime_type = Column(String(100), nullable=True)
    size_bytes = Column(Integer, nullable=True)
    status = Column(String(30), nullable=False, default="Pending")  # Pending|VERIFIED|REJECTED|MORE_INFORMATION_REQUIRED
    rejection_reason = Column(String, nullable=True)
    verified_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    institution = relationship("Institution", back_populates="verification_documents")
    reviewer = relationship("User", foreign_keys=[verified_by])
    versions = relationship("DocumentSubmissionVersion", back_populates="document", cascade="all, delete-orphan")


class DocumentSubmissionVersion(Base):
    __tablename__ = "document_submission_versions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id = Column(UUID(as_uuid=True), ForeignKey("institution_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    version_number = Column(Integer, nullable=False, default=1)
    storage_key = Column(String(500), nullable=False)
    file_name = Column(String(255), nullable=True)
    mime_type = Column(String(100), nullable=True)
    size_bytes = Column(Integer, nullable=True)
    submitted_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    submitted_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    status = Column(String(30), nullable=False, default="Submitted")
    reviewer_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    review_reason = Column(String, nullable=True)

    document = relationship("InstitutionDocument", back_populates="versions")


class Staff(Base):
    __tablename__ = "staff"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    role_id = Column(UUID(as_uuid=True), ForeignKey("roles.id"), nullable=False, index=True)
    title = Column(String(100), nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user = relationship("User", back_populates="staff_profile")
    institution = relationship("Institution", back_populates="staff")
    role = relationship("Role", back_populates="staff")

    __table_args__ = (UniqueConstraint("institution_id", "user_id", name="uq_staff_institution_user"),)


class Client(Base):
    __tablename__ = "clients"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="Active")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user = relationship("User", back_populates="client_profile")
    institution = relationship("Institution", back_populates="clients")
    cases = relationship("Case", back_populates="client")

    __table_args__ = (UniqueConstraint("institution_id", "user_id", name="uq_client_institution_user"),)


# --------------------------------------------------------------------------- #
# Cases
# --------------------------------------------------------------------------- #

class Case(Base):
    __tablename__ = "cases"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    client_id = Column(UUID(as_uuid=True), ForeignKey("clients.id"), nullable=True, index=True)
    case_number = Column(String(50), nullable=False, index=True)  # unique within institution (SRS 10.3)
    title = Column(String(500), nullable=False)
    description = Column(String, nullable=True)
    parties = Column(JSON, nullable=True)  # [{name, role, contact}]
    category = Column(String(30), nullable=False, default="litigation")  # litigation | non_litigation
    status = Column(String(30), nullable=False, default="Open", index=True)
    assigned_to = Column(UUID(as_uuid=True), ForeignKey("staff.id"), nullable=True, index=True)
    created_by = Column(UUID(as_uuid=True), ForeignKey("staff.id"), nullable=True)
    opened_at = Column(DateTime(timezone=True), nullable=True)
    closed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    institution = relationship("Institution", back_populates="cases")
    client = relationship("Client", back_populates="cases")
    assignee = relationship("Staff", foreign_keys=[assigned_to])
    creator = relationship("Staff", foreign_keys=[created_by])
    logs = relationship("CaseLog", back_populates="case", cascade="all, delete-orphan")
    documents = relationship("Document", back_populates="case", cascade="all, delete-orphan")
    invoices = relationship("Invoice", back_populates="case", cascade="all, delete-orphan")
    meetings = relationship("Meeting", back_populates="case", cascade="all, delete-orphan")
    followers = relationship("User", secondary=case_followers)

    __table_args__ = (UniqueConstraint("institution_id", "case_number", name="uq_case_institution_case_number"),)


class CaseAssignment(Base):
    __tablename__ = "case_assignments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True)
    staff_id = Column(UUID(as_uuid=True), ForeignKey("staff.id"), nullable=False, index=True)
    assigned_by = Column(UUID(as_uuid=True), ForeignKey("staff.id"), nullable=True)
    role_note = Column(String(255), nullable=True)
    assigned_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    unassigned_at = Column(DateTime(timezone=True), nullable=True)

    case = relationship("Case")
    staff = relationship("Staff", foreign_keys=[staff_id])


class CaseClient(Base):
    """Joint-client relationship (SRS 3.2.4). Primary client also kept on cases.client_id."""
    __tablename__ = "case_clients"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True)
    client_id = Column(UUID(as_uuid=True), ForeignKey("clients.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(30), nullable=False, default="joint")  # primary | joint
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    case = relationship("Case", backref="case_clients")
    client = relationship("Client")

    __table_args__ = (UniqueConstraint("case_id", "client_id", name="uq_case_client"),)


class CaseLog(Base):
    __tablename__ = "case_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True)
    author_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    visibility = Column(String(20), nullable=False, default="internal")  # internal | published
    entry_type = Column(String(30), nullable=False, default="note")  # note | minute | update | hearing
    title = Column(String(255), nullable=True)
    content = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    case = relationship("Case", back_populates="logs")
    author = relationship("User")


# --------------------------------------------------------------------------- #
# Finance
# --------------------------------------------------------------------------- #

class Invoice(Base):
    __tablename__ = "invoices"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id"), nullable=True, index=True)
    client_id = Column(UUID(as_uuid=True), ForeignKey("clients.id"), nullable=True, index=True)
    number = Column(String(50), nullable=False)
    amount = Column(Numeric(14, 2), nullable=False)
    currency = Column(String(10), nullable=False, default="TZS")
    status = Column(String(20), nullable=False, default="Unpaid")
    description = Column(String, nullable=True)
    issued_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    due_at = Column(DateTime(timezone=True), nullable=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)

    institution = relationship("Institution", back_populates="invoices")
    case = relationship("Case", back_populates="invoices")
    payments = relationship("Payment", back_populates="invoice", cascade="all, delete-orphan")

    __table_args__ = (UniqueConstraint("institution_id", "number", name="uq_invoice_institution_number"),)


class Payment(Base):
    __tablename__ = "payments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    invoice_id = Column(UUID(as_uuid=True), ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Numeric(14, 2), nullable=False)
    status = Column(String(20), nullable=False, default="Pending")
    method = Column(String(40), nullable=True)
    transaction_id = Column(String(255), unique=True, nullable=True, index=True)
    verified_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    invoice = relationship("Invoice", back_populates="payments")
    refunds = relationship("Refund", back_populates="payment", cascade="all, delete-orphan")


class FinancialTransaction(Base):
    """Append-only ledger. Corrections are reversals, never edits."""
    __tablename__ = "financial_transactions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id"), nullable=True, index=True)
    kind = Column(String(30), nullable=False)  # platform_revenue | institution_funds | refund | disbursement | reversal
    direction = Column(String(10), nullable=False)  # debit | credit
    amount = Column(Numeric(14, 2), nullable=False)
    reference_type = Column(String(50), nullable=True)
    reference_id = Column(UUID(as_uuid=True), nullable=True)
    description = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Refund(Base):
    __tablename__ = "refunds"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    payment_id = Column(UUID(as_uuid=True), ForeignKey("payments.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Numeric(14, 2), nullable=False)
    reason = Column(String(255), nullable=False)
    status = Column(String(30), nullable=False, default="Pending")  # Pending|Eligible|RejectedWindow|InstitutionApproved|InstitutionRejected|Reversed|Failed
    requested_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    requested_at = Column(DateTime(timezone=True), nullable=True)
    eligibility_result = Column(String(30), nullable=True)
    institution_decision = Column(String(30), nullable=True)
    institution_decided_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    institution_decided_at = Column(DateTime(timezone=True), nullable=True)
    admin_decision = Column(String(30), nullable=True)
    admin_decided_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    admin_decided_at = Column(DateTime(timezone=True), nullable=True)
    gateway_reference = Column(String(255), nullable=True)
    processed_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    processed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    payment = relationship("Payment", back_populates="refunds")


class BankAccount(Base):
    __tablename__ = "bank_accounts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    bank_name = Column(String(255), nullable=False)
    account_number = Column(String(100), nullable=False)
    account_holder = Column(String(255), nullable=False)
    is_primary = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class DisbursementRequest(Base):
    __tablename__ = "disbursement_requests"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    bank_account_id = Column(UUID(as_uuid=True), ForeignKey("bank_accounts.id"), nullable=True)
    amount = Column(Numeric(14, 2), nullable=False)
    reason = Column(String, nullable=False)
    supporting_document_ids = Column(JSON, nullable=True)
    status = Column(String(30), nullable=False, default="Pending")  # Pending|UnderReview|Approved|Rejected|Settled
    reviewed_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    account_approved_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    account_approved_at = Column(DateTime(timezone=True), nullable=True)
    settlement_reference = Column(String(255), nullable=True)
    processed_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    processed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


# --------------------------------------------------------------------------- #
# Subscriptions
# --------------------------------------------------------------------------- #

class SubscriptionPlan(Base):
    __tablename__ = "subscription_plans"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code = Column(String(20), unique=True, nullable=False)  # FREE | COMPACT | ULTIMATE | ENTERPRISE
    name = Column(String(100), nullable=False)
    description = Column(String, nullable=True)
    price_monthly = Column(Numeric(12, 2), nullable=False, default=0)
    currency = Column(String(10), nullable=False, default="TZS")
    features = Column(JSON, nullable=False, default=dict)
    limits = Column(JSON, nullable=False, default=dict)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class InstitutionSubscription(Base):
    __tablename__ = "institution_subscriptions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    plan_id = Column(UUID(as_uuid=True), ForeignKey("subscription_plans.id"), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="Active")
    current_period_start = Column(DateTime(timezone=True), nullable=False)
    current_period_end = Column(DateTime(timezone=True), nullable=False)
    custom_limits = Column(JSON, nullable=True)
    cancel_at_period_end = Column(Boolean, default=False, nullable=False)
    is_current = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    institution = relationship("Institution", back_populates="subscription")
    plan = relationship("SubscriptionPlan")


class SubscriptionPayment(Base):
    __tablename__ = "subscription_payments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    subscription_id = Column(UUID(as_uuid=True), ForeignKey("institution_subscriptions.id", ondelete="CASCADE"), nullable=False, index=True)
    amount = Column(Numeric(12, 2), nullable=False)
    currency = Column(String(10), nullable=False, default="TZS")
    status = Column(String(20), nullable=False, default="Pending")
    method = Column(String(40), nullable=True)
    transaction_id = Column(String(255), unique=True, nullable=True, index=True)
    claimed_amount = Column(Numeric(12, 2), nullable=True)
    payment_date = Column(DateTime(timezone=True), nullable=True)
    receipt_storage_key = Column(String(255), nullable=True)
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    verified_by_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    verified_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(String(1000), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    subscription = relationship("InstitutionSubscription")
    verified_by = relationship("User")


# --------------------------------------------------------------------------- #
# Documents, eOffice, signatures
# --------------------------------------------------------------------------- #

class Document(Base):
    __tablename__ = "documents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id"), nullable=True, index=True)
    uploader_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    title = Column(String(500), nullable=False)
    storage_key = Column(String(500), nullable=False)
    mime_type = Column(String(100), nullable=True)
    size_bytes = Column(Integer, nullable=True)
    checksum_sha256 = Column(String(64), nullable=True)
    visibility = Column(String(20), nullable=False, default="internal")  # internal | client_visible
    category = Column(String(50), nullable=True)  # case_document | eoffice_record | library | logo | signature
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    institution = relationship("Institution", back_populates="documents")
    case = relationship("Case", back_populates="documents")
    uploader = relationship("User")
    # SignatureRequest has two FK paths to documents (document_id and
    # copied_from_document_id); only document_id owns this relationship.
    signature_requests = relationship(
        "SignatureRequest",
        foreign_keys="SignatureRequest.document_id",
        back_populates="document",
        cascade="all, delete-orphan",
    )


class SignatureRequest(Base):
    __tablename__ = "signature_requests"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    document_id = Column(UUID(as_uuid=True), ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id"), nullable=True, index=True)
    requested_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    signer_email = Column(String(255), nullable=False)  # legacy primary signer contact
    status = Column(String(20), nullable=False, default="Draft")  # Draft|Sent|In Progress|Completed|Declined|Voided|Expired
    signing_mode = Column(String(20), nullable=False, default="parallel")  # parallel|sequential
    expires_at = Column(DateTime(timezone=True), nullable=True)
    records_folder = Column(String(255), nullable=True)
    original_checksum = Column(String(64), nullable=True)
    signed_document_id = Column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=True)
    signed_checksum = Column(String(64), nullable=True)
    certificate_document_id = Column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=True)
    certificate_checksum = Column(String(64), nullable=True)
    void_reason = Column(String, nullable=True)
    signature_data = Column(String, nullable=True)
    signed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    document = relationship("Document", foreign_keys=[document_id], back_populates="signature_requests")
    signers = relationship("SignatureSigner", back_populates="request", cascade="all, delete-orphan")
    events = relationship("SignatureEvent", back_populates="request", cascade="all, delete-orphan")


class SignatureSigner(Base):
    __tablename__ = "signature_signers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    request_id = Column(UUID(as_uuid=True), ForeignKey("signature_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    signer_type = Column(String(20), nullable=False)  # staff|client|external
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    full_name = Column(String(255), nullable=True)
    email = Column(String(255), nullable=True)
    phone = Column(String(50), nullable=True)
    order_index = Column(Integer, nullable=False, default=1)
    status = Column(String(20), nullable=False, default="Pending")  # Pending|Notified|Viewed|Signed|Declined
    otp_hash = Column(String(255), nullable=True)
    otp_expires_at = Column(DateTime(timezone=True), nullable=True)
    otp_attempts = Column(Integer, default=0, nullable=False)
    otp_verified_at = Column(DateTime(timezone=True), nullable=True)
    viewed_at = Column(DateTime(timezone=True), nullable=True)
    signed_at = Column(DateTime(timezone=True), nullable=True)
    declined_at = Column(DateTime(timezone=True), nullable=True)
    decline_reason = Column(String, nullable=True)
    signature_method = Column(String(20), nullable=True)  # draw|type|saved|in_person
    signature_data = Column(String, nullable=True)
    access_token_hash = Column(String(64), nullable=True, index=True)
    access_token_expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    request = relationship("SignatureRequest", back_populates="signers")


class SignatureField(Base):
    __tablename__ = "signature_fields"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    request_id = Column(UUID(as_uuid=True), ForeignKey("signature_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    signer_id = Column(UUID(as_uuid=True), ForeignKey("signature_signers.id", ondelete="CASCADE"), nullable=False, index=True)
    field_type = Column(String(20), nullable=False)  # signature|initials|date|text
    page_number = Column(Integer, nullable=False, default=1)
    x = Column(Numeric(10, 4), nullable=False, default=0)
    y = Column(Numeric(10, 4), nullable=False, default=0)
    width = Column(Numeric(10, 4), nullable=False, default=0)
    height = Column(Numeric(10, 4), nullable=False, default=0)
    required = Column(Boolean, default=True, nullable=False)
    value = Column(String, nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)


class SignatureEvent(Base):
    """Append-only signature event record (SRS 5.7)."""
    __tablename__ = "signature_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    request_id = Column(UUID(as_uuid=True), ForeignKey("signature_requests.id", ondelete="CASCADE"), nullable=False, index=True)
    signer_id = Column(UUID(as_uuid=True), ForeignKey("signature_signers.id"), nullable=True, index=True)
    actor_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    institution_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    event_type = Column(String(60), nullable=False)
    outcome = Column(String(30), nullable=False, default="success")
    ip_address = Column(String(45), nullable=True)
    device_info = Column(String(500), nullable=True)
    document_checksum = Column(String(64), nullable=True)
    metadata_json = Column("metadata", JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    request = relationship("SignatureRequest", back_populates="events")


# --------------------------------------------------------------------------- #
# Collaboration
# --------------------------------------------------------------------------- #

class ChatThread(Base):
    __tablename__ = "chat_threads"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id"), nullable=True, index=True)
    title = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    messages = relationship("ChatMessage", back_populates="thread", cascade="all, delete-orphan")
    participants = relationship("User", secondary="chat_participants")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    thread_id = Column(UUID(as_uuid=True), ForeignKey("chat_threads.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    content = Column(String, nullable=False)
    document_id = Column(UUID(as_uuid=True), ForeignKey("documents.id"), nullable=True)
    visibility = Column(String(20), nullable=False, default="internal")
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    thread = relationship("ChatThread", back_populates="messages")
    sender = relationship("User")


class Meeting(Base):
    __tablename__ = "meetings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    description = Column(String, nullable=True)
    starts_at = Column(DateTime(timezone=True), nullable=False)
    ends_at = Column(DateTime(timezone=True), nullable=False)
    location = Column(String(255), nullable=True)
    meeting_url = Column(String(500), nullable=True)
    # LiveKit room: opaque, backend-generated, contains no title/case data.
    room_name = Column(String(120), nullable=True, unique=True, index=True)
    status = Column(String(20), nullable=False, default="scheduled", index=True)  # scheduled|live|cancelled|completed
    host_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    @property
    def scheduled_start(self):
        return self.starts_at

    @property
    def scheduled_end(self):
        return self.ends_at

    case = relationship("Case", back_populates="meetings")
    participants = relationship("MeetingParticipant", back_populates="meeting", cascade="all, delete-orphan")


class MeetingParticipant(Base):
    __tablename__ = "meeting_participants"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    meeting_id = Column(UUID(as_uuid=True), ForeignKey("meetings.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    status = Column(String(20), nullable=False, default="Invited")  # Invited|Accepted|Declined

    meeting = relationship("Meeting", back_populates="participants")
    user = relationship("User")


class CalendarEvent(Base):
    __tablename__ = "calendar_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    starts_at = Column(DateTime(timezone=True), nullable=False)
    ends_at = Column(DateTime(timezone=True), nullable=False)
    event_type = Column(String(30), nullable=False, default="other")
    related_id = Column(UUID(as_uuid=True), nullable=True)


# --------------------------------------------------------------------------- #
# Notifications, support, audit
# --------------------------------------------------------------------------- #

class Notification(Base):
    __tablename__ = "notifications"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id"), nullable=True, index=True)
    title = Column(String(255), nullable=False)
    body = Column(String, nullable=False)  # must never contain confidential case details
    type = Column(String(30), nullable=False, default="in_app")
    is_read = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    deliveries = relationship("NotificationDelivery", back_populates="notification", cascade="all, delete-orphan")


class NotificationDelivery(Base):
    __tablename__ = "notification_deliveries"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    notification_id = Column(UUID(as_uuid=True), ForeignKey("notifications.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = Column(String(20), nullable=False)  # in_app | email | sms | push
    status = Column(String(20), nullable=False, default="Pending")
    provider_response = Column(JSON, nullable=True)
    sent_at = Column(DateTime(timezone=True), nullable=True)
    retry_count = Column(Integer, default=0, nullable=False)
    last_error = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    notification = relationship("Notification", back_populates="deliveries")


class NotificationPreference(Base):
    """Per-user notification channel preferences (SRS 12.1)."""
    __tablename__ = "notification_preferences"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(60), nullable=False)  # case_updates|chat_messages|meeting_reminders|invoice_updates|account_updates|...
    channel = Column(String(20), nullable=False)   # in_app|email|sms
    enabled = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    __table_args__ = (UniqueConstraint("user_id", "category", "channel", name="uq_notification_pref_user_cat_channel"),)


class SupportTicket(Base):
    __tablename__ = "support_tickets"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id"), nullable=True, index=True)
    requester_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    subject = Column(String(255), nullable=False)
    category = Column(String(50), nullable=False, default="general")
    priority = Column(String(20), nullable=False, default="Medium")
    status = Column(String(20), nullable=False, default="Open")
    assigned_to = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    messages = relationship("SupportMessage", back_populates="ticket", cascade="all, delete-orphan")


class SupportMessage(Base):
    __tablename__ = "support_messages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    ticket_id = Column(UUID(as_uuid=True), ForeignKey("support_tickets.id", ondelete="CASCADE"), nullable=False, index=True)
    sender_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    content = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    ticket = relationship("SupportTicket", back_populates="messages")


class AuditLog(Base):
    """Append-only audit trail. No update/delete in application code."""
    __tablename__ = "audit_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    institution_id = Column(UUID(as_uuid=True), index=True, nullable=True)
    action = Column(String(80), nullable=False, index=True)
    entity_type = Column(String(80), nullable=True)
    entity_id = Column(UUID(as_uuid=True), nullable=True)
    details = Column(JSON, nullable=True)
    purpose_note = Column(String, nullable=True)
    ip_address = Column(String(45), nullable=True)
    status = Column(String(20), nullable=False, default="success")  # success|failure
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)


class SecurityEvent(Base):
    __tablename__ = "security_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_type = Column(String(60), nullable=False, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True, index=True)
    institution_id = Column(UUID(as_uuid=True), nullable=True, index=True)
    severity = Column(String(20), nullable=False, default="MEDIUM")
    details = Column(JSON, nullable=True)
    ip_address = Column(String(45), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False, index=True)

class CaseViewPreference(Base):
    """Client view-level hide/show preference (SRS 4 A4). Does not affect official records."""
    __tablename__ = "case_view_preferences"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True)
    hidden = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)

    __table_args__ = (UniqueConstraint("user_id", "case_id", name="uq_case_view_pref_user_case"),)

class CaseAccessInvitation(Base):
    """Client case-level team invitation (SRS 7.1A)."""
    __tablename__ = "case_access_invitations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    invited_by_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    invitee_email = Column(String(255), nullable=False, index=True)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    status = Column(String(20), nullable=False, default="Pending")  # Pending|Accepted|Revoked|Expired
    expires_at = Column(DateTime(timezone=True), nullable=False)
    accepted_by_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    otp_hash = Column(String(255), nullable=True)
    otp_expires_at = Column(DateTime(timezone=True), nullable=True)
    otp_attempts = Column(Integer, default=0, nullable=False)
    otp_verified_at = Column(DateTime(timezone=True), nullable=True)
    token_used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)



class ExceptionalCaseAccessGrant(Base):
    """SRS 8.3: exceptional, audited, time-bounded access to privileged case content."""
    __tablename__ = "exceptional_case_access_grants"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=True, index=True)
    admin_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    granted_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    purpose = Column(String, nullable=False)
    permission_code = Column(String(80), nullable=False, default="case.privileged_metadata")
    scope = Column(String(50), nullable=False, default="metadata")  # metadata only by default
    status = Column(String(20), nullable=False, default="Approved")  # Approved|Revoked|Expired
    expires_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class CasePublicAccess(Base):
    """Per-case limited public access configuration (SRS 7.1B). All switches default OFF."""
    __tablename__ = "case_public_access"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, unique=True, index=True)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    public_token = Column(String(64), nullable=False, unique=True, index=True)
    updates_enabled = Column(Boolean, default=False, nullable=False)
    chats_enabled = Column(Boolean, default=False, nullable=False)
    calendar_enabled = Column(Boolean, default=False, nullable=False)
    notifications_enabled = Column(Boolean, default=False, nullable=False)
    meetings_enabled = Column(Boolean, default=False, nullable=False)
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    updated_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False)


class AccountTransferRequest(Base):
    """Institution administrator ownership transfer (SRS 4 B)."""
    __tablename__ = "account_transfer_requests"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    institution_id = Column(UUID(as_uuid=True), ForeignKey("institutions.id", ondelete="CASCADE"), nullable=False, index=True)
    initiator_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    recipient_user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False, index=True)
    recipient_email = Column(String(255), nullable=False)
    status = Column(String(30), nullable=False, default="PENDING_OTP")  # PENDING_OTP|PENDING_ACCEPTANCE|ACCEPTED|REJECTED|EXPIRED|CANCELLED
    otp_hash = Column(String(255), nullable=True)
    otp_expires_at = Column(DateTime(timezone=True), nullable=True)
    otp_attempts = Column(Integer, default=0, nullable=False)
    request_expires_at = Column(DateTime(timezone=True), nullable=False)
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class StaffCaseCategory(Base):
    """Per-staff case-category restriction (SRS 4 D2)."""
    __tablename__ = "staff_case_categories"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id = Column(UUID(as_uuid=True), ForeignKey("staff.id", ondelete="CASCADE"), nullable=False, index=True)
    category = Column(String(30), nullable=False)  # litigation | non_litigation

    __table_args__ = (UniqueConstraint("staff_id", "category", name="uq_staff_case_category"),)


class StaffFeaturePermission(Base):
    """Per-staff feature permission grant/deny (SRS 4 D1)."""
    __tablename__ = "staff_feature_permissions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    staff_id = Column(UUID(as_uuid=True), ForeignKey("staff.id", ondelete="CASCADE"), nullable=False, index=True)
    permission_code = Column(String(80), nullable=False)
    allowed = Column(Boolean, default=True, nullable=False)

    __table_args__ = (UniqueConstraint("staff_id", "permission_code", name="uq_staff_feature_permission"),)



# Association table for chat participants (defined after ChatThread's reference is safe)
chat_participants = Table(
    "chat_participants",
    Base.metadata,
    Column("thread_id", UUID(as_uuid=True), ForeignKey("chat_threads.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
)
