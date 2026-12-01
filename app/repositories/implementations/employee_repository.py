from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.employee import EmployeeData
from app.schemas.employee import EmployeeSearch
from app.repositories.interfaces.employee_repository_interface import (
    EmployeeRepositoryInterface,
)


class EmployeeRepositoryImpl(EmployeeRepositoryInterface):
    def __init__(self, db: AsyncSession):
        self.db = db

    # CREATE EMPLOYEE
    async def create_employee(self, employee: EmployeeData) -> EmployeeData:

        self.db.add(employee)
        await self.db.flush()

        return employee

    # GET ALL ACTIVE EMPLOYEES
    async def get_all_employees(
        self,
        skip: int = 0,
        limit: int = 10,
    ) -> list[EmployeeData]:

        statement = (
            select(EmployeeData)
            .where(EmployeeData.is_active.is_(True))
            .order_by(EmployeeData.employee_id)
            .offset(skip)
            .limit(limit)
        )

        result = await self.db.execute(statement)

        return list(result.scalars().all())

    # GET ALL INACTIVE EMPLOYEES
    async def get_all_employees_inactive(
        self,
        skip: int = 0,
        limit: int = 10,
    ) -> list[EmployeeData]:

        statement = (
            select(EmployeeData)
            .where(EmployeeData.is_active.is_(False))
            .order_by(EmployeeData.employee_id)
            .offset(skip)
            .limit(limit)
        )

        result = await self.db.execute(statement)

        return list(result.scalars().all())

    async def count_employees(self, *, is_active: bool) -> int:
        statement = (
            select(func.count())
            .select_from(EmployeeData)
            .where(EmployeeData.is_active.is_(is_active))
        )
        result = await self.db.execute(statement)
        return result.scalar_one()

    async def search_active_employees(self, search: EmployeeSearch) -> list[EmployeeData]:

        statement = select(EmployeeData).where(EmployeeData.is_active.is_(True))
        
        if search.employee_id is not None:
            statement = statement.where(EmployeeData.employee_id == search.employee_id)

        for column, value in (
            (EmployeeData.full_name, search.name),
            (EmployeeData.department, search.department),
            (EmployeeData.email, search.email),
        ):
            if value is not None:
                statement = statement.where(column.icontains(value, autoescape=True))

        statement = statement.order_by(EmployeeData.employee_id)
        
        result = await self.db.execute(statement)
        return list(result.scalars().all())

    # GET EMPLOYEE BY ID
    async def get_employee_by_id(
        self,
        employee_id: int,
    ) -> EmployeeData | None:

        statement = select(EmployeeData).where(
            EmployeeData.employee_id == employee_id,
            EmployeeData.is_active.is_(True),
        )
        result = await self.db.execute(statement)
        return result.scalar_one_or_none()

    # PATCH EMPLOYEE
    async def update_employee(
        self, employee: EmployeeData, update_data: dict[str, Any]
    ) -> EmployeeData:

        for field, value in update_data.items():
            setattr(employee, field, value)

        await self.db.flush()

        return employee

    # SOFT DELETE EMPLOYEE
    async def soft_delete_employee(self, employee: EmployeeData) -> EmployeeData:

        employee.is_active = False
        await self.db.flush()

        return employee

    # REACTIVATE INACTIVE EMPLOYEE
    async def reactivate_employee(
        self,
        employee: EmployeeData,
    ) -> EmployeeData:

        employee.is_active = True
        await self.db.flush()

        return employee

    # GET ALL INACTIVE EMPLOYEES BY ID
    async def get_inactive_employee_by_id(
        self,
        employee_id: int,
    ) -> EmployeeData | None:

        result = await self.db.execute(
            select(EmployeeData).where(
                EmployeeData.employee_id == employee_id,
                EmployeeData.is_active.is_(False),
            )
        )

        return result.scalar_one_or_none()

    #get the employee by email id 
    async def get_employee_by_email(self, email: str) -> EmployeeData | None:
 
        statement = select(EmployeeData).where(
            EmployeeData.email == email,
            EmployeeData.is_active.is_(True),
        )
 
        result = await self.db.execute(statement)
 
        return result.scalar_one_or_none()
