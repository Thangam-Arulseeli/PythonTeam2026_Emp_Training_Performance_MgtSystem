from datetime import date, datetime
from typing import Annotated

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.schemas.trainer_resume import TrainerResumeResponse

SpecializationType = Annotated[
    str,
    StringConstraints(min_length=1, max_length=50),
]


class TrainerCreate(BaseModel):
    trainer_name: str = Field(min_length=2, max_length=100, pattern=r".*\S.*")
    dob: date
    experience: int = Field(ge=0)
    joining_date: date
    specialization: list[SpecializationType] = Field(min_length=1)
    qualification: str = Field(min_length=2, max_length=150, pattern=r".*\S.*")
    email: EmailStr = Field(max_length=100)
    phone_number: str = Field(pattern=r"^[6-9][0-9]{9}$")
    address: str = Field(min_length=5, max_length=1000, pattern=r".*\S.*")

    @field_validator("trainer_name", "qualification", "address")
    @classmethod
    def normalize_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Field cannot be empty")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("dob")
    @classmethod
    def validate_dob(cls, value: date) -> date:
        today = date.today()
        minimum_dob = today.replace(year=today.year - 21)

        if value > minimum_dob:
            raise ValueError("Trainer must be at least 21 years old")

        return value

    @field_validator("phone_number")
    @classmethod
    def validate_phone_number(cls, value: str) -> str:
        if not value.isdigit():
            raise ValueError("Phone number must contain only digits")

        if value[0] not in "6789":
            raise ValueError("Phone number must start with 6, 7, 8, or 9")

        return value

    @field_validator("joining_date")
    @classmethod
    def validate_joining_date(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("Joining date cannot be in the future")

        return value

    @model_validator(mode="after")
    def validate_date_order(self) -> "TrainerCreate":
        if self.joining_date < self.dob:
            raise ValueError("Joining date cannot be before date of birth")
        return self

    @field_validator("specialization")
    @classmethod
    def normalize_specializations(cls, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value]
        if any(not item for item in cleaned):
            raise ValueError("Specializations cannot be empty")
        return cleaned

class TrainerUpdate(BaseModel):
    trainer_name: str | None = Field(default=None, min_length=2, max_length=100, pattern=r".*\S.*")
    dob: date | None = None
    experience: int | None = Field(default=None, ge=0)
    joining_date: date | None = None
    specialization: list[SpecializationType] | None = Field(
        default=None,
        min_length=1,
    )
    qualification: str | None = Field(
        default=None,
        min_length=2,
        max_length=150,
        pattern=r".*\S.*",
    )
    email: EmailStr | None = Field(default=None, max_length=100)
    phone_number: str | None = Field(default=None, pattern=r"^[6-9][0-9]{9}$")
    address: str | None = Field(default=None, min_length=5, max_length=1000, pattern=r".*\S.*")

    @field_validator("trainer_name", "qualification", "address")
    @classmethod
    def normalize_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Field cannot be empty")
        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr | None) -> str | None:
        return str(value).strip().lower() if value is not None else None

    @field_validator("dob")
    @classmethod
    def validate_dob(cls, value: date) -> date:
        today = date.today()
        minimum_dob = today.replace(year=today.year - 21)

        if value > minimum_dob:
            raise ValueError("Trainer must be at least 21 years old")

        return value

    @field_validator("phone_number")
    @classmethod
    def validate_phone_number(cls, value: str) -> str:
        if not value.isdigit():
            raise ValueError("Phone number must contain only digits")

        if value[0] not in "6789":
            raise ValueError("Phone number must start with 6, 7, 8, or 9")

        return value

    @field_validator("joining_date")
    @classmethod
    def validate_joining_date(cls, value: date) -> date:
        if value > date.today():
            raise ValueError("Joining date cannot be in the future")

        return value

    @field_validator("specialization")
    @classmethod
    def normalize_specializations(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        cleaned = [item.strip() for item in value]
        if any(not item for item in cleaned):
            raise ValueError("Specializations cannot be empty")
        if any(len(item) > 50 for item in cleaned):
            raise ValueError("Each specialization must be 50 characters or fewer")
        return cleaned

    @model_validator(mode="after")
    def validate_date_order(self) -> "TrainerUpdate":
        if self.dob is not None and self.joining_date is not None and self.joining_date < self.dob:
            raise ValueError("Joining date cannot be before date of birth")
        return self


class TrainerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    trainer_id: int
    trainer_name: str
    dob: date
    experience: int
    joining_date: date
    specialization: list[str]
    qualification: str
    email: str
    phone_number: str
    address: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    resume: TrainerResumeResponse | None = None


class TrainerPaginationResponse(BaseModel):
    data: list[TrainerResponse]
    total: int
    offset: int
    limit: int
    current_page: int
    total_pages: int

