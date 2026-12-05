# GearGuard

GearGuard is a maintenance management system for equipment-heavy teams. It keeps an asset register, routes repair requests to the right maintenance team, moves them through a Kanban workflow and schedules preventive maintenance on a calendar. It is built with Express, PostgreSQL and Next.js.

**Live demo:** [gearguard-e3f0.onrender.com](https://gearguard-e3f0.onrender.com) (free instance, the first load after a quiet spell takes about a minute)

[![CI](https://github.com/Praso28/gear_guard/actions/workflows/ci.yml/badge.svg)](https://github.com/Praso28/gear_guard/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)

![Kanban board](docs/screenshots/kanban.png)

## Try it

Sign in with one of the demo accounts. Each one shows a different role.

| Role | Email | Password | Sees |
|------|-------|----------|------|
| Manager | `manager@gearguard.com` | `password123` | Everything. Manages equipment, teams and members |
| Technician | `tech1@gearguard.com` | `password123` | Requests for the IT Support Team |
| User | `user1@gearguard.com` | `password123` | Only the requests they raised |

On the public demo the demo passwords can't be changed and the data is restored every night at 03:00 UTC. The free host sleeps when idle, so the first request after a quiet spell takes about a minute.

## Features

- **Equipment register** with category, department, location, owner, purchase and warranty data. A "Maintenance Requests" smart button on each asset lists its history.
- **Maintenance teams** with members and team leads. A new request is routed to the asset's default team automatically.
- **Request workflow** enforced by the API: `New → In Progress → Repaired` or `Scrap`. Work can't start until a technician from the owning team is assigned, completion requires the hours spent, and scrapping a request marks the asset unusable.
- **Kanban board** with drag and drop between status columns and a technician picker on each open card.
- **Preventive maintenance calendar** (month, week and day views).
- **Role-based access**: Users raise requests and see their own; Technicians work their teams' requests; Managers see and manage everything. New sign-ups are always Users.
- **Background jobs**: hourly overdue detection, daily preventive-maintenance and warranty-expiry checks. They write to the audit log and the server log; there is no email delivery.
- **Audit trail** of creates, status changes, assignments and deletes, plus a status history per request kept by a database trigger.
- **REST API** with interactive Swagger docs at `/api-docs`.

| Dashboard | Calendar | Equipment |
|-----------|----------|-----------|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Calendar](docs/screenshots/calendar.png) | ![Equipment detail](docs/screenshots/equipment-detail.png) |

## Tech stack

| Layer | Technology |
|-------|------------|
| API | Node.js 22, Express 4, express-validator, JWT (access + refresh tokens), bcrypt, helmet, express-rate-limit, node-cron, Swagger |
| Database | PostgreSQL 14+ with UUID keys, check constraints, foreign keys and triggers |
| Frontend | Next.js 16 (pages router, static export), React 18, Tailwind CSS, Zustand, @dnd-kit, FullCalendar |
| Tests | Jest and Supertest against a real PostgreSQL database |
| CI | GitHub Actions: backend lint and API tests, frontend lint and build |
| Hosting | One Render web service serves the API and the exported frontend from the same origin |

## Run it locally

You need Node.js 20 or newer and a PostgreSQL database (local, or a free hosted one such as [Neon](https://neon.tech)).

```bash
git clone https://github.com/Praso28/gear_guard.git
cd gear_guard

# 1. API
cd backend
npm install
cp .env.example .env        # set DB_* (or DATABASE_URL) and the two JWT secrets
npm run db:setup            # DESTRUCTIVE: drops tables, creates the schema, loads demo data
npm run dev                 # http://localhost:5000, docs at /api-docs

# 2. Frontend, in a second terminal
cd frontend
npm install
cp .env.local.example .env.local
npm run dev                 # http://localhost:3000
```

To run it the way production does, as one server on one port:

```bash
cd frontend && npm run build    # writes the static site to frontend/out
cd ../backend && npm start      # serves the API and the site on http://localhost:5000
```

## Tests

The API tests run against a real PostgreSQL database and reset it before each file, so point them at a database you don't mind wiping.

```bash
createdb gearguard_test
cd backend
npm test        # uses DB_HOST/DB_USER/DB_PASSWORD with DB_NAME=gearguard_test,
                # or TEST_DATABASE_URL if set
npm run lint
```

They cover authentication and token refresh, role and team-based access, input validation, the status workflow and its rules, team management, the overdue job and the deploy-time migration.

## Deploy

`render.yaml` is a Render Blueprint for one free web service.

1. Create a free Postgres database. [Neon](https://neon.tech) is recommended: Render's own free Postgres is deleted 30 days after it is created.
2. In Render, choose **New → Blueprint**, pick this repository and paste the database connection string into `DATABASE_URL` when asked. The JWT secrets are generated for you.
3. On first start `npm run db:migrate` creates the schema and loads the demo data. Later deploys leave existing data alone.

For a real (non-demo) installation set `DEMO_MODE` and `DEMO_RESET_DAILY` to `false` and `SEED_DEMO_DATA` to `false`, then create the first Manager account directly in the database. Every environment variable is documented in [`backend/.env.example`](backend/.env.example).

## Project structure

```
gear_guard/
├── backend/
│   ├── server.js            # startup, env checks, graceful shutdown
│   ├── src/app.js           # Express app: security, routes, static frontend
│   ├── src/routes/          # endpoints + Swagger annotations
│   ├── src/controllers/     # request handling and SQL
│   ├── src/middleware/      # auth, RBAC, validation, errors
│   ├── src/jobs/            # cron jobs
│   ├── src/db/setup.js      # migrate / reset helpers
│   ├── scripts/             # db:migrate, db:setup, db:check
│   └── tests/               # Jest + Supertest API tests
├── database/
│   ├── schema.sql           # tables, constraints, triggers, views
│   └── seed.sql             # demo data
├── frontend/                # Next.js app (exported to frontend/out)
├── docs/screenshots/
└── render.yaml              # Render Blueprint
```

## License

[MIT](LICENSE)
