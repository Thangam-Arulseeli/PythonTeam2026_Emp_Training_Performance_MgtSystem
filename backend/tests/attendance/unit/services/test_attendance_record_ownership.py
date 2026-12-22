from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from app.core import AttendanceSessionStatus, AttendanceStatus
from app.exceptions import NotAuthorizedException
from app.schemas import AttendanceRecordCreate
from app.services.implementations.attendance_record_service import (
    AttendanceRecordService,
)


def make_user(user_id=1, role="trainer"):
    return SimpleNamespace(user_id=user_id, role=role, email=f"{role}@test.com")


def make_session(owner_id=1):
    return SimpleNamespace(
        id=10,
        batch_id=20,
        status=AttendanceSessionStatus.SCHEDULED,
        created_by_user_id=owner_id,
        batch=SimpleNamespace(trainer_id=30),
    )


@pytest.fixture
def record_dependencies():
    db = AsyncMock()
    repository = AsyncMock()
    session_repository = AsyncMock()
    trainer_repository = AsyncMock()
    enrollment_repository = AsyncMock()
    employee_repository = AsyncMock()
    service = AttendanceRecordService(
        db,
        repository,
        session_repository,
        trainer_repository,
        enrollment_repository,
        employee_repository,
    )
    return SimpleNamespace(
        service=service,
        db=db,
        repository=repository,
        session_repository=session_repository,
        trainer_repository=trainer_repository,
        enrollment_repository=enrollment_repository,
    )


@pytest.mark.asyncio
async def test_trainer_can_mark_attendance_for_owned_session(record_dependencies):
    deps = record_dependencies
    deps.session_repository.get_by_id.return_value = make_session(owner_id=1)
    deps.enrollment_repository.get_by_id.return_value = SimpleNamespace(batch_id=20)
    deps.trainer_repository.get_trainer_by_email.return_value = SimpleNamespace(
        trainer_id=30
    )
    deps.repository.create.return_value = SimpleNamespace(id=4)

    result = await deps.service.create_record(
        AttendanceRecordCreate(
            session_id=10, enrollment_id=50, status=AttendanceStatus.PRESENT
        ),
        make_user(1),
    )

    assert result.id == 4
    deps.repository.create.assert_awaited_once()


@pytest.mark.asyncio
async def test_trainer_cannot_mark_another_trainers_session(record_dependencies):
    deps = record_dependencies
    deps.session_repository.get_by_id.return_value = make_session(owner_id=99)
    deps.enrollment_repository.get_by_id.return_value = SimpleNamespace(batch_id=20)

    with pytest.raises(NotAuthorizedException, match="sessions they created"):
        await deps.service.create_record(
            AttendanceRecordCreate(
                session_id=10, enrollment_id=50, status=AttendanceStatus.PRESENT
            ),
            make_user(1),
        )

    deps.repository.create.assert_not_awaited()


@pytest.mark.asyncio
async def test_admin_can_mark_any_session(record_dependencies):
    deps = record_dependencies
    deps.session_repository.get_by_id.return_value = make_session(owner_id=99)
    deps.enrollment_repository.get_by_id.return_value = SimpleNamespace(batch_id=20)
    deps.repository.create.return_value = SimpleNamespace(id=4)

    result = await deps.service.create_record(
        AttendanceRecordCreate(
            session_id=10, enrollment_id=50, status=AttendanceStatus.PRESENT
        ),
        make_user(user_id=7, role="admin"),
    )

    assert result.id == 4
    deps.repository.create.assert_awaited_once()


@pytest.mark.asyncio
async def test_trainer_cannot_update_another_trainers_session(record_dependencies):
    deps = record_dependencies
    deps.repository.get_by_id.return_value = SimpleNamespace(
        id=4,
        status=AttendanceStatus.PRESENT,
        session=make_session(owner_id=99),
    )

    with pytest.raises(NotAuthorizedException, match="sessions they created"):
        await deps.service.update_record_status(4, AttendanceStatus.PRESENT, make_user(1))

    deps.repository.update_status.assert_not_awaited()


@pytest.mark.asyncio
async def test_admin_can_update_attendance_after_session_finalization(record_dependencies):
    deps = record_dependencies
    finalized_session = make_session(owner_id=99)
    finalized_session.status = AttendanceSessionStatus.COMPLETED
    deps.repository.get_by_id.return_value = SimpleNamespace(
        id=4,
        status=AttendanceStatus.PRESENT,
        session=finalized_session,
    )
    deps.repository.update_status.return_value = SimpleNamespace(
        id=4, status=AttendanceStatus.ABSENT
    )
    admin = SimpleNamespace(user_id=7, role="admin", email="admin@test.com")

    result = await deps.service.update_record_status(4, AttendanceStatus.ABSENT, admin)

    assert result.status == AttendanceStatus.ABSENT
    deps.repository.update_status.assert_awaited_once()
    deps.db.commit.assert_awaited_once()
