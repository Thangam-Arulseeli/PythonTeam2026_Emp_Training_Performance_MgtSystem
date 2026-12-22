from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.enums import EnrollmentStatus
from app.exceptions import ConflictException
from app.models.batch import Batch
from app.models.enrollment import Enrollment
from app.repositories.interfaces.enrollment_interface import EnrollmentInterface


class EnrollmentRepository(EnrollmentInterface):
    def __init__(self, db:AsyncSession)-> None:
        """Initialize the enrollment repository with the database session."""
        self.db = db

    def load_details(self):
        """Load employee, batch, course and trainer details for enrollments."""
        return(
            selectinload(Enrollment.employee),
            selectinload(Enrollment.batch).selectinload(Batch.course),
            selectinload(Enrollment.batch).selectinload(Batch.trainer)
        )

    # Method to find is the employee already enrolled in a batch or not
    async def count_active_by_employee(self, employee_id:int)-> int:    
        """Count active enrollments of an employee."""
        query = select(
            func.count(Enrollment.enrollment_id)).where(
                Enrollment.employee_id ==employee_id,
                Enrollment.status.in_([
                    EnrollmentStatus.ENROLLED.value,
                    EnrollmentStatus.PAUSED.value
                ])
            )
        result = await self.db.execute(query)
        return result.scalar_one()


    # Method to create enrollment
    async def create(self, data: dict[str, object]) -> Enrollment:
        """Create a new enrollment and return its details."""
        enrollment = Enrollment(**data)
        self.db.add(enrollment)

        try:
            await self.db.commit()
            await self.db.refresh(enrollment)
            created_enrollment = await self.get_by_id(enrollment.enrollment_id)
            if created_enrollment is None:
                raise RuntimeError("Created enrollment count not be retrieved")
        except IntegrityError as exc:
            await self.db.rollback()
            # The database unique constraint prevents reusing the same employee/batch
            # pair, including after a previous enrollment was cancelled or completed.
            # Translate only that constraint to a client conflict; other integrity
            # errors should retain their original meaning for proper diagnosis.
            db_error = str(exc.orig).lower()
            duplicate_employee_batch = (
                "uq_enrollment_employee_batch" in db_error
                or (
                    "employee_id" in db_error
                    and "batch_id" in db_error
                    and ("unique constraint failed" in db_error or "duplicate key" in db_error)
                )
            )
            if duplicate_employee_batch:
                raise ConflictException(
                    "This employee already has an enrollment for this batch"
                ) from exc
            raise

        return created_enrollment


    # To get by the enrollment_id
    async def get_by_id(self, enrollment_id : int) -> Enrollment | None:
        """Retrieve an enrollment using its ID."""
        query = (
            select(Enrollment)
            .options(*self.load_details())
            .where(Enrollment.enrollment_id == enrollment_id)
        )

        result = await self.db.execute(query)
        return result.scalar_one_or_none()


    # GET ALL ENROLLMENTS
    async def get_all(
        self,
        skip:int ,
        limit:int,
        status:EnrollmentStatus|None=None,
        trainer_id: int |None=None
    )-> tuple[list[Enrollment],int]:
        '''
        Retrieve enrollments with pagination and optional filters.
        '''

        query = select(Enrollment).options(*self.load_details())
        count_query = select(func.count(Enrollment.enrollment_id))

        if status:
            query = query.where(Enrollment.status == status.value)
            count_query = count_query.where(Enrollment.status == status.value)

        if trainer_id is not None:
            query = query.join(
                Batch,
                Enrollment.batch_id ==  Batch.id
            ).where(Batch.trainer_id == trainer_id)

            count_query = count_query.join(
                Batch,
                Enrollment.batch_id == Batch.id
            ).where(Batch.trainer_id == trainer_id)

        total_result = await self.db.execute(count_query)
        total = total_result.scalar_one()
        query = (
            query
            .order_by(Enrollment.enrollment_id.desc())
            .offset(skip)
            .limit(limit)
        )
        result = await self.db.execute(query)
        enrollments = list(result.scalars().all())
        return enrollments, total


    # to get the enrollments by employee_id
    async def get_by_employee_id(self, employee_id : int, trainer_id :int | None= None)->list[Enrollment]:
        """Retrieve enrollments belonging to an employee."""
        query = (select(Enrollment)
                 .options(*self.load_details())
                 .where(Enrollment.employee_id==employee_id)
        )

        #filter by trainer assigned batch
        if trainer_id is not None:
            query = query.join(
                Batch,
                Enrollment.batch_id == Batch.id
            ).where(Batch.trainer_id == trainer_id)
        query = query.order_by(Enrollment.enrollment_date.desc())
        result=await self.db.execute(query)
        return list(result.scalars().all())


    # to update the status
    async def update(self,enrollment: Enrollment)-> Enrollment:
        """Update an enrollment record and return the updated details."""
        self.db.add(enrollment)
        await self.db.commit()
        await self.db.refresh(enrollment)
        updated_enrollment = await self.get_by_id(enrollment.enrollment_id)
        return updated_enrollment


    # to get enrollment by batch id
    async def get_by_batch_id(
        self, 
        batch_id : int ,
        skip : int,
        limit : int, 
        trainer_id : int | None = None,
        status : EnrollmentStatus | None = None
    )->tuple[list[Enrollment],int]:
        '''
        Retrieve enrollments belonging to a batch with pagination and an optional status filter.
        '''

        query = (select(Enrollment)
                 .options(*self.load_details())
                 .where(Enrollment.batch_id==batch_id)
                )

        count_query = (
            select(func.count(Enrollment.enrollment_id))
            .where(Enrollment.batch_id == batch_id)
        )

        if status is not None:
            query = query.where(Enrollment.status == status.value)
            count_query = count_query.where(Enrollment.status == status.value)

        if trainer_id is not None:
            query = query.join(Batch,Enrollment.batch_id == Batch.id).where(
                Batch.trainer_id == trainer_id
            )

            count_query =count_query.join(
                Batch, 
                Enrollment.batch_id == Batch.id
            ).where(Batch.trainer_id == trainer_id)

        total_result = await self.db.execute(count_query)
        total = total_result.scalar_one()

        query = (
            query
            .order_by(Enrollment.enrollment_date.desc())
            .offset(skip)
            .limit(limit)
        )
        result = await self.db.execute(query)
        enrollments=list(result.scalars().all())
        return enrollments,total

    async def get_batch_with_details(self, batch_id: int) -> Batch | None:
        query = (
            select(Batch)
            .options(
                selectinload(Batch.course),
                selectinload(Batch.trainer),
            )
            .where(Batch.id == batch_id)
        )

        result = await self.db.execute(query)

        return result.scalar_one_or_none()
