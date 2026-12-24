# SkillTrack — Employee Training and Performance Management System

SkillTrack is a web application for managing employee training from start to finish: registering people, running courses in batches, tracking attendance, conducting assessments and evaluating performance.

## Contents

- [Why this project](#why-this-project)
- [Roles and permissions](#roles-and-permissions)
- [Getting access](#getting-access)
- [How the system is used](#how-the-system-is-used)
- [Features and business rules](#features-and-business-rules)
- [Technology stack](#technology-stack)
- [Folder structure](#folder-structure)
- [Setup and run](#setup-and-run)
- [Configuration](#configuration)
- [API overview](#api-overview)
- [Database migrations](#database-migrations)
- [Testing](#testing)
- [Troubleshooting](#troubleshooting)
- [Security notes](#security-notes)
- [Limitations and future work](#limitations-and-future-work)
- [Team](#team)

## Why this project

### The problem

Training records are often scattered across spreadsheets, emails and paper sheets. That makes it hard to know who is enrolled in what, who attended, how they scored and whether they actually improved.

### The solution

SkillTrack keeps these records in one place and gives each person a dashboard for their role:

- Administrators organise people, courses and batches.
- Trainers run sessions, mark attendance, assess and evaluate.
- Employees follow their training, submit assessments and see their results.

The final score, grade and certification status are calculated from recorded assessments, attendance and the trainer's ratings.

## Roles and permissions

| Task | Admin | Trainer | Employee |
|---|:---:|:---:|:---:|
| Add, update and deactivate employees and trainers | ✅ | ❌ | ❌ |
| Create and manage courses and batches | ✅ | ❌ | ❌ |
| Upload course material | ✅ | ✅ | ❌ |
| Enroll employees and update enrollment status | ✅ | ✅ (own batches) | ❌ |
| Create attendance sessions and mark attendance | ✅ | ✅ (own sessions) | ❌ |
| Create, assign and grade assessments | ✅ | ✅ | ❌ |
| Submit assessments | ✅ (override) | ✅ (override) | ✅ |
| Evaluate performance | ✅ | ✅ | ❌ |
| View own attendance, results and performance | — | — | ✅ |

## Getting access


1. **Admin account:** created with a command (see [Setup and run](#setup-and-run)). Admins cannot register through the website.
2. **Add the person:** the admin logs in and adds an employee or trainer, including their email address.
3. **Register:** the person clicks **Register**, uses that same email, picks the matching role (Employee or Trainer), and chooses a username and a password of 8–50 characters.
4. **Log in:** they are taken to the dashboard for their role.

Registration is rejected if no active record matches the email and role. A deactivated user cannot use the system.

## How the system is used

A typical training cycle:

1. The admin adds employees and trainers.
2. The admin creates a course, then a batch for that course with a trainer and dates.
3. The trainer or admin uploads course material.
4. The trainer or admin enrolls employees **on or before the batch start date**.
5. The trainer creates sessions and marks attendance.
6. The trainer creates assessments, assigns them to the batch, and employees submit their work.
7. The trainer grades the submissions.
8. The trainer records communication, behaviour and teamwork scores.
9. SkillTrack calculates the result, and the employee can view it.

## Features and business rules

### Main modules

- **Authentication:** registration, login, logout and refresh-token rotation
- **Employees:** profiles, profile picture and resume
- **Trainers:** profiles, specializations and resume
- **Courses and batches:** course catalogue, materials and batch scheduling
- **Enrollments:** statuses `Enrolled`, `Paused`, `Cancelled` and `Completed`
- **Attendance:** sessions and per-employee records
- **Assessments:** quiz, interview and exam, with file submission and grading
- **Performance:** evaluation, grade and certification
- **Email notifications (optional):** enrollment confirmation, status changes and evaluation results

### Rules to know

- An employee can have only one active enrollment at a time.
- Remarks are required to pause or cancel an enrollment.
- An enrollment can be marked completed only after its batch is completed.
- Employees must submit an assessment on its scheduled date.
- A trainer must be at least 21 years old and have a valid 10-digit mobile number starting with 6–9.


**Certification** requires a final score of at least 50 **and** attendance of at least 75%.

### Upload limits

| File | Allowed types | Maximum size |
|---|---|---|
| Employee profile picture | JPG, JPEG, PNG | 2 MB |
| Employee resume | PDF, DOCX | 5 MB |
| Course material | PDF, DOC, DOCX, TXT | 50 MB |
| Trainer resume | PDF | See the upload service |

## Technology stack

### Frontend

| Technology | Purpose |
|---|---|
| HTML5, CSS3 | Page structure and styling |
| JavaScript (ES modules) | Page logic and API calls |
| Bootstrap 5.3 and Bootstrap Icons | Layout and components |
| jQuery 3.7 and jQuery Validation | DOM handling and form validation |
| SweetAlert2 | Alerts and notifications |
| Chart.js 4.4 | Dashboard charts |

Libraries load from CDNs, so the browser needs internet access. There is no frontend build step.

### Backend

| Technology | Purpose |
|---|---|
| Python 3.11+ | Language |
| FastAPI and Uvicorn | REST API and server |
| SQLAlchemy 2 (async) with asyncpg | Database access |
| PostgreSQL | Database |
| Alembic | Database migrations |
| Pydantic and pydantic-settings | Validation and configuration |
| PyJWT | Access and refresh tokens |
| pwdlib (Argon2) | Password hashing |
| smtplib (Gmail SMTP) | Email notifications |
| pytest, pytest-asyncio, HTTPX | Testing |

### Architecture

```text
Browser → Router → Service → Repository → PostgreSQL
```

Routers handle HTTP requests and permissions, services hold the business rules, and repositories run the database queries.

## Folder structure

```text
.
├── README.md
├── .gitignore
├── backend/
│   ├── app/
│   │   ├── main.py            # Application entry point
│   │   ├── api/
│   │   │   ├── routers/       # API endpoints
│   │   │   └── dependencies/  # Dependency injection and role checks
│   │   ├── services/          # Business logic (interfaces and implementations)
│   │   ├── repositories/      # Database queries (interfaces and implementations)
│   │   ├── models/            # SQLAlchemy models
│   │   ├── schemas/           # Request and response models
│   │   ├── core/              # Settings, security, enums
│   │   ├── database/          # Connection and sessions
│   │   ├── exceptions/        # Custom errors and handlers
│   │   ├── middleware/        # Request logging
│   │   ├── scripts/           # create_admin command
│   │   └── utils/             # Email, logging, helpers
│   ├── alembic/               # Migration scripts
│   ├── tests/                 # Tests grouped by feature
│   ├── alembic.ini
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── index.html             # Landing, login and registration
    ├── pages/                 # Dashboards and module pages
    ├── scripts/
    │   ├── api/               # API client modules
    │   ├── pages/             # Page logic
    │   ├── utils/             # Auth guard, error handling
    │   └── config.js          # Backend API URL
    ├── styles/                # CSS files
    └── asserts/               # Static assets
```

## Setup and run

### Prerequisites

- Git
- Python 3.11 or newer
- PostgreSQL

### 1. Clone the repository

```bash
git clone <repository-url>
cd <repository-folder>
```

### 2. Create a virtual environment and install packages

Windows (PowerShell):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
```

macOS / Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r backend/requirements.txt
```

### 3. Create the database

```sql
CREATE DATABASE "Python_Emp_Training_Performance_Management_DB";
```

The name must match `DB_NAME` in your `.env`. Keep the double quotes, because the name contains capital letters.

### 4. Configure environment variables

```powershell
Copy-Item backend/.env.example backend/.env
```

On macOS / Linux use `cp backend/.env.example backend/.env`. Then set at least `DB_PASSWORD` and `JWT_SECRET_KEY`. Generate a secret with:

```bash
python -c "import secrets; print(secrets.token_hex(32))"
```

### 5. Create tables and the first admin

```bash
cd backend
alembic upgrade head
python -m app.scripts.create_admin
```

The command asks for a username, email and password.

### 6. Start the backend

From the `backend` folder:

```bash
uvicorn app.main:app --reload
```

### 7. Start the frontend

In a second terminal, from the repository root:

```bash
python -m http.server 5500 --directory frontend
```

Do not open `index.html` directly from disk; the JavaScript modules need a web server.

### 8. Open the application

| What | URL |
|---|---|
| Web application | http://localhost:5500 |
| Swagger API docs | http://127.0.0.1:8000/docs |
| ReDoc | http://127.0.0.1:8000/redoc |
| Health check | http://127.0.0.1:8000/health/ |

Log in as the admin, add an employee or trainer, then register that person with the same email.

## Configuration

Settings are read from `backend/.env`. Run backend commands from the `backend` folder.

| Variable | Description |
|---|---|
| `APP_NAME` | Application name |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | PostgreSQL connection |
| `DB_POOL_SIZE`, `DB_MAX_OVERFLOW`, `DB_POOL_TIMEOUT` | Connection pool |
| `JWT_SECRET_KEY`, `JWT_ALGORITHM` | Token signing |
| `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS` | Token lifetime (15 minutes and 7 days in the example) |
| `CORS_ALLOWED_ORIGINS` | Frontend addresses allowed to call the API |
| `EMAIL_SENDER`, `EMAIL_PASSWORD`, `ADMIN_EMAIL` | Optional email; use a Gmail app password |
| `TEST_DB_*` | Test database settings |

If the backend runs at a different address, update `frontend/scripts/config.js`.

## API overview

| Base path | Area |
|---|---|
| `/api/auth` | Register, login, refresh, logout, profile |
| `/api/employees` | Employees and their documents |
| `/api/trainers` | Trainers and resumes |
| `/api/attendance/session` | Attendance sessions |
| `/api/attendance/record` | Attendance records |
| `/api/assessment` | Assessments, submissions and grading |
| `/api/performance` | Performance evaluations |
| `/health` | Server and database status |

Courses, course content, batches and enrollments are also exposed. See `/docs` for every endpoint and its request format. Protected endpoints need the header `Authorization: Bearer <access_token>`.

## Database migrations

```bash
cd backend
alembic upgrade head                                   # apply migrations
alembic revision --autogenerate -m "Describe change"   # create after model changes
```

Review a generated migration before applying it.

## Testing

Create the test database `etpms_test_db`, set the `TEST_DB_*` values, then run one feature folder at a time from `backend`:

```bash
python -m pytest tests/authentication --asyncio-mode=auto
```

Some suites do not yet use the same test database settings or match the current code. See [Limitations and future work](#limitations-and-future-work).

## Troubleshooting

| Problem | What to check |
|---|---|
| Database connection error | PostgreSQL is running and the `DB_*` values are correct |
| `alembic` cannot find its configuration or scripts | Run it from `backend` and confirm `alembic.ini` and `alembic/` exist |
| "Email is not registered as an active …" | The admin has added that email with the same role |
| CORS error in the browser | Serve the frontend on port 5500 or update `CORS_ALLOWED_ORIGINS` |
| No emails arrive | Check `EMAIL_SENDER` and `EMAIL_PASSWORD` |

## Security notes

- Never commit `.env`, logs or uploaded files.
- Use a long, random `JWT_SECRET_KEY`.
- Passwords are stored as Argon2 hashes.
- This setup is for local development. Use HTTPS and restricted CORS origins in production.

## Limitations and future work

- Test setup differs between folders (different database names), and some tests currently fail.
- There is no shared pytest configuration.
- No deployment or container setup is included.
- The frontend API address is set by hand.
