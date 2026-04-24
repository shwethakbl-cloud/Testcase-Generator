# Jira Test Case Generator

A full-stack web application that connects to Jira, fetches a ticket's user story by ID, and auto-generates structured test cases using Claude (Anthropic API).

## Features
- Connects to Jira via REST API.
- Fetches Issue Summary, Description, Type, Priority, Acceptance Criteria.
- Generates JSON structured Test Cases using Claude LLM.
- Allows exporting Test Cases to CSV and copying as TSV for pasting into Jira/Xray.

## Tech Stack
- Frontend: React (Vite, TypeScript, Tailwind CSS)
- Backend: FastAPI (Python), Atlassian-Python-API, Anthropic SDK

## Setup & Running

### Backend
1. `cd backend`
2. Create virtual environment: `python -m venv venv` and activate it.
3. Install dependencies: `pip install -r requirements.txt`
4. Copy `.env.example` to `.env` and configure `ANTHROPIC_API_KEY`.
5. Run server: `uvicorn main:app --reload`
   - Runs on `http://localhost:8000`

### Frontend
1. `cd frontend`
2. Install dependencies: `npm install`
3. Run dev server: `npm run dev`
   - Runs on `http://localhost:5173`

## Architecture
```
+----------------+      HTTP/REST       +------------------+
|                | -------------------> |                  |
| React Frontend |                      | FastAPI Backend  |
| (Vite, UI)     | <------------------- | (Python, Auth)   |
+----------------+                      +------------------+
                                          |          |
                                          |          |
                                     Jira API      Anthropic API
                                     (Fetch Issue) (Generate Cases)
```
