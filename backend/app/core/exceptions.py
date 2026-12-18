# Custom Exceptions

class CourtPlatformException(Exception):
    """Base exception for court platform errors."""
    
    def __init__(
        self,
        code: str,
        message: str,
        status_code: int = 400,
        details: dict | None = None,
    ):
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details or {}
        super().__init__(self.message)


class AuthenticationException(CourtPlatformException):
    """Raised when authentication fails."""
    
    def __init__(self, details: dict | None = None):
        super().__init__(
            code="ERR_0002",
            message="Authentication failed",
            status_code=401,
            details=details,
        )


class AuthorizationException(CourtPlatformException):
    """Raised when authorization fails (permission denied)."""
    
    def __init__(self, details: dict | None = None):
        super().__init__(
            code="ERR_0003",
            message="Permission denied",
            status_code=403,
            details=details,
        )


class NotFoundException(CourtPlatformException):
    """Raised when a resource is not found."""
    
    def __init__(self, resource: str, identifier: str | None = None):
        super().__init__(
            code="ERR_0004",
            message=f"{resource} not found",
            status_code=404,
            details={"resource": resource, "identifier": identifier},
        )


class ValidationException(CourtPlatformException):
    """Raised when input validation fails."""
    
    def __init__(self, message: str, field: str | None = None):
        super().__init__(
            code="ERR_0001",
            message=message,
            status_code=422,
            details={"field": field} if field else None,
        )


class SubscriptionLimitException(CourtPlatformException):
    """Raised when a subscription limit is exceeded."""
    
    def __init__(self, limit: str, current: int, maximum: int):
        super().__init__(
            code="ERR_0009",
            message=f"Subscription limit exceeded: {current}/{maximum} {limit}",
            status_code=400,
            details={"limit": limit, "current": current, "maximum": maximum},
        )


class DocumentUploadException(CourtPlatformException):
    """Raised when document upload fails."""
    
    def __init__(self, message: str):
        super().__init__(
            code="ERR_0010",
            message=message,
            status_code=400,
        )


class RateLimitException(CourtPlatformException):
    """Raised when rate limit is exceeded."""
    
    def __init__(self, retry_after: int | None = None):
        super().__init__(
            code="ERR_0006",
            message="Too many requests",
            status_code=429,
            details={"retry_after": retry_after} if retry_after else None,
        )


class InstitutionIsolationException(CourtPlatformException):
    """Raised when cross-institution access is attempted."""
    
    def __init__(self):
        super().__init__(
            code="ERR_0011",
            message="Cross-institution access denied",
            status_code=403,
            details={"error": "One institution cannot access another institution's records"},
        )