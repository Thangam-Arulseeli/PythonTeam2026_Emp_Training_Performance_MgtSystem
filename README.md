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
 
 
Commands for creating the environment/execution:
=================================================
 
> python -m venv .venv
 
Activate it:
 
> .\.venv\Scripts\Activate.ps1
 
You should see:
 
(.venv) PS D:\...\..>
 
> python -m pip install -r requirements.txt
 
Database migrations
===================
 
Apply all migrations to the PostgreSQL database configured in `.env`:
Run migrations with the async PostgreSQL driver configured by `DATABASE_URL` settings.
 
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