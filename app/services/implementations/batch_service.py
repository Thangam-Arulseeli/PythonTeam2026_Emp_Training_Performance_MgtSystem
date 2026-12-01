from datetime import date, timedelta

from app.exceptions import (
    NotFoundException,
    UnprocessableEntityException,
)
from app.models.batch import Batch
from app.repositories.interfaces.batch_interface import BatchInterface
from app.repositories.interfaces.course_interface import CourseInterface
from app.schemas.batchSchema import (
    BatchCreate,
    BatchEndDateUpdate,
    BatchListResponse,
    BatchResponse,
    BatchStatus,
    BatchStatusUpdate,
    BatchUpdate,
)
from app.services.interfaces.batch_service import BatchService
from app.utils.duration import DurationUnit, duration_to_standard_units
from app.utils.logger import logger


class BatchServiceImpl(BatchService):
    def __init__(
        self,
        batch_repo: BatchInterface,
        course_repo: CourseInterface,
    ) -> None:
        """Create the batch service with batch and course persistence interfaces."""
        self.batch_repo = batch_repo
        self.course_repo = course_repo

    async def get_batch_or_404(self, batch_id: int) -> Batch:
        """Load a batch by ID or raise a not-found error."""
        batch = await self.batch_repo.get_by_id(batch_id)

        if not batch:
            logger.warning("Batch not found: batch_id=%s", batch_id)
            raise NotFoundException("Batch not found")

        return batch

    async def validate_relations(
        self, course_id: int | None = None, trainer_id: int | None = None
    ) -> None:
        """Confirm each supplied course and trainer ID refers to an existing record."""
        if course_id is not None and not await self.course_repo.get_by_id(course_id):
            logger.warning(
                "Relation validation failed: Course not found id=%s", course_id
            )
            raise NotFoundException("Course not found")

        if trainer_id is not None and not await self.batch_repo.trainer_exists(
            trainer_id
        ):
            logger.warning(
                "Relation validation failed: Trainer not found id=%s", trainer_id
            )
            raise NotFoundException("Trainer not found")

    @staticmethod
    def validate_dates(start_date: date, end_date: date) -> None:
        """Require the batch end date to be on or after its start date."""
        if end_date < start_date:
            raise UnprocessableEntityException(
                "End date must be on or after start date"
            )

    @staticmethod
    def calculate_end_date(
        start_date: date, duration_value: int, duration_unit: str
    ) -> date:
        """Calculate a date-only end date from the course's stated duration."""
        duration_hours = duration_to_standard_units(
            duration_value, DurationUnit(duration_unit)
        )
        duration_days = duration_hours // 24
        return start_date + timedelta(days=duration_days)

    @staticmethod
    def format_batch_list(
        batches: list[Batch],
        total: int | None = None,
        page: int = 1,
        size: int | None = None,
    ) -> BatchListResponse:
        """Convert batch records into the paginated API response shape."""
        count = total if total is not None else len(batches)
        page_size = size if size is not None else max(len(batches), 1)
        return BatchListResponse(
            items=[BatchResponse.model_validate(batch) for batch in batches],
            total=count,
            page=page,
            size=page_size,
        )

    async def list_batches(
        self,
        skip: int = 0,
        limit: int = 10,
        status: BatchStatus | None = None,
        is_active: bool = True,
        start_date: date | None = None,
        end_date: date | None = None,
    ) -> BatchListResponse:
        """Fetch a batch page filtered by dates, completion status, and active state."""
        if (start_date is None) != (end_date is None):
            raise UnprocessableEntityException(
                "Both start_date and end_date must be provided together"
            )
        if start_date is not None and end_date is not None:
            self.validate_dates(start_date, end_date)
            today = date.today()
            if start_date > today or end_date > today:
                raise UnprocessableEntityException(
                    "Search start_date and end_date cannot be after today"
                )

        skip = max(0, skip)
        limit = max(1, limit)
        if start_date is None and end_date is None:
            items, total = await self.batch_repo.get_all(
                skip, limit, status, is_active
            )
        else:
            items, total = await self.batch_repo.get_all(
                skip, limit, status, is_active, start_date, end_date
            )
        page = skip // limit + 1
        return self.format_batch_list(items, total=total, page=page, size=limit)

    async def create_batch(self, payload: BatchCreate) -> BatchResponse:
        """Validate relationships and dates, then create and return a batch."""
        course = await self.course_repo.get_by_id(payload.course_id)
        if course is None:
            logger.warning(
                "Relation validation failed: Course not found id=%s", payload.course_id
            )
            raise NotFoundException("Course not found")
        await self.validate_relations(trainer_id=payload.trainer_id)

        end_date = self.calculate_end_date(
            payload.start_date, course.duration_value, course.duration_unit
        )

        batch_data = payload.model_dump()
        batch_data["end_date"] = end_date
        batch = await self.batch_repo.create(batch_data)
        logger.info(
            "Batch created successfully: id=%s, name='%s'", batch.id, batch.batch_name
        )
        return BatchResponse.model_validate(batch)

    async def get_batch(self, batch_id: int) -> BatchResponse:
        """Return the requested batch or raise a not-found error."""
        batch = await self.get_batch_or_404(batch_id)
        return BatchResponse.model_validate(batch)

    async def update_batch(self, batch_id: int, payload: BatchUpdate) -> BatchResponse:
        """Validate supplied fields and relationships before updating a batch."""
        batch = await self.get_batch_or_404(batch_id)

        data = payload.model_dump(exclude_unset=True)

        if not data:
            raise UnprocessableEntityException("No fields provided for update")

        for field in ("batch_name", "course_id", "trainer_id"):
            if field in data and data[field] is None:
                raise UnprocessableEntityException(f"{field} cannot be null")

        await self.validate_relations(
            data.get("course_id"),
            data.get("trainer_id"),
        )

        updated_batch = await self.batch_repo.update(batch, data)
        logger.info("Batch updated successfully: id=%s", batch_id)
        return BatchResponse.model_validate(updated_batch)

    async def update_batch_end_date(
        self, batch_id: int, payload: BatchEndDateUpdate
    ) -> BatchResponse:
        """Change a batch end date and save the required reason for the change."""
        batch = await self.get_batch_or_404(batch_id)
        self.validate_dates(batch.start_date, payload.end_date)
        updated_batch = await self.batch_repo.update(
            batch,
            {"end_date": payload.end_date, "end_date_remark": payload.remark},
        )
        logger.info("Batch end date updated: id=%s", batch_id)
        return BatchResponse.model_validate(updated_batch)

    async def update_batch_status(
        self, batch_id: int, payload: BatchStatusUpdate
    ) -> BatchResponse:
        """Update a batch's validated status or raise a not-found error."""
        batch = await self.get_batch_or_404(batch_id)
        updated_batch = await self.batch_repo.update_status(batch, payload.status)
        logger.info("Batch status updated: id=%s, status=%s", batch_id, payload.status)
        return BatchResponse.model_validate(updated_batch)

    async def delete_batch(self, batch_id: int) -> None:
        """Soft-delete a batch by marking it inactive."""
        batch = await self.get_batch_or_404(batch_id)
        await self.batch_repo.set_active(batch, False)
        logger.info("Batch soft-deleted: id=%s", batch_id)

    async def activate_batch(self, batch_id: int) -> BatchResponse:
        """Reactivate a previously soft-deleted batch."""
        batch = await self.get_batch_or_404(batch_id)
        activated = await self.batch_repo.set_active(batch, True)
        logger.info("Batch activated: id=%s", batch_id)
        return BatchResponse.model_validate(activated)

    async def get_batches_by_course(self, course_id: int) -> BatchListResponse:
        """Return batches for an existing course."""
        if not await self.course_repo.get_by_id(course_id):
            logger.warning(
                "get_batches_by_course failed: Course not found id=%s", course_id
            )
            raise NotFoundException("Course not found")

        batches = await self.batch_repo.get_by_course(course_id)
        return self.format_batch_list(batches)

    async def get_batches_by_trainer(self, trainer_id: int) -> BatchListResponse:
        """Return batches for an existing trainer."""
        if not await self.batch_repo.trainer_exists(trainer_id):
            logger.warning(
                "get_batches_by_trainer failed: Trainer not found id=%s", trainer_id
            )
            raise NotFoundException("Trainer not found")

        batches = await self.batch_repo.get_by_trainer(trainer_id)
        return self.format_batch_list(batches)
