# Security Evidence Contradiction Resolver (SERCR)

SERCR is a role-based security evidence analysis application with a React/Vite frontend, FastAPI backend, SQLAlchemy persistence and a six-stage LangGraph investigation workflow.

## Recent maintenance changes

- Upload completion now displays the saved file metadata and the returned investigation report immediately on the Upload page.
- Upload History can open a saved analysis directly in the Dashboard; admins and analysts can review all uploaded evidence while normal users remain restricted to their own records.
- Admin Console includes persistent agent enable/disable controls. Settings apply to new analyses. Evidence Reconciliation is intentionally mandatory so every run produces a consolidated report.
- JSON export includes complete saved history and the selected analysis; CSV exports finding-level records; PDF uses the browser print dialog (choose **Save as PDF**).
- Agent settings are stored in the `agent_settings` table, created automatically by SQLAlchemy on startup.

## Setup

1. Create a Python virtual environment in `Backend` and install `Backend/requirements.txt`.
2. Copy `Backend/.env.example` to `Backend/.env` and configure `DATABASE_URL` and a strong random `SECRET_KEY`.
3. Optionally configure `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD` and `INITIAL_ADMIN_NAME` to bootstrap an administrator. Do not commit `.env`.
4. Install frontend dependencies in `Frontend` with `npm install`.
5. Run the backend from `Backend` with `uvicorn app.main:app --reload`.
6. Run the frontend from `Frontend` with `npm run dev`.

The root `package.json` also contains the Windows convenience command for starting both applications together when its expected local tooling is installed.

## Agent controls

The Admin Console calls `GET /api/admin/agents` and `PATCH /api/admin/agents/{agent_key}`. Changes are persisted in the database and read at the beginning of each upload/re-analysis. Disabling an agent records a `disabled` status in the investigation output; downstream stages continue with the available evidence. Evidence Reconciliation cannot be disabled.

## Export behavior

- **JSON:** complete upload history and the selected analysis payload.
- **CSV:** one row per detected contradiction/security indicator, including related event IDs and recommended action.
- **PDF:** opens the browser print dialog; select **Save as PDF**.

## Security notes

- Keep `.env`, database files, uploaded evidence and local virtual environments out of source-control exports.
- Findings are indicators that require human verification; this workflow does not execute uploaded content or scan binary files.
- Normal users can access only their own uploads and investigations. Analyst and administrator roles have cross-account review access; only administrators can manage roles and agent settings.
