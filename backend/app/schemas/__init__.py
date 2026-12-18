"""Pydantic v2 request/response schemas for /api/v1."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Generic, TypeVar
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

T = TypeVar("T")


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int = 1
    size: int = 20

    @property
    def pages(self) -> int:
        return (self.total + self.size - 1) // self.size if self.size else 1


# --------------------------------------------------------------------------- #
# Auth
# --------------------------------------------------------------------------- #

class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    platform: str = Field(default="admin_web", pattern="^(admin_web|legal_web|client_web|legal_android|client_android)$")


class OtpRequest(BaseModel):
    destination: str = Field(min_length=1, max_length=255)
    purpose: str = Field(default="login", pattern="^(login|recovery|verification)$")


class OtpVerifyRequest(BaseModel):
    destination: str
    code: str = Field(min_length=4, max_length=10)
    purpose: str = "login"


class ClientLoginRequest(BaseModel):
    crn: str = Field(min_length=1, max_length=50)
    otp: str = Field(min_length=4, max_length=10)
    pin: str | None = None
    platform: str = Field(default="client_web", pattern="^(client_web|client_android)$")


class RefreshRequest(BaseModel):
    refresh_token: str


class PinSetRequest(BaseModel):
    pin: str = Field(min_length=4, max_length=12)


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class MeResponse(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    roles: list[str]
    institution_ids: list[UUID]
    is_superadmin: bool
    platform: str


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=255)
    phone: str | None = None
    role_code: str
    institution_id: UUID | None = None


# --------------------------------------------------------------------------- #
# Institutions
# --------------------------------------------------------------------------- #

class InstitutionCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    crn: str = Field(min_length=1, max_length=50)
    email: EmailStr | None = None
    phone: str | None = None
    address: str | None = None
    # Applicant / legal official personal information (SRS 3.1)
    applicant_full_name: str | None = Field(default=None, min_length=2, max_length=255)
    applicant_phone: str | None = Field(default=None, max_length=50)
    applicant_email: EmailStr | None = None
    applicant_nin: str | None = Field(default=None, min_length=4, max_length=50, repr=False)
    # Institutional details
    business_licence_details: str | None = Field(default=None, max_length=2000)
    company_registration_details: str | None = Field(default=None, max_length=2000)
    professional_credentials: str | None = Field(default=None, max_length=2000)
    # Password for the administrator account bootstrapped with the institution.
    admin_password: str | None = Field(default=None, min_length=8, max_length=128)


class InstitutionUpdate(BaseModel):
    name: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    address: str | None = None
    status: str | None = None
    applicant_full_name: str | None = None
    applicant_phone: str | None = None
    applicant_email: EmailStr | None = None
    business_licence_details: str | None = None
    company_registration_details: str | None = None
    professional_credentials: str | None = None


class InstitutionOut(ORMModel):
    id: UUID
    name: str
    crn: str
    status: str
    subscription_tier: str
    email: str | None = None
    phone: str | None = None
    applicant_full_name: str | None = None
    applicant_phone: str | None = None
    applicant_email: str | None = None
    applicant_nin_masked: str | None = None
    business_licence_details: str | None = None
    company_registration_details: str | None = None
    professional_credentials: str | None = None
    created_at: datetime


class InstitutionDocOut(ORMModel):
    id: UUID
    institution_id: UUID
    document_type: str
    file_name: str | None
    status: str
    rejection_reason: str | None
    verified_at: datetime | None
    created_at: datetime


class VerificationAction(BaseModel):
    action: str = Field(pattern="^(approve|reject|request_info)$")
    reason: str | None = None


# --------------------------------------------------------------------------- #
# Clients & cases
# --------------------------------------------------------------------------- #

class ClientCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=255)
    email: EmailStr | None = None
    phone: str | None = None
    password: str | None = None  # if omitted, CRN+OTP onboarding is used
    institution_id: UUID
    address: str | None = Field(default=None, max_length=500)
    identification_type: str | None = Field(default=None, max_length=50)
    identification_number: str | None = Field(default=None, max_length=100, repr=False)
    issue_type: str = Field(default="NON_LITIGATION", pattern="^(LITIGATION|NON_LITIGATION|litigation|non_litigation)$")
    issue_description: str | None = Field(default=None, max_length=2000)
    court_case_number: str | None = Field(default=None, max_length=100)
    case_title: str | None = Field(default=None, max_length=500)


class ClientUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    email: EmailStr | None = None
    phone: str | None = None
    address: str | None = Field(default=None, max_length=500)


class UserBrief(ORMModel):
    id: UUID
    full_name: str
    email: EmailStr
    phone: str | None = None
    crn: str | None = None


class ClientOut(ORMModel):
    id: UUID
    institution_id: UUID
    user_id: UUID
    status: str
    created_at: datetime
    user: UserBrief | None = None


class CaseCreate(BaseModel):
    title: str = Field(min_length=2, max_length=500)
    description: str | None = None
    parties: list[dict[str, Any]] | None = None
    category: str = Field(default="litigation", pattern="^(litigation|non_litigation)$")
    client_id: UUID | None = None
    assigned_to: UUID | None = None


class CaseUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    parties: list[dict[str, Any]] | None = None
    status: str | None = None
    category: str | None = None
    assigned_to: UUID | None = None


class CaseOut(ORMModel):
    id: UUID
    institution_id: UUID
    case_number: str
    title: str
    description: str | None
    parties: list[dict[str, Any]] | None = None
    category: str
    status: str
    client_id: UUID | None
    assigned_to: UUID | None
    created_at: datetime


class CaseLogCreate(BaseModel):
    content: str = Field(min_length=1)
    visibility: str = Field(default="internal", pattern="^(internal|published)$")
    entry_type: str = Field(default="note", pattern="^(note|minute|update|hearing)$")
    title: str | None = None


class CaseLogOut(ORMModel):
    id: UUID
    case_id: UUID
    author_id: UUID
    visibility: str
    entry_type: str
    title: str | None
    content: str
    created_at: datetime


class AssignmentCreate(BaseModel):
    staff_id: UUID
    role_note: str | None = None


class CaseShareCreate(BaseModel):
    user_id: UUID


# --------------------------------------------------------------------------- #
# Documents, finance & collaboration
# --------------------------------------------------------------------------- #

class DocumentOut(ORMModel):
    id: UUID
    institution_id: UUID
    case_id: UUID | None
    title: str
    mime_type: str | None
    size_bytes: int | None
    visibility: str
    category: str | None
    created_at: datetime


class SignedUrlOut(BaseModel):
    upload_url: str
    storage_key: str
    method: str = "PUT"
    expires_in: int


class InvoiceCreate(BaseModel):
    client_id: UUID | None = None
    case_id: UUID | None = None
    amount: float = Field(gt=0)
    currency: str = "USD"
    description: str | None = None
    due_at: datetime | None = None


class InvoiceOut(ORMModel):
    id: UUID
    institution_id: UUID
    number: str
    amount: Any
    currency: str
    status: str
    description: str | None
    issued_at: datetime
    due_at: datetime | None


class PaymentVerify(BaseModel):
    transaction_id: str = Field(min_length=3, max_length=255)
    method: str | None = None


class SubscriptionPlanOut(ORMModel):
    id: UUID
    code: str
    name: str
    price_monthly: Any
    features: dict
    limits: dict


class NotificationOut(ORMModel):
    id: UUID
    title: str
    body: str
    type: str
    is_read: bool
    created_at: datetime


class ChatMessageCreate(BaseModel):
    thread_id: UUID | None = None
    case_id: UUID | None = None
    content: str = Field(min_length=1)
    document_id: UUID | None = None
    visibility: str = Field(default="internal", pattern="^(internal|published)$")


class MeetingCreate(BaseModel):
    case_id: UUID | None = None
    title: str
    description: str | None = None
    starts_at: datetime
    ends_at: datetime
    location: str | None = None
    meeting_url: str | None = None
    participant_ids: list[UUID] = []


class SupportTicketCreate(BaseModel):
    subject: str = Field(min_length=2, max_length=255)
    category: str = "general"
    priority: str = "Medium"
    description: str


class SupportMessageCreate(BaseModel):
    content: str = Field(min_length=1)


class SupportTicketUpdate(BaseModel):
    status: str = Field(pattern="^(Open|In Progress|Resolved|Closed)$")


class AuditLogOut(ORMModel):
    id: UUID
    actor_id: UUID | None
    institution_id: UUID | None
    action: str
    entity_type: str | None
    entity_id: UUID | None
    ip_address: str | None
    purpose_note: str | None
    created_at: datetime
