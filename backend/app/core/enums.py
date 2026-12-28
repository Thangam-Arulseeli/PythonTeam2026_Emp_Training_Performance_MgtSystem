from enum import Enum, StrEnum

class AttendanceStatus(str, Enum):
    PRESENT = "present"
    ABSENT = "absent"
    UNMARKED = "unmarked"

class AttendanceSessionStatus(str, Enum):
    SCHEDULED = "scheduled"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class EnrollmentStatus(StrEnum):
    """Defines the available enrollment status values."""

    ENROLLED = "Enrolled"
    PAUSED = "Paused"
    CANCELLED = "Cancelled"
    COMPLETED = "Completed"
    