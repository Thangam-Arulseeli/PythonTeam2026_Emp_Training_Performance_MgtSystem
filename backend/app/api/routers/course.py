from fastapi import APIRouter, Depends, Query, status

from app.api.dependencies.auth import get_current_user, require_roles
from app.api.dependencies.course_dependencies import get_course_service
from app.schemas.courseSchema import (
    CourseCreate,
    CourseListResponse,
    CourseResponse,
    CourseUpdate,
)
from app.services.interfaces.course_service import CourseService

router = APIRouter(
    prefix="/api/courses",
    tags=["Courses"],
)


@router.post(
    "/",
    response_model=CourseResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new course",
)
async def create_course(
    payload: CourseCreate,
    current_user=Depends(require_roles("admin")),
    service: CourseService = Depends(get_course_service),
) -> CourseResponse:
    """Create a course; access is restricted to administrators.

    Provide the duration as a positive integer `duration_value` and a
    `duration_unit` chosen from `hours`, `days`, `weeks`, `months`, or `years`.
    For example, two weeks is `{"duration_value": 2, "duration_unit": "weeks"}`.

    """
    return await service.create_course(payload)


@router.get(
    "/",
    response_model=CourseListResponse,
    summary="Get paginated list of courses",
)
async def list_courses(
    skip: int = Query(0, ge=0, description="Number of courses to skip"),
    limit: int = Query(10, ge=1, le=100, description="Maximum courses to return"),
    search: str | None = Query(
        None, description="Search term for course name or description"
    ),
    current_user=Depends(get_current_user),
    service: CourseService = Depends(get_course_service),
) -> CourseListResponse:
    """Return courses after skipping the requested number, optionally filtered."""
    return await service.list_courses(skip=skip, limit=limit, search=search)


@router.get(
    "/{course_id}",
    response_model=CourseResponse,
    summary="Get a course by ID",
)
async def get_course(
    course_id: int,
    current_user=Depends(get_current_user),
    service: CourseService = Depends(get_course_service),
) -> CourseResponse:
    """Return the course with the requested identifier."""
    return await service.get_course(course_id)


@router.put(
    "/{course_id}",
    response_model=CourseResponse,
    summary="Update a course",
)
async def update_course(
    course_id: int,
    payload: CourseUpdate,
    current_user=Depends(require_roles("admin")),
    service: CourseService = Depends(get_course_service),
) -> CourseResponse:
    """Update the supplied course fields; access is restricted to administrators."""
    return await service.update_course(course_id, payload)


@router.delete(
    "/{course_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a course",
)
async def delete_course(
    course_id: int,
    current_user=Depends(require_roles("admin")),
    service: CourseService = Depends(get_course_service),
) -> None:
    """Delete a course that has no associated batches; admin access is required."""
    await service.delete_course(course_id)
