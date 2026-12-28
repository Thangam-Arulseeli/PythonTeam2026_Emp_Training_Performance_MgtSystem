from datetime import date

from fastapi import APIRouter, Depends, Query, status,HTTPException

from app.api.dependencies.auth import get_current_user, require_roles
from app.api.dependencies.batch_dependencies import get_batch_service
from app.models.user import User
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

from app.core.enums import EnrollmentStatus
from app.api.dependencies.employee import get_employee_repository
from app.api.dependencies.enrollment_dependencies import get_enrollment_service

from app.repositories.interfaces.employee_repository_interface import (
    EmployeeRepositoryInterface,
)
from app.services.interfaces.enrollment_service import (
    EnrollmentServiceInterface,
)

router = APIRouter(
    prefix="/api/batches",
    tags=["Batches"],
)


@router.post(
    "/",
    response_model=BatchResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new batch",
)
async def create_batch(
    payload: BatchCreate,
    current_user: User = Depends(require_roles("admin")),
    service: BatchService = Depends(get_batch_service),
) -> BatchResponse:
    """Create a batch after validating its course and trainer; admin only."""
    return await service.create_batch(payload)


@router.get(
    "/",
    response_model=BatchListResponse,
    summary="Get paginated list of all batches",
)
async def list_batches(
    skip: int = Query(0, ge=0, description="Number of batches to skip"),
    limit: int = Query(10, ge=1, le=100, description="Maximum batches to return"),
    status: BatchStatus | None = Query(None, description="Filter batches by status"),
    is_active: bool = Query(True, description="Filter batches by active state"),
    start_date: date | None = Query(
        None,
        description=(
            "Inclusive lower bound for the batch start date. "
            "Use YYYY-MM-DD format, for example 2026-11-20."
        ),
        examples=["2026-11-20"],
    ),
    end_date: date | None = Query(
        None,
        description=(
            "Inclusive upper bound for the batch start date. "
            "Use YYYY-MM-DD format, for example 2026-11-21."
        ),
        examples=["2026-11-21"],
    ),
    current_user: User = Depends(get_current_user),
    service: BatchService = Depends(get_batch_service),
) -> BatchListResponse:
    """Return batches after skipping the requested number, with optional filters."""
    return await service.list_batches(
        skip=skip,
        limit=limit,
        status=status,
        is_active=is_active,
        start_date=start_date,
        end_date=end_date,
    )


@router.get(
    "/course/{course_id}",
    response_model=BatchListResponse,
    summary="Get all batches for a specific course",
)
async def get_batches_by_course(
    course_id: int,
    current_user: User = Depends(get_current_user),
    service: BatchService = Depends(get_batch_service),
) -> BatchListResponse:
    """Return all batches assigned to the requested course."""
    return await service.get_batches_by_course(course_id)


@router.get(
    "/trainer/{trainer_id}",
    response_model=BatchListResponse,
    summary="Get all batches assigned to a trainer",
)
async def get_batches_by_trainer(
    trainer_id: int,
    current_user: User = Depends(require_roles("admin", "trainer")),
    service: BatchService = Depends(get_batch_service),
) -> BatchListResponse:
    """Return batches assigned to a trainer; admins and trainers may access it."""
    return await service.get_batches_by_trainer(trainer_id)




@router.get(
    "/my-enrolled",
    response_model=list[BatchResponse],
    summary="Get batches enrolled by the logged-in employee",
)
async def get_my_enrolled_batches(
    current_user: User = Depends(require_roles("employee")),
    employee_repo: EmployeeRepositoryInterface = Depends(get_employee_repository),
    enrollment_service: EnrollmentServiceInterface = Depends(get_enrollment_service),
    batch_service: BatchService = Depends(get_batch_service),
) -> list[BatchResponse]:
    """Return only batches belonging to the logged-in employee's enrollments."""
    employee = await employee_repo.get_employee_by_email(current_user.email)

    if employee is None or not employee.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active employee not found",
            
        )

    enrollments = await enrollment_service.get_enrollments_by_employee(
        employee_id=employee.employee_id,
        current_user=current_user,
    )

    # exclude cancelled enrollments and avoid duplicate batch IDs
    batch_ids = {
        enrollment.batch.id
        for enrollment in enrollments
        if enrollment.status != EnrollmentStatus.CANCELLED
    }

    # get the complete batch details
    batches = []

    for batch_id in sorted(batch_ids):
        batch = await batch_service.get_batch(batch_id)
        batches.append(batch)

    return batches


@router.get(
    "/{batch_id}",
    response_model=BatchResponse,
    summary="Get a batch by ID",
)
async def get_batch(
    batch_id: int,
    current_user: User = Depends(get_current_user),
    service: BatchService = Depends(get_batch_service),
) -> BatchResponse:
    """Return the batch with the requested identifier."""
    return await service.get_batch(batch_id)


@router.patch(
    "/{batch_id}/activate",
    response_model=BatchResponse,
    summary="Reactivate a batch",
)
async def activate_batch(
    batch_id: int,
    current_user: User = Depends(require_roles("admin")),
    service: BatchService = Depends(get_batch_service),
) -> BatchResponse:
    """Reactivate a soft-deleted batch; access is restricted to administrators."""
    return await service.activate_batch(batch_id)


@router.patch(
    "/{batch_id}/status",
    response_model=BatchResponse,
    summary="Update a batch status",
)
async def update_batch_status(
    batch_id: int,
    payload: BatchStatusUpdate,
    current_user: User = Depends(require_roles("admin")),
    service: BatchService = Depends(get_batch_service),
) -> BatchResponse:
    """Set a batch to Completed or Not Completed; admin access is required."""
    return await service.update_batch_status(batch_id, payload)


@router.put(
    "/{batch_id}",
    response_model=BatchResponse,
    summary="Update a batch",
)
async def update_batch(
    batch_id: int,
    payload: BatchUpdate,
    current_user: User = Depends(require_roles("admin")),
    service: BatchService = Depends(get_batch_service),
) -> BatchResponse:
    """Update the supplied batch fields; access is restricted to administrators."""
    return await service.update_batch(batch_id, payload)


@router.patch(
    "/{batch_id}/end-date",
    response_model=BatchResponse,
    summary="Change a batch end date with a remark",
)
async def update_batch_end_date(
    batch_id: int,
    payload: BatchEndDateUpdate,
    current_user: User = Depends(require_roles("admin")),
    service: BatchService = Depends(get_batch_service),
) -> BatchResponse:
    """Change the end date with a required remark; admin access is required."""
    return await service.update_batch_end_date(batch_id, payload)


@router.delete(
    "/{batch_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Soft-delete a batch",
)
async def delete_batch(
    batch_id: int,
    current_user: User = Depends(require_roles("admin")),
    service: BatchService = Depends(get_batch_service),
) -> None:
    """Soft-delete the requested batch; admin access is required."""
    await service.delete_batch(batch_id)
