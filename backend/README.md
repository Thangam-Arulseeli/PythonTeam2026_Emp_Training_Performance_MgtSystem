Project Description
===================
The Employee Training & Performance Management System is an application used to manage employee training programs, trainee details, attendance, assessments, performance evaluations and training reports.
 
The application should provide the following functionalities:
1. Employee/Trainee Management
2. Trainer Management
3. Training Course Management
4. Training Batch Management
5. Training Enrollment
6. Attendance Management
7. Assessment Management
8. Performance Evaluation
9. Authentication and Authorization
 
Technology Stack
==================

| Category | Technologies |
|---|---|
| Programming Language | Python |
| Backend Framework | FastAPI |
| Database | PostgreSQL |
| ORM | SQLAlchemy |
| Database Migrations | Alembic |
| Data Validation | Pydantic |
| Authentication | JWT |
| Password Hashing | Argon2 |
| ASGI Server | Uvicorn |
| Testing | Pytest, Pytest-Asyncio, HTTPX |
| Code Quality | Ruff |

 
Commands for creating the environment/execution:
=================================================

Create a Virtual Environment

> python -m venv .venv
 
Activate it:
 
> .\.venv\Scripts\Activate.ps1
 
You should see:
 
(.venv) PS D:\...\..>
 
Install Dependencies

> python -m pip install -r requirements.txt
 
Database migrations
===================
 
Apply all migrations to the PostgreSQL database configured in `.env`:
Run migrations with the async PostgreSQL driver configured by `DATABASE_URL` settings.

Attendance session ownership is added by the Alembic revision
`alembic/versions/a18c6d0f7b2e_add_attendance_session_owner.py`. Apply it to
existing databases with `alembic upgrade head` before running the updated
application. Existing sessions retain a `NULL` owner and remain manageable by
admins; trainers can manage sessions they create after the update.
 
--Initiates the alembic
> alembic init -t async alembic
 
-- Creates the revision for migration 
>  alembic revision --autogenerate -m "Creating tables"
 
-- Creates the tables in the DB
> alembic upgrade head
 
-- After every change in SQLAlchemy models, create a migration and review the generated file:
> alembic revision --autogenerate -m "Describe the schema change"
 
-- Reflects the changes in the tables in the DB
> alembic upgrade head
 
---------------------------------------
 
-- Creates admin user initially for the application
> python -m app.scripts.create_admin
 
 
-- Runs our applicatin
> uvicorn app.main:app --reload
 
 
-- Open the browser for executing our application in Swagger
http://127.0.0.1:8000/docs 
-- Run each and every API end-points in Swagger
 
-- Open the browser for ReDoc [API Documentation]
http://127.0.0.1:8000/redoc  

Running the frontend
====================

With the backend running and its PostgreSQL database configured, open a second
terminal from the repository root and serve the frontend:

```powershell
python -m http.server 5500 --directory frontend
```

Open `http://localhost:5500`. The backend's `CORS_ALLOWED_ORIGINS` setting
defaults to `http://localhost:5500` and `http://127.0.0.1:5500`; provide a
JSON array in the backend `.env` file to change the allowed origins.


Testing
=====================

The project uses Pytest for unit, integration, and API testing.

-- Run All Tests

```bash
python -m pytest
```

-- Run Tests with Verbose Output

```bash
python -m pytest -v
```

-- Run a Specific Test Module

```bash
python -m pytest tests/authentication/
```

-- Run Tests with Detailed Output

```bash
python -m pytest -v -s
```

Code Quality and Formatting – Ruff
===================================

**Ruff** is a fast Python linter and formatter used to maintain code quality, consistency, and readability.

It helps identify common coding mistakes, unused imports, style violations, and formatting inconsistencies.

-- Install Ruff

```bash
python -m pip install ruff
```

-- Check Code for Linting Issues

```bash
ruff check .
```

-- Automatically Fix Linting Issues

```bash
ruff check . --fix
```

-- Format Python Files

```bash
ruff format .
```

-- Check Formatting Without Making Changes

```bash
ruff format --check .
```

-- Recommended Ruff Workflow

Run the following commands before committing code:

```bash
ruff check .
ruff format --check .
python -m pytest
```

If linting or formatting issues are found, use:

```bash
ruff check . --fix
ruff format .
```
