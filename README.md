# JobTrack

A full-stack job application tracker built to manage the reality of modern job hunting — dozens of applications, scattered notes, missed follow-ups, and no visibility into how the search is actually going.

**[Live Demo](#)** · Built by [Kaveesha Obadakumbura](#)

---

## Why I built this

In today's job market, applying to a handful of companies isn't enough — you're often applying to 50, 100, or more. Tracking the status of each one, remembering who you spoke to, and knowing when to follow up quickly becomes overwhelming with a spreadsheet or sticky notes. JobTrack started as a personal tool to manage my own internship search, and turned into a full-featured application anyone can use to track theirs.

---

## Features

### Applications
- Full CRUD with company, role, status, job posting link, and follow-up reminders
- Three views: **List**, **Kanban** (drag-and-drop between stages), and **Analytics** (charts, response/offer rate, weekly trend)
- Tags for categorization (e.g. Referral, Remote, Dream company) with tag filtering
- Search across company, role, link, and tags, plus sorting by date, company, or follow-up
- CSV import with a downloadable template and per-row error reporting
- CSV export
- Timestamped notes timeline per application — like a lightweight CRM log
- File attachments (resumes, cover letters) via Cloudinary
- Company logos auto-fetched
- Global search / command palette (`⌘K`)

### Contacts
- Track recruiters, referrals, and networking contacts
- Search contacts by name, company, email, or notes
- Link a contact directly to the application they're associated with (bidirectional navigation)

### Calendar
- Two views of the same data: a grouped list (Overdue / Today / This Week / Later) and a full month grid

### Settings
- Editable profile: name, target role, weekly application goal
- Profile picture upload with crop/zoom, HEIC support, and automatic compression
- Weekly goal progress bar on the dashboard
- Change password, or set a first password on a Google-only account
- Toggle date reminder notifications
- Export all account data as JSON
- Delete account and all related data

### Notifications & Onboarding
- Reminder notifications 7 days and 1 day before a follow-up date
- First-time user tour walking through the main features

### Auth & Account
- Email/password signup and login
- Google Sign-In (with a clear error when a Google-only account tries password login)
- Password change and account deletion with confirmation
- Per-user data isolation enforced on every route
- Dark/light theme toggle

---

## Tech Stack

**Frontend**
- React (Vite)
- Tailwind CSS v4 (custom design tokens)
- React Router
- Axios
- Framer Motion
- @dnd-kit (drag-and-drop)
- Recharts (analytics charts)
- cmdk (command palette)
- @react-oauth/google
- react-easy-crop, heic2any (avatar upload pipeline)
- react-hot-toast, lucide-react, date-fns

**Backend**
- Node.js / Express 5
- PostgreSQL (hosted on Neon)
- Prisma ORM (v7, driver adapters)
- JWT authentication (bcryptjs)
- Zod (validation)
- Helmet, express-rate-limit (security)
- Pino / pino-http (structured logging)
- Cloudinary (file & image storage)
- google-auth-library (Google OAuth verification)

**Testing**
- Jest + Supertest — 58 tests covering auth, CRUD, CSV import/export, account security, and cross-user ownership boundaries

**Deployment**
- Backend: [Render](https://render.com)
- Frontend: [Render static site](https://render.com/docs/static-sites)
- Database: [Neon](https://neon.tech) (serverless Postgres)
- Blueprint: [`render.yaml`](./render.yaml) provisions both services in one step
<!-- The original deployment used Vercel for the frontend; see the Deployment section if you want to go back. -->

---

## Project Structure
job-tracker/
├── backend/
│ ├── prisma/
│ │ ├── schema.prisma
│ │ └── migrations/
│ ├── src/
│ │ ├── app.js # Express app (exported for testing)
│ │ ├── index.js # Server entry point
│ │ ├── routes/
│ │ ├── middleware/
│ │ ├── validators/
│ │ └── tests/
│ └── package.json
└── frontend/
├── src/
│ ├── pages/
│ ├── components/
│ ├── context/
│ └── api/
└── package.json


---

## Getting Started Locally

### Prerequisites
- Node.js 18+
- A PostgreSQL database (e.g. a free [Neon](https://neon.tech) project)
- A [Cloudinary](https://cloudinary.com) account (free tier)
- A [Google Cloud](https://console.cloud.google.com) OAuth Client ID

### 1. Clone the repo
```bash
git clone https://github.com/<your-username>/job-tracker.git
cd job-tracker
```

### 2. Backend setup
```bash
cd backend
npm install
```

Create `backend/.env`:
```env
DATABASE_URL="postgresql://user:password@host/dbname?sslmode=require"
JWT_SECRET="a-long-random-secret"
PORT=5001
NODE_ENV=development
FRONTEND_URL="http://localhost:5173"
CLOUDINARY_CLOUD_NAME="your_cloud_name"
CLOUDINARY_API_KEY="your_api_key"
CLOUDINARY_API_SECRET="your_api_secret"
GOOGLE_CLIENT_ID="your_google_client_id.apps.googleusercontent.com"
```

Run migrations and start the server:
```bash
npx prisma migrate dev
npm run dev
```

### 3. Frontend setup
```bash
cd ../frontend
npm install
```

Create `frontend/.env`:
```env
VITE_API_URL="http://localhost:5001/api"
# Optional: without a client ID the Google button is hidden and email/password still works.
VITE_GOOGLE_CLIENT_ID="your_google_client_id.apps.googleusercontent.com"
```

Start the dev server:
```bash
npm run dev
```

The app will be running at `http://localhost:5173`.

### 4. Running tests
```bash
cd backend
npm test
```
Tests run against a separate database — create `backend/.env.test` with its own `DATABASE_URL` before running.

---

## Deployment

Everything below fits inside free tiers: **Render** hosts the API and the static frontend, **Neon** provides PostgreSQL, **Cloudinary** stores uploads.

### 1. Database (Neon)
Create a project and copy the pooled connection string. It must include `?sslmode=require`.

### 2. API and frontend (Render)
[`render.yaml`](./render.yaml) describes both services. In Render pick **New → Blueprint**, connect this repository, and fill in the secrets it prompts for:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon pooled connection string |
| `JWT_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `FRONTEND_URL` | Deployed frontend URL, set after step 3 |
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth client ID |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Cloudinary dashboard |
| `VITE_API_URL` | `https://<api-service>.onrender.com/api` |
| `VITE_GOOGLE_CLIENT_ID` | Same client ID as `GOOGLE_CLIENT_ID` |

Prefer clicking through the dashboard? The equivalent settings are:

- **API:** root directory `backend`, build `npm install && npm run build` (runs `prisma generate` + `prisma migrate deploy`), start `npm start`, health check path `/api/health`.
- **Frontend:** root directory `frontend`, build `npm install && npm run build`, publish directory `dist`, rewrite `/*` → `/index.html`.

### 3. Final wiring
- Set `FRONTEND_URL` on the API to the deployed frontend URL. Comma-separated values are supported.
- Add that same URL to **Authorized JavaScript origins** in Google Cloud Console.

Google Sign-In is optional. Leave `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID` empty and the button is hidden, while email/password signup keeps working. The API answers `503` on `/api/auth/google` until a client ID exists.

### Free-tier notes
- Free API services sleep after about 15 minutes of inactivity. [`.github/workflows/keep-alive.yml`](./.github/workflows/keep-alive.yml) pings the health endpoint every 10 minutes; set the repository variable `API_HEALTH_URL` to `https://<api-service>.onrender.com/api/health` to activate it.
- CORS allows localhost, `*.onrender.com`, `*.netlify.app`, `*.pages.dev`, and anything listed in `FRONTEND_URL`. Add other providers to `DEPLOYED_ORIGIN_PATTERNS` in `backend/src/app.js`.

### Other frontend hosts
Netlify and Cloudflare Pages work with the same build settings. `frontend/public/_redirects` already supplies the SPA fallback they need.

<!--
Vercel — the original deployment path. Kept for reference. To use it again,
uncomment `/^https:\/\/[a-z0-9-]+\.vercel\.app$/i` in DEPLOYED_ORIGIN_PATTERNS.

- **Frontend (Vercel):** root directory `frontend`, framework preset Vite, set the environment variables listed above.
- Remember to update `FRONTEND_URL` on the backend and the authorized JavaScript origin in Google Cloud Console once you have your production frontend URL.
-->

---

## Desktop app (Windows, Linux, macOS)

JobTrack also runs as a desktop application. Electron starts the Express API on a random port bound to `127.0.0.1`, serves the built frontend from that same process, and stores everything in a local SQLite database — no account, no server, no internet connection required.

| What | Where |
| --- | --- |
| Database | `%APPDATA%\JobTrack\jobtrack.db` on Windows, `~/Library/Application Support/JobTrack/jobtrack.db` on macOS, `~/.config/JobTrack/jobtrack.db` on Linux |
| JWT secret | `jwt-secret` next to the database, generated on first launch |
| Resumes and avatars | `uploads/` next to the database, served from `/uploads` |
| Schema | `desktop/sqlite-schema.sql`, applied on first launch |

Sign in with any email and password you like: the desktop build keeps its own user table, and the first signup creates the account.

### Build

```bash
npm install            # Electron and electron-builder
npm run ui:desktop     # frontend build with VITE_API_URL=/api
npm run schema:desktop # SQLite DDL into desktop/sqlite-schema.sql
npm run stage:backend  # backend + production dependencies into desktop/stage
```

Then package for your platform:

```bash
npm run dist:win     # NSIS installer and portable .exe
npm run dist:linux   # AppImage
npm run dist:mac     # dmg
```

Artifacts land in `release/`. For development, `npm start` opens the app straight from the working tree.

Notes:

- Each `dist:*` script runs the three preparation steps first, so it is the only command you need.
- The macOS `.dmg` must be built on macOS. The Windows targets build on Windows without extra tooling; from Linux they need wine plus a 32-bit runtime for NSIS.
- The desktop build disables Google sign-in: OAuth needs a public redirect origin, so email and password is the sign-in method there.
- Without Cloudinary credentials, resume and avatar uploads are written to the app data folder instead of the Cloudinary CDN. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` to use Cloudinary instead.
- To rebuild after a schema change, edit `backend/prisma/schema.prisma`, mirror it in `backend/prisma/schema.sqlite.prisma`, and rerun `npm run schema:desktop`.

---

## License

This project is open for anyone to explore, learn from, or build on.

