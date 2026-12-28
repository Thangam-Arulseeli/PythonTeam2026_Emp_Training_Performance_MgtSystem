from datetime import date, datetime
from typing import Annotated

from pydantic import (
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    ValidationError,
    ValidatorFunctionWrapHandler,
    WrapValidator,
    field_validator,
    model_validator,
)
from pydantic_core import PydanticCustomError

FULL_NAME = {"min_length": 1, "max_length": 50, "pattern": r".*\S.*"}

EMAIL = {"max_length": 254}

DEPARTMENT = {"min_length": 1, "max_length": 30, "pattern": r".*\S.*"}


def validate_phone(value: object, handler: ValidatorFunctionWrapHandler) -> str:
    try:
        return handler(value)
    except ValidationError as exc:
        if exc.errors()[0]["type"] == "string_pattern_mismatch":
            raise PydanticCustomError(
                "string_pattern_mismatch",
                "Phone number must be 10 digits and start with 6, 7, 8, or 9",
            ) from exc
        raise


EmployeePhone = Annotated[
    str, Field(pattern=r"^[6-9][0-9]{9}$"), WrapValidator(validate_phone)
]


def normalize_employee_name(value: object) -> object:
    if isinstance(value, str):
        name = value.strip()
        return name[:1].upper() + name[1:]
    return value


def normalize_employee_department(value: object) -> object:
    if isinstance(value, str):
        return value.strip().lower()
    return value


EmployeeNameInput = Annotated[str, BeforeValidator(normalize_employee_name)]
EmployeeDepartmentInput = Annotated[str, BeforeValidator(normalize_employee_department)]


def validate_employee_age(value: date | None) -> date | None:
    if value is None:
        return value

    today = date.today()

    age = (
        today.year - value.year - ((today.month, today.day) < (value.month, value.day))
    )

    if not 18 <= age <= 65:
        raise ValueError("Employee age must be between 18 and 65 years")

    return value


def validate_employee_joining_date(
    value: date | None,
) -> date | None:

    if value is None:
        return value

    today = date.today()

    if value.year < 2000:
        raise ValueError("Joining year must be 2000 or later")

    if value > today:
        raise ValueError("Joining date cannot be in the future")

    return value


class EmployeeBase(BaseModel):
    full_name: str = Field(**FULL_NAME)

    email: EmailStr = Field(**EMAIL)

    department: str = Field(default="Unassigned", **DEPARTMENT)

    date_of_birth: date | None = None
    joining_date: date | None = None

    @field_validator("full_name", "department")
    @classmethod
    def validate_text(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Field cannot be empty")

        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class EmployeeCreate(EmployeeBase):
    full_name: EmployeeNameInput = Field(**FULL_NAME)
    department: EmployeeDepartmentInput = Field(default="unassigned", **DEPARTMENT)
    phone: EmployeePhone | None = None
    joining_date: date

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob(cls, value: date | None) -> date | None:
        return validate_employee_age(value)

    @field_validator("joining_date")
    @classmethod
    def validate_joining_date(
        cls,
        value: date,
    ) -> date:
        return validate_employee_joining_date(value)

    @model_validator(mode="after")
    def validate_date_order(self) -> "EmployeeCreate":
        if self.date_of_birth and self.joining_date < self.date_of_birth:
            raise ValueError("Joining date cannot be before date of birth")
        return self


class EmployeeUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: EmployeeNameInput | None = Field(default=None, **FULL_NAME)

    email: EmailStr | None = Field(default=None, **EMAIL)

    phone: EmployeePhone | None = None

    department: EmployeeDepartmentInput | None = Field(default=None, **DEPARTMENT)

    date_of_birth: date | None = None

    joining_date: date | None = None

    @field_validator("full_name", "department")
    @classmethod
    def validate_text(cls, value: str | None) -> str | None:
        if value is not None:
            value = value.strip()

            if not value:
                raise ValueError("Field cannot be empty")

        return value

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr | None) -> str | None:
        return str(value).strip().lower() if value is not None else None

    @field_validator("date_of_birth")
    @classmethod
    def validate_dob(cls, value: date | None) -> date | None:
        return validate_employee_age(value)

    @field_validator("joining_date")
    @classmethod
    def validate_joining_date(
        cls,
        value: date | None,
    ) -> date | None:
        return validate_employee_joining_date(value)

    @model_validator(mode="after")
    def validate_date_order(self) -> "EmployeeUpdate":
        if (
            self.date_of_birth is not None
            and self.joining_date is not None
            and self.joining_date < self.date_of_birth
        ):
            raise ValueError("Joining date cannot be before date of birth")
        return self


class EmployeeResponse(EmployeeBase):
    phone: str | None = Field(default=None, pattern=r"^[0-9]{10}$")
    role: str
    employee_id: int
    is_active: bool
    created_at: datetime
    modified_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)

    @field_validator("role")
    @classmethod
    def validate_role(cls, value: str) -> str:
        if value.strip().lower() != "employee":
            raise ValueError("Role must be employee")

        return "employee"


class EmployeeSearch(BaseModel):
    employee_id: int | None = Field(default=None, gt=0)
    name: str | None = Field(default=None, **FULL_NAME)
    department: str | None = Field(default=None, **DEPARTMENT)
    email: str | None = Field(default=None, min_length=1, **EMAIL)


class EmployeeListResponse(BaseModel):
    items: list[EmployeeResponse]
    total: int
    skip: int
    limit: int
