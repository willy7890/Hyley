"""Provider adapter interfaces for SMS/email/payment/storage/AI/legal sources.

All adapters are configuration-driven and must not hardcode credentials.
Real provider implementations require external credentials/agreements.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Protocol


@dataclass
class DeliveryResult:
    channel: str
    status: str  # Pending|Sent|Delivered|Failed|NotConfigured
    provider: str | None = None
    reference: str | None = None
    error: str | None = None
    raw: dict[str, Any] | None = None


class SmsProvider(Protocol):
    name: str
    def send(self, *, to: str, message: str, idempotency_key: str | None = None) -> DeliveryResult: ...


class EmailProvider(Protocol):
    name: str
    def send(self, *, to: str, subject: str, body: str, html: str | None = None, idempotency_key: str | None = None) -> DeliveryResult: ...


class PaymentGateway(Protocol):
    name: str
    def create_payment(self, *, reference: str, amount: float, currency: str, metadata: dict[str, Any]) -> dict[str, Any]: ...
    def verify_callback(self, *, headers: dict[str, str], body: bytes) -> dict[str, Any]: ...
    def get_status(self, *, reference: str) -> dict[str, Any]: ...


class StorageProvider(Protocol):
    name: str
    def put(self, *, key: str, content: bytes, content_type: str | None = None) -> dict[str, Any]: ...
    def get_signed_url(self, *, key: str, expires_seconds: int = 300) -> str: ...


class NotConfiguredSmsProvider:
    name = "not_configured"
    def send(self, *, to: str, message: str, idempotency_key: str | None = None) -> DeliveryResult:
        return DeliveryResult(channel="sms", status="NotConfigured", provider=self.name, error="SMS provider not configured")


class NotConfiguredEmailProvider:
    name = "not_configured"
    def send(self, *, to: str, subject: str, body: str, html: str | None = None, idempotency_key: str | None = None) -> DeliveryResult:
        return DeliveryResult(channel="email", status="NotConfigured", provider=self.name, error="Email provider not configured")
