# SkillTrack

SkillTrack brings employee training and performance reviews into one place. Employees can follow their learning, trainers can run sessions and review progress, and administrators can manage the people and programs behind it.

## What’s included

- Employee and trainer accounts, profiles, and trainer resume records
- Courses and course materials, training batches, and employee enrollments
- Attendance sessions and records
- Assessments, submitted results, and performance evaluations
- Role-aware authentication, token refresh, and an admin account creation command
- A browser-based frontend for employees, trainers, and administrators

## Project layout

```text
backend/   FastAPI app, database models, API, migrations, and tests
frontend/  HTML pages, stylesheets, and JavaScript for the web interface
```

The API uses FastAPI, SQLAlchemy’s async database support, PostgreSQL, Alembic, and Pydantic. The frontend is plain HTML, CSS, and JavaScript, with Bootstrap loaded by the landing page.

## Requirements

- Python 3.10 or newer
- PostgreSQL

## Run locally

From the repository root, create a virtual environment and install the backend requirements:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
```

Create the backend settings file and update it with your PostgreSQL database details and a JWT secret:

```powershell
Copy-Item backend/.env.example backend/.env
```

Create the configured PostgreSQL database. Then start the API from `backend`:

```powershell
cd backend
alembic upgrade head
python -m app.scripts.create_admin
uvicorn app.main:app --reload
```

The admin command prompts for a username, email, and password. Keep this terminal running. In a second terminal, from the repository root, serve the frontend:

```powershell
python -m http.server 5500 --directory frontend
```

Open the site at [http://localhost:5500](http://localhost:5500). The API docs are available at [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs), with ReDoc at [http://127.0.0.1:8000/redoc](http://127.0.0.1:8000/redoc).

## Configuration

Backend settings are read from `backend/.env` when running the API from the `backend` directory. The example file includes database connection and pool settings, JWT options, and optional email settings. By default, the API allows the local frontend origins on port `5500`. The frontend API base URL is set in `frontend/scripts/config.js`.

## Database migrations

Apply existing migrations from `backend` with `alembic upgrade head`. To create a migration after changing models:

```powershell
alembic revision --autogenerate -m "Describe the change"
```

Review the generated migration before applying it.

## Tests

Run the backend test suite from the `backend` directory with the virtual environment active:

```powershell
python -m pytest
```

The tests are organized by feature, including authentication, employees, courses and batches, enrollments, attendance, assessments, performance, and trainers.
