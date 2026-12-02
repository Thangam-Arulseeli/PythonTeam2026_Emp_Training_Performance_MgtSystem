from enum import StrEnum


class EnrollmentStatus(StrEnum):
    """Defines the available enrollment status values."""

    ENROLLED = "Enrolled"
    PAUSED = "Paused"
    CANCELLED = "Cancelled"
    COMPLETED = "Completed"
    