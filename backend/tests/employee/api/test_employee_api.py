from collections.abc import Mapping

import pytest
from httpx import AsyncClient

from app.models import EmployeeData

pytestmark = pytest.mark.api
BASE = "/api/employees"


@pytest.mark.asyncio
async def test_create_success(
    client: AsyncClient,
    sample_employee_data: Mapping[str, str | None],
) -> None:
    r = await client.post(
        BASE + "/", json={**sample_employee_data, "full_name": " monisha Raj ", "department": " IT "}
    )
    assert r.status_code == 201, r.text
    assert r.json()["email"] == sample_employee_data["email"]
    assert r.json()["role"] == "employee"
    assert r.json()["full_name"] == "Monisha Raj"
    assert r.json()["department"] == "it"
    search = await client.get(BASE + "/search", params={"name": "MONISHA", "department": "IT"})
    assert search.status_code == 200, search.text
    assert search.json()["employee_id"] == r.json()["employee_id"]


@pytest.mark.asyncio
async def test_create_duplicate_rejected(
    client: AsyncClient,
    sample_employee_data: Mapping[str, str | None],
) -> None:
    assert (await client.post(BASE + "/", json=sample_employee_data)).status_code == 201
    r = await client.post(BASE + "/", json=sample_employee_data)
    assert r.status_code == 409, r.text


@pytest.mark.asyncio
async def test_list_active_success(client: AsyncClient, sample_employee: EmployeeData) -> None:
    r = await client.get(BASE + "/", params={"skip": 0, "limit": 10})
    assert r.status_code == 200
    page = r.json()
    assert page["skip"] == 0
    assert page["limit"] == 10
    assert page["total"] >= len(page["items"])
    assert sample_employee.employee_id in [x["employee_id"] for x in page["items"]]

@pytest.mark.asyncio
async def test_list_inactive_success(client: AsyncClient, sample_employee: EmployeeData) -> None:
    assert (await client.delete(f"{BASE}/{sample_employee.employee_id}")).status_code == 200
    r = await client.get(BASE + "/inactive_employee")
    assert r.status_code == 200
    page = r.json()
    assert page["skip"] == 0
    assert page["limit"] == 10
    assert page["total"] >= len(page["items"])
    assert sample_employee.employee_id in [x["employee_id"] for x in page["items"]]

@pytest.mark.asyncio
async def test_employee_query_parameters_in_openapi(client: AsyncClient) -> None:
    paths = (await client.get("/openapi.json")).json()["paths"]
    for path in (BASE + "/", BASE + "/inactive_employee"):
        assert {param["name"] for param in paths[path]["get"]["parameters"]} == {
            "skip", "limit"
        }
    assert {param["name"] for param in paths[BASE + "/search"]["get"]["parameters"]} == {
        "employee_id", "name", "department", "email"
    }


@pytest.mark.asyncio
async def test_get_employee_search(client: AsyncClient, sample_employee: EmployeeData) -> None:
    url = BASE + "/search"
    assert (await client.get(url)).status_code == 422
    assert (await client.get(url, params={"name": "   "})).status_code == 422

    filters = {"name": sample_employee.full_name.swapcase(), "email": sample_employee.email}
    r = await client.get(url, params=filters)
    assert r.status_code == 200, r.text
    assert r.json()["employee_id"] == sample_employee.employee_id

    r = await client.get(url, params={"employee_id": sample_employee.employee_id})
    assert r.status_code == 200, r.text
    assert r.json()["employee_id"] == sample_employee.employee_id

    filters["employee_id"] = str(sample_employee.employee_id + 1)
    r = await client.get(url, params=filters)
    assert r.status_code == 404, r.text

    r = await client.post(
        BASE + "/",
        json={
            "full_name": sample_employee.full_name,
            "department": sample_employee.department,
            "email": f"second-{sample_employee.email}",
            "joining_date": "2024-06-01"
        },
    )
    assert r.status_code == 201, r.text
    second_id = r.json()["employee_id"]
    r = await client.get(url, params={"name": sample_employee.full_name})
    assert r.status_code == 200, r.text
    assert [employee["employee_id"] for employee in r.json()] == [
        sample_employee.employee_id,
        second_id,
    ]


@pytest.mark.asyncio
async def test_legacy_employee_get_removed(client: AsyncClient, sample_employee: EmployeeData) -> None:
    r = await client.get(f"{BASE}/{sample_employee.employee_id}")
    assert r.status_code == 405

@pytest.mark.asyncio
async def test_get_employee_missing(client: AsyncClient) -> None:
    assert (await client.get(BASE + "/search", params={"employee_id": 999999999})).status_code == 404


@pytest.mark.asyncio
async def test_patch_employee_success(client: AsyncClient, sample_employee: EmployeeData) -> None:
    r = await client.patch(
        f"{BASE}/{sample_employee.employee_id}",
        json={"full_name": "updated Name", "department": "HR"},
    )
    assert r.status_code == 200, r.text
    assert r.json()["full_name"] == "Updated Name"
    assert r.json()["department"] == "hr"


@pytest.mark.asyncio
async def test_patch_employee_invalid(client: AsyncClient, sample_employee: EmployeeData) -> None:
    r = await client.patch(f"{BASE}/{sample_employee.employee_id}", json={"role": "admin"})
    assert r.status_code == 422


@pytest.mark.asyncio
async def test_delete_employee_success(client: AsyncClient, sample_employee: EmployeeData) -> None:
    r = await client.delete(f"{BASE}/{sample_employee.employee_id}")
    assert r.status_code == 200, r.text
    assert r.json()["employee_id"] == sample_employee.employee_id
    lookup = await client.get(BASE + "/search", params={"employee_id": sample_employee.employee_id})
    assert lookup.status_code == 404




@pytest.mark.asyncio
async def test_reactivate_employee_success(
    client: AsyncClient,
    sample_employee: EmployeeData,
) -> None:
    eid = sample_employee.employee_id
    assert (await client.delete(f"{BASE}/{eid}")).status_code == 200
    r = await client.put(f"{BASE}/{eid}/reactivate")
    assert r.status_code == 200, r.text
    assert r.json()["is_active"] is True


