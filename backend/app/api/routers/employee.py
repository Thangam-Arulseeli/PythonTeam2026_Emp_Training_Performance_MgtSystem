"""
Employee Management API Router.
"""

from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    Path,
    Query,
    UploadFile,
    status,
)

from app.api.dependencies.auth import (
    require_roles,
)
from app.api.dependencies.employee import (
    EmployeeDocumentServiceDep,
    EmployeeServiceDep,
)
from app.schemas.employee import (
    EmployeeCreate,
    EmployeeListResponse,
    EmployeeResponse,
    EmployeeSearch,
    EmployeeUpdate,
)
from app.schemas.employee_document import (
    EmployeeDocumentResponse,
    EmployeeDocumentsListResponse,
)

# Group employee endpoints under the Employee Management API.
router = APIRouter(
    prefix="/api/employees",
    tags=["Employee Management"],
)


# CREATE EMPLOYEE
@router.post(
    "/",
    response_model=EmployeeResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("admin"))],
)
async def create_employee(
    data: EmployeeCreate,
    service: EmployeeServiceDep,
) -> EmployeeResponse:
    """Router that alllows only the admin to create a new employee"""

    return await service.create_employee(data)


# DISPLAY ALL ACTIVE EMPLOYEES
@router.get(
    "/",
    response_model=EmployeeListResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(require_roles("admin", "employee"))],
)
async def get_all_employees(
    service: EmployeeServiceDep,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=10, ge=1, le=100),
) -> EmployeeListResponse:
    """Return a page of active employees."""

    return EmployeeListResponse(
        items=await service.get_all_employees(skip=skip, limit=limit),
        total=await service.count_employees(is_active=True),
        skip=skip,
        limit=limit,
    )


# DISPLAY ALL INACTIVE EMPLOYEES
@router.get(
    "/inactive_employee",
    response_model=EmployeeListResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(require_roles("admin"))],
)
async def get_all_employees_inactive(
    service: EmployeeServiceDep,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=10, ge=1, le=100),
) -> EmployeeListResponse:
    """Return a page of inactive employees."""

    return EmployeeListResponse(
        items=await service.get_all_employees_inactive(skip=skip, limit=limit),
        total=await service.count_employees(is_active=False),
        skip=skip,
        limit=limit,
    )


@router.get(
    "/search",
    response_model=EmployeeResponse | list[EmployeeResponse],
    summary="Get Employee",
    dependencies=[Depends(require_roles("admin", "employee"))],
)
async def get_employee(
    service: EmployeeServiceDep,
    search: Annotated[EmployeeSearch, Query()],
) -> EmployeeResponse | list[EmployeeResponse]:
    """Find active employees matching all supplied filters. Provide at least one filter."""

    return await service.get_employee(search)


# UPDATE EMPLOYEE DETAILS USING PATCH
@router.patch(
    "/{employee_id}",
    response_model=EmployeeResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(require_roles("admin"))],
)
async def update_employee(
    data: EmployeeUpdate,
    service: EmployeeServiceDep,
    employee_id: int = Path(gt=0),
) -> EmployeeResponse:
    """Router that allows only the admin to change the employee personal details"""

    return await service.update_employee(
        employee_id=employee_id,
        data=data,
    )


# SOFT DELETE EMPLOYEE - MAKE EMPLOYEE INACTIVE
@router.delete(
    "/{employee_id}",
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(require_roles("admin"))],
)
async def delete_employee(
    service: EmployeeServiceDep,
    employee_id: int = Path(gt=0),
) -> dict[str, str | int]:
    """Allow admins to soft-delete an employee by marking them inactive.

    If the employee is also registered as a user, the corresponding
    user account is deactivated to prevent the inactive employee
    from logging in or accessing protected APIs

    """

    return await service.delete_employee(employee_id)


# UPDATE THE INACTIVE EMPLOYEE TO ACTIVE EMPLOYEE
@router.put(
    "/{employee_id}/reactivate",
    response_model=EmployeeResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(require_roles("admin"))],
)
async def reactivate_employee(
    service: EmployeeServiceDep,
    employee_id: int = Path(gt=0),
) -> EmployeeResponse:
    """Allows only the admin to update the inactive employee to active employee"""

    return await service.reactivate_employee(employee_id)


# UPLOAD THE RESUME , PROFILE PIC OR BOTH
@router.post(
    "/{employee_id}/documents",
    response_model=list[EmployeeDocumentResponse],
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("admin"))],
)
async def upload_employee_documents(
    service: EmployeeDocumentServiceDep,
    profile_picture: Annotated[UploadFile | None, File()] = None,
    resume: Annotated[UploadFile | None, File()] = None,
    employee_id: int = Path(gt=0),
) -> list[EmployeeDocumentResponse]:
    """Allows only the admin to upload either profile pic or the resume or both"""

    return await service.upload_documents(
        employee_id=employee_id,
        profile_picture=profile_picture,
        resume=resume,
    )


# GET THE UPLOADED FILES USING EMPLOYEE ID
@router.get(
    "/{employee_id}/documents",
    response_model=EmployeeDocumentsListResponse,
    status_code=status.HTTP_200_OK,
    dependencies=[Depends(require_roles("admin", "employee"))],
)
async def get_employee_documents(
    service: EmployeeDocumentServiceDep,
    employee_id: int = Path(gt=0),
) -> EmployeeDocumentsListResponse:
    """
    Retrieve the uploaded documents of an employee.

    employee exists and has uploaded documents : return  file paths.
    employee exists but has no uploaded documents: return a message that none are
    available.
    employee does not exist or is inactive : raise EmployeeNotFoundException.

    """
    documents = await service.get_documents(employee_id)

    if not documents:
        return {
            "message": "Employee exists but no documents uploaded",
            "employee_id": employee_id,
            "documents": [],
        }

    return {
        "message": "Employee documents retrieved successfully",
        "employee_id": employee_id,
        "documents": [
            EmployeeDocumentResponse.model_validate(doc) for doc in documents
        ],
    }
